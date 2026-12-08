/**
 * text-case-check.ts - runs the text case check for one query, from settings.
 *
 * r028.171 (docs/specs/TEXT_CASE_DETECTION_BRIEF.md). The one place settings
 * turns a query item and its data source into a check: the advice under the
 * "Text case of the data" dropdown and "Check all queries" both call this, so
 * they share one count cache and one set of log events.
 *
 * The decisions are in runtime/text-case-detect.ts (pure, tested). This file is
 * the wiring: find the layer, read its schema and case flag, count, log.
 * It writes no config.
 */
import { DataSourceManager, Immutable } from 'jimu-core'
import { createQuerySimpleDebugLogger } from 'widgets/shared-code/mapsimple-common'
import {
  createCountCache,
  detectTextCase,
  fieldsToCheck,
  makeCheckKey,
  type DetectResult
} from '../runtime/text-case-detect'
import { createLayerCountFn } from './text-case-count'

const debugLogger = createQuerySimpleDebugLogger()

export type TextCaseCheckTrigger = 'open' | 'detect-button' | 'check-all'

/** Counts remembered for the settings session, per layer and clause. Detect forgets a layer. */
const sessionCountCache = createCountCache()

/** The parts of a query item the check reads. Works for plain and Immutable items. */
interface CheckableItem {
  configId: string
  useDataSource?: { dataSourceId?: string, mainDataSourceId?: string }
  sqlExprObj?: any
}

/** The data source a query uses if it already exists. Never throws (removed layers can). */
export function findDataSource (item: CheckableItem): any {
  const dsId = item?.useDataSource?.dataSourceId
  if (!dsId) return null
  try {
    return DataSourceManager.getInstance().getDataSource(dsId) ?? null
  } catch (e) {
    return null
  }
}

/** The data source a query uses, created if it does not exist yet. Resolves null when it cannot be reached. */
export async function findOrCreateDataSource (item: CheckableItem): Promise<any> {
  const existing = findDataSource(item)
  if (existing) return existing
  if (!item?.useDataSource?.dataSourceId) return null
  try {
    const ds = await DataSourceManager.getInstance().createDataSourceByUseDataSource(Immutable(item.useDataSource) as any)
    return ds ?? null
  } catch (e) {
    return null
  }
}

/** The layer itself, not a view of it: the count must see every value. */
function layerOf (dataSource: any): any {
  try {
    return dataSource?.getMainDataSource?.() ?? dataSource
  } catch (e) {
    return dataSource
  }
}

function layerKeyOf (dataSource: any): string {
  const layer = layerOf(dataSource)
  return String(layer?.id ?? dataSource?.id ?? '')
}

/** The service field names the check would look at for this query, or null with no usable data source. */
export function readFieldsToCheck (item: CheckableItem, dataSource: any): string[] | null {
  if (!dataSource) return null
  try {
    const schemaFields = dataSource.getSchema?.()?.fields
    return fieldsToCheck(item?.sqlExprObj, schemaFields)
  } catch (e) {
    return null
  }
}

/**
 * What a check of this query would be run against, right now. null when the data
 * source is not available. A result is only used while this still equals the key
 * it was checked with (ruling F7).
 */
export function currentCheckKey (item: CheckableItem, dataSource?: any): string | null {
  const ds = dataSource ?? findDataSource(item)
  const fields = readFieldsToCheck(item, ds)
  if (fields === null) return null
  return makeCheckKey({ configId: item.configId, dataSourceId: item.useDataSource?.dataSourceId, fields })
}

/** Forget the counts remembered for this query's layer, so the next check asks the service again. */
export function forgetLayerCounts (dataSource: any): void {
  if (!dataSource) return
  sessionCountCache.clear(layerKeyOf(dataSource))
}

export interface TextCaseCheckOutcome {
  result: DetectResult
  /** The key the check was run against. null when there was no data source. */
  key: string | null
}

/** Run the check for one query and log it. Never rejects. */
export async function runTextCaseCheck (
  item: CheckableItem,
  dataSource: any,
  trigger: TextCaseCheckTrigger
): Promise<TextCaseCheckOutcome> {
  const configId = item?.configId
  const fields = readFieldsToCheck(item, dataSource)

  debugLogger.log('TASK', { event: 'text-case-detect-start', configId, fields: fields ?? [], trigger })

  let result: DetectResult
  let cacheHits = 0
  if (!dataSource || fields === null) {
    result = { status: 'failed', fits: [], fields: [], reason: 'no-data-source', ms: 0 }
  } else {
    const layer = layerOf(dataSource)
    const count = sessionCountCache.wrap(layerKeyOf(dataSource), createLayerCountFn(layer), () => { cacheHits++ })
    // undefined means the layer does not say; the check runs anyway (ruling F6).
    const flag = layer?.isSqlCaseSensitive
    const caseSensitive = typeof flag === 'boolean' ? flag : undefined
    result = await detectTextCase(fields, count, { caseSensitive })
  }

  const logged: any = {
    event: 'text-case-detect-result',
    configId,
    status: result.status,
    fits: result.fits,
    fields: result.fields,
    ms: result.ms,
    cacheHits
  }
  if (result.reason) logged.reason = result.reason
  debugLogger.log('TASK', logged)

  const key = fields === null
    ? null
    : makeCheckKey({ configId, dataSourceId: item.useDataSource?.dataSourceId, fields })
  return { result, key }
}

/** Settings-side log: a result came back for something the query no longer is. */
export function logTextCaseDetectDiscarded (configId: string): void {
  debugLogger.log('TASK', { event: 'text-case-detect-discarded', configId, reason: 'stale' })
}

export function logTextCaseCheckAllStart (widgetId: string, total: number): void {
  debugLogger.log('TASK', { event: 'text-case-check-all-start', widgetId, total })
}

export function logTextCaseCheckAllDone (
  widgetId: string,
  summary: { checked: number, warnings: number, suggestions: number, couldNotCheck: number, cancelled: boolean }
): void {
  debugLogger.log('TASK', { event: 'text-case-check-all-done', widgetId, ...summary })
}
