# FLOW-08: Data Sources & Layer Lifecycle

## Overview

Describes the data source chain from configuration through query execution to
result display. Documents two parallel paths for results visualization:
the **LayerList path** (persistent GroupLayer) and the **highlight-only path**
(temporary GraphicsLayer).

**Key files:**
- `query-simple/src/config.ts` -- QueryItemType, UseDataSource, config shape
- `query-simple/src/runtime/query-task.tsx` -- DataSourceComponent usage, output DS lifecycle
- `query-simple/src/runtime/direct-query.ts` -- direct JS API query bypass
- `query-simple/src/runtime/selection-utils.ts` -- origin DS resolution
- `query-simple/src/runtime/graphics-layer-utils.ts` -- GraphicsLayer creation/add for Path 1 (re-exports cleanup functions); the Path 3 GroupLayer is built in `result-feature-layer-factory.ts`
- `query-simple/src/runtime/graphics-cleanup-utils.ts` -- clear/cleanup functions for graphics layers
- `query-simple/src/setting/query-item-main-mode.tsx` -- DS configuration in settings

---

## Data Source Chain

```
 [Settings Panel]
      |
      v
 UseDataSource (config)
      |  (FeatureLayer reference from portal/server)
      |
      v
 DataSourceComponent                 <- query-task.tsx:1363
      |  key={dsRecreationKey}       (r021.51: forced remount pattern)  :1364
      |  useDataSource={useOutputDs}
      |
      +-- onDataSourceCreated        <- :632 (handleOutputDataSourceCreated)
      |   +-- dispatch(SET_OUTPUT_DS, ds)  (r024.127: useState→useReducer)  :633
      |   +-- Execute pending query if queued, inside a
      |       300 ms setTimeout settle timer, then return early
      |
      v
 Output DataSource
      |  ID pattern: {widgetId}_output_{configId}
      |  Generated: query-item-main-mode.tsx:65
      |
      +-- getOriginDataSource()      <- selection-utils.ts:71
      |   +-- Calls outputDS.getOriginDataSources() internally
      |   +-- Typically one FeatureLayerDataSource
      |
      v
 Origin DataSource (FeatureLayerDataSource)
      |
      +-- createJSAPILayerByDataSource()  <- direct-query.ts:107
      |   +-- Creates __esri.FeatureLayer instance
      |
      v
 FeatureLayer (JS API)
      |
      +-- queryFeatures(query)           <- direct-query.ts:142
      |   +-- Returns FeatureSet with graphics
      |   +-- If exceededTransferLimit is flagged, a second
      |       queryFeatureCount with the same where verifies
      |       the truncation (r028.122)
      |
      +-- outputDS.buildRecord(graphic)  <- direct-query.ts:158
      |   +-- Wraps graphic as FeatureDataRecord
      |   +-- Preserves coded domain formatting
      |
      v
 FeatureDataRecord[]
```

---

## Two Parallel Paths: FeatureLayer (LayerList) and Highlight-Only

After query results are obtained, the widget supports two visualization paths,
selected by `config.addResultsAsMapLayer`: Path 3 (FeatureLayer, in LayerList)
when `true`, and Path 1 (highlight-only) when `false` (default). Path 2, a
GraphicsLayer plus LayerList-proxy FeatureLayer, was removed in the Path 2
Removal effort (TODO #24).

```
 Query results (FeatureDataRecord[])
      |
      +-- addResultsAsMapLayer === true ----------------+    <- PATH 3 — FEATURE LAYER (in LayerList)
      |                                                 |
      |   createResultGroupLayer()                      |    <- result-feature-layer-factory.ts
      |   +-- GroupLayer (querysimple-fl-{widgetId})    |
      |   +-- Visible in LayerList widget               |
      |   +-- Native popup/identify via FeatureLayerView|
      |   +-- visibilityMode: 'inherited' cascades      |
      |   |   visibility to per-geometry children       |
      |   +-- title from widgetConfigManager            |
      |                                                 |
      |   getOrCreateFeatureLayer(geomType)             |
      |   +-- Lazy per-geometry FL (point / polyline /  |
      |   |   polygon)                                  |
      |   +-- listMode: 'hide' (only GroupLayer shown   |
      |   |   in LayerList)                             |
      |   +-- legendEnabled: true (toggled false when   |
      |   |   bucket goes empty, r028.086)              |
      |   +-- Concurrent-safe creation lock (r028.084)  |
      |                                                 |
      |   addResultFeatures(groupLayer, records,        |
      |     queryConfigId, widgetId)                    |    <- result-feature-layer-sync.ts
      |   +-- Group records by geometry type            |
      |   +-- applyEdits({addFeatures}) per bucket      |
      |   +-- Auto-enables GroupLayer.visible if user   |
      |   |   toggled it off (r028.081)                 |
      |   +-- Re-enables legendEnabled if hidden        |
      |                                                 |
      |   syncResultFeatureLayers() (widget.tsx)        |
      |   +-- Diffs accumulated records vs the module-  |
      |   |   level key Set (getExistingCompositeKeys)  |
      |   +-- Serialized via async-serializer to        |
      |   |   prevent concurrent interleaving (r028.087)|
      |                                                 |
      +-- addResultsAsMapLayer === false (default) -----+    <- PATH 1 — HIGHLIGHT-ONLY (ephemeral)
      |                                                 |
      |   createOrGetGraphicsLayer()                    |    <- graphics-layer-utils.ts
      |   +-- Simple GraphicsLayer                      |
      |   +-- NOT visible in LayerList                  |
      |   +-- Emptied on clear (layer kept on map);     |
      |   |   destroyed on widget unmount               |
      |                                                 |
      |   addHighlightGraphics(                         |
      |     graphicsLayer, records, mapView)            |
      |   +-- Same symbology logic                      |
      |   +-- Add directly to layer                     |
      |                                                 |
      +------------------------------------------------+
      |
      v
 [Shared path continues]
      |
      +-- selectRecordsInDataSources()     <- selection-utils.ts:107
      |   +-- originDS.selectRecordsByIds()  (skipped on this path:
      |   |   both graphics callers pass skipOriginDSSelection=true,
      |   |   query-result.tsx:607, query-task.tsx:1244)
      |   +-- outputDS.selectRecordsByIds()
      |
      +-- publishSelectionMessage()         <- selection-utils.ts:452
      |   +-- DataRecordsSelectionChangeMessage
      |
      +-- dispatchSelectionEvent()
```

### Path Comparison

| Aspect | Path 3 — FeatureLayer | Path 1 — Highlight-Only |
|--------|----------------------|------------------------|
| Config flag | `addResultsAsMapLayer = true` | `addResultsAsMapLayer = false` (default) |
| Layer type | GroupLayer with per-geometry FeatureLayers | Simple GraphicsLayer |
| LayerList visibility | GroupLayer visible; children hidden | Not visible |
| Native popup/identify | Yes (via FeatureLayerView) | No |
| Persistence | GroupLayer survives clear/re-query; child FeatureLayers are detached and destroyed on clear, recreated lazily on the next add | Emptied on clear, layer kept; destroyed on widget unmount |
| Layer title | From `widgetConfigManager` | N/A |
| Create function | `createResultGroupLayer()` / `getOrCreateFeatureLayer()` | `createOrGetGraphicsLayer()` |
| Cleanup | `destroyResultLayers()` | `cleanupGraphicsLayer()` |

Clear under Path 3 (`clearResultFeatures`, result-feature-layer-sync.ts:382): the child result
FeatureLayers are detached from the GroupLayer synchronously, the ObjectId counter, key Set,
and popup registry are reset, the detached layers are destroyed in a microtask, and the
function returns at :447. The `resetKeyTracking` and `clearRecordRegistry` statements at
:449-453 sit after that return and do not execute. Clear under Path 1
(`clearAnyResultLayerContents`, graphics-cleanup-utils.ts:82) empties the highlight layer and
keeps it on the map; `cleanupGraphicsLayer` (:150) removes and destroys it on unmount.

### Shared Behavior (All Paths)

All paths share these operations:
- Selection propagation to the output data source via `selectRecordsInDataSources()`; origin DS propagation is gated by `skipOriginDSSelection`, which both graphics-path callers set to `true`
- MessageManager selection change messages
- Zoom-to-results behavior
- Results accumulation (merge/dedup/remove)
- Export functionality

Path 1 uses `addHighlightGraphics()` (graphics-layer-utils.ts) for symbology and
graphic building. Path 3 has its own renderer-based symbology
(`buildRendererForGeometryType` in `result-feature-layer-factory.ts`) reading
the same `widgetConfigManager` config values.

---

## Origin DS Resolution

`getOriginDataSource()` (selection-utils.ts:71) resolves the origin data source:

```
 outputDS
      |
      +-- Has getOriginDataSources method?
      |   +-- YES: originDS = getOriginDataSources()[0]
      |   |   +-- Array not empty? -> return originDS
      |   |   +-- Empty array? -> check fallbacks
      |   +-- NO: check fallbacks
      |
      +-- Fallback 1: outputDS.layer exists?
      |   +-- YES -> return outputDS (already origin)
      |
      +-- Fallback 2: outputDS.getLayer exists, or
      |   outputDS.type === 'FEATURE_LAYER'?
      |   +-- YES -> return outputDS (already origin)
      |
      +-- All failed -> return null
```

---

## Query Path Comparison

| Aspect | Direct (USE_DIRECT_QUERY=true) | ExB DataSource |
|--------|-------------------------------|----------------|
| API | `featureLayer.queryFeatures()` | `outputDS.load()` |
| SR fix | `outSpatialReference` set (r024.111) | Not set |
| Memory | +1-14 MB/query | +115 MB/query (leak) |
| Records | `outputDS.buildRecord(graphic)` | Native DS records |
| Default | YES | NO |

See FLOW-02-QUERY-EXECUTION.md for full query path documentation.

---

## Record Key Generation

Records are keyed by composite ID for cross-layer deduplication:

```
key = "${originDSId}_${objectId}"
```

When records span multiple origin data sources (multi-query accumulation),
`__queryConfigId` and `__originDSId` attributes are used to look up the
correct origin DS via DataSourceManager:

```
Record attributes (stamped after query processing in the Add/New mode branches, not by buildRecord):
  __queryConfigId = "config_abc"   -> look up queryConfig -> get useDataSource -> get DS
  __originDSId = "origin_ds_123"   -> look up DS directly via DataSourceManager
```

See FLOW-03-RESULTS-ACCUMULATION.md for full accumulation flow.

---

## DS Lifecycle Events

| Event | Trigger | Location |
|-------|---------|----------|
| DS created | DataSourceComponent mounts | query-task.tsx:632 (handleOutputDataSourceCreated) |
| DS destroyed | Widget unmounts, or an explicit `DataSourceManager.destroyDataSource()` call before recreation | query-submit-handler.ts:233, selection-utils.ts:409; the key change at query-task.tsx:1431 remounts the component |
| DS recreation | Form submit with existing results, or clear with reason `user-trash-click` / `navToForm-clearResults` | `INCREMENT_DS_RECREATION_KEY` dispatched at query-submit-handler.ts:270 and query-clear-handler.ts:293 |
| Selection change | Query results processed | selection-utils.ts:495 (selectRecordsAndPublish) |
| Selection clear | Clear results or widget close; also publishes an empty selection message and removes `data_s` from the URL hash via `history.replaceState` | selection-utils.ts:242 (clearSelectionInDataSources); :263, :268 -> hash-utils.ts:206-212, :29 |

---

*Last updated: r028.118 (2026-06-02) — line-ref accuracy audit; drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

All anchors read from the working tree at c8a281d (`git diff --stat c8a281d -- widgets` printed nothing). Drift report: `.review/2026-09-12/flow-drift/FLOW-08.md`.

- Key files: doc said `graphics-layer-utils.ts` creates the GroupLayer / GraphicsLayer. The file constructs only a GraphicsLayer (`widgets/query-simple/src/runtime/graphics-layer-utils.ts:260`); the GroupLayer constructor call is `new _GroupLayerCtor` at `widgets/query-simple/src/runtime/result-feature-layer-factory.ts:256`. `grep -n GroupLayer` on graphics-layer-utils.ts matched only comments and a re-exported function name (lines 158-568). Report section 1 row 15.
- Pending query after DS creation: doc said the pending query executes. The code runs `handleFormSubmit` inside `setTimeout(..., 300)` and returns early (`widgets/query-simple/src/runtime/query-task.tsx:717-729`). Report section 1 row 37 note, section 2 item 2.
- Direct query: doc did not mention the follow-up count. When `exceededTransferLimit` is flagged, a second `queryFeatureCount` with the same where runs and decides the truncation state (`widgets/query-simple/src/runtime/direct-query.ts:179-197`). Report section 2 item 13.
- Path 3 sync: doc said the diff is against FL state. `getExistingCompositeKeys` returns a copy of the module-level key Set (`widgets/query-simple/src/runtime/result-feature-layer-sync.ts:467-471`), consumed at `widgets/query-simple/src/runtime/widget.tsx:1398-1421`. Report section 1 row 109.
- Path 1 lifetime: doc said the highlight layer is destroyed on widget close/clear. On clear, `clearAnyResultLayerContents` empties the layer and keeps it (`widgets/query-simple/src/runtime/graphics-cleanup-utils.ts:82-102`, called from `widgets/query-simple/src/runtime/query-clear-handler.ts:251`); removal and `destroy()` happen in `cleanupGraphicsLayer` (`graphics-cleanup-utils.ts:150-179`), reached on unmount via `widgets/query-simple/src/runtime/widget.tsx:469` -> `widgets/query-simple/src/runtime/managers/graphics-layer-manager.ts:264`. Report section 1 rows 118-119 and 149.
- Path 3 persistence: doc said Path 3 survives clear. The GroupLayer is kept, but `clearResultFeatures` detaches and destroys the child result FeatureLayers (`result-feature-layer-sync.ts:404-437`, called from `widget.tsx:1388-1389`); the next add recreates them lazily (`result-feature-layer-sync.ts:369-376`). The function returns at `:447`; the statements at `:449-453` follow the return. Report section 1 row 149, section 2 item 21.
- Shared tail: doc listed `originDS.selectRecordsByIds()` as part of the path. Both origin calls are behind `!skipOriginDSSelection` (`widgets/query-simple/src/runtime/selection-utils.ts:155`, `:186`), and both graphics-path callers pass `true` (`widgets/query-simple/src/runtime/query-result.tsx:607`, `widgets/query-simple/src/runtime/query-task.tsx:1244`). Report section 1 rows 132 and 157.
- Origin DS fallback 2: doc said `outputDS.type === 'FeatureLayer'`. The literal is `'FEATURE_LAYER'` and the same condition also accepts a `getLayer` member (`selection-utils.ts:87`). Report section 1 row 186-187.
- Record key attributes: doc said `__queryConfigId` / `__originDSId` are stamped on creation. `buildRecord` at `direct-query.ts:167` stamps nothing (`grep -n '__originDSId\|__queryConfigId' direct-query.ts` returned no match; control: the same pattern matched the sites below). Stamping happens after query processing in the Add and New mode branches (`widgets/query-simple/src/runtime/query-execution-handler.ts:528-529`, `:778-779`; also `execute-spatial-query.ts:329-330`, `tabs/QueryTabContent.tsx:300-303`). The report cited 529-530 and 779-780; the tree reads one line earlier. Report section 1 row 221.
- DS destroyed: doc attributed destruction to the key change. Destruction is an explicit `DataSourceManager.destroyDataSource` call (`widgets/query-simple/src/runtime/query-submit-handler.ts:233`, `selection-utils.ts:409`); the `key={dsRecreationKey}` change at `query-task.tsx:1431` remounts the component. Report section 1 row 235.
- DS recreation triggers: doc said config change or error recovery. `INCREMENT_DS_RECREATION_KEY` is dispatched at `query-submit-handler.ts:270` (submit with existing results) and `query-clear-handler.ts:293` (clear with reason `user-trash-click` or `navToForm-clearResults`, gated at `:277` and `:291`). `grep -rn INCREMENT_DS_RECREATION_KEY runtime` matched only those two dispatch sites plus the reducer (`query-task-reducer.ts:127`, `:193`); no config-change or error-recovery dispatch was found. Report section 1 row 236.
- Selection clear: doc omitted two side effects. `clearSelectionInDataSources` publishes an empty selection message (`selection-utils.ts:263`) and removes `data_s` from the URL hash (`selection-utils.ts:268` -> `:228-229` -> `widgets/query-simple/src/runtime/hash-utils.ts:206-212`, committed by `history.replaceState` at `:29`). Report section 2 item 30.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-08.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/helper-simple/src/config.ts` | 9 |
| `widgets/helper-simple/src/runtime/widget.tsx` | 838 |
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/runtime/direct-query.ts` | 220 |
| `widgets/query-simple/src/runtime/execute-spatial-query.ts` | 349 |
| `widgets/query-simple/src/runtime/graphics-cleanup-utils.ts` | 284 |
| `widgets/query-simple/src/runtime/graphics-layer-utils.ts` | 572 |
| `widgets/query-simple/src/runtime/graphics-state-manager.ts` | 106 |
| `widgets/query-simple/src/runtime/hash-utils.ts` | 221 |
| `widgets/query-simple/src/runtime/managers/event-manager.ts` | 222 |
| `widgets/query-simple/src/runtime/managers/graphics-layer-manager.ts` | 393 |
| `widgets/query-simple/src/runtime/query-clear-handler.ts` | 327 |
| `widgets/query-simple/src/runtime/query-execution-handler.ts` | 1102 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-submit-handler.ts` | 351 |
| `widgets/query-simple/src/runtime/query-task-reducer.ts` | 225 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/query-utils.ts` | 764 |
| `widgets/query-simple/src/runtime/result-feature-layer-factory.ts` | 463 |
| `widgets/query-simple/src/runtime/result-feature-layer-popup.ts` | 318 |
| `widgets/query-simple/src/runtime/result-feature-layer-sync.ts` | 483 |
| `widgets/query-simple/src/runtime/results-management-utils.ts` | 570 |
| `widgets/query-simple/src/runtime/selection-utils.ts` | 521 |
| `widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx` | 504 |
| `widgets/query-simple/src/runtime/widget.tsx` | 1716 |
| `widgets/query-simple/src/setting/query-item-main-mode.tsx` | 421 |
| `widgets/query-simple/src/utils/async-serializer.ts` | 24 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |
