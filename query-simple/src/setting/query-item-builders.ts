/**
 * query-item-builders.ts - builds the query item that settings writes to config.
 *
 * r028.170 (BUG-TEXT-CASE-001, brief docs/specs/TEXT_CASE_BRIEF.md).
 *
 * These were inline in query-item-main-mode.tsx, query-item-list.tsx and
 * attribute-filter.tsx. They live here so the rule for textCaseMode sits in one
 * place and can be tested without rendering the settings panel:
 *
 *   new query                          -> 'mixed'
 *   different data source picked       -> 'mixed'
 *   another view of the same layer     -> mode kept as it was
 *   filter fields changed              -> 'mixed'
 *   filter edited, same fields         -> mode kept as it was (including none)
 *   duplicate                          -> the source's mode (including none)
 *
 * Rebind sets 'mixed' in rebind-utils.ts. Copy-to-widget carries the source's
 * mode in query-copy-utils.ts.
 *
 * Every builder returns a new item and never mutates its input. None of them
 * writes a mode unless the author did something: opening a query calls none of
 * the mode-setting paths.
 */
import { Immutable, type ImmutableObject, type UseDataSource, type IMSqlExpression } from 'jimu-core'
import { createQuerySimpleDebugLogger } from 'widgets/shared-code/mapsimple-common'
import type { QueryItemType, TextCaseMode } from '../config'
import { haveQueryFieldsChanged } from '../runtime/text-case'

const debugLogger = createQuerySimpleDebugLogger()

// r028.171: 'advice' is the switch button under the dropdown, 'check-all' a switch in Check all queries.
export type TextCaseModeSetReason = 'new-query' | 'author' | 'fields-changed' | 'data-source-changed' | 'rebind' | 'advice' | 'check-all'

/**
 * Settings-side log: a mode was written to a query.
 * Find these in the console by typing text-case into the Filter box (needs ?debug=TASK).
 */
export function logTextCaseModeSet (configId: string, mode: TextCaseMode, reason: TextCaseModeSetReason): void {
  debugLogger.log('TASK', {
    event: 'text-case-mode-set',
    configId,
    mode,
    reason
  })
}

/** A brand-new query. Written as 'mixed', which is correct on any data. */
export function createNewQueryItem (
  widgetId: string,
  useDataSource: UseDataSource,
  outputJsonOriginDs: { getLabel: () => string }
): ImmutableObject<QueryItemType> {
  const nextConfigId = `${Math.random()}`.slice(2)
  const queryItemLabel = outputJsonOriginDs?.getLabel()
  return Immutable({
    configId: nextConfigId,
    name: queryItemLabel,
    useDataSource: useDataSource as any,
    outputDataSourceId: `${widgetId}_output_${nextConfigId}`,
    textCaseMode: 'mixed' as TextCaseMode,

    spatialRelationUseDataSources: [] as any
  }) as unknown as ImmutableObject<QueryItemType>
}

/**
 * An existing query pointed at a DIFFERENT data source in the picker. Only the
 * ids survive, as before. The new layer's text may be stored in any case, so the
 * mode is 'mixed'.
 */
export function rebuildQueryItemForNewDataSource (
  queryItem: ImmutableObject<QueryItemType>,
  useDataSource: UseDataSource,
  name: string
): ImmutableObject<QueryItemType> {
  return Immutable({
    configId: queryItem.configId,
    name,
    useDataSource: useDataSource as any,
    outputDataSourceId: queryItem.outputDataSourceId,
    textCaseMode: 'mixed' as TextCaseMode,
    spatialRelationUseDataSources: [] as any
  }) as unknown as ImmutableObject<QueryItemType>
}

/**
 * An existing query switched to another view of the SAME layer (same main data
 * source). Same stored values, so the mode is left exactly as it was.
 * The name follows the label only when a data view is involved, as before.
 */
export function retargetQueryItemToSameMainDataSource (
  queryItem: ImmutableObject<QueryItemType>,
  useDataSource: UseDataSource,
  label: string
): ImmutableObject<QueryItemType> {
  let newItem = queryItem.setIn(['useDataSource', 'dataSourceId'], useDataSource.dataSourceId)
  if (useDataSource.dataViewId) {
    newItem = newItem.setIn(['useDataSource', 'dataViewId'], useDataSource.dataViewId).set('name', label)
  } else if (queryItem.useDataSource?.dataViewId) {
    newItem = newItem.set('useDataSource', (newItem.useDataSource as any).without('dataViewId')).set('name', label)
  }
  return newItem
}

/** A duplicate in the same widget. Same layer and fields as its source, so it carries the source's mode, including none. */
export function buildDuplicateQueryItem (
  source: ImmutableObject<QueryItemType>,
  widgetId: string,
  newConfigId: string
): ImmutableObject<QueryItemType> {
  return Immutable({
    ...(source as any),
    configId: newConfigId,
    outputDataSourceId: `${widgetId}_output_${newConfigId}`,
    name: `${source.name} (Copy)`,
    searchAlias: source.searchAlias ? `${source.searchAlias}_copy` : undefined,
    shortId: source.shortId ? `${source.shortId}_copy` : undefined
  }) as unknown as ImmutableObject<QueryItemType>
}

/**
 * The item to write when the attribute filter's expression changes.
 *
 * prevFields and nextFields are the field names in the old and new expressions.
 * When they differ as sets the author has changed what the query searches, and
 * the mode becomes 'mixed' whether or not one was saved. When they do not differ
 * the mode is left exactly as it was, including absent. That second case matters:
 * the settings panel also calls this when ExB regenerates the display SQL on open
 * (a time zone change, for example), and opening a query must not write a mode.
 */
export function buildItemForSqlExpressionChange (
  queryItem: ImmutableObject<QueryItemType>,
  nextSqlExprObj: IMSqlExpression | null | undefined,
  prevFields: readonly string[] | null | undefined,
  nextFields: readonly string[] | null | undefined
): ImmutableObject<QueryItemType> {
  const { dataSourceId, mainDataSourceId, dataViewId, rootDataSourceId } = (queryItem.useDataSource ?? {}) as any
  const sqlExprObj = (nextSqlExprObj as any)?.parts?.length > 0 ? nextSqlExprObj : null

  let newItem = queryItem.set('sqlExprObj', sqlExprObj as any)
  newItem = newItem.set('useDataSource', {
    dataSourceId,
    mainDataSourceId,
    dataViewId,
    rootDataSourceId,
    fields: nextFields ?? []
  } as any)

  if (haveQueryFieldsChanged(prevFields, nextFields)) {
    newItem = newItem.set('textCaseMode', 'mixed')
  }
  return newItem
}
