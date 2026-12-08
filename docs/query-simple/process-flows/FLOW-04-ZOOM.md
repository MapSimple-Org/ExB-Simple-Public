# FLOW-04: Zoom to Records

## Overview

Zooms the map to the extent of query result records with configurable expansion.
Handles point, polygon, polyline, and multipoint geometries. Single points
receive a fixed-distance buffer before the expansion factor is applied.

**Key files:**
- `query-simple/src/runtime/zoom-utils.ts` — core zoom logic
- `query-simple/src/runtime/managers/use-zoom-to-records.ts` — React hook wrapper
- `query-simple/src/runtime/query-execution-handler.ts` — auto-zoom after query (r024.128, extracted from query-task.tsx)
- `query-simple/src/runtime/query-result.tsx` — zoom on row click
- `query-simple/src/data-actions/zoom-to-action.tsx`: data action module. At c8a281d it has no importer: r028.163 deleted `data-actions/index.tsx` and its `getExtraActions`, which was the only caller of `createZoomToAction` (zoom-to-action.tsx:29). What happens to the file is the owner's call (review item P3-02).

---

## Entry Points

| Trigger | Location | Description |
|---------|----------|-------------|
| Auto-zoom after attribute query | `query-execution-handler.ts:1001` | Calls `zoomToRecords(recordsForZoom)` after results load, gated by `shouldZoom` (:991-993, `runtimeZoomToSelected` override, else `queryItem.zoomToSelected !== false`) and a truthy `dsForZoom` (:999). A rejected zoom dispatches `SET_ZOOM_ERROR` (:1004) and logs `zoom-goTo-error-query` / `zoom-to-records-error` |
| Auto-zoom after spatial query | `query-task.tsx:1302` | `handleExecuteSpatialQuery` (:1088) calls `zoomToRecords(recordsToDisplay)` un-awaited and without try/catch |
| Click result row | `query-result.tsx:1066` | `toggleSelection` (:1026) first adds the record to the selection if it is not already selected (:1050), then zooms only when `zoomOnResultClick` is true; `panOnResultClick` wins when both are true (:1054-1056, pan via `panToRecords`); neither set means popup only (:1082-1091). `openPopupForRecord` runs after the zoom resolves or rejects (:1067-1072) |
| Zoom-to button | `query-result.tsx:1098` | Manual zoom button on result item (`handleZoomToRecord`); the row control renders only when `zoomOnResultClick` is off (query-result-item.tsx:1082, :1168) |
| Zoom data action | `zoom-to-action.tsx:138` | Calls `zoomToRecords(mapView, allRecords)` from zoom-utils directly, no options, so the config-injected buffer and factor do not apply here. No importer at c8a281d (see Key files) |
| Cached extent zoom | `query-result.tsx:684` | Uses pre-cached extent via `expandExtentByFactor()` (`zoomToAllResults`) |

---

## Flow Diagram

```
 Entry Point (query-task / query-result / data-action)
      │
      ▼
 useZoomToRecords(mapView, widgetId)   ← managers/use-zoom-to-records.ts:27
      │  React.useCallback wrapper
      │  Returns async (records, options?) => void
      │
      ▼
 zoomToRecords(mapView, records, options?)   ← zoom-utils.ts:370
      │
      ├── Guard: !mapView || !records → early exit   :375
      │
      ├── Extract extents from records               :404-424
      │   ├── record.getJSAPIGeometry()
      │   ├── Point without .extent?
      │   │   └── YES → new Extent({ x, x, y, y, sr })   :410-418
      │   └── Other type → geom.extent                    :422
      │
      ├── Filter null extents                        :424
      │   └── No extents? → early exit               :433-440
      │
      ├── Single vs Multi extent                     :444-482
      │   ├── Single → use directly                  :446
      │   └── Multiple → union loop                  :464-467
      │       extent = extents[0].clone()
      │       for i in 1..n: extent = extent.union(extents[i])
      │
      ├── Zero-area check                            :490
      │   └── width === 0 || height === 0?
      │       └── YES →   :499 (SR read from mapView.spatialReference :502,
      │           │     no "has SR" guard here; that guard is expandExtentByFactor :223)
      │           ├── isMetricSpatialReference(sr)    :260
      │           │   ├── 3857/102100 → metric (meters)
      │           │   ├── 4326 → metric
      │           │   ├── 2225-2284 → feet (State Plane)
      │           │   └── any other WKID → metric (default)   :284
      │           ├── bufferDist = feet × 0.3048 (metric)
      │           │              or feet directly (feet SR)
      │           └── expandZeroAreaExtent(extent, bufferDist)   :301
      │               center ± bufferDist in all directions
      │
      ├── Apply expansion factor                     :540-552
      │   centerX = (xmin + xmax) / 2
      │   centerY = (ymin + ymax) / 2
      │   halfW = width / 2 × factor
      │   halfH = height / 2 × factor
      │   extent = { center - halfW, center + halfW, ... }
      │
      └── mapView.goTo(extent)                       :615
          └── Store original extent on window        :649-653
              for calibration tool
```

---

## Pre-cached Extent Path

For accumulated results, extent is calculated once when records change, then
reused on subsequent zoom/pan actions:

```
 Records change (widget.tsx:1304, on accumulated-records change)
      │
      ▼
 calculateRecordsExtent(records)             ← zoom-utils.ts:111
      │
      ├── Guard: !records || empty → null    :112
      ├── Extract extents (same as above)    :127-146
      ├── Filter nulls                       :147
      ├── SR Validation Guard                :160-173
      │   └── extents.length > 1?
      │       └── Check all WKIDs match
      │           └── Mismatch → log WARNING (BUG-EXTENT-CACHE-001)
      ├── Union loop                         :176-180
      └── Return raw extent                  :197
           │
           ▼
      Stored as state.resultsExtent (widget.tsx:1304/1324)
           │
           ▼
      On zoom request (zoomToAllResults):
      expandExtentByFactor(resultsExtent, DEFAULT_EXTENT_EXPANSION_FACTOR,
                           mapView.spatialReference)   ← zoom-utils.ts:212
      (call at query-result.tsx:686-690: hardcoded 1.2, no bufferFt;
       configured zoomExpansionFactor / pointZoomBufferFeet are not
       consulted on this path)
           │
           ├── Clone extent                  :218
           ├── Zero-area buffer (if needed)  :223-229
           ├── Apply expansion factor        :232-245
           └── Return expanded extent
                │
                ▼
           mapView.goTo(expandedExtent)      ← query-result.tsx:710
                └── catch logs on TASK and swallows   :719-726
                    (no rethrow, no SET_ZOOM_ERROR)
```

---

## Spatial Reference Safety

**Assumption:** All records share the map's spatial reference. On the attribute
query path, `query-execution-handler.ts:305` passes `outSpatialReference: mapView?.spatialReference`
and `direct-query.ts:147-148` copies that caller-supplied option onto the query when present
(added in r024.111 to fix BUG-EXTENT-CACHE-001). The spatial query path
(`execute-spatial-query.ts:161-173`, `featureLayer.createQuery()` / `queryFeatures(query)`)
does not set it: `grep -n outSpatialReference widgets/query-simple/src/runtime/execute-spatial-query.ts`
returned no lines (exit 1); the same pattern matched `direct-query.ts:148` and
`query-execution-handler.ts:305`.

**Runtime guard:** `calculateRecordsExtent()` checks all extent WKIDs before
union (zoom-utils.ts:160-173). Mismatches are logged but do not block the operation.

**Unit conversion:** Zero-area buffer converts feet to the SR's native unit:
- Web Mercator (3857): 300 ft × 0.3048 = 91.44 m
- State Plane feet (2225-2284): 300 ft used directly

---

## Constants

| Constant | Value | Location | Description |
|----------|-------|----------|-------------|
| `DEFAULT_EXTENT_EXPANSION_FACTOR` | `1.2` | zoom-utils.ts:65 | 20% expansion (10% each side) |
| `DEFAULT_ZERO_AREA_BUFFER_FEET` | `300` | zoom-utils.ts:74 | 600 ft × 600 ft around points |
| `FEET_TO_METERS` | `0.3048` | zoom-utils.ts:77 | Conversion factor |

The hook `useZoomToRecords` (use-zoom-to-records.ts:42-47) injects
`widgetConfigManager.getPointZoomBufferFeet(widgetId)` as `zeroAreaBufferFeet` and
`widgetConfigManager.getZoomExpansionFactor(widgetId)` as `expansionFactor` when the caller
passes none. The first two defaults above apply only when those config values are unset,
or on paths that bypass the hook (the data action and `zoomToAllResults`).

---

## Debug Logging

Filter console by `[QUERYSIMPLE-ZOOM]` to trace `zoomToRecords`. Two pieces of the path log
under other tags: the hook's config read logs on `SETTINGS` (use-zoom-to-records.ts:49), and
`zoomToAllResults` logs only on `TASK` (query-result.tsx:674, :692, :714, :720).

| Event | When |
|-------|------|
| `zoom-start` | Entry with config summary |
| `extents-extracted` | After geometry → extent mapping |
| `extent-calculated-single` / `-union` | After extent calculation |
| `zero-area-check` | Before buffer decision |
| `zero-area-extent-expanded` | After point buffer applied |
| `extent-expanded-by-factor` | After expansion factor applied |
| `calling-mapView-goTo` | Final extent before goTo |
| `extent-coordinates-after-zoom` | Map extent after goTo completes |
| `calculateRecordsExtent-SR-MISMATCH-WARNING` | Mixed SRs detected |

---

## Calibration Tool

After any auto-zoom, run in browser console:
```js
window.__querySimpleCaptureAdjustedExtent()
```
Manually adjust the map, then run again to calculate the optimal expansion factor.
Defined at zoom-utils.ts:735 (`captureAdjustedExtent`).

---

## Test Coverage

`tests/zoom-utils.test.ts` — 18 tests covering:
- `calculateRecordsExtent`: null/empty inputs, point records, polygon records, mixed types, null geometry filtering, logging, SR mismatch warning
- `expandExtentByFactor`: default factor, custom factor, zero-area with metric SR, zero-area with feet SR, no SR provided, factor after buffer

---

*Last updated: r028.118 (2026-06-02) — re-synced all zoom-utils.ts, query-result.tsx, query-execution-handler.ts, and use-zoom-to-records.ts line refs; corrected cached-extent symbol name (state.resultsExtent) and calibration-tool line; drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

Anchors are at c8a281d. The working tree at edit time was ecdb907, which differs from c8a281d only in two `.review/` files, so source anchors are identical. Source: `.review/2026-09-12/flow-drift/FLOW-04.md` (written at c9ab15d), sections 1 and 2.

- Key files, `zoom-to-action.tsx`: the doc called it the data action entry point. At c8a281d `data-actions/index.tsx` is deleted (r028.163) and nothing imports the module. `grep -rn "zoom-to-action" widgets/ --include='*.ts' --include='*.tsx' --include='*.json'` returned no lines (exit 1); `grep -rn createZoomToAction widgets/ --include='*.ts' --include='*.tsx'` excluding the defining file returned no lines (exit 1); `grep -rn getExtraActions widgets/query-simple --include='*.ts' --include='*.tsx' --include='*.json'` hit only the r028.163 note in `version.ts:13` and the comment `query-result.tsx:41`. Positive control: `grep -rn use-zoom-to-records widgets/query-simple/src` matched importers at `query-task.tsx:52` and `query-result.tsx:32`. Disposition of the file is the owner's call (P3-02). Report section 2 item 40.
- Entry Points, auto-zoom: the doc said the call runs after results load, with no gate. Code gates on `shouldZoom` (`query-execution-handler.ts:991-993`) and `dsForZoom` (:999), calls at :1001, and on rejection dispatches `SET_ZOOM_ERROR` (:1004). The report cited :1002; the tree at c8a281d has the call at :1001. Report section 2 items 17-19.
- Entry Points, spatial query: the diagram listed query-task as an entry but the table had no row. Added `query-task.tsx:1302` (`handleExecuteSpatialQuery` at :1088, un-awaited, no try/catch). Report section 2 item 22.
- Entry Points, row click: the doc named `handleRecordClick`. The callback is `toggleSelection` (`query-result.tsx:1026`); `handleRecordClick` appears only inside log strings at :1039 and :1044. Added the selection step (:1050), the `zoomOnResultClick` / `panOnResultClick` gates with pan winning (:1054-1056), the popup-only branch (:1082-1091), and popup-after-zoom (:1067-1072). Report section 1 L23; section 2 items 5, 24-27.
- Entry Points, zoom-to button: added that the row control renders only when `zoomOnResultClick` is off (`query-result-item.tsx:1082`, :1168). Report section 2 item 28.
- Entry Points, data action: the doc said "for external consumers". `zoom-to-action.tsx:138` calls `zoomToRecords(mapView, allRecords)` from zoom-utils directly with no options, bypassing the hook's config injection. Report section 2 item 41.
- Flow diagram, zero-area branch: the doc said "YES + has SR". `zoomToRecords` branches on `isZeroArea` alone (`zoom-utils.ts:499`) and reads `mapView.spatialReference` unconditionally (:502); the `spatialReference` guard exists only in `expandExtentByFactor` (:223). Report section 1 L62.
- Flow diagram, `isMetricSpatialReference`: the doc listed three WKID cases. Any other WKID returns metric (`zoom-utils.ts:284`). Report section 2 item 16.
- Pre-cached path, records change: the doc said "query-task.tsx / widget.tsx". `grep -n calculateRecordsExtent widgets/query-simple/src/runtime/query-task.tsx` returned no lines (exit 1); the same pattern matched `widget.tsx:15` and `widget.tsx:1304`. Report section 1 L92.
- Pre-cached path, `zoomToAllResults` call: the doc showed `expandExtentByFactor(resultsExtent, factor, sr, bufferFt)`. The call at `query-result.tsx:686-690` passes `DEFAULT_EXTENT_EXPANSION_FACTOR` and `mapView.spatialReference` only; configured `zoomExpansionFactor` / `pointZoomBufferFeet` are not read on this path. Its catch (:719-726) logs on `TASK` and swallows, with no `SET_ZOOM_ERROR`. Report section 2 items 30, 31.
- Spatial Reference Safety: the doc said `direct-query.ts` sets `query.outSpatialReference = mapView.spatialReference`. `direct-query.ts:147-148` copies `options.outSpatialReference` when present; the map SR is chosen at `query-execution-handler.ts:305` with optional chaining. `execute-spatial-query.ts` has no `outSpatialReference` (grep command and positive control in the section). Report section 1 L128-130; section 2 item 23.
- Constants: the doc listed only the hardcoded 300 and 1.2. `use-zoom-to-records.ts:42-47` injects the config values when the caller passes none. Report section 2 items 2, 3.
- Debug Logging: the doc said the `ZOOM` filter traces the complete operation. The hook logs its config read on `SETTINGS` (`use-zoom-to-records.ts:49`) and `zoomToAllResults` logs only on `TASK` (`query-result.tsx:674`, :692, :714, :720). Report section 2 items 4, 29.

Left as-is (stale line numbers only, not behavioral): report section 1 rows L22 line ref (now folded into the rewritten row), L26 (`:684`), L121 (`:710`).

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-04.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/data-actions/index.tsx` | 44 |
| `widgets/query-simple/src/data-actions/zoom-to-action.tsx` | 167 |
| `widgets/query-simple/src/runtime/direct-query.ts` | 220 |
| `widgets/query-simple/src/runtime/execute-spatial-query.ts` | 349 |
| `widgets/query-simple/src/runtime/managers/use-zoom-to-records.ts` | 77 |
| `widgets/query-simple/src/runtime/query-execution-handler.ts` | 1102 |
| `widgets/query-simple/src/runtime/query-result-item.tsx` | 1206 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-task-reducer.ts` | 225 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/results-menu.tsx` | 248 |
| `widgets/query-simple/src/runtime/simple-list.tsx` | 426 |
| `widgets/query-simple/src/runtime/widget.tsx` | 1716 |
| `widgets/query-simple/src/runtime/zoom-utils.ts` | 865 |
| `widgets/query-simple/tests/zoom-utils.test.ts` | 316 |
| `widgets/shared-code/mapsimple-common.ts` | 23 |
| `widgets/shared-code/mapsimple-common/debug-logger.ts` | 245 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |

Names in the report not resolved to a scope file: `widget.tsx`, `widgets/query-simple/manifest.json`
