# CFG-05: Spatial filter: section, map stage, data stage, and spatial tab settings

Configuration flow for the per-query spatial filter section (Stage 0), its two wizard stages
(map stage, data stage), the two buffer control groups, and the three widget-level Spatial tab
settings (draw color, buffer color, relationship allow-list). Written against pinned head
`c9ab15d`; every line anchor below is from reading the working tree, which equals that commit
for `widgets/`.

Path prefixes match the plan: `S/` = `widgets/query-simple/src/setting/`, `RT/` =
`widgets/query-simple/src/runtime/`, `T/` = `widgets/query-simple/src/tools/`, `C` =
`widgets/query-simple/src/config.ts`, `D` = `widgets/query-simple/src/default-query-item.ts`,
`WCM` = `widgets/shared-code/mapsimple-common/widget-config-manager.ts`.

## Purpose

Record, for each builder operation in this section, the control the builder touches, the handler
it calls, what the handler does to the value before writing, which config key receives it, how the
runtime reads that key, and the line where the value has its effect. The per-item keys end in the
Query tab's spatial filter form and in `generateQueryParams`; the widget-level keys end in JSAPI
symbols and a combobox item list on the Spatial tab.

The runtime behavior of the Query tab spatial filter itself (`RT/query-task-spatial-form.tsx`,
`RT/geometry-from-draw.tsx`, `RT/geometry-from-ds.tsx`, `RT/geometry-from-map.tsx`) is a separate
runtime flow, FLOW-19, in progress by another author. This doc follows the config values into
those files only as far as the line where each value is consumed.

## Entry points

| Op | Control | file:line |
|---|---|---|
| B67 | Switch in the section title (`TitleComponent`), toggles `useSpatialFilter` | `S/spatial-filter.tsx:44`, Switch at `S/titleComponent.tsx:20` |
| B68 | TextInput "Label", `onAcceptValue` | `S/spatial-filter.tsx:57-64` (write `:63`) |
| B69 | Button, arrow to "features from data source" stage | `S/spatial-filter.tsx:71` |
| B70 | Button, arrow to "features from map" stage | `S/spatial-filter.tsx:79` |
| B71 | TextArea "Description", `onAcceptValue` | `S/spatial-filter.tsx:85-92` (write `:91`) |
| B72 | `MapWidgetSelector` | `S/query-item-map-mode.tsx:103-106` |
| B73 | Checkbox x2, "current map extent" and "interactive draw" | `S/query-item-map-mode.tsx:113-117`, `:123-127` |
| B74 | Switch x5, one per sketch tool | `S/query-item-map-mode.tsx:144-152` |
| B75 | `BufferSetting` (Switch, NumericInput, Select) mounted in the map stage | `S/query-item-map-mode.tsx:157-164`; controls `S/buffer.tsx:24-27`, `:32-41`, `:44-58` |
| B76 | `DataSourceSelector` (multiple) | `S/query-item-data-mode.tsx:134-146` |
| B77 | Checkbox "include runtime data" | `S/query-item-data-mode.tsx:150-154` |
| B78 | `MultiSelect` of spatial relationship rules | `S/query-item-data-mode.tsx:160-171` |
| B79 | `List` drag reorder of the chosen rules | `S/query-item-data-mode.tsx:175-196` |
| B80 | `BufferSetting` mounted in the data stage | `S/query-item-data-mode.tsx:201-208` |
| B39 | `ThemeColorPicker` "draw color" | `S/setting.tsx:712-718` |
| B40 | `ThemeColorPicker` "buffer color" | `S/setting.tsx:721-727` |
| B41 | native `<input type='checkbox'>` x7, Spatial tab relationships | `S/setting.tsx:747-766` |

Mount and visibility conditions on the way in:

- The section is rendered only when the item is not `spatialOnly` (`S/query-item-main-mode.tsx:399`) and only when the item's data source has a geometry type: `if (ds.getGeometryType() == null) return null` (`S/spatial-filter.tsx:50-52`).
- The map stage's geometry-type section renders only when `mapExists`, a Redux read of `state.appStateInBuilder.appConfig.widgets[mapWidgetId] != null` for the first configured map widget id (`S/query-item-map-mode.tsx:49-55`, gate `:109`). The tool switches and B75 render only when `spatialFilterTypes` includes `InteractiveDrawMode` (`:131`).
- The three widget-level rows render only when `this.props.config.queryItems.length > 0` (`S/setting.tsx:709`).

## Shared write plumbing

All per-item writes in this doc converge on one path. Described once here, referenced below.

1. Stage 0 controls call `updateProperty` in `S/query-item-main-mode.tsx:190-198`: `if (value == null) newItem = queryItem.without(prop)` else `queryItem.set(prop, value)` (`:192-196`), then `onQueryItemChanged(index, newItem, dsUpdateRequired)` (`:197`). `SpatialFilterSetting` receives it as `onPropertyChanged` (`:410`).
2. Map stage and data stage each have their own `updateProperty` with no null branch: `queryItem.set(prop, value)` then `onQueryItemChanged(index, newItem, dsUpdateRequired)` (`S/query-item-map-mode.tsx:56-59`, `S/query-item-data-mode.tsx:78-81`).
3. `Setting.updateQueryItem` (`S/setting.tsx:210-228`) replaces the item at `index` in `queryItems` (`:212`), enforces the `isSpatialResultDefault` exclusivity (`:214-226`, owned by CFG-06), then calls `this.updateConfigForOptions(['queryItems', queryItems, { dsUpdateRequired }])` (`:228`).
4. `updateConfigForOptions` (`S/setting.tsx:97-116`) does `config.set(key, value)` (`:103`); when the key is `queryItems` and `dsUpdateRequired` is set it recomputes `getAllDataSources` (`:100-102`) and writes `useDataSources` plus output data source JSONs through `updateWidgetJson` (`:105-112`), otherwise `updateWidgetJson({ config })` (`:114`).

I did not find a `debugLogger` call in any settings file on this path: `grep -c debugLogger` over `S/spatial-filter.tsx`, `S/query-item-map-mode.tsx`, `S/query-item-data-mode.tsx`, `S/buffer.tsx`, `S/query-item-setting.tsx` printed `0` for each, and the same count over `S/setting.tsx` also printed `0`, so the settings tree as a whole has no positive control for that pattern; the positive control is `RT/query-task-form.tsx:118`, which the same pattern matches.

## Runtime read plumbing

The per-item keys are read once per form mount: `widgetConfigManager.getQueryItemByConfigId(widgetId, configId)` (`RT/query-task-form.tsx:117`; getter body `WCM:413-415`, cache filled by `registerConfig` at `RT/widget.tsx:120`, `:443`, `:583`), merged over `DEFAULT_QUERY_ITEM` (`RT/query-task-form.tsx:125`, defaults `D:17-35`), and destructured at `:139-159`. From there they travel as props to `QueryTaskSpatialForm` (`:1433-1453`), which hands them to `GeometryFromDataSource` (`RT/query-task-spatial-form.tsx:138-148`), `GeometryFromMap` (`:150-156`), and `GeometryFromDraw` (`:158-168`).

Three callbacks carry the runtime-effective values back up into refs: `handleSpatialFilterChange` (`RT/query-task-form.tsx:1044-1046`), `handleRelationChange` -> `spatialRelationRef` (`:1048-1050`), `handleBufferChange` -> `bufferRef = { distance, unit }` (`:1052-1054`). On Apply, `onFormSubmit(sanitizedSqlExprObj, { ...spatialFilterObjRef.current, relation: rel, buffer: bufferRef.current }, zoomToUse)` fires at one of `:682`, `:694`, `:703`, with `rel` falling back to `SpatialRelation.Intersect` when a geometry is present and `rel == null` (`:661-664`). The handler calls `generateQueryParams(featureDS, sqlExpr, spatialFilter, currentItem, 1, pageSize)` (`RT/query-execution-handler.ts:248`), and the terminal use is `RT/query-utils.ts:644-655`:

```
if (useSpatialFilter && spatialFilter?.geometry) {
  const { geometry, relation = SpatialRelation.Intersect, buffer } = spatialFilter
  const spatialQueryParams: FeatureLayerQueryParams = {
    geometryType: ...,
    geometry: geometry.toJSON(),
    spatialRel: mapJSAPISpatialRelToDsSpatialRel[relation],
    distance: buffer?.distance,
    units: buffer?.unit ? mapJSAPIUnitToDsUnit[buffer.unit] : undefined
  }
  Object.assign(queryParams, spatialQueryParams)
}
```

The widget-level keys are read through singleton getters: `getSpatialTabRelationships` (`WCM:86-95`), `getDrawColor` (`WCM:189-193`), `getBufferColor` (`WCM:198-202`). Both color getters run the stored string through `hexToRgb` (`WCM:454-464`), whose regex is `/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i` (`:455`) with a fixed `[223, 0, 255]` return when it does not match (`:456-458`).

## Walk

### B67, B68, B71: section switch, label, description

- B67: Switch `onChange={(e) => onPropertyChanged('useSpatialFilter', e.target.checked)}` (`S/spatial-filter.tsx:44`). No transformation; a boolean from the event. Write via plumbing step 1. Runtime: `useSpatialFilter` is one of three ANDed terms in `showSpatialFilter` (`RT/query-task-form.tsx:1057`, mirrored at `RT/query-task.tsx:1319`), which decides whether `QueryTaskSpatialForm` mounts (`:1433`), and it gates the whole spatial block in `generateQueryParams` (`RT/query-utils.ts:644`). Default `true` (`D:17`).
- B68: `onAcceptValue={(value) => handleLabelChanged('spatialFilterLabel', value, getI18nMessage('spatialFilter'))}` (`:63`). `handleLabelChanged` writes `null` when `value === defaultValue`, else the value as received (`:35-41`); the null branch becomes `.without(prop)` in plumbing step 1. No trim, no length check. Runtime: destructure default `spatialFilterLabel = getI18nMessage('spatialFilter')` applies only when the property is `undefined` (`RT/query-task-form.tsx:156`); passed as `label` (`:1436`) and rendered as `aria-label` and a React text child (`RT/query-task-spatial-form.tsx:105-107`); the title row hides when both label and desc are falsy (`:106`).
- B71: `onAcceptValue={(value) => onPropertyChanged('spatialFilterDesc', value)}` (`:91`). Value as received. Runtime: `desc` prop (`RT/query-task-form.tsx:1437`) is the `title` of a `Tooltip` rendered only when truthy (`RT/query-task-spatial-form.tsx:108-113`).

### B69, B70: stage navigation

`handleStageChange(2, e)` (`S/spatial-filter.tsx:71`) and `handleStageChange(1, e)` (`:79`) go through `handleStageChangeInSpatialFilter` (`S/query-item-main-mode.tsx:141-144`, stores the trigger element for focus return) to `QueryItemSetting.handleStageChange`, which is `if (id >= 0) setViewStage(id)` (`S/query-item-setting.tsx:28-32`). The stage value selects which of three components is `visible` (`:36-55`) and resets to `0` when the item loses its `useDataSource` (`:22-26`). No config write.

### B72: spatial map widget

`MapWidgetSelector onSelect={handleUseMapWidgetChange}` (`S/query-item-map-mode.tsx:103-106`). Handler: `queryItem.set('spatialMapWidgetIds', useMapWidgetIds)`; when the list is empty or missing it also sets `spatialFilterTypes` to `[]` (`:72-78`); then `onQueryItemChanged(index, newItem, false)` (`:77`), plumbing steps 3 and 4. The value is whatever the selector emits; I did not read the selector's internals. Runtime: `mapWidgetIds` prop (`RT/query-task-form.tsx:1439`) feeds a Redux check `state.appConfig.widgets[mapWidgetId] != null` on the first id (`RT/query-task-spatial-form.tsx:43-48`), which gates `canUseMapFilter` (`:49-51`) and, with the other two terms, the `return null` at `:100-102`; the whole list is passed to `GeometryFromMap` (`:151`) and `GeometryFromDraw` (`:163`). Default `[]` (`D:18`).

### B73, B74: filter types and sketch tools

- B73: each Checkbox calls `toggleSpatialFilterType(SpatialFilterType.X)` (`:116`, `:126`), which runs `toggleItemInArray(type, [...queryItem.spatialFilterTypes])` (`:67-70`). `toggleItemInArray` is `items.includes(item) ? items.filter(i => i !== item) : [...items, item]` (`widgets/shared-code/mapsimple-common/utils.tsx:7`), so the array only ever contains enum members the handler was called with. Runtime: `spatialFilterTypes.length > 0` is a `showSpatialFilter` term (`RT/query-task-form.tsx:1057`); the list decides which entries appear in the filter-type Select (`RT/query-task-spatial-form.tsx:49-51`, `:52-60`). Default `[]` (`D:19`); the runtime reads `.length` without optional chaining, relying on the default merge.
- B74: each Switch runs `toggleItemInArray(type, [...currentSpatialInteractiveCreateToolTypes])` and `updateProperty('spatialInteractiveCreateToolTypes', types)` (`:148-151`) with `type` from the fixed `sketchToolInfos` table (`:17-23`). Runtime: `createToolTypes` prop (`RT/query-task-form.tsx:1440`) to `GeometryFromDraw` (`RT/query-task-spatial-form.tsx:165`) and on to its draw tool as `toolTypes` (`RT/geometry-from-draw.tsx:191`). Default all five (`D:20-26`).

### B75 and B80: buffer enable, distance, unit (two stages, one component)

`BufferSetting` (`S/buffer.tsx`) is mounted twice with different keys: map stage writes `spatialInteractiveEnableBuffer` / `spatialInteractiveBufferDistance` / `spatialInteractiveBufferUnit` (`S/query-item-map-mode.tsx:161-163`); data stage writes `spatialRelationEnableBuffer` / `spatialRelationBufferDistance` / `spatialRelationBufferUnit` (`S/query-item-data-mode.tsx:205-207`). Inside the component:

- Switch: `onChange={(e) => onEnableChanged(e.target.checked)}` (`S/buffer.tsx:26`).
- NumericInput: `value={distance}` and `onChange={(value) => onDistanceChanged(value)}` (`:39-40`). I did not find `min=` or `max=` on this input: `grep -n -E "min=|max=" widgets/query-simple/src/setting/buffer.tsx` exited 1; positive control `grep -n -E "min=\{" widgets/query-simple/src/setting/setting.tsx` matched `:450` and `:472`. The value is written on every change, not on accept.
- Select: `onChange={(e) => onUnitChanged(e.target.value)}` (`:51`); options are `Object.values(UnitType)` (`:53`), five members (`C:72-78`).

Runtime, map-stage keys: `drawEnableBuffer`, `drawBufferDistance`, `drawBufferUnit` props (`RT/query-task-form.tsx:1448-1450`) reach `GeometryFromDraw` (`RT/query-task-spatial-form.tsx:160-162`, destructured `RT/geometry-from-draw.tsx:29`). On mount, when `enableBuffer`, it defers `onBufferChange(bufferDistance, bufferUnit)` (`:43-49`), which lands in `bufferRef` (`RT/query-task-form.tsx:1052-1054`). The same values seed the refs used by the client-side preview buffer: `applyBufferEffect` returns early when `bufferDistanceRef.current === 0` (`:70`) or when a negative distance meets a point or line geometry (`:76-77`); otherwise the distance goes to `distances: [bufferDistanceRef.current]` (`:99`) or the operator `execute(geometry, bufferDistanceRef.current, ...)` (`:117`, `:128`), and the unit goes through `lodash.kebabCase(bufferUnitRef.current)` (`:100`, `:119`, `:130`). When `enableBuffer`, a `BufferInput` is rendered with the configured `distance` and `unit` (`:194-198`); its accepted edits call `handleBufferChange`, which overwrites both refs (`:155-158`) and reaches `bufferRef` through `onBufferChange`.

Runtime, data-stage keys: `dsEnableBuffer`, `dsBufferDistance`, `dsBufferUnit` (`RT/query-task-form.tsx:1445-1447`) reach `GeometryFromDataSource` (`RT/query-task-spatial-form.tsx:139-141`, destructured `RT/geometry-from-ds.tsx:55`). On mount, when `enableBuffer`, `onBufferChange(bufferDistance, bufferUnit)` (`:104-106`); when `enableBuffer`, a `BufferInput` is rendered with the configured pair (`:217-221`).

`BufferInput` (`RT/buffer-input.tsx`) defaults `distance = 0, unit = UnitType.Meters` (`:20`), re-emits `onBufferChange(distance, unit)` whenever the configured props change (`:26-40`) or the form resets (`:42-49`), and emits the user's typed value on accept (`:52-55`). So the configured distance and unit are the initial and reset values of `bufferRef`; the user can replace them before Apply.

Terminal use for both stages: `distance: buffer?.distance` and `units: buffer?.unit ? mapJSAPIUnitToDsUnit[buffer.unit] : undefined` (`RT/query-utils.ts:651-652`), map at `C:80-86`. The distance is passed as received; a unit outside the map yields `undefined`.

Disagreement with the plan, recorded: plan section 2c and section 3 list `RT/execute-spatial-query.ts:166-169` (`query.distance`) as a second terminal use of `spatialRelationBufferDistance` and `spatialRelationBufferUnit`. In the working tree the Spatial tab's buffer distance is local component state initialised to `''` (`RT/tabs/SpatialTabContent.tsx:306`) and unit `'feet'` (`:307`), edited by a `TextInput` (`:1033-1035`) and `Select` (`:1040-1041`), parsed with `parseFloat(bufferDistance) || 0` (`:1247`), and sent as `bufferDistance` and `bufferUnit` (`:1258-1259`) to `handleExecuteSpatialQuery` (`RT/query-task.tsx:1844`), which forwards them to `executeSpatialQuery` (`:1127-1136`), where `query.distance = bufferDistance; query.units = bufferUnit` runs when `bufferDistance > 0` (`RT/execute-spatial-query.ts:168-171`, repeated for the count query at `:192-195`). I did not find any of the four buffer config keys or `spatialRelations` in that path: `grep -n -E "spatialRelationBufferDistance|spatialInteractiveBufferDistance|spatialRelationBufferUnit|spatialInteractiveBufferUnit|spatialRelations\b"` over `RT/tabs/SpatialTabContent.tsx` and `RT/execute-spatial-query.ts` exited 1; positive control: the same first alternative matches `RT/query-task-form.tsx:150`. The Spatial tab's `query.distance` is therefore fed by user input, not by these keys.

### B76, B77: relationship filter layers and runtime data

- B76: `DataSourceSelector onChange={handleDsChange}` (`S/query-item-data-mode.tsx:145`), `types` fixed to `FeatureLayer` (`:30`, `:140`), `hideDs={shouldHideDataSource}` which hides sources with no geometry type (`:57-59`, `:142`). Handler: every entry not already on the selection data view is rewritten with `dataSourceId` set to that view's id and `dataViewId: CONSTANTS.SELECTION_DATA_VIEW_ID` (`:93-103`), then `updateProperty('spatialRelationUseDataSources', ds, true)` (`:104`) with `dsUpdateRequired = true`, so plumbing step 4 recomputes `useDataSources`: `getAllDataSources` unions `[queryItem.useDataSource, ...queryItem.spatialRelationUseDataSources]` (`S/setting.tsx:243`). Runtime: `useDataSources` prop (`RT/query-task-form.tsx:1451`); `?.length > 0` is a `showSpatialFilter` term (`:1057`) and a `supportedFilterTypes` term (`RT/query-task-spatial-form.tsx:53`); handed to `GeometryFromDataSource` (`:143`, `RT/geometry-from-ds.tsx:55`, first entry is the initial `currentDataSource` `:57`). Default `[]` (`D:31`).
- B77: `onChange={(_, checked) => updateProperty('spatialIncludeRuntimeData', checked)}` (`:153`). Runtime: `useRuntimeData` (`RT/query-task-form.tsx:1452`), same two gates (`:1057`; `RT/query-task-spatial-form.tsx:53`), then `RT/geometry-from-ds.tsx:55`. No default in `D`; the checkbox reads `queryItem.spatialIncludeRuntimeData` directly (`:152`) and the runtime treats `undefined` as falsy.

### B78, B79: spatial relationship rules

- B78: `MultiSelect onChange={handleSpatialRelationsChange}` (`:163`) with items from `Object.entries(SpatialRelation)` (`:167-168`). Handler `updateProperty('spatialRelations', values)` (`:89-91`) passes the second callback argument as received. The `values` shown to the control are filtered to enum members on render (`:109`); the write is not filtered.
- B79: `List onUpdateItem` rebuilds the array from `itemStateDetailContent` in drag order and writes `updateProperty('spatialRelations', relations)` (`:187-194`).

Runtime: `spatialRelations` prop (`RT/query-task-form.tsx:1444`) to `GeometryFromDataSource` (`RT/query-task-spatial-form.tsx:142`, `RT/geometry-from-ds.tsx:55`). First entry is the initial `currentRelation` (`:60`) and is pushed to `onRelationChange` on mount when the list is non-empty (`:101-103`); when the list changes and no longer includes the current value, the first entry is re-selected and re-emitted (`:118-124`); the full list renders as `<option value={item}>` in a Select (`:201-215`) whose change handler emits the chosen value (`:161-164`). The emitted value sits in `spatialRelationRef` (`RT/query-task-form.tsx:1048-1050`), becomes `relation` on submit (`:682`, `:694`, `:703`), and ends as `spatialRel: mapJSAPISpatialRelToDsSpatialRel[relation]` (`RT/query-utils.ts:650`, map `C:61-70`). Default `[Intersect]` (`D:30`).

### B39, B40: draw color and buffer color

`ThemeColorPicker onChange={(color: string) => this.updateConfigForOptions(['drawColor', color])}` (`S/setting.tsx:715-717`) and the same for `bufferColor` (`:724-726`); displayed value falls back to `'#32FF00'` / `'#FFA500'` (`:714`, `:723`). Plumbing step 4 with no `dsUpdateRequired`. I did not read `ThemeColorPicker` (jimu-ui), so whether it can emit a non-hex string is not established here. Runtime:

- `drawColor`: `widgetConfigManager.getDrawColor(widgetId)` (`RT/tabs/SpatialTabContent.tsx:371`) becomes the `color` of a `SimpleMarkerSymbol` (`[...color, 0.85]`, `:373-378`), a `SimpleLineSymbol` (`:379-383`), and a `SimpleFillSymbol` (`[...color, 0.15]` fill, `color` outline, `:384-388`), stored as the draw symbols. Also logged at `:296`.
- `bufferColor`: `widgetConfigManager.getBufferColor(widgetId)` in `buildBufferSymbol` (`RT/managers/use-buffer-preview.ts:56-67`, alpha `0.25` fill `:60`, `0.8` outline `:63`); applied to the preview `Graphic` (`:272-275`). Also logged at `RT/tabs/SpatialTabContent.tsx:297`.

Both getters default when the key is falsy (`WCM:191`, `:200`) and return the fixed magenta triple when the regex at `WCM:455` does not match, so the effect of a non-matching string is a magenta symbol, not an error.

### B41: Spatial tab relationship allow-list

Seven native checkboxes (`S/setting.tsx:747-766`) over a literal id table (`:731-738`). Handler on each change (`:750-765`): the current list is `Array.from(config.spatialTabRelationships)` or `[]` (`:740-742`); empty means "show all" (`:743-744`). On the first uncheck from show-all, the new list is the six other literal ids (`:752-754`); otherwise the id is appended or filtered (`:755-758`). `if (newList.length >= 7) newList = []` (`:761`) and `if (newList.length === 0 && !e.target.checked) return` (`:763`) precede `this.updateConfigForOptions(['spatialTabRelationships', newList])` (`:764`). Every value written originates in the `:731-738` or `:754` literals.

Runtime: `getSpatialTabRelationships` returns `undefined` for a missing or empty list, else a plain array (`WCM:86-95`). `visibleRelationships = allowedRelationshipIds ? spatialRelationships.filter(r => allowedRelationshipIds.includes(r.id)) : spatialRelationships` (`RT/tabs/SpatialTabContent.tsx:285-288`), where `spatialRelationships` is the static seven-entry table at `:130-138`. `visibleRelationships` is consumed once, as the `calcite-combobox-item` list (`:1104-1112`). The execute handler's `relIsValid` check tests `selectedRelationship` against the full static `spatialRelationships`, not `visibleRelationships` (`:1235`), and blocks the call at `:1236`. An id in config that is not in the static table matches nothing at `:287`, so it removes nothing and adds nothing.

## Trace 1: config to sink or query

| key | written at | validation on write | read via | terminal use and line | coercion on the chain | runtime guard |
|---|---|---|---|---|---|---|
| useSpatialFilter | `S/spatial-filter.tsx:44` | none found; boolean from Switch | singleton item, `RT/query-task-form.tsx:117,141` | gate `RT/query-utils.ts:644`; mount gate `RT/query-task-form.tsx:1057` | none | default `true` (`D:17`); truthy |
| spatialFilterLabel | `S/spatial-filter.tsx:63` | equals-default writes `null` (`:35-41`) | `RT/query-task-form.tsx:156` | React text and `aria-label`, `RT/query-task-spatial-form.tsx:105-107` | none | i18n default only when `undefined` |
| spatialFilterDesc | `S/spatial-filter.tsx:91` | none found | `RT/query-task-form.tsx:158` | `Tooltip title`, `RT/query-task-spatial-form.tsx:108-113` | none | rendered only when truthy (`:108`) |
| spatialMapWidgetIds | `S/query-item-map-mode.tsx:73` | none in handler; selector internals not read | `RT/query-task-form.tsx:144` | Redux widget lookup `RT/query-task-spatial-form.tsx:43-48`; map props `:151`, `:163` | none | default `[]`; `?.length > 0` |
| spatialFilterTypes | `S/query-item-map-mode.tsx:69`; reset `:75` | `toggleItemInArray` over enum args (`:67-70`) | `RT/query-task-form.tsx:142` | gate `:1057`; filter-type options `RT/query-task-spatial-form.tsx:49-60` | none | default `[]`; `.length` unguarded |
| spatialInteractiveCreateToolTypes | `S/query-item-map-mode.tsx:150` | `toggleItemInArray` over `sketchToolInfos` types | `RT/query-task-form.tsx:145` | draw `toolTypes`, `RT/geometry-from-draw.tsx:191` | none | default all five |
| spatialInteractiveEnableBuffer | `S/query-item-map-mode.tsx:161` | boolean from Switch | `RT/query-task-form.tsx:152` | gates `RT/geometry-from-draw.tsx:44`, `:70`, `:194` | none | default `false` |
| spatialInteractiveBufferDistance | `S/query-item-map-mode.tsx:162` | none found; no `min`/`max` (grep above) | `RT/query-task-form.tsx:153` | query parameter `distance`, `RT/query-utils.ts:651`; client buffer `RT/geometry-from-draw.tsx:99,117,128` | none on the query path; user may overwrite via `BufferInput` (`RT/buffer-input.tsx:52-55`) | default `0`; `=== 0` skip at `:70`; negative point/line skip `:76-77` |
| spatialInteractiveBufferUnit | `S/query-item-map-mode.tsx:163` | options `Object.values(UnitType)` (`S/buffer.tsx:53`) | `RT/query-task-form.tsx:154` | query parameter `units`, `RT/query-utils.ts:652` | map lookup `C:80-86`; `kebabCase` at `RT/geometry-from-draw.tsx:100,119,130` | default `Meters`; unmapped yields `undefined` |
| spatialRelationUseDataSources | `S/query-item-data-mode.tsx:104` | each entry forced to selection view (`:94-103`); `hideDs` on geometry (`:57-59`) | `RT/query-task-form.tsx:146` | `DataSourceComponent` sources in `RT/geometry-from-ds.tsx:55` onward; also `useDataSources` union `S/setting.tsx:243` | none | default `[]`; `?.length > 0` |
| spatialIncludeRuntimeData | `S/query-item-data-mode.tsx:153` | boolean from Checkbox | `RT/query-task-form.tsx:147` | gates `:1057`, `RT/query-task-spatial-form.tsx:53`, `RT/geometry-from-ds.tsx:55` | none | no default in `D`; falsy when unset |
| spatialRelations | `S/query-item-data-mode.tsx:90`, `:193` | items are enum entries (`:167`); render filter `:109`; write unfiltered | `RT/query-task-form.tsx:148` | query parameter `spatialRel`, `RT/query-utils.ts:650`; `<option>` list `RT/geometry-from-ds.tsx:201-215` | map lookup `C:61-70`; first entry re-selected when current missing (`:118-124`) | default `[Intersect]`; `rel == null` falls to Intersect (`RT/query-task-form.tsx:661-664`); unmapped yields `undefined` |
| spatialRelationEnableBuffer | `S/query-item-data-mode.tsx:205` | boolean | `RT/query-task-form.tsx:149` | gates `RT/geometry-from-ds.tsx:104`, `:217` | none | default `false` |
| spatialRelationBufferDistance | `S/query-item-data-mode.tsx:206` | none found; no `min`/`max` | `RT/query-task-form.tsx:150` | query parameter `distance`, `RT/query-utils.ts:651` | none; user may overwrite via `BufferInput` | default `0`; no zero or sign check on this path (the `> 0` at `RT/execute-spatial-query.ts:168` is on the Spatial tab path, which this key does not reach) |
| spatialRelationBufferUnit | `S/query-item-data-mode.tsx:207` | `Object.values(UnitType)` | `RT/query-task-form.tsx:151` | query parameter `units`, `RT/query-utils.ts:652` | map lookup | default `Meters`; unmapped yields `undefined` |
| drawColor | `S/setting.tsx:716` | none found; picker internals not read | `getDrawColor` `WCM:189` | JSAPI symbol colors `RT/tabs/SpatialTabContent.tsx:373-388` | `hexToRgb` `WCM:454-464` | `\|\| '#32FF00'` (`WCM:191`); regex miss returns `[223, 0, 255]` |
| bufferColor | `S/setting.tsx:725` | none found; picker internals not read | `getBufferColor` `WCM:198` | `buildBufferSymbol` `RT/managers/use-buffer-preview.ts:56-67`, graphic `:272-275` | `hexToRgb` | `\|\| '#FFA500'` (`WCM:200`); regex miss returns magenta |
| spatialTabRelationships | `S/setting.tsx:764` | values from the seven literals (`:731-738`, `:754`); `>= 7` resets to `[]` (`:761`); all-unchecked refused (`:763`) | `getSpatialTabRelationships` `WCM:86` | combobox item filter `RT/tabs/SpatialTabContent.tsx:285-288`, rendered `:1104-1112` | `Array.from` (`WCM:94`) | empty or missing returns `undefined` = show all; unknown ids match nothing |

Keys reaching a query parameter on the Query tab path: 5 (`spatialInteractiveBufferDistance` and `spatialRelationBufferDistance` -> `distance`; `spatialInteractiveBufferUnit` and `spatialRelationBufferUnit` -> `units`; `spatialRelations` -> `spatialRel`), all at `RT/query-utils.ts:650-652`, with `useSpatialFilter` as the gate at `:644`. In every case the config value is the initial value of a ref that the runtime form can replace before submit.

## Trace 2: validation in versus out

| key | validation in | validation out | gap | trust statement in panel code |
|---|---|---|---|---|
| spatialInteractiveBufferDistance | none found (`S/buffer.tsx:32-41`) | none on the `distance` parameter (`RT/query-utils.ts:651`); `=== 0` and negative-with-point/line checks only on the client preview (`RT/geometry-from-draw.tsx:70,76-77`) | a number of any sign or magnitude typed in the panel is written on each change and passed as received to `distance` unless the user edits it at runtime | none found |
| spatialRelationBufferDistance | none found | none on the `distance` parameter | same as above | none found |
| spatialInteractiveBufferUnit, spatialRelationBufferUnit | option list is the enum (`S/buffer.tsx:53`) | map lookup (`RT/query-utils.ts:652`); no membership check before `kebabCase` (`RT/geometry-from-draw.tsx:100`) | the enum constraint lives in the control, not in the handler; a value outside the map becomes `units: undefined` | none found |
| spatialRelations | control items are the enum (`S/query-item-data-mode.tsx:167`); the write passes `values` unfiltered (`:90`); render filters (`:109`) | map lookup (`RT/query-utils.ts:650`); the runtime Select is built from the stored list verbatim (`RT/geometry-from-ds.tsx:211-213`) | the render-side enum filter is not applied on write, and the runtime does not re-check membership; an unmapped entry yields `spatialRel: undefined` | none found |
| spatialFilterTypes, spatialInteractiveCreateToolTypes | handler arguments are enum members (`S/query-item-map-mode.tsx:67-70,148-151`) | `includes` checks on the enum members (`RT/query-task-spatial-form.tsx:50`) | none recorded; unknown entries are ignored by the `includes` checks | none found |
| spatialMapWidgetIds | none in handler (`:72-78`) | Redux lookup of the first id (`RT/query-task-spatial-form.tsx:43-48`) | an id for a widget that no longer exists makes `mapExists` false and hides the map options | none found |
| spatialRelationUseDataSources | data view forced (`S/query-item-data-mode.tsx:94-103`); `hideDs` by geometry (`:57-59`) | `?.length > 0` gates; each entry handed to `DataSourceComponent` | none recorded beyond the gates | none found |
| spatialFilterLabel, spatialFilterDesc | equals-default collapse for the label (`S/spatial-filter.tsx:35-41`); none for desc | rendered as React text and a tooltip prop | written raw, read raw as UI text (no HTML sink on this path) | none found |
| useSpatialFilter, spatialInteractiveEnableBuffer, spatialRelationEnableBuffer, spatialIncludeRuntimeData | boolean from control | truthy checks | none | none found |
| drawColor, bufferColor | none found; picker not read | `hexToRgb` regex with fixed fallback (`WCM:455-458`) | written as emitted by the picker, regex-gated on read; three-digit hex, `rgb()`, or named colors take the magenta fallback | comments `// Hex color for draw symbols` and `// Hex color for buffer preview` at `C:234-235` |
| spatialTabRelationships | literal id set, `>= 7` reset, all-unchecked refused (`S/setting.tsx:731-738,761,763`) | filter against the static table (`RT/tabs/SpatialTabContent.tsx:287`); execute check against the full static table (`:1235`) | the allow-list narrows the rendered options; the execute-time check does not consult it | `C:262-264` comment: "When undefined or empty, all relationships are shown (default)" |

## Config that travels

- `spatialRelationUseDataSources` entries are unioned with `useDataSource` into this widget's `useDataSources` on every `dsUpdateRequired` write (`S/setting.tsx:100-112`, `:243`), which is plan entry X4 (owned by CFG-01).
- `spatialMapWidgetIds` is rewritten on page copy: `afterWidgetCopied` maps each id through `contentMap` and writes it into the destination widget's `queryItems[index].spatialMapWidgetIds` twice, first with `contentMap[wId]` for every id (`T/app-config-operations.ts:23-26`) and then with a per-id fallback to the original id (`:37-46`) (plan X5, owned by CFG-11).
- `spatialMapWidgetIds` is read at runtime against the app config store, `state.appConfig.widgets[mapWidgetId]` (`RT/query-task-spatial-form.tsx:45-46`) (plan R13).

## Files on this path

widgets/query-simple/src/setting/spatial-filter.tsx
widgets/query-simple/src/setting/titleComponent.tsx
widgets/query-simple/src/setting/query-item-setting.tsx
widgets/query-simple/src/setting/query-item-main-mode.tsx
widgets/query-simple/src/setting/query-item-map-mode.tsx
widgets/query-simple/src/setting/query-item-data-mode.tsx
widgets/query-simple/src/setting/buffer.tsx
widgets/query-simple/src/setting/setting.tsx
widgets/query-simple/src/tools/app-config-operations.ts
widgets/query-simple/src/config.ts
widgets/query-simple/src/default-query-item.ts
widgets/shared-code/mapsimple-common/widget-config-manager.ts
widgets/shared-code/mapsimple-common/utils.tsx
widgets/shared-code/mapsimple-common/debug-logger.ts
widgets/query-simple/src/runtime/widget.tsx
widgets/query-simple/src/runtime/query-task.tsx
widgets/query-simple/src/runtime/query-task-form.tsx
widgets/query-simple/src/runtime/query-task-spatial-form.tsx
widgets/query-simple/src/runtime/geometry-from-draw.tsx
widgets/query-simple/src/runtime/geometry-from-ds.tsx
widgets/query-simple/src/runtime/buffer-input.tsx
widgets/query-simple/src/runtime/query-execution-handler.ts
widgets/query-simple/src/runtime/query-utils.ts
widgets/query-simple/src/runtime/execute-spatial-query.ts
widgets/query-simple/src/runtime/tabs/SpatialTabContent.tsx
widgets/query-simple/src/runtime/managers/use-buffer-preview.ts

## Debug tags on this path

All registered in `createQuerySimpleDebugLogger` (`widgets/shared-code/mapsimple-common/debug-logger.ts:188-196`).

- `SETTINGS`: singleton read of the query item (`RT/query-task-form.tsx:118-124`); Spatial tab read of `spatialTabRelationships`, `drawColor`, `bufferColor` (`RT/tabs/SpatialTabContent.tsx:291-298`).
- `FORM`, `HASH-FIRST-LOAD`: the Apply path that carries `relation` and `buffer` into `onFormSubmit` (`RT/query-task-form.tsx:649-657`, `:665-703`).
- `TASK`: buffer preview layer and symbol events (`RT/managers/use-buffer-preview.ts:149`, `:288`, `:297`, `:309`, `:360`, `:385`); `requesting-data` before the spatial block (`RT/query-utils.ts:634-642`).
- `SPATIAL`: Spatial tab query start, per-layer and summary (`RT/execute-spatial-query.ts:89-99`, `:214-225`, `:257-268`; `RT/query-task.tsx:1138`).
- Settings-side: none (see the grep under Shared write plumbing).

## Related flows

- FLOW-09-BUFFER-PREVIEW: the `bufferColor` consumer and the Spatial tab's own buffer state.
- FLOW-10-SPATIAL-QUERY-EXECUTION: `executeSpatialQuery` and the `spatialTabRelationships` consumer.
- FLOW-11-SPATIAL-DRAW-MODE: the `drawColor` consumer.
- FLOW-19 (pending, another author): the Query tab spatial filter runtime (`query-task-spatial-form.tsx`, `geometry-from-*`), where the per-item keys of this doc are consumed.
- CFG-01: shared write plumbing, `useDataSources` union (X4), and rebind.
- CFG-06: `isSpatialResultDefault` exclusivity in `updateQueryItem` (`S/setting.tsx:214-226`), which runs on every write in this doc.
- CFG-11: page-copy remap of `spatialMapWidgetIds` (X5).
