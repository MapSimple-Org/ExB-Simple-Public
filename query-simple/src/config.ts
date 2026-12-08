import type { SpatialRelationship, Units } from '@esri/arcgis-rest-feature-service'
import type { ImmutableObject, ImmutableArray, SqlExpression, UseDataSource, IconResult, OrderByOption } from 'jimu-core'
import type { Size } from 'jimu-ui'
import type Graphic from '@arcgis/core/Graphic'
import type GraphicsLayer from '@arcgis/core/layers/GraphicsLayer'

export enum CreateToolType {
  Point = 'Point',
  Polyline = 'Polyline',
  Polygon = 'Polygon',
  Rectangle = 'Rectangle',
  Circle = 'Circle'
}

export enum SelectionType {
  NewSelection = 'NEW_SELECTION',
  AddToSelection = 'ADD_TO_CURRENT_SELECTION',
  RemoveFromSelection = 'REMOVE_FROM_CURRENT_SELECTION',
  SubsetSelection = 'SUBSET_FROM_CURRENT_SELECTION',
  SwitchSelection = 'SWITCH_CURRENT_SELECTION',
}

export interface Field {
  name: string
  alias?: string
  label?: string
}

export enum QueryArrangeType {
  Block = 'BLOCK',
  Inline = 'INLINE',
  Popper = 'POPPER',
}

export enum SpatialFilterType {
  CurrentMapExtent = 'CurrentMapExtent',
  InteractiveDrawMode = 'InteractiveDrawMode',
  None = ''
}

export enum SpatialRelation {
  Intersect = 'intersects',
  Contain = 'contains',
  Cross = 'crosses',
  EnvelopeIntersect = 'envelope-intersects',
  IndexIntersect = 'index-intersects',
  Overlap = 'overlaps',
  Touch = 'touches',
  Within = 'within',
}

export interface SpatialFilterObj {
  geometry: any
  graphic?: Graphic
  layer?: GraphicsLayer
  clearAfterApply?: boolean
  relation?: SpatialRelation
  buffer?: { distance: number, unit: UnitType }
}

export const mapJSAPISpatialRelToDsSpatialRel: { [key: string]: SpatialRelationship } = {
  [SpatialRelation.Intersect]: 'esriSpatialRelIntersects',
  [SpatialRelation.Contain]: 'esriSpatialRelContains',
  [SpatialRelation.Cross]: 'esriSpatialRelCrosses',
  [SpatialRelation.EnvelopeIntersect]: 'esriSpatialRelEnvelopeIntersects',
  [SpatialRelation.IndexIntersect]: 'esriSpatialRelIndexIntersects',
  [SpatialRelation.Overlap]: 'esriSpatialRelOverlaps',
  [SpatialRelation.Touch]: 'esriSpatialRelTouches',
  [SpatialRelation.Within]: 'esriSpatialRelWithin'
}

export enum UnitType {
  Miles = 'Miles',
  Kilometers = 'Kilometers',
  Feet = 'Feet',
  Meters = 'Meters',
  NauticalMiles = 'NauticalMiles',
}

export const mapJSAPIUnitToDsUnit: { [key: string]: Units } = {
  [UnitType.Miles]: 'esriSRUnit_StatuteMile',
  [UnitType.Kilometers]: 'esriSRUnit_Kilometer',
  [UnitType.Feet]: 'esriSRUnit_Foot',
  [UnitType.Meters]: 'esriSRUnit_Meter',
  [UnitType.NauticalMiles]: 'esriSRUnit_NauticalMile'
}

export enum ListDirection {
  Horizontal = 'Horizontal',
  Vertical = 'Vertical',
}

export enum PagingType {
  MultiPage = 'MultiPage',
  LazyLoad = 'LazyLoad',
  Simple = 'Simple', // Render all records at once, no lazy loading or pagination
}

export enum FieldsType {
  PopupSetting = 'PopupSetting',
  SelectAttributes = 'SelectAttributes',
  CustomTemplate = 'CustomTemplate', // r023.18: Markdown template with {fieldName} substitution
}

export enum SortDirection {
  Asc = 'Asc',
  Desc = 'Desc',
}

export enum ResultSelectMode {
  Single = 'Single',
  Multiple = 'Multiple',
}

export interface SortOption {
  name: string
  direction: SortDirection
}

export enum SymbolType {
  DefaultSymbol = 'DefaultSymbol',
  CustomSymbol = 'CustomSymbol',
}

