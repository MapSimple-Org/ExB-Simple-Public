# FLOW-15: Hover Preview (Pin + Feature Highlight)

## Overview

When the cursor enters a result row, QuerySimple draws two map cues for that
record and holds them for as long as the pointer stays on the card:

1. **Hover preview pin** -- an animated CIM teardrop that drops onto the
   record's label point (existing feature, `hoverPinColor`).
2. **Hover feature highlight** -- the record's own geometry drawn as an overlay
   so the feature stands out from its neighbors (r028.123+, `hoverHighlightColor`).

Both cues are `Graphic`s on `mapView.graphics`, the map-level overlay that
always renders above all layers. Each has its own on/off toggle, so a deployer
can run pin only, highlight only, or both. Both default ON. The highlight is
**path-independent** (works in Path 1 and Path 3) because it draws the record's
already-resolved geometry rather than highlighting a results layer.

**Key files:**
- `query-simple/src/runtime/query-result-item.tsx` -- `handleMouseEnter` (debounce, geometry, highlight + pin), `handleMouseLeave`, `handleClickResultItem`, unmount cleanup, `buildHoverHighlightSymbol`, `createCIMPinSymbolData`, config reads
- `query-simple/src/runtime/simple-list.tsx` -- `hideHoverPins` (bulk-hide on pointerleave/scroll), passes `mapView` to each item (`simple-list.tsx:377`). That `mapView` originates in `widget.tsx:1571` and `:1656` as `this.mapViewRef.current || undefined` and is threaded down through `query-task.tsx:1839, 1904`, `query-result.tsx:1214, 1258`, and `query-task-list.tsx:580`
- `shared-code/mapsimple-common/widget-config-manager.ts` -- `getHoverPinColor` / `getHoverHighlightColor` / `getHoverPinEnabled` / `getHoverHighlightFeature`
- `query-simple/src/config.ts` -- `hoverPinColor` / `hoverPinEnabled` / `hoverHighlightColor` / `hoverHighlightFeature`

