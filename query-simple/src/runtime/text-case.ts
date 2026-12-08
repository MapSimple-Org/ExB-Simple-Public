/**
 * text-case.ts - how a query's text search is cased before it is sent.
 *
 * r028.170 (BUG-TEXT-CASE-001, brief docs/specs/TEXT_CASE_BRIEF.md).
 *
 * Experience Builder builds a case-insensitive text clause by wrapping the field
 * and lowercasing the value: LOWER(F) = 'value'. That is always correct, but the
 * function on the field stops the database from using the field's index.
 *
 * A query's textCaseMode says what to send instead:
 *   'mixed'  ExB's clause, untouched. Always correct.
 *   'upper'  the bare field with the value uppercased. Correct only when the
 *            stored values are uppercase. This is what every query got before
 *            r028.170, and what a query with no saved mode still gets.
 *   'lower'  the bare field with the value lowercased. Correct only when the
 *            stored values are lowercase.
 *
 * Pure module: no framework imports, no logging. The callers log.
 */
import type { TextCaseMode } from '../config'

export const TEXT_CASE_MODES: readonly TextCaseMode[] = ['upper', 'lower', 'mixed']

export type TextCaseModeSource = 'saved' | 'default' | 'invalid'

/**
 * The mode a query runs with, and where it came from.
 *   undefined or null          -> upper, 'default'  (a query saved before r028.170)
 *   'upper' | 'lower' | 'mixed' -> that mode, 'saved'
 *   anything else              -> upper, 'invalid'  (the caller reports it at BUG level)
 */
export function resolveTextCaseMode (saved: unknown): { mode: TextCaseMode, source: TextCaseModeSource } {
  if (saved === undefined || saved === null) {
    return { mode: 'upper', source: 'default' }
  }
  if (saved === 'upper' || saved === 'lower' || saved === 'mixed') {
    return { mode: saved, source: 'saved' }
  }
  return { mode: 'upper', source: 'invalid' }
}

/** Index of the quote that closes the literal opening at `start`, or -1 when it never closes. */
function findLiteralEnd (text: string, start: number): number {
  let i = start + 1
  while (i < text.length) {
    if (text[i] === "'") {
      if (text[i + 1] === "'") {
        i += 2 // an escaped quote inside the literal
        continue
      }
      return i
    }
    i++
  }
  return -1
}

function isIdentifierChar (ch: string | undefined): boolean {
  return ch !== undefined && /[A-Za-z0-9_$]/.test(ch)
}

function isWhitespace (ch: string | undefined): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r'
}

interface ClauseMatch {
  field: string
  operator: string
  literal: string
  end: number // index just past the literal
}

/**
 * Reads LOWER(<field>) <=|LIKE> '<literal>' starting at `start`, where `start`
 * is the L of LOWER and is known to be outside any quoted text. Returns null for
 * anything else, which leaves the text exactly as ExB wrote it.
 */
function readLowerClause (text: string, start: number): ClauseMatch | null {
  if (text.substr(start, 6).toUpperCase() !== 'LOWER(') return null
  if (isIdentifierChar(text[start - 1])) return null // part of a longer name

  // The field: everything up to the closing parenthesis. A nested parenthesis or
  // a quote means this is not the simple form ExB emits, so leave it alone.
  let i = start + 6
  while (i < text.length && text[i] !== ')') {
    if (text[i] === '(' || text[i] === "'") return null
    i++
  }
  if (i >= text.length) return null
  const field = text.slice(start + 6, i)
  if (field.trim().length === 0) return null
  i++ // past ')'

  while (isWhitespace(text[i])) i++

  // The operator: = or LIKE. NOT LIKE, <>, IN and NOT IN are not rewritten.
  let operator: string
  if (text[i] === '=') {
    operator = '='
    i++
  } else if (text.substr(i, 4).toUpperCase() === 'LIKE' && !isIdentifierChar(text[i + 4])) {
    operator = text.substr(i, 4)
    i += 4
  } else {
    return null
  }

  while (isWhitespace(text[i])) i++

  // The value: a plain quoted literal. An N'...' literal is left alone.
  if (text[i] !== "'") return null
  const literalEnd = findLiteralEnd(text, i)
  if (literalEnd === -1) return null

  return { field, operator, literal: text.slice(i, literalEnd + 1), end: literalEnd + 1 }
}

/**
 * The where clause to send for a mode.
 *
 * Walks the clause once. Quoted text is copied through untouched, so a value a
 * user typed can never be read as a clause. Outside quoted text, each
 * LOWER(F) = 'v' or LOWER(F) LIKE 'v' becomes the bare field with the whole
 * literal cased, escaped apostrophes included. Everything else is copied
 * character for character.
 *
 * Returns the input unchanged for 'mixed', for anything that is not a non-empty
 * string, and for a clause with an unterminated quote. Never throws.
 */
export function applyTextCaseMode (where: string, mode: TextCaseMode): string {
  if (typeof where !== 'string' || where.length === 0) return where
  if (mode !== 'upper' && mode !== 'lower') return where

  let out = ''
  let i = 0
  while (i < where.length) {
    const ch = where[i]

    if (ch === "'") {
      const end = findLiteralEnd(where, i)
      if (end === -1) return where // unterminated quote: do not guess
      out += where.slice(i, end + 1)
      i = end + 1
      continue
    }

    if (ch === 'L' || ch === 'l') {
      const clause = readLowerClause(where, i)
      if (clause) {
        const literal = mode === 'upper' ? clause.literal.toUpperCase() : clause.literal.toLowerCase()
        out += `${clause.field} ${clause.operator} ${literal}`
        i = clause.end
        continue
      }
    }

    out += ch
    i++
  }
  return out
}

function toFieldSet (fields: unknown): Set<string> {
  const set = new Set<string>()
  if (Array.isArray(fields)) {
    for (const f of fields) {
      if (typeof f === 'string') set.add(f)
    }
  } else if (fields != null && typeof (fields as any).forEach === 'function' && typeof fields !== 'string') {
    // An Immutable array still passes Array.isArray; this covers other list-likes.
    try {
      (fields as any).forEach((f: unknown) => { if (typeof f === 'string') set.add(f) })
    } catch (e) {
      // not a usable list: treat as empty
    }
  }
  return set
}

/**
 * Whether two lists of field names are different sets. Order and duplicates are
 * ignored, names are compared exactly, and null, undefined and [] are the same.
 */
export function haveQueryFieldsChanged (
  before: readonly string[] | null | undefined,
  after: readonly string[] | null | undefined
): boolean {
  const a = toFieldSet(before)
  const b = toFieldSet(after)
  if (a.size !== b.size) return true
  for (const f of a) {
    if (!b.has(f)) return true
  }
  return false
}
