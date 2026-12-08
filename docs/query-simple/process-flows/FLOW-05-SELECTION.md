# FLOW-05: Selection & Highlighting

## Overview

Manages feature selection across origin data sources, output data sources, and
optional graphics layers. Publishes selection change messages so the map and
other widgets react to selections.

**Key files:**
- `query-simple/src/runtime/selection-utils.ts` — selection logic (select, clear, publish)
- `query-simple/src/runtime/graphics-layer-utils.ts` — highlight graphics creation/add (re-exports cleanup functions)
- `query-simple/src/runtime/graphics-cleanup-utils.ts` — highlight graphics clear/cleanup
- `query-simple/src/runtime/hash-utils.ts` — hash URL manipulation (clearDataSFromHash)
- `query-simple/src/runtime/managers/event-manager.ts` — EventManager for widget events

---

## Entry Points

| Trigger | Function | Location |
|---------|----------|----------|
| Query results loaded | `selectRecordsAndPublish()` | selection-utils.ts:495, called from query-result.tsx:598 with `alsoPublishToOutputDS = false`, `useGraphicsLayer = true`, `skipOriginDSSelection = true` unconditionally (:603-607) |
| Result row clicked | `selectRecordsAndPublish()` | Called from query-result.tsx:1050 with `alsoPublishToOutputDS = true`, `useGraphicsLayer = false`, `skipOriginDSSelection = !graphicsLayer` (:1049; origin DS selection is skipped when no graphics layer exists, i.e. Path 3) |
| Spatial query results | `selectRecordsAndPublish()` | Called from query-task.tsx `handleExecuteSpatialQuery` (:1235) with `skipOriginDSSelection = true`; gated on `recordsToDisplay.length > 0 && graphicsLayer && mapView` (:1230). Afterwards :1259-1261 calls `outputDS.selectRecordsByIds()` a second time with `r.getId()` values, no `String()` coercion |
| Clear results | `clearAllSelectionsForWidget()` | selection-utils.ts:278, called from query-clear-handler.ts:280 with `useGraphicsLayer: false` and `onDestroyGraphicsLayer: undefined` (:283, :288), so the graphics-layer branch (:358-377) does not run on this entry; the handler cleans the layer before the call |
| Clear selection | `clearSelectionInDataSources()` | selection-utils.ts:242 |
| X button on result | `removeRecordsFromOriginSelections()` | results-management-utils.ts:306 |
| Output DS selection cleared externally | `handleDataSourceInfoChange()` | query-result.tsx:781 |

> **Spatial query note:** Spatial query records come from target layers (e.g.,
> Parcels, Trails), not the widget's configured outputDS origin. Because there is
> no single origin DS that owns these records, `skipOriginDSSelection = true` is
> passed to avoid selecting into an unrelated origin DS. The Query-results-loaded
> entry passes the same flag unconditionally (query-result.tsx:607), so origin DS
> selection from this helper happens only on the row-click entry, and there only
> when a graphics layer exists.

---

## Flow Diagram: Select Records

```
 selectRecordsAndPublish(widgetId, outputDS, recordIds, records, ...)
      │                                      ← selection-utils.ts:495
      │
      ├── selectRecordsInDataSources(...)     ← :107
      │   │
      │   ├── Guard: !outputDS → exit         :116
      │   │
      │   ├── Get origin DS                   :118
      │   │   └── getOriginDataSource(outputDS)  :71
      │   │       ├── outputDS.getOriginDataSources()[0]
      │   │       └── Fallback: outputDS if has .layer/.type
      │   │
      │   ├── Graphics Layer path             :121-172
      │   │   └── useGraphicsLayer && mapView && records.length > 0 && graphicsLayer?  :121
      │   │       (any of the four missing, including an empty records array:
      │   │        layer-selection branch at :173 runs and the graphics layer is not touched)
      │   │       ├── Wait for pendingGraphicsOperation  :123
      │   │       ├── clearGraphicsLayerOrGroupLayer()    :145
      │   │       └── addHighlightGraphics(layer, records, mapView)  :147
      │   │
      │   ├── Origin DS selection             :155-214
      │   │   └── !skipOriginDSSelection?
      │   │       └── originDS.selectRecordsByIds(ids, records)
      │   │           (graphics branch :156, layer branch :205)
      │   │
      │   └── Output DS selection             :218-219
      │       └── outputDS.selectRecordsByIds(ids, records)
      │
      └── publishSelectionMessage(...)        ← :452
          │
          ├── Get origin DS                   :460
          ├── originDS? Publish to origin DS  :462-465
          │   └── DataRecordsSelectionChangeMessage(widgetId, records, [originDS.id])
          ├── !originDS && alsoPublishToOutputDS?  :466-470
          │   └── Publish to output DS instead
          │       (no origin DS and flag false: nothing is published)
          └── alsoPublishToOutputDS && originDS?  :473-477
              └── Publish to output DS too
```

### Path 3 (FeatureLayer) Note

The "Graphics Layer path" branch above fires only when `useGraphicsLayer`,
`mapView`, a non-empty `records` array, and `graphicsLayer` are all present
(selection-utils.ts:121), i.e., Path 1 (highlight-only) is active.
**Path 3 does NOT visualize selection through this branch.** The
origin/output DS selection writes still happen for Path 3 (the shared
selection state is path-agnostic), but the on-map visualization is driven
by `widget.tsx:syncResultFeatureLayers` in response to accumulated-records
changes, not by this helper. Path 3's selection halo is handled internally
by the FeatureLayerView, not by writing to a GraphicsLayer. See
FLOW-03 / FLOW-08 for Path 3's visualization flow.

---

## Flow Diagram: Clear All Selections

```
 clearAllSelectionsForWidget(options)         ← selection-utils.ts:278
      │
      ├── Guard: !outputDS → log and exit     :301-308
      │
      ├── Multi-source clearing               :310-356
      │   ├── Get all output DS for widget via DataSourceManager
      │   ├── For each unique origin DS:
      │   │   └── originDS.selectRecordsByIds([])   :339
      │   │   (empty selection message is published later at :395)
      │
      ├── Clear graphics layer                :358-377
      │   └── useGraphicsLayer && mapView?
      │       ├── clearAnyResultLayerContents(widgetId, mapView)  :361
      │       │   (graphics-cleanup-utils.ts:97-117: clears
      │       │    querysimple-highlight-{widgetId} and also calls
      │       │    removeAll() on querysimple-buffer-{widgetId})
      │       └── onDestroyGraphicsLayer?.()                      :369
      │
      ├── Clear popup if open                 :380
      │   └── mapView.popup.close()           :381
      │
      ├── Clear selection in origin + output DS  :385
      │   └── clearSelectionInDataSources()   ← selection-utils.ts:242
      │       ├── clearGraphicsLayerOrGroupLayer() if useGraphicsLayer && graphicsLayer  :249-255
      │       ├── selectRecordsInDataSources(outputDS, [], undefined, false)  :259
      │       │   (origin DS selectRecordsByIds([]) at :205, output DS at :219)
      │       ├── publishSelectionMessage(widgetId, [], outputDS, true)  :263
      │       │   (empty message to origin DS :464 and, when an origin exists, to output DS :475)
      │       └── clearDataSParameterFromHash()  :268
      │
      ├── Dispatch selection event            :388-389
      │   └── dispatchSelectionEvent(widgetId, [], ..., 0)
      │       └── eventManager.dispatchSelectionEvent()
      │
      ├── Publish DataRecordSetChangeMessage(widgetId, Remove, [outputDS.id])  :393-394
      ├── Publish DataRecordsSelectionChangeMessage(widgetId, [], [outputDS.id])  :395
      │
      └── destroyOutputDataSources?           :398-425
          ├── YES: dsManager.destroyDataSource() per {widgetId}_output_* DS,
          │        errors swallowed                 :398-421
          └── NO:  outputDS.clearSourceRecords()   :422-425
```

---

## Key Functions

| Function | Purpose | File |
|----------|---------|------|
| `getOriginDataSource(outputDS)` | Extract origin DS from output DS | selection-utils.ts |
| `selectRecordsInDataSources(...)` | Select in origin + output DS + graphics | selection-utils.ts |
| `publishSelectionMessage(...)` | Publish MessageManager message | selection-utils.ts |
| `selectRecordsAndPublish(...)` | Combined select + publish (most common) | selection-utils.ts |
| `clearSelectionInDataSources(...)` | Clear selection + graphics + hash | selection-utils.ts |
| `clearAllSelectionsForWidget(...)` | Full widget clear (multi-source) | selection-utils.ts |
| `dispatchSelectionEvent(...)` | Custom event to Widget component | selection-utils.ts |
| `clearDataSParameterFromHash()` | Wrapper → delegates to hash-utils | selection-utils.ts |
| `clearDataSFromHash()` | Remove ExB dirty hash param | hash-utils.ts |
| `findClearResultsButton()` | DOM query for programmatic clear | selection-utils.ts |

---

## ExB 1.20: Record ID Type Safety (r027.010)

In ExB 1.20, `DataRecord.getId()` returns `string | number` based on the
original attribute type. Redux `selectedIds` are stored as strings (set by
the initial selection). The card's selection check at
`query-result-item.tsx:466` uses `.includes(String(data.getId()))`.

**Consequence:** If `selectRecordsByIds()` receives number IDs, Redux stores
numbers, and the card's string comparison silently returns `false` — all
selection highlights disappear.

**Rule:** All record IDs passed to `selectRecordsByIds()` MUST be coerced
with `String(record.getId())`. This applies to both the output DS path
(`record-removal-handler.ts:411`) and the origin DS path
(`results-management-utils.ts:444`).

**Related:** `getSelectedRecords()` returns `[]` in ExB 1.20 even when
`getSelectedRecordIds()` returns IDs. Selection removal must use ID-based
filtering, not record-object filtering.

---

## Output DS Selection Recovery (r027.016)

When another widget (e.g., a second QuerySimple instance) clears the shared
origin data source, the output DS `selectedIds` in Redux get wiped. This
causes the pink card borders to disappear even though the records are still
accumulated in the result list.

`handleDataSourceInfoChange` in `query-result.tsx:781` detects this situation
and re-selects from accumulated records:

```
 DataSourceComponent onDataSourceInfoChange
      │                                  ← query-result.tsx:1152
      ▼
 handleDataSourceInfoChange()            ← query-result.tsx:781
      │
      ├── ds = DataSourceManager.getDataSource(outputDS.id)  :783
      │   └── Guard: !ds → skip (r027.019)               :788
      ├── selectedIds = ds.getSelectedRecordIds()    :798
      │   (r027.016: uses getSelectedRecordIds — getSelectedRecords
      │    returns [] in ExB 1.20)
      │
      ├── records.length > 0 && selectedIds.length === 0?
      │   │                                              :806
      │   ├── YES: External clear detected
      │   │   └── ds.selectRecordsByIds(recordIds, records)  :808
      │   │       (re-selects from accumulated records
      │   │        to restore pink card borders)
      │   │
      │   └── NO: Selection still intact → no action
      │
      └── Done
```

**History:** Prior to r027.016, `widget.tsx` had a `restoreOutputDsSelection()`
function that attempted a similar recovery but relied on `getSelectedRecords()`,
which always returns `[]` in ExB 1.20. That function was removed and the logic
was rewritten in `query-result.tsx` using `getSelectedRecordIds()`.

---

## Graphics Layer Mode

When `useGraphicsLayer = true`, selection highlighting uses a dedicated graphics
layer instead of relying on the feature layer's native selection. This enables
highlighting when the source layer is not in the map or is not visible.

**Async safety (r021.93):** A `pendingGraphicsOperation` promise prevents
overlapping graphics operations from corrupting the layer state.

---

## Hash Cleanup

ExB adds `data_s` to the URL hash when selections are made but does not remove
it when cleared. `clearDataSParameterFromHash()` explicitly removes this
parameter to prevent "dirty hash" issues that can interfere with HelperSimple's
URL-based query triggering.

---

## Map-to-Card Flash (r028.033)

When a user clicks a Path 3 result feature on the map, JSAPI opens the popup
natively. The PopupTemplate's CustomContent creator dispatches an event to
scroll the matching result card into view and flash it briefly. This is a
visual beacon, not a selection change.