**Related:** the geometry-overlay decision and rollout are in
`docs/specs/HOVER_HIGHLIGHT_SPEC.md` (TODO #34).

---

## Entry Points

| Trigger | Location | Description |
|---------|----------|-------------|
| Pointer enters a result card | `query-result-item.tsx:624` | `handleMouseEnter` -- 100ms debounce, then draw highlight + pin |
| Pointer leaves a result card | `query-result-item.tsx:886` | `handleMouseLeave` -- cancel animation/timeout, hide both cues |
| Card clicked | `query-result-item.tsx:522` | `handleClickResultItem` -- hide both cues before firing `onClick`. Returns early, hiding nothing, when the click target is inside `.result-actions-menu` or `.result-actions-toggle` (`:524-526`). Also reached from the keyboard: `onKeyUp` on Enter or Space calls the same handler (`:576-582`), so keyboard activation hides both cues and fires `onClick` |
| Pointer leaves the list / list scrolls | `simple-list.tsx:281` / `:280` | `onPointerLeave` is bound directly to `hideHoverPins`; `onScroll` is bound to `handleScroll` (`:271`), which calls `onScrollContainer` and then `hideHoverPins` (`:272-273`). Either way `hideHoverPins` bulk-hides this widget's cues |
| Item unmounts, or `mapView` / `recordId` changes | `query-result-item.tsx:585` | cleanup effect removes both graphics from `mapView.graphics`. Its deps are `[mapView, recordId]` (`:636`), so the cleanup body also runs when either changes, not only on unmount; the refs are nulled and the next hover recreates both graphics |

Line-number note (2026-09-12): every `query-result-item.tsx` anchor written at r028.125 is 19 lines lower in the file at c8a281d (`handleMouseEnter` is at `:643`, `handleMouseLeave` at `:905`, `memoizedSymbolData` at `:479`, `hoverHighlightRgb` at `:491`). Anchors in rows and diagrams not otherwise corrected below still carry the r028.125 numbers.

---

## Config Gating and Colors

Each cue has an independent enable toggle and an independent color. All four are
read through the `widgetConfigManager` singleton (per the runtime config rule),
not Redux. The enable toggles default ON via `config?.x !== false`, so an unset
or pre-Phase-3 config gets both cues.

| Config field | Getter | Default | Effect |
|--------------|--------|---------|--------|
| `hoverPinEnabled` | `getHoverPinEnabled(widgetId)` | `true` | Show the teardrop pin (Phase 3, r028.125) |
| `hoverPinColor` | `getHoverPinColor(widgetId)` | `#EA4335` | Pin fill color |
| `hoverHighlightFeature` | `getHoverHighlightFeature(widgetId)` | `true` | Show the geometry highlight (Phase 3, r028.125) |
| `hoverHighlightColor` | `getHoverHighlightColor(widgetId)` | `#EA4335` | Highlight line/outline/ring color (Phase 2, r028.124) |

The default highlight color matches the pin (`#EA4335`) so the two cues read as
one signal, and stays clear of the magenta selection highlight (`#DF00FF`) on
both hue and treatment. The Settings panel exposes a Switch for each enable
toggle and a color picker for each color, in the same Display / Graphics area.

The colors are read into memoized RGB. `hoverHighlightRgb` (`query-result-item.tsx:472`)
feeds `buildHoverHighlightSymbol`; the pin's `memoizedSymbolData`
(`query-result-item.tsx:460`) rebuilds the CIM JSON only when `hoverPinColor`
changes. The highlight symbol is **re-applied on every show**, so a configured
color change takes effect on the next hover with no refresh.

---

## Highlight Symbol by Geometry Type

`buildHoverHighlightSymbol(geometryType, rgb)` (`query-result-item.tsx:31`)
returns plain symbol JSON (no new imports), keyed on the geometry type:

| Geometry | Symbol |
|----------|--------|
| `polyline` | `simple-line`, 4px, full-opacity color |
| `polygon` / `extent` | `simple-fill`, faint fill (alpha 0.15) + 3px outline |
| `point` / `multipoint` (default) | `simple-marker` circle, transparent fill + 3px ring, size 16 |

---

## Flow Diagram

```
 Pointer enters result card
      |
      v
 handleMouseEnter()                              <- query-result-item.tsx:624
      |
      +-- mapView missing? --> return (no-op)
      |
      +-- clear pending hover timeout
      |
      +-- setTimeout(100ms debounce) -----------------+
                                                       |
                                                       v
                            geometry = data.getJSAPIGeometry()
                                                       |
                            no geometry? --> log + return
                                                       |
              +----------------------------------------+
              |                                        |
   hoverHighlightEnabled?                    hoverPinEnabled?
   (getHoverHighlightFeature)               (getHoverPinEnabled)
              |                                        |
   YES                                       NO --> return (skip pin)
              |                                        |
   first hover?                              YES
   +-- new Graphic(geometry,                          |
   |     buildHoverHighlightSymbol(type,rgb),   labelPoint =
   |     {__hoverHighlight:true,__widgetId})    labelPointOperator.execute(geometry)
   |   mapView.graphics.add(...)                       |
   +-- reuse: re-apply symbol, visible = true   no labelPoint? --> return
              |                                        |
              v                                deep-copy memoizedSymbolData
   highlight overlay on map                    (every pin show, before the branch)
   (added BEFORE the pin, so                           |
    the pin renders on top)                    first hover?
                                                 +-- new Graphic(labelPoint, cimSymbol,
                                                 |     {__hoverPin:true,__widgetId})
                                                 |   mapView.graphics.add(...)
                                                 |   requestAnimationFrame spring drop
                                                 +-- reuse: geometry = labelPoint,
                                                     visible = true, restart spring drop
                                                          |
                                                          v
                                                 animated teardrop on map
```

The whole debounced body, from `getJSAPIGeometry()` through the spring-drop
scheduling, runs inside a `try/catch` (`query-result-item.tsx:669-896`). The
catch logs `hover-graphic-error` on the `HOVER-PREVIEW` tag and returns; nothing
is rethrown, so a failure inside the timeout leaves whichever cue was already
shown in place and is visible only in the debug log.

```
 Pointer leaves card        Card clicked            List leave / scroll        Item unmounts
      |                          |                        |                          |
      v                          v                        v                          v
 handleMouseLeave()       handleClickResultItem()   hideHoverPins()           cleanup effect
 cancel animation         cancel animation          (simple-list.tsx:261)     (query-result-item.tsx:566)
 clear timeout            hide pin (visible=false)  forEach mapView.graphics: cancel animation + timeout
 hide pin (visible=false) hide highlight (false)      __widgetId === widgetId   mapView.graphics.remove(pin)
 hide highlight (false)   onClick(data)               && visible                mapView.graphics.remove(highlight)
                                                       && (__hoverPin ||         refs nulled
                                                           __hoverHighlight)
                                                     --> visible = false
```

---

## Lifecycle: Reuse, Hide, Remove

Each item owns two refs: `hoverGraphicRef` (pin) and `hoverHighlightRef`
(highlight). A record's geometry is constant, so each graphic is created **once**
(lazily, on first hover) and thereafter **toggled** via `visible`. The handlers
never destroy and recreate on every hover.

- **Show** (`handleMouseEnter`, after the 100ms debounce): create-or-reuse. On
  reuse, the highlight re-applies its symbol (color may have changed) and sets
  `visible = true`; the pin updates its label-point geometry and restarts the
  spring-drop animation.
- **Hide** (`handleMouseLeave`, `handleClickResultItem`, `hideHoverPins`): set
  `visible = false`. The graphics stay on `mapView.graphics` for reuse.
- **Remove** (cleanup effect, deps `[mapView, recordId]`, `query-result-item.tsx:636`):
  `mapView.graphics.remove(...)` for each ref, then null the refs. Runs on unmount
  and whenever `mapView` or `recordId` changes; after it runs, the next hover
  creates both graphics again. Scoped to this item's own graphics -- never `removeAll()`.

The pin's drop is a `requestAnimationFrame` spring (anchor point eased from
`y = -1.2` to `y = -0.5`); `handleMouseLeave`, `handleClickResultItem`, and the
unmount cleanup all `cancelAnimationFrame` before hiding so no frame loop leaks.

---

## Tagging and Widget Scoping

Both graphics carry attributes that scope all bulk operations to the owning widget:

| Attribute | On | Purpose |
|-----------|----|---------|
| `__hoverPin: true` | pin graphic | Identifies the pin for `hideHoverPins` |
| `__hoverHighlight: true` | highlight graphic | Identifies the highlight for `hideHoverPins` |
| `__widgetId` | both | Scopes bulk-hide to this widget -- no cross-widget cue clearing |

`hideHoverPins` (`simple-list.tsx:261`) walks `mapView.graphics` and hides any
graphic whose `__widgetId` matches **and** is visible **and** is tagged
`__hoverPin` or `__hoverHighlight`. It runs on `onPointerLeave` and `onScroll`
of the results container -- the two cases where a per-card `mouseleave` does not
fire (pointer jumps straight from the list to the map, or a card scrolls out
from under a still pointer). It only sets `visible = false`
(`simple-list.tsx:261-269`); it does not reach any item's `animationRef` or
`hoverTimeoutRef`, so a 100ms debounce already scheduled by an item's
`handleMouseEnter` (`query-result-item.tsx:668`) still fires after the bulk hide
and shows that item's cues.

---

## Why mapView.graphics (not layerView.highlight)

The spec originally assumed `layerView.highlight()` on the Path 3 results layer.
That turned out to cost a synchronous-to-async conversion: `direct-query.ts`
stamps the **origin** layer on the record (not the Path 3 child), and the Path 3
layer reassigns a fresh `OBJECTID` per synced feature, so a record maps back only
by `COMPOSITE_KEY` with no synchronous key-to-objectId map. Highlighting would
need a `queryFeatures` per hover.

Drawing the record's own geometry on `mapView.graphics` instead is:

- **Synchronous** -- the geometry is already resolved at hover time via
  `data.getJSAPIGeometry()`; no query, no per-hover latency.
- **Path-independent** -- works in Path 1 too, so there is no Path 3 gate.
- **Self-contained** -- reuses the proven pin overlay (same `mapView.graphics`,
  same `__widgetId` tagging, same bulk-hide on pointerleave/scroll).

This also stays consistent with the Select on Map removal lesson (#22, r028.080):
we never touch an origin layer, we draw our own overlay graphic. See
`docs/specs/HOVER_HIGHLIGHT_SPEC.md` for the full decision record.

---

## Test Coverage

The config getter layer is unit-tested; the handler layer is not. The
`query-result-item.tsx` / `simple-list.tsx` handlers are verified by manual
smoke test (see the Test plan in `docs/specs/HOVER_HIGHLIGHT_SPEC.md`):

- Hover a point, a line, and a polygon result -- the correct feature highlights
  and clears on hover-out.
- Rapid row-to-row hover swaps both cues cleanly with no handle buildup.
- Pin toggle off → no pin; highlight toggle off → no highlight; both on → both.
- Path 1 active → highlight still appears (the overlay is path-independent).

The four `widgetConfigManager` getters have unit coverage in
`shared-code/mapsimple-common/tests/widget-config-manager.test.ts:143-193`
(`describe` blocks for `getHoverPinColor` at `:143`, `getHoverHighlightColor` at
`:159`, `getHoverPinEnabled` at `:175`, `getHoverHighlightFeature` at `:191`;
default, configured, and empty-string or explicit-false cases). A grep for
`getHover|hoverPin|hoverHighlight|HOVER-PREVIEW|hideHoverPins|handleMouseEnter`
over `widgets/query-simple/tests` returned no lines (positive control: the
pattern `getResultListDirection|getZoomOnResultClick` matched
`widgets/query-simple/tests/query-result.test.tsx`), so no Jest test was found
that exercises the hover handlers themselves.

---

*Last updated: r028.125 (2026-06-04) -- new flow for the hover preview pin + feature highlight (TODO #34, Phases 1-3, r028.123-125). Drift corrections 2026-09-12 (review), no code change.*

## Corrections applied 2026-09-12 (flow drift verification)

Each bullet: what the doc said, what the code does, path:line at c8a281d, and the drift report row (`.review/2026-09-12/flow-drift/FLOW-15.md`) it came from. All anchors were re-read from the working tree, which has no `widgets/` diff against c8a281d.

- Entry Points, list scroll row: the doc said `onScroll` calls `hideHoverPins`. `onScroll` is bound to `handleScroll`, which calls `onScrollContainer` and then `hideHoverPins`. `widgets/query-simple/src/runtime/simple-list.tsx:271-274, 280`. Report section 1, row for doc line 37.
- Entry Points, card clicked row: the doc said the handler hides both cues before `onClick`. It first returns early when the click target is inside `.result-actions-menu` or `.result-actions-toggle`, hiding nothing for toolbar clicks. `widgets/query-simple/src/runtime/query-result-item.tsx:524-526`. Report section 2, item 11.
- Entry Points, card clicked row: the doc listed only the pointer click. `onKeyUp` on Enter or Space calls `handleClickResultItem`, so the keyboard path hides both cues and fires `onClick` too. `query-result-item.tsx:576-582`. Report section 2, item 12.
- Entry Points, unmount row and Lifecycle: the doc described the cleanup effect as unmount-only. Its deps are `[mapView, recordId]`, so the cleanup body also runs when either changes, nulling the refs; the next hover recreates both graphics. `query-result-item.tsx:585-636` (deps at `:636`). Report section 2, item 14.
- Flow diagram, pin branch: the doc placed the deep copy of `memoizedSymbolData` under "first hover". The copy runs on every pin show, before the first-hover/reuse branch. `query-result-item.tsx:732` (branch at `:735`). Report section 1, row for doc lines 116-120; section 2, item 6.
- Flow diagram, new paragraph: the doc did not mention the `try/catch` around the debounced body. The catch logs `hover-graphic-error` and returns without rethrowing. `query-result-item.tsx:669, 889-896`. Report section 2, item 4.
- Tagging and Widget Scoping: the doc described `hideHoverPins` as the bulk-hide for the two edge cases but not its limit. It only sets `visible = false`; it does not cancel any item's pending 100ms timeout or running animation. `simple-list.tsx:261-269`; timeout at `query-result-item.tsx:668`. Report section 2, item 21.
- Key files: the doc said `simple-list.tsx` passes `mapView` to each item but not where it comes from. It originates in `widget.tsx:1571` and `:1656` as `this.mapViewRef.current || undefined`, threaded through `query-task.tsx:1839, 1904`, `query-result.tsx:1214, 1258`, `query-task-list.tsx:580`, to `simple-list.tsx:377`. Report section 2, item 23.
- Test Coverage: the doc said no automated tests cover this flow. `widgets/shared-code/mapsimple-common/tests/widget-config-manager.test.ts:143-193` holds `describe` blocks for all four hover getters. The handler-layer grep and its positive control are recorded in the section. Report section 1, row for doc line 210.
- Test Coverage: the doc said the four getters were "candidates for unit coverage ... (not yet added)". The tests exist at `widget-config-manager.test.ts:143, 159, 175, 191`. Report section 1, row for doc lines 219-220.
- Line numbers: every `query-result-item.tsx` anchor in the doc was 19 lines stale (`handleMouseEnter` `:643` not `:624`, `handleMouseLeave` `:905` not `:886`, `handleClickResultItem` `:522` not `:503`, cleanup effect `:585` not `:566`, `memoizedSymbolData` `:479` not `:460`, `hoverHighlightRgb` `:491` not `:472`). One note was added under the Entry Points table instead of renumbering every anchor; anchors inside corrected rows were updated. Report section 1, rows for doc lines 34, 35, 36, 38, 61, 62-64.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-15.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/runtime/direct-query.ts` | 220 |
| `widgets/query-simple/src/runtime/popup-render-utils.ts` | 397 |
| `widgets/query-simple/src/runtime/query-result-item.tsx` | 1206 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-task-list.tsx` | 610 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/query-utils.ts` | 764 |
| `widgets/query-simple/src/runtime/result-feature-layer-factory.ts` | 463 |
| `widgets/query-simple/src/runtime/result-feature-layer-sync.ts` | 483 |
| `widgets/query-simple/src/runtime/simple-list.tsx` | 426 |
| `widgets/query-simple/src/runtime/value-formatter.ts` | 134 |
| `widgets/query-simple/src/runtime/widget.tsx` | 1716 |
| `widgets/query-simple/src/setting/setting.tsx` | 935 |
| `widgets/query-simple/src/setting/translations/default.ts` | 168 |
| `widgets/query-simple/src/version.ts` | 18 |
| `widgets/shared-code/mapsimple-common/debug-logger.ts` | 245 |
| `widgets/shared-code/mapsimple-common/tests/widget-config-manager.test.ts` | 638 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |
