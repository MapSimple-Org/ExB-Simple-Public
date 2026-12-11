/**
 * block-reason-utils - pure resolvers for WHY a Search action is blocked (r028.143, DCE batch
 * items 1+5, docs/specs/DCE_FEEDBACK_AUG2026_BRIEF.md).
 *
 * The buttons moved from native disabled to aria-disabled so they stay focusable and can explain
 * themselves (DCE a11y review; Christie's spatial report). These functions pick the message; they
 * do NOT decide executability - the callers' existing blocked expressions do that, and the
 * hash/dataAction automation paths never come through here (brief P1.9: guard lives in the
 * user-activation wrapper only).
 *
 * Kept pure (no React, no config reads) for cold-room testability.
 */

/** Query-form block reasons, most fundamental first. */
export type QueryFormBlockReason = 'datasource-loading' | 'input-invalid' | null

export function getQueryFormBlockReason (datasourceReady: boolean, isInputValid: boolean): QueryFormBlockReason {
  if (!datasourceReady) return 'datasource-loading'
  if (!isInputValid) return 'input-invalid'
  return null
}

/** i18n key per query-form reason. */
export const QUERY_FORM_REASON_I18N: Record<Exclude<QueryFormBlockReason, null>, string> = {
  'datasource-loading': 'searchBlockedLoading',
  'input-invalid': 'searchBlockedNoValue'
}

/**
 * r028.175 (docs/specs/QUERY_REQUIRED_MARKER_BRIEF.md): how many typed boxes a blocked Query
 * tab form shows. Picks the sentence of the line above the boxes: one box says "Enter a value
 * to search", several say "Enter at least one value to search". The old "Required" tag on the
 * first box read as "the first box is mandatory", which was never the rule.
 */
export type QueryRequiredHint = 'none' | 'single' | 'multiple'

/**
 * A typed box: a top-level SINGLE clause that is not a list and is shown to the user.
 * The list test is the block rule's own (isInputValid in query-task-form.tsx): a sourceType
 * other than USER_INPUT, or a dataSource.source on the part. A missing displayType counts as
 * ask-for-value, as suggest-utils.ts treats it.
 */
function isTypedBox (part: any): boolean {
  if (!part || typeof part !== 'object') return false
  if (part.type !== 'SINGLE') return false
  const sourceType = part.valueOptions?.sourceType
  const isList = (!!sourceType && sourceType !== 'USER_INPUT') || !!part.dataSource?.source
  if (isList) return false
  const displayType = part.displayType
  return !displayType || displayType === 'USE_ASK_FOR_VALUE'
}

/**
 * 'none' when the form is valid. Otherwise 'multiple' when the filter has two or more typed
 * boxes, else 'single' (also the fallback when no typed box is counted). Never throws.
 */
export function getQueryRequiredHint (sqlExprObj: unknown, isInputValid: boolean): QueryRequiredHint {
  if (isInputValid) return 'none'
  try {
    const parts: any = (sqlExprObj as any)?.parts
    if (!parts || typeof parts.length !== 'number') return 'single'
    let typed = 0
    for (let i = 0; i < parts.length; i++) {
      if (isTypedBox(parts[i])) typed++
    }
    return typed >= 2 ? 'multiple' : 'single'
  } catch (e) {
    return 'single'
  }
}

/**
 * The i18n key of the line shown above the Query tab's boxes, or null for no line.
 * Data source loading takes precedence, and only shows after the user pressed Search or
 * Enter while it was not ready (loadingRefused), until it is ready.
 */
export function getQueryFormLineKey (
  datasourceReady: boolean,
  hint: QueryRequiredHint,
  loadingRefused: boolean
): 'searchBlockedNoValue' | 'qsEnterAtLeastOneValue' | 'searchBlockedLoading' | null {
  if (!datasourceReady) return loadingRefused ? 'searchBlockedLoading' : null
  if (hint === 'multiple') return 'qsEnterAtLeastOneValue'
  if (hint === 'single') return 'searchBlockedNoValue'
  return null
}

export interface SpatialBlockArgs {
  spatialMode: 'operations' | 'draw'
  hasResults: boolean
  hasDrawnGeometry: boolean
  /** The assembled input geometry exists. Assembly is async, so this can lag the flags above. */
  hasInputGeometry: boolean
  relationshipSelected: boolean
  layerCount: number
}

/**
 * Spatial block reasons in form order: geometry (mode input) -> relationship -> layers.
 * One user-actionable reason at a time (brief P5.2). The transient assembly-in-flight state
 * (mode input present, assembled geometry not yet) reports the mode's geometry reason - it
 * self-resolves and has no distinct user action (CRR U1).
 */
export type SpatialBlockReason = 'no-drawing' | 'no-results' | 'no-relationship' | 'no-layers' | null

export function getSpatialBlockReason (args: SpatialBlockArgs): SpatialBlockReason {
  const { spatialMode, hasResults, hasDrawnGeometry, hasInputGeometry, relationshipSelected, layerCount } = args
  if (spatialMode === 'draw' && !hasDrawnGeometry) return 'no-drawing'
  if (spatialMode === 'operations' && !hasResults) return 'no-results'
  if (!relationshipSelected) return 'no-relationship'
  if (layerCount <= 0) return 'no-layers'
  if (!hasInputGeometry) return spatialMode === 'draw' ? 'no-drawing' : 'no-results'
  return null
}

/** i18n key per spatial reason. */
export const SPATIAL_REASON_I18N: Record<Exclude<SpatialBlockReason, null>, string> = {
  'no-drawing': 'spatialBlockedNoDrawing',
  'no-results': 'spatialBlockedNoResults',
  'no-relationship': 'spatialBlockedNoRelationship',
  'no-layers': 'spatialBlockedNoLayers'
}