/**
 * r028.170 (BUG-TEXT-CASE-001): how a query's text search is cased before it is sent.
 * 'mixed' sends ExB's clause untouched (always correct). 'upper' and 'lower' send the
 * bare field with the value cased, which is faster on large layers and correct only
 * when the stored values are in that case. See runtime/text-case.ts.
 */
export type TextCaseMode = 'upper' | 'lower' | 'mixed'

export interface QueryItemType {
  configId: string
  /** r028.170: absent on queries saved before r028.170, which run as 'upper' (the
   *  behavior they always had). Written as 'mixed' when a query is created, when its
   *  filter fields or data source change, and on rebind. NEVER add this to
   *  DEFAULT_QUERY_ITEM: the defaults are spread over every query, and a default
   *  would silently change every existing query. */
  textCaseMode?: TextCaseMode
  icon?: IconResult
  name?: string
  displayLabel?: boolean
  useDataSource?: UseDataSource
  outputDataSourceId?: string
  useAttributeFilter?: boolean
  useSpatialFilter?: boolean
  attributeFilterLabel?: string
  spatialFilterLabel?: string
  attributeFilterDesc?: string
  spatialFilterDesc?: string
  resultsLabel?: string
  sqlExprObj?: SqlExpression
  spatialMapWidgetIds?: string[]
  spatialFilterTypes?: SpatialFilterType[]
  spatialInteractiveCreateToolTypes?: CreateToolType[]
  spatialInteractiveEnableBuffer?: boolean
  spatialInteractiveBufferDistance?: number
  spatialInteractiveBufferUnit?: UnitType
  spatialRelations?: SpatialRelation[]
  spatialRelationUseDataSources?: UseDataSource[]
  spatialRelationEnableBuffer?: boolean
  spatialRelationBufferDistance?: number
  spatialRelationBufferUnit?: UnitType
  spatialIncludeRuntimeData?: boolean
  resultListDirection?: ListDirection
  resultFieldsType?: FieldsType
  resultTitleFields?: string[]
  resultTitleExpression?: string
  resultContentExpression?: string // r023.18: Markdown template for CustomTemplate mode
  resultDisplayFields?: string[]
  /** r028.117 (field-table Phase 2.1): per-field display label overrides for
   *  SelectAttributes mode, keyed by field name. An admin-set alias here wins over
   *  the layer schema alias in the result card + popup field table. Sibling map to
   *  resultDisplayFields (which stays string[]); a field absent from this map falls
   *  back to the schema alias, then the field name. Empty/whitespace = no override. */
  resultFieldAliases?: { [fieldName: string]: string }
  resultExpandByDefault?: boolean
  resultSelectMode?: ResultSelectMode
  sortOptions?: OrderByOption[]
  // Grouping fields
  groupId?: string
  groupDisplayName?: string
  searchAlias?: string
  shortId?: string
  zoomToSelected?: boolean
  // Display order (lower numbers appear first, optional)
  order?: number
  /** When true, spatial query results from this layer use this query's rendering/field settings */
  isSpatialResultDefault?: boolean
  /** r025.060: When true, this layer only participates in Spatial tab queries — hidden from Query tab dropdown */
  spatialOnly?: boolean
  // Suggest / Typeahead configuration (r025.053)
  /** When true, enables typeahead suggestions for free-form text inputs */
  enableSuggest?: boolean
  /** Minimum characters before firing suggest query (default: 2) */
  suggestMinChars?: number
  /** Maximum number of suggestions to display (default: 10) */
  suggestLimit?: number
  /** Server-side fetch limit for suggest cache (default: 50) */
  suggestFetchLimit?: number
}

export interface SizeMap {
  minSize?: Size
  defaultSize?: Size
}