```
 JSAPI popup opens for our feature
      │
      ▼
 PopupTemplate CustomContent creator fires
      │                                  ← result-feature-layer-popup.ts:~203
      ├── Resolve compositeKey from graphic attributes
      │   (key not in the widget's record registry: returns
      │    createFallbackDiv('Record no longer available') and
      │    no event is dispatched, :191-200)
      │
      ├── window.dispatchEvent(
      │     'querysimple-popup-feature-identified',
      │     { widgetId, compositeKey }
      │   )
      │
      ▼
 query-result.tsx useEffect listener
      │                                  ← query-result.tsx:~235
      ├── Filter by widgetId (multi-widget safe)  :240
      │
      ├── Return early when widgetConfigManager.getFlashOnMapIdentify(widgetId)
      │   is false (r028.048)                     :243
      │
      ├── requestAnimationFrame wraps the DOM work below  :248
      │
      ├── querySelector('[data-composite-key="..."]')
      │   (data attribute set on each card in query-result-item.tsx)
      │
      ├── scrollIntoView({ behavior: 'smooth', block: 'start' })
      │
      ├── IntersectionObserver waits for card to be visible
      │   (scrollIntoView is async with no callback; threshold 0.5, :267)
      │
      ├── classList.add('map-identified-flash')
      │   (CSS @keyframes: hover purple tint, 1.2s fade)
      │
      └── animationend → classList.remove('map-identified-flash')
```

**Key files:**
- `result-feature-layer-popup.ts` — dispatches the event from the creator
- `query-result.tsx` — useEffect listener, scroll + flash logic
- `query-result-item.tsx` — `data-composite-key` attribute, `@keyframes mapIdentifiedFlash` CSS
- `simple-list.tsx` — builds factory-format composite key, passes as `factoryCompositeKey` prop
- `managers/event-manager.ts` — `QUERYSIMPLE_POPUP_FEATURE_IDENTIFIED` constant

**Not affected:** Card selection state (pink outline), hover preview pins, popup formatting.

---

## Test Coverage

`tests/selection-utils.test.ts` — 21 tests:
- `QUERYSIMPLE_SELECTION_EVENT`: constant value
- `getOriginDataSource`: null/undefined, with origin DS, empty array, layer fallback, type fallback, no method
- `publishSelectionMessage`: null DS, origin DS, fallback to output DS, both
- `dispatchSelectionEvent`: with/without EventManager
- `findClearResultsButton`: no button, button exists, header preference
- `clearDataSParameterFromHash`: empty hash, remove data_s, data_s only, no data_s

---

*Last updated: r028.118 (2026-06-02) — re-synced selection-utils.ts, query-result.tsx, query-result-item.tsx, record-removal-handler.ts and results-management-utils.ts line refs; removed nonexistent selectRecordById() step from the select diagram. Drift corrections 2026-09-12 (review), no code change.*

## Corrections applied 2026-09-12 (flow drift verification)

All anchors are at c8a281d (working tree confirmed identical to c8a281d under `widgets/` via `git diff --quiet c8a281d HEAD -- widgets/`). Rows refer to `.review/2026-09-12/flow-drift/FLOW-05.md`.

- Select diagram and Path 3 note said the graphics branch fires on `useGraphicsLayer && graphicsLayer`. The code also requires `mapView` and a non-empty `records` array; otherwise the layer-selection branch runs and the graphics layer is not touched. `widgets/query-simple/src/runtime/selection-utils.ts:121`, `:173`. Section 1 row L53; section 2 item 1.
- Publish diagram read as if the origin DS message always went out and the output DS message was additive. With no origin DS, the output DS message is sent only when `alsoPublishToOutputDS` is true, and nothing is published when it is false. `selection-utils.ts:462-477`. Section 2 item 5.
- Clear diagram had no guard. `clearAllSelectionsForWidget` logs and returns when `outputDS` is falsy. `selection-utils.ts:301-308`. Section 2 item 8.
- Clear diagram named only the highlight layer. `clearAnyResultLayerContents` also calls `removeAll()` on `querysimple-buffer-{widgetId}`. `widgets/query-simple/src/runtime/graphics-cleanup-utils.ts:97-117`. Section 2 item 11.
- Clear diagram labelled the :385 step "Clear selection in output DS". `clearSelectionInDataSources` also clears the origin DS selection, publishes empty selection messages to origin and output DS, and clears `data_s` from the hash. `selection-utils.ts:259`, `:263`, `:268`, with `:205`, `:219`, `:464`, `:475`. Section 2 item 12.
- Clear diagram named only the selection message at :395. A `DataRecordSetChangeMessage(widgetId, RecordSetChangeType.Remove, [outputDS.id])` is published first at :393-394. `selection-utils.ts:393-395`. Section 2 item 13.
- Clear diagram showed only the destroy option. When `destroyOutputDataSources` is false, `outputDS.clearSourceRecords()` runs. `selection-utils.ts:422-425`. Section 2 item 15.
- Entry table: the Query-results-loaded caller passes `alsoPublishToOutputDS = false`, `useGraphicsLayer = true`, `skipOriginDSSelection = true` unconditionally; the spatial note had implied the skip was specific to spatial. `widgets/query-simple/src/runtime/query-result.tsx:598-608`. Section 2 item 25.
- Entry table: the row-click caller passes `alsoPublishToOutputDS = true`, `useGraphicsLayer = false`, `skipOriginDSSelection = !graphicsLayer`. `query-result.tsx:1049-1050`. Section 2 item 26.
- Entry table: the spatial caller is gated on `recordsToDisplay.length > 0 && graphicsLayer && mapView`, and :1259-1261 then calls `outputDS.selectRecordsByIds()` again with `r.getId()` values without `String()` coercion. `widgets/query-simple/src/runtime/query-task.tsx:1230`, `:1259-1261`. Section 2 item 27.
- Entry table: the Clear-results caller passes `useGraphicsLayer: false` and `onDestroyGraphicsLayer: undefined`, so the graphics-layer branch of `clearAllSelectionsForWidget` does not run on that entry. `widgets/query-simple/src/runtime/query-clear-handler.ts:280-290`. Section 2 item 28.
- Flash diagram listed only the widgetId filter. The listener also returns early when `widgetConfigManager.getFlashOnMapIdentify(widgetId)` is false, wraps the DOM work in `requestAnimationFrame`, and observes at threshold 0.5. `query-result.tsx:243`, `:248`, `:267`. Section 2 item 30.
- Flash diagram implied the creator always dispatches. When the composite key is not in the widget's record registry the creator returns a fallback div and no event is dispatched. `widgets/query-simple/src/runtime/result-feature-layer-popup.ts:191-205`. Section 2 item 31.

Left as-is: section 1 rows L28, L140-143, L167, L172, L176-L185 are stale line numbers only (function bodies unchanged); rows L84 and L154-156 were marked could not locate, not drift.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-05.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/runtime/graphics-cleanup-utils.ts` | 284 |
| `widgets/query-simple/src/runtime/graphics-layer-utils.ts` | 572 |
| `widgets/query-simple/src/runtime/graphics-state-manager.ts` | 106 |
| `widgets/query-simple/src/runtime/hash-utils.ts` | 221 |
| `widgets/query-simple/src/runtime/managers/event-manager.ts` | 222 |
| `widgets/query-simple/src/runtime/managers/selection-restoration-manager.ts` | 608 |
| `widgets/query-simple/src/runtime/query-clear-handler.ts` | 327 |
| `widgets/query-simple/src/runtime/query-execution-handler.ts` | 1102 |
| `widgets/query-simple/src/runtime/query-result-item.tsx` | 1206 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-submit-handler.ts` | 351 |
| `widgets/query-simple/src/runtime/query-task-form.tsx` | 1510 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/record-removal-handler.ts` | 597 |
| `widgets/query-simple/src/runtime/result-feature-layer-popup.ts` | 318 |
| `widgets/query-simple/src/runtime/results-management-utils.ts` | 570 |
| `widgets/query-simple/src/runtime/selection-utils.ts` | 521 |
| `widgets/query-simple/src/runtime/simple-list.tsx` | 426 |
| `widgets/query-simple/src/runtime/widget.tsx` | 1716 |
| `widgets/query-simple/tests/selection-utils.test.ts` | 254 |
| `widgets/shared-code/mapsimple-common.ts` | 23 |
| `widgets/shared-code/mapsimple-common/debug-logger.ts` | 245 |
| `widgets/shared-code/mapsimple-common/global-handle-manager.ts` | 307 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |
