/**
 * text-case-detect.ts - works out which text case modes are safe for a query's data.
 *
 * r028.171 (docs/specs/TEXT_CASE_DETECTION_BRIEF.md). Pure: no data source, no
 * React, no logger. The settings panel supplies a count function and shows the
 * result; nothing here writes config, and nothing in the live app calls it.
 *
 * How the check works: for each text field the mode affects, ask the layer
 *   F <> UPPER(F)   how many values Uppercase would miss
 *   F <> LOWER(F)   how many values Lowercase would miss
 * and, only when both are 0, F IS NOT NULL to tell "safe" from "no values".
 *
 * A count of 0 means "this mode finds every value on this layer". It does NOT
 * mean the values are stored in that case: a server that ignores letter case
 * answers 0 to both whatever the data holds.
 *
 * SECURITY: these clauses are built here, not by Experience Builder's SQL
 * builder. They contain a field name and no user value. The name must pass
 * isValidFieldName (field-name.ts) or no clause is built and no request is made.
 */
import type { TextCaseMode } from '../config'
import { isValidFieldName } from './field-name'

/** Returns how many rows match a where clause. Rejects on failure. */
export type CountFn = (where: string) => Promise<number>

export interface FieldCaseResult {
  field: string
  /** true: Uppercase finds every value of this field. false: it would miss some. null: the field has no values. */
  upperFits: boolean | null
  lowerFits: boolean | null
}

export type DetectStatus = 'checked' | 'no-evidence' | 'not-applicable' | 'failed'
export type DetectReason =
  | 'no-values'
  | 'not-case-sensitive'
  | 'no-text-fields'
  | 'invalid-field' | 'request-failed' | 'timeout' | 'no-data-source'

export interface DetectResult {
  status: DetectStatus
  /** Modes that find every value. Contains 'mixed' exactly when status is 'checked'. Empty otherwise. */
  fits: TextCaseMode[]
  fields: FieldCaseResult[]
  /** Present for every status except 'checked'. */
  reason?: DetectReason
  ms: number
}

export type Advice =
  | { kind: 'none' }
  | { kind: 'warning', switchTo: 'mixed', fields: string[] }
  | { kind: 'suggestion', switchTo: 'upper' | 'lower' }
  | { kind: 'could-not-check', reason: DetectReason }
  | { kind: 'nothing-to-check', reason: DetectReason }

const DEFAULT_TIMEOUT_MS = 10000

/** The operators whose clause the text case mode rewrites (LOWER(F) = and LOWER(F) LIKE). */
const AFFECTED_OPERATORS: { [operator: string]: true } = {
  STRING_OPERATOR_IS: true,
  STRING_OPERATOR_STARTS_WITH: true,
  STRING_OPERATOR_ENDS_WITH: true,
  STRING_OPERATOR_CONTAINS: true
}

const SAVED_MODES: { [mode: string]: true } = { upper: true, lower: true, mixed: true }

/** The three clauses for one field, or null when the name is not a valid field name. */
export function buildCaseCheckWheres (field: string): { notUpper: string, notLower: string, hasValues: string } | null {
  if (!isValidFieldName(field)) return null
  return {
    notUpper: `${field} <> UPPER(${field})`,
    notLower: `${field} <> LOWER(${field})`,
    hasValues: `${field} IS NOT NULL`
  }
}

/** Judge one field. hasValues is only consulted when notUpper and notLower are both 0. */
export function classifyFieldCase (
  field: string,
  counts: { notUpper: number, notLower: number, hasValues?: number }
): FieldCaseResult {
  const upperMisses = counts.notUpper > 0
  const lowerMisses = counts.notLower > 0
  if (!upperMisses && !lowerMisses && counts.hasValues === 0) {
    return { field, upperFits: null, lowerFits: null }
  }
  return { field, upperFits: !upperMisses, lowerFits: !lowerMisses }
}

/** Which modes find every value, for a set of fields. */
export function fittingModes (
  fields: readonly FieldCaseResult[]
): { status: 'checked' | 'no-evidence', fits: TextCaseMode[] } {
  const list = fields ?? []
  const withValues = list.filter(f => !(f.upperFits === null && f.lowerFits === null))
  if (withValues.length === 0) {
    return { status: 'no-evidence', fits: [] }
  }
  const fits: TextCaseMode[] = ['mixed']
  if (!list.some(f => f.upperFits === false)) fits.push('upper')
  if (!list.some(f => f.lowerFits === false)) fits.push('lower')
  return { status: 'checked', fits }
}

/**
 * The service field names a query's text case mode affects: String fields used in
 * a clause that is "is", "starts with", "ends with" or "contains" and is not
 * marked case sensitive. Nested sets are read. Never throws.
 */
