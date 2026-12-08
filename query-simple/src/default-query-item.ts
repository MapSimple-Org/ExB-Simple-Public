import {
  type QueryItemType,
  CreateToolType,
  UnitType,
  SpatialRelation,
  ListDirection,
  FieldsType
} from './config'

export const DEFAULT_QUERY_ITEM: Partial<QueryItemType> = {
  icon: null,
  displayLabel: true,
  sqlExprObj: null,
  useAttributeFilter: true,
  useSpatialFilter: true,
  spatialMapWidgetIds: [],
  spatialFilterTypes: [],
  spatialInteractiveCreateToolTypes: [
    CreateToolType.Point,
    CreateToolType.Polyline,
    CreateToolType.Polygon,
    CreateToolType.Rectangle,
    CreateToolType.Circle
  ],
  spatialInteractiveEnableBuffer: false,
  spatialInteractiveBufferDistance: 0,
  spatialInteractiveBufferUnit: UnitType.Meters,
  spatialRelations: [SpatialRelation.Intersect],
  spatialRelationUseDataSources: [],
  spatialRelationEnableBuffer: false,
  spatialRelationBufferDistance: 0,
  spatialRelationBufferUnit: UnitType.Meters,
  resultListDirection: ListDirection.Vertical,
  resultFieldsType: FieldsType.PopupSetting,
  resultContentExpression: '',
  sortOptions: [],
  spatialOnly: false,
  zoomToSelected: true,
  // Suggest / Typeahead defaults (r025.053)
  enableSuggest: false,
  suggestMinChars: 2,
  suggestLimit: 10,
  suggestFetchLimit: 50
}


