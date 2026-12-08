# FLOW-18: Pan To

Pan To centers the map on the results without changing the zoom level. There are two live paths:
the user-facing results-menu item, which reuses the cached results extent, and a programmatic hook
that computes the extent from records on demand. The deprecated `pan-to-action.tsx` DataAction is
not on either path.

## Entry points

| Trigger | Where | What |
|---|---|---|
| A. Results menu "Pan to" | `runtime/results-menu.tsx` (handlePanToClick) | `mapView.goTo({ center: resultsExtent.center }, { animate: true, duration: 500 })` |
| B. Programmatic pan | `runtime/managers/use-zoom-to-records.ts` (`usePanToRecords(mapView)`) | returns a callback that calls `panToRecords(mapView, records)` in `zoom-utils.ts` |

Path B callers: `query-result.tsx` binds the hook as `panToRecordsHook` (line 161) and calls it from the
result row click when `panOnResultClick === true` (lines 1055, 1073-1081, popup opened in both `.then` and
`.catch`) and from `handlePanToRecord` (lines 1105-1109), which reaches `query-result-item.tsx` as `onPanTo`
(line 1255). `query-result-item.tsx` `handlePanTo` (lines 569-574) fires it from an inline button (line 1094)
and a menu item (line 1179), both gated by `onPanTo && !panOnResultClick`. `query-task.tsx` binds
`useZoomToRecords` only and is not a Path B caller.

## Call chain

```
A. User clicks "Pan to"                     <- results-menu.tsx
     read propsRef.current: mapView, resultsExtent   (resultsExtent is computed and stored in widget.tsx state by handleAccumulatedRecordsChange; query-result.tsx only receives and forwards it as a prop)
     if no extent or no mapView: log -skipped, return
     mapView.goTo({ center: resultsExtent.center }, animate 500ms)

B. usePanToRecords(mapView)(records)         <- managers/use-zoom-to-records.ts
     panToRecords(mapView, records)           <- zoom-utils.ts
       early exit if no mapView or no records
       extent = calculateRecordsExtent(records)     shared with zoom (FLOW-04), includes SR handling
       mapView.goTo({ center: extent.center }, animate 500ms)
```

## Branches

- A skips silently (with a debug event) when there is no cached extent yet or no map view.
- B exits early when records are empty or the extent cannot be computed (no record yields an extent).
  Mixed spatial references do not null the extent: `calculateRecordsExtent` logs
  `calculateRecordsExtent-SR-MISMATCH-WARNING` and proceeds to the union.
- Neither path changes scale; both animate for 500 ms.
- A rejected `goTo` behaves differently per path. B wraps it in try/catch, logs `pan-goTo-error`, and
  swallows it, so the hook's promise resolves. A has no try/catch; a rejection propagates out of the
  `onClick` handler.

## Data boundaries on this path (for the review)

- The center comes from record geometries (external data) via the extent union. The numeric path is
  the same one FLOW-04 documents, including its spatial-reference validation; review it there once.
- No user-typed input reaches this path.

## Not on this path

`data-actions/pan-to-action.tsx` is marked `@deprecated r024.75` in its own header and has no importers.
Its `handlePanTo` / `panToRecords` were unrelated to the live `panToRecords` in `zoom-utils.ts`. Removed in r028.162.

## Debug

`?debug=DATA-ACTION`: `resultsMenu-panTo-clicked`, `-skipped`, `-executing`, `-complete`.
`?debug=ZOOM`: `pan-early-exit`, `pan-no-extent`, `pan-complete`, `pan-goTo-error`. Path B also emits
the `calculateRecordsExtent-*` events from the shared extent helper: `-early-exit`, `-start`, `-no-extents`,
`-SR-MISMATCH-WARNING`, `-complete`.

## Corrections applied 2026-09-12 (flow drift verification)

Docs-only, no code change. Anchors are working-tree lines at c8a281d (`git diff --stat c8a281d HEAD -- widgets docs/query-simple/process-flows` printed nothing). Source: `.review/2026-09-12/flow-drift/FLOW-18.md`.

- Doc said the results extent is cached by `query-result.tsx`. The code computes it in `widget.tsx` `handleAccumulatedRecordsChange` (widget.tsx:1265, :1304 `calculateRecordsExtent(records)`) and stores it via setState (widget.tsx:1322-1324); `query-result.tsx` receives it as a prop (query-result.tsx:87, :157). Report section 1, doc-line-19 row. The report's second instance (its doc-line-59 row) was in the old files list, since replaced by the regenerated review index; `grep -n "owns the cached" FLOW-18-PAN-TO.md` returned nothing.
- Doc said B's extent fails on "mixed or missing geometry". `calculateRecordsExtent` returns null only when no extents remain (zoom-utils.ts:149-155); a spatial-reference mismatch logs a warning (zoom-utils.ts:160-173) and the union proceeds (zoom-utils.ts:176-180). Report section 1, doc-line-33 row.
- Doc did not describe goTo failure handling. B catches, logs `pan-goTo-error`, and swallows (zoom-utils.ts:702-708). A has no try/catch around `await mapView.goTo` (results-menu.tsx:147-152); `grep -c "try {" results-menu.tsx` returned 0, positive control on zoom-utils.ts returned 2. Report section 2, Path A third bullet and Path B last bullet.
- Debug list omitted `pan-goTo-error` (zoom-utils.ts:704) and the five `calculateRecordsExtent-*` events (zoom-utils.ts:114, :122, :151, :165, :183). Report section 1 doc-line-50 row and section 2 Path B second bullet.
- Doc named "a programmatic hook" without its callers. Added `query-result.tsx` (:161, :1055-1056, :1073-1081, :1105-1109, :1255) and `query-result-item.tsx` (:569-574, :1094, :1179). Report section 2, "Callers of Path B" list.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-18.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5). A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/runtime/managers/use-zoom-to-records.ts` | 77 |
| `widgets/query-simple/src/runtime/query-result-item.tsx` | 1206 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-task-list.tsx` | 610 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/results-menu.tsx` | 248 |
| `widgets/query-simple/src/runtime/widget.tsx` | 1716 |
| `widgets/query-simple/src/runtime/zoom-utils.ts` | 865 |
| `widgets/query-simple/src/version.ts` | 18 |
| `widgets/shared-code/mapsimple-common/debug-logger.ts` | 245 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |

Names in the report not resolved to a scope file: `git show c9ab15d^:widgets/query-simple/src/data-actions/pan-to-action.tsx`