export function fieldsToCheck (
  sqlExprObj: unknown,
  schemaFields: { [jimuName: string]: { name?: string, type?: string } } | null | undefined
): string[] {
  const found: string[] = []
  try {
    if (!sqlExprObj || typeof sqlExprObj !== 'object') return found
    if (!schemaFields || typeof schemaFields !== 'object') return found

    const walk = (parts: any, depth: number): void => {
      if (!Array.isArray(parts) || depth > 50) return
      for (const part of parts) {
        if (!part || typeof part !== 'object') continue
        if (Array.isArray(part.parts)) {
          walk(part.parts, depth + 1)
          continue
        }
        if (typeof part.operator !== 'string' || AFFECTED_OPERATORS[part.operator] !== true) continue
        if (part.caseSensitive === true) continue
        if (typeof part.jimuFieldName !== 'string') continue
        if (!Object.prototype.hasOwnProperty.call(schemaFields, part.jimuFieldName)) continue
        const entry: any = (schemaFields as any)[part.jimuFieldName]
        if (!entry || typeof entry !== 'object') continue
        if (entry.type !== 'STRING') continue
        if (typeof entry.name !== 'string' || entry.name === '') continue
        if (!found.includes(entry.name)) found.push(entry.name)
      }
    }
    walk((sqlExprObj as any).parts, 0)
    return found
  } catch (e) {
    return []
  }
}

const isUsableCount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0

/**
 * Run the check for one query. Never rejects, never hangs.
 * Any failure fails the whole run (ruling F5): a partial answer is not shown as safe.
 */
export function detectTextCase (
  fields: readonly string[],
  count: CountFn,
  options?: { caseSensitive?: boolean, timeoutMs?: number }
): Promise<DetectResult> {
  const started = Date.now()
  const elapsed = (): number => Math.max(0, Date.now() - started)
  const done = (
    status: DetectStatus,
    fits: TextCaseMode[],
    fieldResults: FieldCaseResult[],
    reason?: DetectReason
  ): DetectResult => {
    const result: DetectResult = { status, fits, fields: fieldResults, ms: elapsed() }
    if (reason) result.reason = reason
    return result
  }

  try {
    // The layer says it ignores letter case: Experience Builder sends the bare field
    // and the mode changes nothing. undefined means "not known", so check (ruling F6).
    if (options?.caseSensitive === false) {
      return Promise.resolve(done('not-applicable', [], [], 'not-case-sensitive'))
    }
    const distinct: string[] = []
    for (const f of (Array.isArray(fields) ? fields : [])) {
      if (!distinct.includes(f)) distinct.push(f)
    }
    if (distinct.length === 0) {
      return Promise.resolve(done('not-applicable', [], [], 'no-text-fields'))
    }
    // One bad name means no request at all, not even for the good ones.
    if (distinct.some(f => buildCaseCheckWheres(f) === null)) {
      return Promise.resolve(done('failed', [], [], 'invalid-field'))
    }

    const timeoutMs = isUsableCount(options?.timeoutMs) ? options.timeoutMs : DEFAULT_TIMEOUT_MS
    const gathered: FieldCaseResult[] = []
    const byField: { [field: string]: FieldCaseResult } = {}

    const ask = async (where: string): Promise<number> => {
      const n = await count(where)
      if (!isUsableCount(n)) throw new Error('text-case-detect: count is not a usable number')
      return n
    }

    const checkField = async (field: string): Promise<void> => {
      const wheres = buildCaseCheckWheres(field)
      const upperRequest = ask(wheres.notUpper)
      const lowerRequest = ask(wheres.notLower)
      const [notUpper, notLower] = await Promise.all([upperRequest, lowerRequest])
      let hasValues: number | undefined
      if (notUpper === 0 && notLower === 0) {
        hasValues = await ask(wheres.hasValues)
      }
      const verdict = classifyFieldCase(field, { notUpper, notLower, hasValues })
      byField[field] = verdict
      gathered.push(verdict)
    }

    return new Promise<DetectResult>((resolve) => {
      let settled = false
      const finish = (result: DetectResult): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(result)
      }
      // Requests still in flight at the timeout are abandoned, not cancelled:
      // the data source's count takes no abort signal.
      const timer = setTimeout(() => {
        finish(done('failed', [], gathered.slice(), 'timeout'))
      }, timeoutMs)

      Promise.all(distinct.map(checkField)).then(() => {
        const ordered = distinct.map(f => byField[f])
        const { status, fits } = fittingModes(ordered)
        finish(done(status, fits, ordered, status === 'no-evidence' ? 'no-values' : undefined))
      }).catch(() => {
        finish(done('failed', [], gathered.slice(), 'request-failed'))
      })
    })
  } catch (e) {
    return Promise.resolve(done('failed', [], [], 'request-failed'))
  }
}

/** What to show, given the mode the query runs as and a check result. */
export function adviseTextCase (effectiveMode: TextCaseMode, result: DetectResult): Advice {
  if (!result || result.status === 'failed') {
    return { kind: 'could-not-check', reason: result?.reason ?? 'request-failed' }
  }
  if (result.status === 'not-applicable' || result.status === 'no-evidence') {
    return { kind: 'nothing-to-check', reason: result.reason }
  }
  const fits = result.fits ?? []
  if (!fits.includes(effectiveMode)) {
    // Ruling F4: always offer Mixed, even when the other fast mode would fit.
    const failing = (result.fields ?? [])
      .filter(f => (effectiveMode === 'upper' ? f.upperFits : f.lowerFits) === false)
      .map(f => f.field)
    return { kind: 'warning', switchTo: 'mixed', fields: failing }
  }
  if (effectiveMode === 'mixed') {
    if (fits.includes('upper')) return { kind: 'suggestion', switchTo: 'upper' }
    if (fits.includes('lower')) return { kind: 'suggestion', switchTo: 'lower' }
  }
  return { kind: 'none' }
}

/** A stable key for what a check was run against: the query, its data source, its checked fields. */
export function makeCheckKey (
  parts: { configId: string, dataSourceId: string | null | undefined, fields: readonly string[] }
): string {
  const fields = Array.from(new Set(parts?.fields ?? [])).sort()
  return JSON.stringify([parts?.configId ?? null, parts?.dataSourceId ?? null, fields])
}

/** Remembers counts per layer and clause, and shares requests that are in flight. */
export interface CountCache {
  /** A CountFn that answers from memory when it can. onHit is called each time it does. */
  wrap: (layerKey: string, count: CountFn, onHit?: (where: string) => void) => CountFn
  /** Forget one layer's counts, or everything when no key is given. */
  clear: (layerKey?: string) => void
}

export function createCountCache (): CountCache {
  interface Layer { counts: Map<string, number>, inFlight: Map<string, Promise<number>> }
  const layers = new Map<string, Layer>()

  const layerOf = (layerKey: string): Layer => {
    let layer = layers.get(layerKey)
    if (!layer) {
      layer = { counts: new Map(), inFlight: new Map() }
      layers.set(layerKey, layer)
    }
    return layer
  }

  return {
    wrap: (layerKey, count, onHit) => (where) => {
      const layer = layerOf(layerKey)
      if (layer.counts.has(where)) {
        onHit?.(where)
        return Promise.resolve(layer.counts.get(where))
      }
      const pending = layer.inFlight.get(where)
      if (pending) return pending

      let request: Promise<number>
      try {
        request = Promise.resolve(count(where))
      } catch (e) {
        request = Promise.reject(e)
      }
      const shared = request.then(
        (n) => {
          // Remember only an answer for a layer that was not forgotten meanwhile.
          // A rejection is never remembered: the next call asks again.
          if (layer.inFlight.get(where) === shared) {
            layer.inFlight.delete(where)
            if (layers.get(layerKey) === layer) layer.counts.set(where, n)
          }
          return n
        },
        (err) => {
          if (layer.inFlight.get(where) === shared) layer.inFlight.delete(where)
          throw err
        }
      )
      layer.inFlight.set(where, shared)
      return shared
    },
    clear: (layerKey) => {
      if (layerKey === undefined) layers.clear()
      else layers.delete(layerKey)
    }
  }
}

/** How many queries have a filter but no saved text case mode (they run as Uppercase). */
export function countQueriesWithoutSavedMode (queryItems: readonly any[] | null | undefined): number {
  if (!queryItems || typeof (queryItems as any).length !== 'number') return 0
  let n = 0
  for (let i = 0; i < queryItems.length; i++) {
    const item = queryItems[i]
    if (!item || typeof item !== 'object') continue
    if (item.useAttributeFilter === false) continue
    if (!(item.sqlExprObj?.parts?.length > 0)) continue
    if (typeof item.textCaseMode === 'string' && SAVED_MODES[item.textCaseMode] === true) continue
    n++
  }
  return n
}

/** The query ids to switch to Mixed: those whose advice is a warning. */
export function selectQueriesToSwitch (rows: ReadonlyArray<{ configId: string, advice: Advice }>): string[] {
  return (rows ?? []).filter(r => r?.advice?.kind === 'warning').map(r => r.configId)
}

/**
 * Apply modes to a query list. A target is applied only when a query with that id exists and
 * keyOf(query) still equals the target's key. Everything else is skipped and reported.
 * Returns a new list; the input and its items are not mutated.
 */
export function applyModesToQueries<T extends { configId: string }> (
  queryItems: readonly T[],
  targets: ReadonlyArray<{ configId: string, mode: TextCaseMode, key: string }>,
  keyOf: (item: T) => string | null
): { items: T[], applied: string[], skipped: string[] } {
  const items: T[] = []
  for (let i = 0; i < (queryItems?.length ?? 0); i++) items.push(queryItems[i])
  const applied: string[] = []
  const skipped: string[] = []

  for (const target of (targets ?? [])) {
    const index = items.findIndex(item => item?.configId === target.configId)
    let currentKey: string | null = null
    if (index >= 0) {
      try {
        currentKey = keyOf(items[index])
      } catch (e) {
        currentKey = null
      }
    }
    if (index < 0 || currentKey === null || currentKey !== target.key) {
      skipped.push(target.configId)
      continue
    }
    const item: any = items[index]
    // Immutable items (settings config) keep their type; plain items are copied.
    items[index] = typeof item.set === 'function'
      ? item.set('textCaseMode', target.mode)
      : { ...item, textCaseMode: target.mode }
    applied.push(target.configId)
  }
  return { items, applied, skipped }
}
