# FLOW-03: Results Accumulation

## Overview

Manages how query results are combined across multiple queries. Three modes
determine whether new results replace, add to, or subtract from existing results.
The `SelectionType` enum itself has five members (`config.ts:15-21`, including
`SubsetSelection` and `SwitchSelection`); the runtime branches on three of them
(query-execution-handler.ts:430, 571, 765).

**Key files:**
- `query-simple/src/runtime/results-management-utils.ts` — merge/remove/key logic
- `query-simple/src/runtime/query-execution-handler.ts` — results mode orchestration (r024.128, extracted from query-task.tsx)
- `query-simple/src/runtime/record-removal-handler.ts` — individual X-button removal (r024.131, extracted from query-result.tsx)
- `query-simple/src/config.ts` — `SelectionType` enum

---

## Results Modes

| Mode | Enum | Behavior |
|------|------|----------|
| New Selection | `NewSelection` | Replace all existing results with new query results |
| Add to Selection | `AddToSelection` | Merge new results into existing, deduplicate by key |
| Remove from Selection | `RemoveFromSelection` | Remove matching results from existing accumulation |

---

## Consumers

| Consumer | Location | Notes |
|----------|----------|-------|
| Query execution | `query-execution-handler.ts` | Standard attribute/spatial queries via configured outputDS |
| Spatial query execution | `handleExecuteSpatialQuery` in `query-task.tsx` | Spatial queries against target layers; records stamped in `execute-spatial-query.ts:329-331` with `__queryConfigId` (the `configId` of the `isSpatialResultDefault` query item matching the layer, map built at query-task.tsx:1116-1124; `'spatial'` is the fallback when none matches), `__originDSId` (the target layer DS id), and `__spatialLayerTitle` |

Both consumers call `mergeResultsIntoAccumulated` and `removeResultsFromAccumulated`, with
two differences. The attribute path passes `queryItems` as the fourth merge argument
(query-execution-handler.ts:448-453), which enables the `__queryConfigId` lookup for existing
keys; the spatial path passes three arguments (query-task.tsx:1197-1199), so that lookup is
skipped and every existing key falls through to `getRecordKey(record, outputDS)`
(results-management-utils.ts:175). In New mode the attribute path calls `clearResult()`
unconditionally (query-execution-handler.ts:232-238); the spatial path calls it only when
`existingRecords.length > 0` (query-task.tsx:1191-1193). A third caller,
`handleResultsModeChange` in `tabs/QueryTabContent.tsx:268-273`, merges the current results
into the accumulation when the user switches from New to Add or Remove mode.

---

## Flow Diagram

```
 Query completes with result.records
      │                               ← query-execution-handler.ts:355-356
      │
      ├── NewSelection ──────────────────────────────┐
      │   recordsToDisplay = result.records          │
      │   (clearResult() was called before query)    │ ← query-execution-handler.ts:232-239
      │                                              │
      ├── AddToSelection ────────────────────────────┤
      │   │                                          │
      │   ▼                                          │
      │   mergeResultsIntoAccumulated(               │
      │     outputDS, newRecords, existingRecords)    │ ← query-execution-handler.ts:437
      │                ← results-management-utils.ts:121
      │   │                                          │
      │   ├── Build existing keys Set                │ :137-177
      │   │   ├── Check __queryConfigId attribute    │ :145
      │   │   ├── Look up origin DS via DSManager    │ :158
      │   │   └── Fallback: use outputDS             │ :175
      │   │                                          │
      │   ├── For each new record:                   │ :184-196
      │   │   ├── Generate key via getRecordKey()    │ :185
      │   │   ├── Key exists? → duplicateRecordIds   │ :188-190
      │   │   └── Key new? → uniqueNewRecords        │ :192-194
      │   │                                          │
      │   └── Return {                               │ :210-214
      │         mergedRecords: [...existing, ...new], │
      │         addedRecordIds,                      │
      │         duplicateRecordIds                   │
      │       }                                      │
      │   │                                          │
      │   ├── All duplicates? → show alert           │ ← query-execution-handler.ts:474-475
      │   └── recordsToDisplay = mergedRecords       │
      │                                              │
      ├── RemoveFromSelection ───────────────────────┤
      │   │                                          │
      │   ▼                                          │
      │   removeResultsFromAccumulated(              │
      │     outputDS, recordsToRemove, existing)     │
      │                ← results-management-utils.ts:230
      │   │                                          │
      │   ├── Empty existing? → return []            │ :236
      │   ├── Empty toRemove? → return existing      │ :245
      │   ├── Build removeKeys Set                   │ :255-257
      │   └── Filter: keep records not in removeKeys │ :263-272
      │                                              │
      └─────────────────────────────────────────────-┘
      │
      ▼
 Update widget state with recordsToDisplay
 dispatch(SET_RESULT_COUNT) → dispatch(SET_STAGE, 1) → auto-zoom
      │
      ▼
 See FLOW-04-ZOOM.md
```

Branches on the attribute path that the diagram does not draw
(`query-execution-handler.ts`):

- `existingRecords` for Add and Remove comes from the `accumulatedRecords` prop, falling back
  to `outputDS.getSelectedRecords()` when the prop is empty (:204).
- Add mode with zero query results keeps the existing accumulation as `recordsToDisplay`
  (:561-565). Added records (not duplicates) are then stamped with `__queryConfigId` and
  `__originDSId` (:526-530).
- Remove mode with no accumulated records sets `recordsToDisplay = []` before the utility is
  called (:596-604); with zero query results it keeps the existing accumulation (:745-750).
  After `removeResultsFromAccumulated` (:606-610) the handler also calls
  `removeRecordsFromOriginSelections(widgetId, result.records, outputDS, undefined, undefined,
  existingRecordsForMerge)` (:639-646) and `removeHighlightGraphics(graphicsLayer,
  removedRecordIds, result.records)` (:653-654).
- New mode stamps `__queryConfigId` and `__originDSId` on every record (:777-780).

---

## Record Key Generation

`getRecordKey()` (results-management-utils.ts:22) creates a composite key:

```
key = "${originDSId}_${objectId}"
```

This ensures uniqueness across layers. Two records with objectId `2` from
different layers produce different keys (`trails_ds_2` vs `parcels_ds_2`).

**Origin DS resolution priority** (results-management-utils.ts:26-29):
1. `__originDSId` attribute stamped on the record, when present
2. `outputDS.getOriginDataSources()[0].id`
3. `outputDS.id`, when neither of the above is available

---

## Cross-Layer Deduplication (r021.87)

When records come from different queries (different origin data sources),
`mergeResultsIntoAccumulated` uses `__queryConfigId` attributes stamped on
records to look up the correct origin DS:

```
Record attributes:
  __queryConfigId = "config_abc"  → look up queryConfig → get useDataSource → get DS
  __originDSId = "origin_ds_123"  → read by getRecordKey() as the key prefix (no DSManager lookup)
```

This prevents false duplicates when different layers share objectId values.

Inside `mergeResultsIntoAccumulated` the `__queryConfigId` lookup runs only when the optional
`queries` argument is supplied (results-management-utils.ts:148); `__originDSId` reaches the
merge only through `getRecordKey()` (:27). The DataSourceManager lookup of `__originDSId`
belongs to `removeRecordsFromOriginSelections` (:361-371). The attributes are stamped by the
callers, not by the merge: query-execution-handler.ts:526-530 (Add, added records only) and
:777-780 (New), execute-spatial-query.ts:329-330 (spatial), and
tabs/QueryTabContent.tsx:298-304 (mode switch, records lacking them).

---

## Two Parallel Visualization Paths

After accumulation logic completes, results are visualized through one of two
paths, selected by `config.addResultsAsMapLayer`:

- **Path 3 (FeatureLayer)** when `addResultsAsMapLayer === true`: a GroupLayer of
  per-geometry FeatureLayers, visible in the LayerList with native popup/identify.
- **Path 1 (highlight-only)** when `addResultsAsMapLayer === false` (default):
  ephemeral highlight graphics on a GraphicsLayer, not in the LayerList.

The accumulation logic (merge, dedup, remove) is identical across both paths; only
the layer type, persistence, and capabilities differ. (Path 2, a GraphicsLayer plus
LayerList-proxy FeatureLayer, was removed in the Path 2 Removal effort, TODO #24.)

```
 recordsToDisplay (from merge/replace/filter above)
      |
      +-- addResultsAsMapLayer === true ----------------+    PATH 3 — FEATURE LAYER (in LayerList)
      |   GroupLayer with per-geometry-type             |
      |   client-side FeatureLayer children             |
      |   (one each for point / polyline / polygon)     |
      |   +-- Visible in LayerList widget               |
      |   +-- Native popup/identify via FeatureLayerView|
      |   +-- Persistent across queries; features added |
      |       via applyEdits() in batches               |
      |   +-- createResultGroupLayer() / getOrCreate-   |    <- result-feature-layer-factory.ts
      |       FeatureLayer()                            |
      |   +-- syncResultFeatureLayers() diffs records   |    <- widget.tsx, serialized via
      |       and applies adds/removes                  |       async-serializer (r028.087)
      |   +-- Empty per-geometry FL has legendEnabled   |
      |       toggled to false; re-enabled on add       |       (r028.086)
      |   +-- GroupLayer auto-enabled to true if user   |
      |       toggled it off and runs a new query       |       (r028.081)
      |   +-- Popup auto-closed when user toggles       |
      |       GroupLayer off in LayerList               |       (r028.082)
      |                                                 |
      +-- addResultsAsMapLayer === false (default) -----+    PATH 1 — HIGHLIGHT-ONLY (ephemeral)
      |   Simple GraphicsLayer                          |
      |   +-- NOT visible in LayerList                  |
      |   +-- Temporary, destroyed on clear             |
      |   +-- createOrGetGraphicsLayer()                |
      |   +-- addHighlightGraphics(                     |
      |       graphicsLayer, records,                   |
      |       mapView)                                  |
      |                                                 |
      +-------------------------------------------------+
      |
      v
 Selection on the outputDS  [differs per caller]
      +-- attribute path (query-execution-handler.ts):
      |   dsToUse.selectRecordsByIds()                  <- :829 (Remove), :906 (Add/New)
      |   dispatchSelectionEvent()                      <- :910
      |   (origin DS selection removed, comment at :900)
      |   Path 1 graphics are added by the records effect in
      |   query-result.tsx:598-608 via selectRecordsAndPublish()
      |   with skipOriginDSSelection = true
      +-- spatial path (query-task.tsx:1235-1245):
          selectRecordsAndPublish(..., skipOriginDSSelection = true)
          -> selectRecordsInDataSources()               <- selection-utils.ts:506
             outputDS.selectRecordsByIds()              <- :218-219
             (originDS.selectRecordsByIds() at :156 and :205
              is skipped when skipOriginDSSelection is true)
          -> publishSelectionMessage()                  <- :507
```

See FLOW-08-DATA-SOURCES.md for the full comparison table.

---

## Individual Record Removal

When a user clicks the X button on a result row:

```
 X button click
      │
      ▼
 removeRecord(data)                          ← query-result.tsx:1113
      │   (thin wrapper → delegates to executeRemoveRecord)
      │                          ← record-removal-handler.ts (r024.131)
      │
      ├── mapView.popup.close() if visible        ← record-removal-handler.ts:91-92
      ├── removeRecordIdFromHashParams(dataId)    ← :111
      ├── removeRecordIdFromDataS(dataId, widgetId) ← :112
      ├── setQueryData(filter by id + configId)   ← :152
      │
      ▼
 removeRecordsFromOriginSelections(          ← results-management-utils.ts:306
   called at record-removal-handler.ts:213-220 with
   useGraphicsLayer and graphicsLayer undefined
   widgetId, recordsToRemove, outputDS,
   useGraphicsLayer?, graphicsLayer?, accumulatedRecords?)
      │
      ├── Remove from graphics layer (if using)  :332-353
      │   └── removeHighlightGraphics(layer, ids, records)
      │       (not taken from this caller; useGraphicsLayer is undefined)
      │
      ├── Group records by origin DS             :356-422
      │   ├── Primary: __originDSId attribute → DSManager lookup  :367-371
      │   ├── Fallback: .dataSource property → getOriginDataSources  :374-380
      │   └── Final: outputDS.getOriginDataSources()  :383-402
      │
      ├── For each origin DS:                    :435-end
      │   ├── Get current IDs                    :441
      │   │   └── originDS.getSelectedRecordIds()
      │   │       (r027.010: ID-based — records not available in 1.20)
      │   ├── Build recordIdsToRemove Set        :444
      │   │   └── String(r.getId()) for type-safe comparison
      │   ├── Filter: keep IDs not in remove set :447
      │   │   └── currentSelectedIds.filter(id => !recordIdsToRemove.has(String(id)))
      │   ├── originDS.selectRecordsByIds(remainingIds, [])  :483
      │   │   (r027.010: empty records array — 1.20 only stores IDs)
      │   └── Publish DataRecordsSelectionChangeMessage
      │
      └── back in executeRemoveRecord:
          ├── removeHighlightGraphics(graphicsLayer, [dataId], [data])  ← record-removal-handler.ts:312
          ├── outputDS.selectRecordsByIds(recordIds, updatedSelectedDatas)  ← :429-430
          └── dispatch CustomEvent 'querysimple-selection-changed'  ← :456
```

---

## Test Coverage

`tests/results-management-utils.test.ts` — 17 tests:
- `getRecordKey` (7): origin DS key, fallback to outputDS, plus __originDSId-preference cases (r025)
- `mergeResultsIntoAccumulated` (4): merge with dedup, empty new, empty existing, all duplicates
- `removeResultsFromAccumulated` (4): remove matching, empty existing, empty toRemove, remove all
- `removeRecordsFromOriginSelections` (2): group by origin + update, empty input

---

*Last updated: r028.118 (2026-06-02) — line-ref accuracy audit: resynced results-management-utils.ts / query-execution-handler.ts / query-result.tsx line numbers and test counts to current code; drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

Anchors are path:line at c8a281d (working tree identical to that commit for `widgets/` and the flow docs). Rows refer to `.review/2026-09-12/flow-drift/FLOW-03.md`.

- Overview said three modes and pointed at the `SelectionType` enum. The enum has five members; the runtime branches on three. `widgets/query-simple/src/config.ts:15-21`; `runtime/query-execution-handler.ts:430, 571, 765`. `grep -rn 'SubsetSelection\|SwitchSelection' widgets/query-simple/src` did not find either name outside `config.ts:19-20` (positive control: `SelectionType.NewSelection`, 28 hits). Section 1 row L5-6.
- Consumers table said spatial records are stamped `__queryConfigId = 'spatial'`. Stamping lives in `runtime/execute-spatial-query.ts:329-331`; the value is the matching `isSpatialResultDefault` item's `configId` (map built at `runtime/query-task.tsx:1116-1124`) with `'spatial'` as the fallback, and `__originDSId` is stamped too. Section 1 row L31.
- Consumers prose said both consumers use merge/remove identically. The attribute path passes `queryItems` (`query-execution-handler.ts:448-453`), the spatial path does not (`query-task.tsx:1197-1199`), so the spatial path always keys via `results-management-utils.ts:175`; spatial New mode clears only when existing records are present (`query-task.tsx:1191-1193`) where the attribute path clears unconditionally (`query-execution-handler.ts:232-238`); a third merge caller exists at `runtime/tabs/QueryTabContent.tsx:268-273`. Section 1 row L33-34, section 2 items 44 and 72.
- Flow diagram omitted the existing-records fallback and the zero-result and Remove-mode side effects on the attribute path. Added as prose after the diagram. `query-execution-handler.ts:204, 561-565, 526-530, 596-604, 745-750, 639-646, 653-654, 777-780`. Section 2 items 4, 10, 14, 17, 19, 20, 24, 26.
- Record key priority listed origin DS then outputDS. A stamped `__originDSId` is checked first. `results-management-utils.ts:26-29`. Section 1 row L109-111.
- Cross-layer dedup said `__originDSId` is looked up directly via DataSourceManager. Inside `mergeResultsIntoAccumulated` (`results-management-utils.ts:121-215`) `grep -n '__originDSId' widgets/query-simple/src/runtime/results-management-utils.ts` returned hits only at :26, :27, :292, :300, :361, :366; the attribute reaches merge through `getRecordKey()` (:27) with no DSManager call, the `__queryConfigId` lookup is gated on the optional `queries` argument (:148), and the DSManager lookup is in `removeRecordsFromOriginSelections` (:361-371). Stamping sites added: `query-execution-handler.ts:526-530, 777-780`; `execute-spatial-query.ts:329-330`; `QueryTabContent.tsx:298-304`. Section 1 row L124, section 2 items 65-66.
- Two Paths diagram said both paths converge on `selectRecordsInDataSources()` calling `originDS.selectRecordsByIds()` and `publishSelectionMessage()`. The attribute path calls `dsToUse.selectRecordsByIds` (`query-execution-handler.ts:829, 906`) and `dispatchSelectionEvent` (:910) with origin DS selection removed (:900); `grep -n 'selectRecordsInDataSources\|selectRecordsAndPublish' widgets/query-simple/src/runtime/query-execution-handler.ts` returned no hits (positive control: same pattern hit `query-result.tsx:598` and `query-task.tsx:1235`). The spatial path (`query-task.tsx:1235-1245`) and the Path 1 records effect (`query-result.tsx:598-608`) pass `skipOriginDSSelection = true`, so `selection-utils.ts:156, 205` are skipped; `publishSelectionMessage` is called from `selectRecordsAndPublish` (`selection-utils.ts:507`), not from `selectRecordsInDataSources`. Section 1 row L179-182, section 2 item 73.
- Individual Record Removal drew `removeRecordsFromOriginSelections` as the step after `removeRecord`. `executeRemoveRecord` closes the popup (`runtime/record-removal-handler.ts:91-92`), edits the hash (:111-112), and filters `queryData` (:152) first; the call at :213-220 passes `undefined` for `useGraphicsLayer` and `graphicsLayer`, so the utility's graphics branch (`results-management-utils.ts:332`) is not taken and graphics are removed at :312; then `outputDS.selectRecordsByIds` (:429-430) and the `querysimple-selection-changed` event (:456). Section 1 rows L202-204 and L206-207, section 2 items 53-54, 56-57, 59, 61-62.
- Report line numbers that the tree placed differently: merge call 448 (report 449), remove call 606 (report 607), `removeRecordsFromOriginSelections` call 639 (report 640), mode fork 430/571/765 (report 431/572/766). The report cited the first argument line; the doc uses the identifier line.


## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-03.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/runtime/direct-query.ts` | 220 |
| `widgets/query-simple/src/runtime/execute-spatial-query.ts` | 349 |
| `widgets/query-simple/src/runtime/graphics-layer-utils.ts` | 572 |
| `widgets/query-simple/src/runtime/hash-utils.ts` | 221 |
| `widgets/query-simple/src/runtime/managers/event-manager.ts` | 222 |
| `widgets/query-simple/src/runtime/managers/graphics-layer-manager.ts` | 393 |
| `widgets/query-simple/src/runtime/query-clear-handler.ts` | 327 |
| `widgets/query-simple/src/runtime/query-execution-handler.ts` | 1102 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/query-utils.ts` | 764 |
| `widgets/query-simple/src/runtime/record-removal-handler.ts` | 597 |
| `widgets/query-simple/src/runtime/result-feature-layer-factory.ts` | 463 |
| `widgets/query-simple/src/runtime/result-feature-layer-sync.ts` | 483 |
| `widgets/query-simple/src/runtime/results-management-utils.ts` | 570 |
| `widgets/query-simple/src/runtime/selection-utils.ts` | 521 |
| `widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx` | 504 |
| `widgets/query-simple/src/runtime/widget.tsx` | 1716 |
| `widgets/query-simple/src/utils/async-serializer.ts` | 24 |
| `widgets/query-simple/tests/results-management-utils.test.ts` | 311 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |
