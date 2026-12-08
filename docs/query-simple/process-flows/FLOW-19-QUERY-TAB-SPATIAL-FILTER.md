# FLOW-19: Query-tab spatial filter (draw, from data source, from map extent)

Runtime walk of the Query tab's spatial filter section. Written 2026-09-12 against pinned
c9ab15d (`git diff --stat c9ab15d -- widgets/` printed nothing in the working tree used for
this walk). Paths are relative to `widgets/query-simple/src/` unless prefixed. Abbreviations:
`QTF` = `runtime/query-task-form.tsx`, `QTSF` = `runtime/query-task-spatial-form.tsx`,
`GFD` = `runtime/geometry-from-draw.tsx`, `GFDS` = `runtime/geometry-from-ds.tsx`,
`GFM` = `runtime/geometry-from-map.tsx`, `IDT` = `runtime/interactive-draw-tool.tsx`,
`BI` = `runtime/buffer-input.tsx`, `QEH` = `runtime/query-execution-handler.ts`.

## Overview

The Query tab form (`QueryTaskForm`) renders an optional spatial filter section below the
attribute filter. The section offers up to three geometry sources in a `Select` (QTSF:119-135):
features selected in a data source (`'data'`), the current map extent (`'map'`), and a drawn
graphic (`'draw'`). Each source reports its geometry to the form through callbacks; the form
stores geometry, relationship, and buffer in three refs (QTF:164-166) and reads them
synchronously when Search runs (QTF:611-713). The merged `SpatialFilterObj` (config.ts:52-59)
travels through `handleFormSubmit` (query-task.tsx:1071), `executeFormSubmit`
(query-submit-handler.ts:108-113), and `executeQueryInternal` (QEH:130-135) into
`generateQueryParams` (query-utils.ts:531-538), which writes `geometryType`, `geometry`,
`spatialRel`, `distance`, and `units` onto the query params object (query-utils.ts:644-655).

This is a different surface from the Spatial tab (FLOW-09, FLOW-10, FLOW-11). The FLOW-11
drift report established that the six files walked here are imported only through
`QueryTaskForm` (`.review/2026-09-12/flow-drift/FLOW-11.md` section 2, "The six named runtime
files"). Importer trace re-run for this walk, path column only:

```
grep -rn "from '\./\(geometry-from-draw\|geometry-from-ds\|geometry-from-map\|interactive-draw-tool\|buffer-input\|query-task-spatial-form\)'" runtime/ | grep -v "^runtime/tests/"
runtime/geometry-from-ds.tsx:21:import { BufferInput } from './buffer-input'
runtime/query-task-form.tsx:30:import { QueryTaskSpatialForm } from './query-task-spatial-form'
runtime/query-task-spatial-form.tsx:9:import { GeometryFromDataSource } from './geometry-from-ds'
runtime/query-task-spatial-form.tsx:10:import { GeometryFromMap } from './geometry-from-map'
runtime/query-task-spatial-form.tsx:11:import { GeometryFromDraw } from './geometry-from-draw'
runtime/geometry-from-draw.tsx:6:import { InteractiveDraw } from './interactive-draw-tool'
runtime/geometry-from-draw.tsx:7:import { BufferInput } from './buffer-input'
```

## Entry points and gate

| Step | Anchor | What happens |
|---|---|---|
| Form mount | `runtime/tabs/QueryTabContent.tsx:389-398` | `<QueryTaskForm key={queryItem.configId} ... spatialFilterEnabled={spatialFilterEnabled} onFormSubmit={handleFormSubmit} />`. The `key` remounts the whole form, and every spatial child under it, when the query item changes. |
| Config read | QTF:117, 125 | `widgetConfigManager.getQueryItemByConfigId(widgetId, configId)` merged over `DEFAULT_QUERY_ITEM`. The fifteen spatial keys are destructured at QTF:139-159. |
| Gate | QTF:1057 | `showSpatialFilter = spatialFilterEnabled && useSpatialFilter && (spatialFilterTypes.length > 0 \|\| spatialIncludeRuntimeData \|\| spatialRelationUseDataSources?.length > 0)`. The same expression exists at query-task.tsx:1319. |
| `spatialFilterEnabled` origin | query-task.tsx:305, 549-561 | State defaults to `true`. `updateDataSource` sets it to `false` when the widget's own data source `isOutputFromWidget` and that DS's `getCurrentQueryParams().geometry != null`; otherwise back to `true`. |
| Render | QTF:1433-1453 | `<QueryTaskSpatialForm>` receives the label, desc, `filterTypes`, `mapWidgetIds`, `createToolTypes`, the three callbacks, `spatialRelations`, both buffer triples, `useDataSources`, `useRuntimeData`. |
| Second gate | QTSF:100-102 | Returns `null` when `!(useDataSources?.length > 0 \|\| useRuntimeData \|\| canUseMapFilter)`. |
| Map availability | QTSF:43-52 | `mapExists` is a Redux read of `state.appConfig.widgets[mapWidgetIds[0]] != null`. `canUseMapFilter = mapExists && (filterTypes includes CurrentMapExtent or InteractiveDrawMode)`. |
| Option list | QTSF:53-65 | `'data'` when `useDataSources?.length > 0 \|\| useRuntimeData`; `'map'` when `canUseMapFilter` and `CurrentMapExtent` configured; `'draw'` when `canUseMapFilter` and `InteractiveDrawMode` configured. A literal `'none'` option is always first in the DOM (QTSF:133). |
| Initial selection | QTSF:67 | `useState(supportedFilterTypes?.[0]?.value)`: the first supported option, not `'none'`. |
| Invalid selection guard | QTSF:69-74 | If the current value is not `'none'` and not in the supported list, it is replaced with the first supported value. |

Callbacks the form hands down (QTF:1044-1054) each write one ref and nothing else:
`handleSpatialFilterChange` -> `spatialFilterObjRef`, `handleRelationChange` ->
`spatialRelationRef`, `handleBufferChange` -> `bufferRef = { distance, unit }`.

On every change of `currentFilterType` (QTSF:76-87): for `'map'`, `'draw'`, or `'none'` the
effect calls `onRelationChange(null)`, `onBufferChange(0, UnitType.Meters)`, and
`onFilterChange({ geometry: null })`. For `'data'` it calls `onFilterChange({ geometry: null })`
only when `selectedGeometriesRef.current == null`. `selectedGeometriesRef` is written only at
QTSF:96; I did not find a line that clears it (`grep -n "selectedGeometriesRef" QTSF` returns
:42, :84, :96).

## Path A: draw

`GeometryFromDraw` (GFD:28) renders one `JimuMapViewComponent` per configured map widget id
(GFD:180-184) and, once `jimuMapView?.view` exists (GFD:186), `InteractiveDraw` plus the buffer
group.

| Step | Anchor | What happens |
|---|---|---|
| Module load | IDT:55-59 | `moduleLoader.loadModule('jimu-ui/advanced/map')` once; `StatusIndicator Loading` until it resolves (IDT:89-92). |
| Tool set | IDT:19-29, 39-53 | Five `CreateToolType` entries map to JimuDraw tool names (`point`, `polyline`, `polygon`, `rectangle`, `circle`). `createTools[name] = toolTypes.includes(key)`. `selectionTools` both `false`, `settingsMenu` `false`, `undoRedoMenu` `false`, `deleteButton` `true`. |
| No tools | IDT:93-96 | If no create tool is enabled the component returns `null` (no toolbar, no checkbox). |
| JimuDraw props | IDT:99-115 | `creationMode: JimuDrawCreationMode.Single`, `updateOnGraphicClick: false`, `operatorWidgetId={widgetId}`, `disableSymbolSelector`, `uiOptions.isHideBorder: true`. Four callbacks: created, started, finished, cleared. |
| Draw start | IDT:65-67 | `getLayerFunRef.current().removeAll()`: the JimuDraw layer is emptied when a new sketch begins, so at most one drawn graphic exists. |
| Draw end | IDT:69-75 -> GFD:162-175 | `onDrawEnd(graphic, getLayerFun, clearAfterApply)`. GFD stores the layer getter (:163). If `graphic.geometry` differs from `geometryRef.current` (:166), it stores the geometry (:167) and starts `applyBufferEffect()`; when that resolves with a buffered geometry it adds `bufferedGraphicRef.current` to the draw layer (:168-172). Then, synchronously and regardless of the buffer promise, `onGeometryChange(graphic.geometry, layer, graphic, clearAfterApply)` (:174). |
| Into the form | QTSF:91-93 | `handleGeometryChange` -> `onFilterChange({ geometry, graphic, layer, clearAfterApply })`. The geometry stored in `spatialFilterObjRef` is the raw drawn geometry, not the buffered polygon. |
| Cleared | IDT:77-80 -> GFD:162-175 | `onDrawEnd(null)`; GFD sets `geometryRef.current = undefined` via `graphic?.geometry` (:167), `applyBufferEffect` exits at :70-73 setting the buffer graphic's geometry to `null`, and `onGeometryChange(undefined, undefined, null, undefined)` reaches the form as `{ geometry: undefined, ... }`. |
| "Clear the graphic when searching" | IDT:82-87, 116-119 | Checkbox state `clearAfterApply`. On toggle, if a graphic exists, `onDrawEnd(graphicRef.current, getLayerFunRef.current, checked)` re-emits the same geometry with the new flag; GFD:166 skips the buffer recompute because the geometry reference is unchanged and only re-emits `onGeometryChange` (:174). Label text: `clearDrawing` = "Clear the graphic when searching" (`runtime/translations/default.ts:34`). |
| Map view change | GFD:145-153 | Empties the draw layer and emits `onGeometryChange(null)` before storing the new view. |

Geometry types available to this path are exactly the five `CreateToolType` values
(config.ts:7-13). I did not find freehand tools here (`grep -n "freehand" IDT` returns nothing;
positive control: `grep -n "freehand" runtime/tabs/SpatialTabContent.tsx` matches :946-947).

## Path B: from data source

`GeometryFromDataSource` (GFDS:54) lists the configured `spatialRelationUseDataSources` and,
when `spatialIncludeRuntimeData` is on, runtime data sources.

| Step | Anchor | What happens |
|---|---|---|
| Runtime DS discovery | GFDS:38-52, 85-96 | `getRuntimeDataSource()` walks `DataSourceManager.getInstance().getDataSources()` and keeps a DS when `getGeometryType() != null`, `!isInAppConfig()`, it is its own main DS, and `!getDataSourceJson().isOutputFromWidget`. Recomputed when the count of `Created` data sources in Redux changes (:85-90). |
| Configured DS readiness | GFDS:72-83, 174-188 | Redux selector joins the ids whose main DS `instanceStatus === Created`. An option renders with the DS label when loaded or when `ds?.getLabel()` is truthy; otherwise a placeholder option with the framework `loading` string and no `value`. |
| Initial DS | GFDS:57 | `useState(useDataSources[0])`. |
| DS pick | GFDS:126-142 | Configured pick sets `currentDataSource` and clears `runtimeDataSource`; runtime pick does the reverse via `DataSourceManager.getInstance().getDataSource(dsId)`. |
| Selection read | GFDS:225, 144-155 | One `DataSourceComponent` with `useDataSource={currentDataSource}` and `dataSource={runtimeDataSource}`; its `onDataSourceInfoChange` reads `ds.getSelectedRecords()`, maps each to `record.getJSAPIGeometry()`, and calls `onSelectionChange(geometries)` with the array, or `onSelectionChange(null)` when there are none. Count shown via `selectedRecords` = "{num} records are selected for the filter" (translations:38). |
| Ensure created | GFDS:226-231 | A second `DataSourceComponent` per configured `useDataSource` with no callbacks. |
| Into the form | QTSF:95-98 | `handleSelectionChange` stores the array in `selectedGeometriesRef` and calls `onFilterChange({ geometry: geometries })`. So on this path `spatialFilterObjRef.current.geometry` is an array (or `null`). |
| Relationship | GFDS:60, 65-70, 201-216 | `currentRelation` starts at `spatialRelations[0]`. Option labels come from the full `SpatialRelation` enum (`spatialRelation_${key}` from jimu-ui messages, GFDS:56, 65-70) but the rendered options are only the configured `spatialRelations`. `onRelationChange` fires on mount (:100-103), on user change (:161-164), and when the configured list no longer includes the current value (:117-124). |
| Buffer init | GFDS:104-106 | On mount, `onBufferChange(bufferDistance, bufferUnit)` when `enableBuffer`. No `lodash.defer` here (contrast GFD:47-49). |
| Buffer input | GFDS:217-224 | `<BufferInput ... onBufferChange={onBufferChange}/>` passed straight through; there is no client-side buffer computation on this path. |

Selection changes arrive through the framework's `DataSourceComponent`, so the Query tab's
data path reacts to selections made anywhere in the app (another widget selecting on that DS),
not only to clicks inside this form.

## Path C: from map extent

`GeometryFromMap` (GFM:17) renders `JimuMapViewComponent` per map id (GFM:54-58) and watches the
view extent.

| Step | Anchor | What happens |
|---|---|---|
| Watch | GFM:22-45 | When `jimuMapView?.view` exists: load `esri/core/reactiveUtils`, then `reactiveUtils.watch(() => view.extent, cb)`. Cleanup removes the handle. |
| Initial geometry | GFM:37 | `onGeometryChange(jimuMapView.view.extent)`: the `Extent` object itself, emitted once after `reactiveUtils` loads. |
| Subsequent geometry | GFM:26-34 | Each extent change emits `Polygon.fromExtent(extent)`; `esri/geometry/Polygon` is lazy-loaded on the first change and cached in `PolygonRef`. |
| Spatial reference | GFM:28, 32, 37 | No reprojection in this file. The geometry carries the view's spatial reference. `grep -n "spatialReference\|project" GFM` returns nothing; positive control: the same pattern matches GFD:85, 102-103. |
| Into the form | QTSF:91-93 | `onFilterChange({ geometry, graphic: undefined, layer: undefined, clearAfterApply: undefined })`. |
| Relationship and buffer | QTSF:76-81 | Reset to `null` and `(0, Meters)` when this type is selected; GFM exposes neither control. `createToolTypes` is accepted as a prop (GFM:13) but not read (`grep -n "createToolTypes" GFM` returns :13 only; positive control: GFD reads it at :29, :191). |

Because the watch stays active while `'map'` is selected, the geometry in `spatialFilterObjRef`
tracks pans and zooms up to the moment Search is clicked.

## Buffer handling

### BufferInput (shared by paths A and B)

| Anchor | Behavior |
|---|---|
| BI:20-23 | Props default `distance = 0`, `unit = Meters`; local state `d`, `u`. |
| BI:27-41 | Prop-sync effect: when the incoming `distance` or `unit` differs from local state, update local state and call `onBufferChange(distance, unit)`. Deps are `[distance, unit]` only. |
| BI:52-54 | `NumericInput onChange` sets local `d` only. |
| BI:56-59 | `NumericInput onAcceptValue` sets `d` and calls `onBufferChange(value, u)`. |
| BI:61-64 | Unit `Select onChange` sets `u` and calls `onBufferChange(d, value)`. |
| BI:89-100 | Unit options are `Object.values(UnitType)`: Miles, Kilometers, Feet, Meters, NauticalMiles (config.ts:72-78). |

The distance reaches the form's `bufferRef` only through `onAcceptValue` or a unit change. A
value typed and not yet accepted lives in `d` only.

### Client-side buffer graphic (path A only): `applyBufferEffect`, GFD:69-135

The header comment of `runtime/managers/use-buffer-preview.ts` names this function as the
precedent for the Spatial tab's three-case operator selection (FLOW-09 "Decision Points 1").

```
applyBufferEffect()                                          GFD:69
  no geometry, or !enableBuffer, or distance === 0
      -> bufferedGraphic.geometry = null; return             GFD:70-73
  point/multipoint with negative distance, or polyline with negative distance
      -> bufferedGraphic.geometry = null; return             GFD:76-81
  sr.isGeographic && !sr.isWGS84
      -> utils.getGeometryService()                          GFD:86
      -> load esri/rest/geometryService + BufferParameters   GFD:88-95 (cached in ref)
      -> geometryService.buffer(serviceUrl, BufferParameters{ distances:[d], unit: kebabCase(unit),
           geodesic: true, bufferSpatialReference: sr, outSpatialReference: sr, geometries:[g] })
                                                             GFD:98-105  (network call)
      -> bufferedGraphic.geometry = polygons[0]              GFD:106
  sr.isWGS84 || sr.isWebMercator
      -> geodesicBufferOperator (load + .load() if needed)   GFD:109-114
      -> execute(g, d, { unit: kebabCase(unit) })            GFD:115-121
  otherwise
      -> bufferOperator.execute(g, d, { unit })              GFD:123-132
```

The buffered polygon is written only to `bufferedGraphicRef.current.geometry` (a `Graphic` with
a fixed blue fill `[51,51,204,0.5]` and outline, GFD:55-65). It is added to the JimuDraw layer
once, inside `handleDrawEnd`'s `.then` (GFD:168-172), and only if the geometry was non-null at
that moment. `handleBufferChange` (GFD:155-160) calls `applyBufferEffect()` without awaiting and
does not add the graphic; it updates the geometry of the graphic object already referenced.
`onGeometryChange` never receives the buffered polygon; the query carries the raw geometry plus
`distance`/`units` (see Merge). This differs from the Spatial tab, where the visible buffered
polygon is sent as the query geometry (FLOW-09 "Spatial Query Integration").

### Buffer bootstrap ordering

QTSF's filter-type effect (QTSF:76-87) resets the buffer to `(0, Meters)` whenever the type is
`'map'`, `'draw'`, or `'none'`. GFD's mount effect defers its own `onBufferChange(bufferDistance,
bufferUnit)` with `lodash.defer` (GFD:43-49, comment at :45-46) so the configured default lands
after the parent's reset. GFDS calls `onBufferChange` synchronously on mount (GFDS:104-106);
the parent's effect does not reset the buffer for `'data'` (QTSF:78 lists only the other three).

## Merge into the query

`applyQuery` (QTF:611-713) is the single point where the three refs become a `SpatialFilterObj`.

| Anchor | Step |
|---|---|
| QTF:661-664 | `rel = spatialRelationRef.current`; if a geometry exists and `rel == null`, `rel = SpatialRelation.Intersect`. The ref's initial value is also `Intersect` (QTF:165). |
| QTF:675-682 | Geometry is an array of length 1 (data path, one selected record): submit `{ ...spatialFilterObjRef.current, geometry: geometry[0], relation: rel, buffer: bufferRef.current }`. |
| QTF:683-696 | Array of length > 1: `loadArcGISJSAPIModules(['esri/geometry/operators/unionOperator'])`, then `operator.executeMany(geometries)` and submit with the union. |
| QTF:697-704 | Not an array (draw, map, or no geometry): submit `{ ...spatialFilterObjRef.current, relation: rel, buffer: bufferRef.current }`. |
| QTF:707 | `hashTriggeredRef.current = false` runs synchronously after the branch, before the union `.then` in the multi-geometry case. |

An empty array from the data path (`onSelectionChange(null)` at GFDS:152 gives `geometry: null`,
not `[]`) does not occur from this code; a zero-length array would fall into the `else` at
QTF:683 and call `executeMany([])`. I did not find a caller that produces `[]`.

Carriage to the service:

| Anchor | Step |
|---|---|
| `runtime/tabs/QueryTabContent.tsx:398` | `onFormSubmit={handleFormSubmit}` (query-task.tsx:1071 signature `(sqlExpr, spatialFilter: SpatialFilterObj, runtimeZoomToSelected?)`). |
| query-submit-handler.ts:162-166, 313-317 | `spatialFilter` is parked in `pendingQueryAfterClearRef` (New-mode clear workflow) or `pendingHashQueryRef` (hash conversion wait, 2 s fallback at :320-334) and replayed unchanged at :332 or :350. |
| QEH:161, 176 | Parked again when `outputDS` is null; otherwise stored in `ctx.spatialFilterObj.current` (the ref at query-task.tsx:314). |
| QEH:248-249 | `generateQueryParams(featureDS, sqlExpr, spatialFilter, currentItem, 1, pageSize)`; result kept in `queryParamRef.current`. |
| query-utils.ts:644-655 | When `useSpatialFilter && spatialFilter?.geometry`: `Object.assign(queryParams, { geometryType: changeJSAPIGeometryTypeToRestAPIGeometryType(geometry.type), geometry: geometry.toJSON(), spatialRel: mapJSAPISpatialRelToDsSpatialRel[relation], distance: buffer?.distance, units: buffer?.unit ? mapJSAPIUnitToDsUnit[buffer.unit] : undefined })`. Relation default `Intersect` at :645. |
| config.ts:61-70, 80-86 | The two maps: `intersects` -> `esriSpatialRelIntersects` and so on; `Miles` -> `esriSRUnit_StatuteMile` and so on. |
| QEH:274 | `featureDS.updateQueryParams(queryParamRef.current, widgetId)`: the full object, spatial keys included, is written to the output data source. |
| QEH:292-306 | `USE_DIRECT_QUERY` (`const ... = true`, QEH:50) selects `executeDirectQuery(featureDS, queryItem, queryParams.where \|\| '1=1', { returnGeometry, pageSize, orderByFields, outSpatialReference: mapView?.spatialReference })`. |
| direct-query.ts:128-151 | The JSAPI `Query` gets `where`, `outFields`, `returnGeometry`, optional `maxAllowableOffset`, `num`, `orderByFields`, `outSpatialReference`, then `featureLayer.queryFeatures(query)`. |
| direct-query.ts:184-188 | The truncation count query sets `where` and `returnGeometry = false` only. |
| QEH:319 | The other fork, `executeQuery(widgetId, queryItem, featureDS, queryParamRef.current)` -> `outputDS.load(queryParams, { widgetId })` (query-utils.ts:709), receives the full params object. It runs only when `USE_DIRECT_QUERY` is `false`. |

Request parameter summary for the default (direct) fork, from the reading above:

| Parameter | Set on the JSAPI Query in direct-query.ts | Set on `queryParams` / output DS |
|---|---|---|
| `where` | yes, :129 | yes, query-utils.ts:583 |
| `outFields` | yes, :130 | yes, :586 |
| `outSpatialReference` | yes, :148 (`mapView?.spatialReference`) | no |
| `geometry`, `geometryType` | not found | yes, :648-649 |
| `spatialRel` | not found | yes, :650 |
| `distance`, `units` | not found | yes, :651-652 |

Negative check for the "not found" cells: `grep -n "geometry\|spatialRel\|distance\|units"
runtime/direct-query.ts` matches :42 (type import), :133 (comment), :206 (`geometryType:
featureSet.geometryType` in a log). Positive control: the same pattern matches
`runtime/execute-spatial-query.ts:162-170` (the Spatial tab path, FLOW-10). The string
`spatialRelationship` appears on that path (execute-spatial-query.ts:163), not on this one.

Other readers of the params written at QEH:274 found on this walk: query-utils.ts:582 merges the
origin DS's `getCurrentQueryParams()` on the next `generateQueryParams` call;
query-task.tsx:554 reads an output DS's params to drive `spatialFilterEnabled`;
query-task.tsx:1896 passes `queryParamRef.current` to `QueryTaskResult` as `queryParams`
(`runtime/query-result.tsx:76, 157` declares and destructures it; `grep -n "queryParams"` on
that file returns only those two lines).

## Effects on the map

| Effect | Anchor | Path |
|---|---|---|
| Drawn graphic on the JimuDraw layer | framework, via `getGraphicsLayer` (IDT:61-63) | A |
| Previous drawn graphic removed on next draw start | IDT:65-67 `removeAll()` | A |
| Buffer preview graphic added to the same JimuDraw layer | GFD:168-172 | A, when `enableBuffer`, distance non-zero, and neither early exit at GFD:70-73 or :76-81 is taken |
| Buffer graphic emptied (geometry set to `null`) | GFD:70-73, 78-81 | A |
| Layer emptied on map view change | GFD:147-151 | A |
| No graphics written | GFDS, GFM contain no layer or graphic writes: `grep -n "\.add(\|removeAll\|Graphic(" GFDS GFM` returns nothing; positive control: the same pattern matches GFD:55, 140, 149, 170 | B, C |

Result highlighting after the query is FLOW-05 and FLOW-03; not re-walked here.

## Clear and reset

| Trigger | Anchor | Effect on this path |
|---|---|---|
| Query item switch | `runtime/tabs/QueryTabContent.tsx:390` `key={queryItem.configId}` | Whole form unmounts and remounts: the three refs (QTF:164-166), `currentFilterType` (QTSF:67), draw state, DS pick, and extent watch all start over. GFD's unmount does not call `removeAll()` on the JimuDraw layer (`grep -n "return () =>" GFD` returns nothing; positive control: GFM:39-43 has one). |
| Form Reset button | QTF:815-824 `resetQuery` | `setResetSymbol(Symbol())` (:820). The symbol reaches children through `QueryTaskContext` (QTF:1375; `runtime/query-task-context.tsx:3-5`). |
| Reset in GFD | GFD:137-143 | `getLayerFunRef.current().removeAll()` and `onGeometryChange(null)`. `geometryRef` and the buffer graphic are not touched here. |
| Reset in GFDS | GFDS:109-115 | Relation state and `onRelationChange` back to `spatialRelations[0]`. The DS pick and the selection count are not reset. |
| Reset in BI | BI:43-50 | Local `d`, `u` back to props; `onBufferChange(distance, unit)` with the configured values. |
| Reset when nothing to reset | QTF:1060-1063 | `resetBlocked = attributeFilterSqlExprObj === sqlExprObj && !showSpatialFilter` stamps `aria-disabled`; with the spatial section shown, Reset is never blocked by this rule. |
| Filter type change | QTSF:76-87 | See Entry points: relation `null`, buffer `(0, Meters)`, geometry `null` for `map`/`draw`/`none`. The unmounted child's map graphics are not removed by this effect. |
| After search with "Clear the graphic when searching" | QEH:1096-1099 | In the query chain's `finally`: `if (spatialFilter?.layer && spatialFilter?.clearAfterApply) spatialFilter.layer.removeAll()`. This is the JimuDraw layer from GFD:174, so both the drawn graphic and the buffer graphic go. `geometryRef.current` in GFD keeps the old geometry; the next `handleDrawEnd` with a different geometry recomputes (GFD:166). |
| JimuDraw delete button | IDT:77-80 | `onDrawEnd(null)`: geometry cleared in the form (GFD:167, 174). |
| Results clear (trash, New-mode clear) | `runtime/query-clear-handler.ts` | `grep -n "spatialFilter\|removeAll\|clearAfterApply"` on that file matches only comments at :160-163; positive control: `removeAll` matches QEH:1098. The spatial filter refs and the draw layer are not part of results clearing. |

## Timing

| Fact | Anchor |
|---|---|
| GFD defers its initial `onBufferChange` by one `lodash.defer` tick so it lands after QTSF's reset effect. | GFD:43-49, QTSF:76-87 |
| `applyBufferEffect` is async (module loads, `geometryService.buffer` await). `handleDrawEnd` emits the raw geometry to the form synchronously (GFD:174) before the buffer promise settles. Search clicked in that window reads the raw geometry plus whatever `bufferRef` already holds. | GFD:162-175 |
| `bufferRef` is updated only by `onAcceptValue` or a unit change (BI:56-64), so a typed distance that has not been accepted is absent from the submitted `buffer`. | BI:52-64, QTF:1052-1054 |
| The multi-geometry data path submits inside a `.then` after `unionOperator` loads; `hashTriggeredRef` is reset before that `.then` runs. | QTF:689-695, 707 |
| The map-extent path emits on every `view.extent` change with no debounce (`grep -n "debounce\|throttle" GFM` returns nothing; positive control: `use-buffer-preview.ts:321-334` has one). | GFM:26-35 |
| The data path emits on `DataSourceComponent.onDataSourceInfoChange`, with no debounce. | GFDS:144-155, 225 |
| `spatialFilter` can be parked and replayed later (New-mode clear workflow; hash conversion wait with a 2000 ms fallback; missing `outputDS`). The object replayed is the one captured at click time, including the geometry reference. | query-submit-handler.ts:162-166, 313-334; QEH:161 |
| The `clearAfterApply` `removeAll()` runs in `.finally`, after results processing or the error path. | QEH:1096-1099 |

## Config keys on this path

All keys below are read once per render of `QueryTaskForm` from the singleton (QTF:117) and
passed as props. The settings-side walk of the same keys is
`docs/query-simple/process-flows/CFG-05-SPATIAL-FILTER.md` (planned in
`.review/2026-09-12/config/config-flow-plan.md`, section "CFG-05 Spatial filter").

| Key | Read at | What it feeds |
|---|---|---|
| `useSpatialFilter` | QTF:141, 1057; query-utils.ts:551, 644 | Section gate; second gate on writing spatial params into the query |
| `spatialFilterTypes` | QTF:142, 1057, 1438; QTSF:51, 58, 61 | Section gate; which of `map`/`draw` options exist |
| `spatialMapWidgetIds` | QTF:144, 1439; QTSF:44-45; GFD:180; GFM:54 | `mapExists` Redux check (first id only); `JimuMapViewComponent` per id |
| `spatialInteractiveCreateToolTypes` | QTF:145, 1440; QTSF:154, 165; IDT:42 | JimuDraw `createTools` visibility |
| `spatialInteractiveEnableBuffer` | QTF:152, 1448; GFD:44, 70, 194 | Buffer bootstrap, `applyBufferEffect` early exit, `BufferInput` render |
| `spatialInteractiveBufferDistance` | QTF:153, 1449; GFD:39, 48, 198; BI:20 | Initial `bufferDistanceRef`, `bufferRef`, `BufferInput` value |
| `spatialInteractiveBufferUnit` | QTF:154, 1450; GFD:40, 48, 198 | Same, for unit; `kebabCase` of it as the operator unit (GFD:100, 119, 130) |
| `spatialRelationUseDataSources` | QTF:146, 1057, 1451; QTSF:55, 100, 144; GFDS:57, 128, 174, 226 | Section gate; `'data'` option; DS list; ensure-created components |
| `spatialRelations` | QTF:148, 1444; GFDS:60, 101, 112-122, 209 | Relationship options and initial relation |
| `spatialRelationEnableBuffer` | QTF:149, 1445; GFDS:104, 217 | Buffer bootstrap and `BufferInput` render on the data path |
| `spatialRelationBufferDistance` | QTF:150, 1446; GFDS:105, 221 | Initial buffer on the data path |
| `spatialRelationBufferUnit` | QTF:151, 1447; GFDS:105, 221 | Same, for unit |
| `spatialIncludeRuntimeData` | QTF:147, 1057, 1452; QTSF:55, 100; GFDS:86 | Section gate; `'data'` option; runtime DS scan |
| `spatialFilterLabel`, `spatialFilterDesc` | QTF:156, 158, 1436-1437; QTSF:105-114 | Group `aria-label`, title, tooltip text |

`spatialRelationEnableSelectTool` (config.ts:148) is not read on this path: `grep -rn
"spatialRelationEnableSelectTool" runtime/` returns nothing; positive control: the same pattern
matches `config.ts:148`.

## Sinks and queries on this path

| Anchor | Sink | Value flowing in |
|---|---|---|
| GFD:98 | `geometryService.buffer(serviceUrl, BufferParameters)` (network) | `serviceUrl = utils.getGeometryService()` (GFD:86, jimu-core); the drawn geometry, `bufferDistanceRef`, `kebabCase(bufferUnitRef)`; only when `sr.isGeographic && !sr.isWGS84` |
| QEH:274 | `featureDS.updateQueryParams(queryParams, widgetId)` | Full params including `geometry` JSON, `spatialRel`, `distance`, `units` |
| direct-query.ts:128, 151 | `featureLayer.createQuery()`, `featureLayer.queryFeatures(query)` (network) | `where`, `outFields`, `returnGeometry`, `num`, `orderByFields`, `outSpatialReference` |
| direct-query.ts:184-188 | `featureLayer.queryFeatureCount(countQuery)` (network, only when `exceededTransferLimit`) | `where`, `returnGeometry=false` |
| query-utils.ts:709 | `outputDS.load(queryParams)` (network) | Full params; branch inactive while `USE_DIRECT_QUERY` is `true` (QEH:50) |
| QTF:689 | `loadArcGISJSAPIModules(['esri/geometry/operators/unionOperator'])` | Module load, not a data request |
| GFD:88-91, 110, 124; GFM:25, 30; IDT:56 | JSAPI and jimu module loads | Module loads only |

Sink grep over the seven spatial files:

```
grep -nE "dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML|\.where *=|where:|LIKE|createQuery|queryFeatures|queryFeatureCount|fetch\(|XMLHttpRequest|esriRequest|geometryService|window\.open|pushState|replaceState|localStorage|sessionStorage" \
  runtime/query-task-spatial-form.tsx runtime/geometry-from-draw.tsx runtime/geometry-from-ds.tsx \
  runtime/geometry-from-map.tsx runtime/interactive-draw-tool.tsx runtime/buffer-input.tsx runtime/query-task-context.tsx
```

Output: seven lines, all in `geometry-from-draw.tsx` (:37, :87, :89, :92, :93, :97, :98), all
the `geometryService` token. No HTML sink, no history API, no storage API matched in these files.
Positive controls: `replaceState` matches `runtime/hash-utils.ts:29`; `queryFeatures` matches
`runtime/direct-query.ts:8`.

Tests: `widgets/query-simple/tests/query-utils.test.ts` calls `generateQueryParams` ten times
(:211-:376), each with `null` as the `spatialFilter` argument; `grep -n "spatialRel\|spatialFilter"`
on that file returns nothing. Positive control: the same pattern matches
`widgets/query-simple/tests/execute-spatial-query.test.ts`.

## Files on this path

Read in full:

- `widgets/query-simple/src/runtime/query-task-spatial-form.tsx`
- `widgets/query-simple/src/runtime/geometry-from-draw.tsx`
- `widgets/query-simple/src/runtime/geometry-from-ds.tsx`
- `widgets/query-simple/src/runtime/geometry-from-map.tsx`
- `widgets/query-simple/src/runtime/interactive-draw-tool.tsx`
- `widgets/query-simple/src/runtime/buffer-input.tsx`
- `widgets/query-simple/src/runtime/query-task-context.tsx`

Read at the cited ranges:

- `widgets/query-simple/src/runtime/query-task-form.tsx` (:30, :113-169, :605-713, :800-835, :1040-1084, :1370-1460)
- `widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx` (:386-400)
- `widgets/query-simple/src/runtime/query-task.tsx` (:296-320, :548-562, :1071, :1312-1325, :1790-1806, :1888-1900)
- `widgets/query-simple/src/runtime/query-submit-handler.ts` (:105-170, :305-351)
- `widgets/query-simple/src/runtime/query-execution-handler.ts` (:50, :125-184, :240-314, :1080-1102)
- `widgets/query-simple/src/runtime/query-utils.ts` (:531-664, :670-730)
- `widgets/query-simple/src/runtime/direct-query.ts` (:85-220)
- `widgets/query-simple/src/runtime/query-result.tsx` (:76, :157, grep only)
- `widgets/query-simple/src/runtime/query-clear-handler.ts` (grep only, :160-163)
- `widgets/query-simple/src/config.ts` (:1-90, :125-156)
- `widgets/query-simple/src/runtime/translations/default.ts` (:24-42, grep)
- `widgets/shared-code/mapsimple-common/debug-logger.ts` (:184-196, grep)
- `widgets/query-simple/tests/query-utils.test.ts` (grep only)

Framework code reached but not read: `jimu-ui/advanced/map` JimuDraw, `jimu-core`
`DataSourceComponent`, `JimuMapViewComponent`, `utils.getGeometryService`, `reactiveUtils`.
The jimu-ui message keys used by GFD, GFDS, and BI (`theBufferDistance`, `spatialRelation_*`,
`unit_*`) were confirmed present in
`/Users/adamcabrera/Dev/arcgis-experience-builder-1.20/client/dist/jimu-ui/lib/translations/default.ts`
by grep; they are not in the widget's own `translations/default.ts`.

## Debug tags on this path

| Tag | Where logged | Registered |
|---|---|---|
| `SETTINGS` | QTF:118 (`singletonConfigRead`) | debug-logger.ts:196 |
| `FORM` | QTF:649 (`applyQuery-executing`), :708, :1067 (`form-render-check`, includes `showSpatialFilter`) | debug-logger.ts:188 |
| `HASH-FIRST-LOAD` | QTF:612, :665 (`hasSpatialGeometryArray`, `spatialGeometryCount`), :677, :684, :698 | debug-logger.ts:188 |
| `TASK` | QEH:151, :162, :251, :264; query-utils.ts:601, :634 | debug-logger.ts:188 |
| `QUERY-PATH` | QEH:281 (`query-fork`); query-utils.ts:702 | debug-logger.ts:190 |
| `DIRECT-QUERY` | direct-query.ts:116, :191, :199 | debug-logger.ts:190 |

The seven spatial files themselves contain no `debugLogger` calls: `grep -n "debugLogger"` over
QTSF, GFD, GFDS, GFM, IDT, BI returns nothing (exit 1); positive control: the same pattern
matches QTF:37, :118. The `SPATIAL` tag registered at debug-logger.ts:190 is used by the
Spatial tab files (FLOW-10, FLOW-11), not by this path.

## Related flows

- FLOW-02 Query execution: the pipeline this filter feeds (`handleFormSubmit`, `executeFormSubmit`, `executeQueryInternal`, `generateQueryParams`, `executeDirectQuery`).
- FLOW-09 Buffer preview: the Spatial tab's buffer hook, which cites `geometry-from-draw.tsx` as the operator-selection precedent and, unlike this path, sends the buffered polygon as the query geometry.
- FLOW-10 Spatial query execution: the Spatial tab's query path (`execute-spatial-query.ts`), where `spatialRelationship`, `distance`, and `units` are set directly on a JSAPI `Query`.
- FLOW-11 Spatial draw mode: the Spatial tab's JimuDraw usage (Continuous mode, seven tools) versus this path's `InteractiveDraw` (Single mode, five tools). Its drift report section 2 is the reachability source for this document.
- CFG-05 (`docs/query-simple/process-flows/CFG-05-SPATIAL-FILTER.md`): the settings-side writes of every key in the Config keys table.