export interface SettingConfig {
  queryItems?: ImmutableArray<QueryItemType>
  /** r027.013: When false, hides the widget header label (e.g., "Enhanced Search"). Default true. */
  showHeader?: boolean
  arrangeType: QueryArrangeType
  arrangeWrap?: boolean
  resultListDirection?: ListDirection
  resultPagingStyle?: PagingType
  lazyLoadInitialPageSize?: number
  highlightMapWidgetId?: string // Map widget ID to use for graphics layer highlighting
  // Graphics Layer Symbology Configuration
  highlightFillColor?: string         // Hex color (e.g., '#DF00FF' - magenta)
  highlightFillOpacity?: number       // 0-1 (default: 0.25)
  highlightOutlineColor?: string      // Hex color (e.g., '#DF00FF' - magenta)
  highlightOutlineOpacity?: number    // 0-1 (default: 1.0)
  highlightOutlineWidth?: number      // pixels (default: 2)
  highlightPointSize?: number         // pixels (default: 12)
  highlightPointOutlineWidth?: number // pixels (default: 2) - separate from polygon outline
  highlightPointStyle?: 'circle' | 'square' | 'cross' | 'x' | 'diamond'  // default: 'circle'
  // Hover Preview Pin Configuration
  hoverPinColor?: string              // Hex color (e.g., '#EA4335' - red) - default: '#EA4335'
  hoverPinEnabled?: boolean           // r028.125 Show the hover preview pin (Phase 3, default true)
  // r028.124/125: Hover feature highlight color (Phase 2) + on/off (Phase 3)
  hoverHighlightColor?: string        // Hex color (default '#EA4335', matches the pin)
  hoverHighlightFeature?: boolean     // r028.125 Show the hover feature highlight (Phase 3, default true)
  // Spatial Tab Draw & Buffer Color Configuration
  drawColor?: string                  // Hex color for draw symbols (default: '#32FF00' - lime green)
  bufferColor?: string                // Hex color for buffer preview (default: '#FFA500' - orange)
  // Result Click Behavior
  /** r023.31: Default false. When true, clicking a result zooms to it. When false, use "Zoom to" from result menu. */
  zoomOnResultClick?: boolean
  /** r026.009: Default false. When true, clicking a result pans (centers) without changing zoom. Mutually exclusive with zoomOnResultClick. */
  panOnResultClick?: boolean
  /** r025.059: Distance in feet to buffer point features when zooming. Default: 300. */
  pointZoomBufferFeet?: number
  /** r025.068: Expansion factor for zoom extent. 1.0 = tight fit, 2.0 = double size. Default: 1.2. */
  zoomExpansionFactor?: number
  // r024.0: LayerList Integration - Persistent Result Layers
  /** Default false. When true, results render as GroupLayer in LayerList; layer persists when widget closes. */
  addResultsAsMapLayer?: boolean
  /** Custom title for the results layer in LayerList. Default: 'QuerySimple Results'. */
  resultsLayerTitle?: string
  // r028.005: Path 3 FeatureLayer results
  /** r028.048: Default true. When true, clicking a Path 3 feature on the map scrolls the matching result card into view and flashes it briefly. */
  flashOnMapIdentify?: boolean
  // Mobile Popup Behavior (≤ 600px viewport)
  /** Open popup collapsed (title only) on mobile viewports ≤ 600px (default false) */
  mobilePopupCollapsed?: boolean
  /** Dock position on mobile: '' (auto/JSAPI default), 'top-center', 'bottom-center' */
  mobilePopupDockPosition?: '' | 'top-center' | 'bottom-center'
  /** Hide the dock toggle button on mobile so users can't undock (default false) */
  mobilePopupHideDockButton?: boolean
  /** Hide the popup action bar (zoom-to, etc.) on mobile viewports ≤ 600px (default false) */
  mobilePopupHideActionBar?: boolean
  /** r027.014: IDs of allowed spatial relationships in the Spatial tab combobox.
   *  Values are SpatialTabContent relationship ids: 'contains', 'intersects', 'envelope-intersects', 'overlaps', 'within', 'touches', 'crosses'.
   *  When undefined or empty, all relationships are shown (default). */
  spatialTabRelationships?: string[]
  // r028.134: Tab help configurable text (TAB_HELP_SPEC Phase 2, TODO #36)
  // r028.135: Phase 3 master switch + popup background
  /** Default true. When false, the tab-help "?" button and the per-tab SR descriptions are removed entirely. */
  tabHelpEnabled?: boolean
  /** Hex background for the tab-help popover. Unset = theme surface. Text color is auto-computed for contrast. */
  tabHelpBackgroundColor?: string
  /** Markdown help text for the Query tab "?" popover. Blank/unset = shipped default. {{field}} tokens are NOT substituted. */
  tabHelpQueryText?: string
  /** Markdown help text for the Spatial tab "?" popover. Blank/unset = shipped default. */
  tabHelpSpatialText?: string
  /** Markdown help text for the Results tab "?" popover. Blank/unset = shipped default. */
  tabHelpResultsText?: string
  // r028.136: Phase 4 — Spatial Operations/Draw mode help (replaces the r025.061 description line)
  /** Markdown help text for the Spatial Operations mode "?" popover. Blank/unset = shipped default. */
  tabHelpOperationsText?: string
  /** Markdown help text for the Spatial Draw mode "?" popover. Blank/unset = shipped default. */
  tabHelpDrawText?: string
  sizeMap?: {
    arrangementIconPopper?: SizeMap
  }
}

export type IMConfig = ImmutableObject<SettingConfig>


