# FLOW-01: Widget Initialization

## Overview

Describes the startup sequence for both QuerySimple and HelperSimple widgets.
QuerySimple follows a "Manager & Shell" pattern where seven manager classes handle
complex logic while the main widget class manages React lifecycle and rendering.

**Key files:**
- `query-simple/src/runtime/widget.tsx` -- main widget class, manager instantiation, render logic
- `query-simple/src/runtime/query-task-list.tsx` -- conditional query renderer (610 lines)
- `query-simple/src/runtime/query-task.tsx` -- individual query executor (1,915 lines)
- `helper-simple/src/runtime/widget.tsx` -- URL orchestrator (749 lines)

---

## Entry Point

Widget mounts when ExB renders the widget component. Both widgets extend
`React.PureComponent<AllWidgetProps<IMConfig>>`.

---

## QuerySimple Initialization Sequence

```
 Widget Constructor                           <- widget.tsx:118
      |
      +-- widgetConfigManager.registerConfig()  :120
      |   (early registration, before callbacks fire)
      |
      v
 componentDidMount()                         <- widget.tsx:350
      |
      +-- [1] WidgetVisibilityManager.setup()  :369-385
      |   (gated on this.widgetRef.current at :368; the ref is attached
      |    only by the Block branch at :1604, so [1] and notifyMount()
      |    do not run for Popper or Inline)
      |   +-- IntersectionObserver created inside setTimeout(..., 100)
      |       (widget-visibility-manager.ts:94, :108)
      |   +-- onVisibilityChange callback -> setState
      |       (fires on the first visible intersection only, then the
      |        observer disconnects and nulls itself, :122-131)
      |   +-- notifyMount() -> dispatches mount event  :388
      |
      +-- [2] AccumulatedRecordsManager sync   :394-405
      |   +-- handleResultsModeChange()
      |   +-- handleAccumulatedRecordsChange()   (gated at :400 on a
      |       non-empty state.accumulatedRecords; initial state has
      |       none, so this call does not execute on a fresh mount)
      |   +-- setCallbacks()                    :411-425
      |
      +-- [3] EventManager.setHandlers() + setup()  :428-435
      |   +-- OPEN_WIDGET_EVENT listener
      |   +-- QUERYSIMPLE_SELECTION_EVENT listener
      |   +-- RESTORE_ON_IDENTIFY_CLOSE_EVENT listener
      |
      +-- [4] SelectionRestorationManager.setWidgetId()  :438
      |
      +-- [5] widgetConfigManager.registerConfig()  :443
      |
      v
 [DEFERRED] JimuMapViewComponent.onActiveViewChange
      |
      +-- handleJimuMapViewChanged()           <- widget.tsx:878
      +-- MapViewManager.handleJimuMapViewChanged()
      +-- Path 1 (addResultsAsMapLayer !== true
      |           && graphicsLayerManager.shouldInitialize()):  :898-908
      |   (shouldInitialize is true only when a mapView exists and
      |    graphicsLayerRef.current is still null, graphics-layer-manager.ts:390)
      |   +-- GraphicsLayerManager.initialize() -> plain GraphicsLayer (r028.096)
      |   +-- Add layer to mapView.map.layers
      +-- Path 3 (addResultsAsMapLayer === true):   :911-913
      |   +-- initResultFeatureLayers() -> GroupLayer (r028.092)
      |   +-- setQueryConfigs(widgetId, config.queryItems deep copy)  :927-928
      |       (stores the query item array in the popup module registry)
      +-- Mobile popup behavior applied at popup open time in query-result.tsx (r028.001)
          via applyMobilePopupBehavior() from shared-code
```

---

## Manager Pattern

All managers are utility classes (not hooks) instantiated as private members:

All manager files live in `query-simple/src/runtime/managers/`.

| Manager | File | Responsibility |
|---------|------|----------------|
| UrlConsumptionManager | url-consumption-manager.ts | Hash/query parameter parsing |
| WidgetVisibilityManager | widget-visibility-manager.ts | IntersectionObserver DOM visibility |
| MapViewManager | map-view-manager.ts | MapView ref caching |
| GraphicsLayerManager | graphics-layer-manager.ts | Path 1 GraphicsLayer create/cleanup (r028.096) |
| AccumulatedRecordsManager | accumulated-records-manager.ts | Results mode + records state |
| EventManager | event-manager.ts | Window event listener lifecycle |
| SelectionRestorationManager | selection-restoration-manager.ts | Selection state + panel restore |

Instantiation order (widget.tsx:81-114):
```
urlConsumptionManager       = new UrlConsumptionManager()
visibilityManager           = new WidgetVisibilityManager()
mapViewManager              = new MapViewManager(mapViewRef)
graphicsLayerManager        = new GraphicsLayerManager(graphicsLayerRef, mapViewRef)
accumulatedRecordsManager   = new AccumulatedRecordsManager()
eventManager                = new EventManager()
selectionRestorationManager = new SelectionRestorationManager(stateGetter, callbacks)
```

---

## Component Hierarchy

```
Widget (widget.tsx)
  |
  +-- config.queryItems empty -> return WidgetPlaceholder   :1543-1545
  |   (no branch below renders, no JimuMapViewComponent)
  |
  +-- arrangeType === Popper && !controllerWidgetId   :1547-1583
  |   +-- QueryWidgetContext.Provider                  :1549
  |       +-- TaskListPopperWrapper
  |           +-- QueryTaskList (isInPopper=true)
  |
  +-- arrangeType === Inline && !controllerWidgetId   :1586-1601
  |   +-- QueryWidgetContext.Provider                  :1588
  |       +-- TaskListInline
  |           +-- QueryTaskList
  |
  |   (Neither Popper nor Inline renders JimuMapViewComponent; the only
  |    occurrence in widget.tsx is :1612 in the Block branch)
  |
  +-- arrangeType === Block (default)                 :1603-1716
      +-- JimuMapViewComponent (if highlightMapWidgetId)
      +-- QueryWidgetContext.Provider
          +-- QueryTaskList
              +-- QueryTask (one active at a time)
                  +-- QueryTabContent (search inputs)
                  +-- SpatialTabContent (spatial query UI)
                  +-- QueryTaskResult (results list)
```

---

## HelperSimple Initialization Sequence

```
 componentDidMount()                         <- helper-simple/widget.tsx:91
      |
      +-- addEventListener('hashchange', handleHashChange)       :93
      |
      +-- checkUrlParameters()                                    :95
      |   (immediate check on mount for URL hash match; runs before the
      |    two QuerySimple listeners below are attached; returns at
      |    :388-390 when config.managedWidgetId is not set)
      |
      +-- addEventListener(QUERYSIMPLE_SELECTION_EVENT, ...)      :98
      +-- addEventListener(QUERYSIMPLE_HASH_QUERY_EXECUTED, ...)  :101
      |   (QUERYSIMPLE_WIDGET_STATE_EVENT listener removed -- see :534-535)
      |
      +-- if (config.managedWidgetId)                             :104
          +-- parseHashForWidgetSelection() -> previousHashEntry  :105
          +-- startIdentifyPopupWatching() -> MutationObserver    :107
              (also returns early at :713-715 if already watching)
```

---

## Props Flow Through Component Tree

```
Widget State
    |
    v
QueryTaskList Props
    +-- initialQueryValue, shouldUseInitialQueryValueForSelection
    +-- resultsMode, accumulatedRecords, resultsExtent
    +-- graphicsLayer, mapView, jimuMapView
    +-- eventManager, onInitializeGraphicsLayer, onClearGraphicsLayer, onDestroyGraphicsLayer
    +-- activeTab, onTabChange, isPanelVisible
    |
    |   (The list above is what the Block and Popper branches pass. The
    |    Inline branch, widget.tsx:1589-1598, passes only widgetId,
    |    widgetLabel, wrap, queryItems, minSize, defaultSize,
    |    initialQueryValue, and onHashParameterUsed to TaskListInline;
    |    resultsMode, accumulatedRecords, graphicsLayer, mapView,
    |    jimuMapView, eventManager, activeTab, and isPanelVisible are
    |    not passed on that branch.)
    |
    v
QueryTask Props
    +-- queryItem (QueryItemType configuration)
    +-- index, total (position in list)
    +-- initialInputValue (from hash if shortId match, ignoring case)
    +-- All handler callbacks for state updates
    |
    v
SpatialTabContent Props
    +-- jimuMapView (ExB wrapper for MapView, from widget state)
    +-- (other spatial query props)
```

> **Note:** `jimuMapView` is stored in widget.tsx state (not just a ref like `mapView`)
> because `JimuDraw` requires the ExB `JimuMapView` wrapper object, not a raw
> `__esri.MapView`. The prop flows: widget.tsx state → QueryTaskList → QueryTask →
> SpatialTabContent.

---

## Test Coverage

- `tests/widget.test.tsx` -- 5 tests: render placeholder, dispatch state event, Block arrange, Inline arrange, config registration
- `helper-simple/tests/widget.test.tsx` -- 20 tests: DOM detection (isIdentifyPopupOpen), hash parsing (parseHashForWidgetSelection), lifecycle, getWidgetShortIds, handleHashQueryExecuted

---

*Last updated: r028.118 (2026-06-02) — line-ref accuracy audit; drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

All anchors re-read from the working tree at c8a281d (the two commits after it touch only `.review/`; the last commit on the anchored source files is 187a036). Paths are relative to `widgets/`.

- Doc listed `handleAccumulatedRecordsChange()` as an unconditional mount step. The call at `query-simple/src/runtime/widget.tsx:401` is gated at `:400` on a non-empty `state.accumulatedRecords`, which the initial state (`:138-143`) does not set, so it does not execute on a fresh mount. Drift report section 1, row L42; section 2, item 7.
- Doc did not say that `WidgetVisibilityManager.setup()` and `notifyMount()` are gated. Both sit inside `if (this.widgetRef.current)` at `widget.tsx:368`; the ref is attached only by the Block branch's `<Paper ref={this.widgetRef}` at `:1604`, so neither runs for the Popper (`:1547`) or Inline (`:1586`) branch. Section 2, item 5.
- Doc described the IntersectionObserver as registered during setup. `managers/widget-visibility-manager.ts:94` wraps all setup work in `setTimeout(..., 100)`; the observer is created at `:108`; the open callback fires only on the first visible intersection (`hasOpenedOnce`, `:122-131`) and then the observer disconnects and nulls itself. Section 2, item 6.
- Doc gave Path 1's condition as `addResultsAsMapLayer !== true` only. `widget.tsx:898` also requires `graphicsLayerManager.shouldInitialize(config, newMapView)`, which is `!!(mapView && !this.graphicsLayerRef.current)` at `managers/graphics-layer-manager.ts:390`. Section 2, item 12.
- Doc listed only the GroupLayer creation under Path 3. `initResultFeatureLayers` also calls `setQueryConfigs(widgetId, ...)` with a deep mutable copy of `config.queryItems` at `widget.tsx:927-928`. Section 2, item 15.
- Doc's component hierarchy had no placeholder branch. `render()` returns `WidgetPlaceholder` at `widget.tsx:1543-1545` when `config.queryItems` is empty, before any arrangeType branch. Section 2, item 18.
- Doc drew `QueryWidgetContext.Provider` only under Block. The Popper and Inline branches are also wrapped in it, at `widget.tsx:1549` and `:1588`. Section 1, rows L104-106 and L108-110; section 2, item 19.
- Doc's Props Flow implied every branch passes the full `QueryTaskList` prop list. The Inline branch at `widget.tsx:1589-1598` passes only `widgetId`, `widgetLabel`, `wrap`, `queryItems`, `minSize`, `defaultSize`, `initialQueryValue`, and `onHashParameterUsed`; `JimuMapViewComponent` appears only once in the file, at `:1612` in the Block branch (`grep -n JimuMapViewComponent widget.tsx` returns the import at `:7`, comments at `:867`, `:869`, `:873`, `:440`, `:1609`, and the single JSX use at `:1612`). Section 2, item 20.
- Doc ordered HelperSimple's mount as hashchange listener, two QuerySimple listeners, then `checkUrlParameters()`. The tree at `helper-simple/src/runtime/widget.tsx:91-107` is hashchange listener (`:93`), `checkUrlParameters()` (`:95`), then the SELECTION (`:98`) and HASH_QUERY_EXECUTED (`:101`) listeners. Line refs in that block updated from the tree (`:90`->`:91`, `:92`->`:93`, `:94`->`:95`, `:97`->`:98`, `:100`->`:101`, `:104`->`:105`, `:106`->`:107`). Section 1, rows L127-L134 and L137-L138; section 2, item 30.
- Doc did not mention that the helper's `parseHashForWidgetSelection()` and `startIdentifyPopupWatching()` are gated on `config.managedWidgetId` (`helper widget.tsx:104`), that `checkUrlParameters()` returns without it (`:388-390`), or that `startIdentifyPopupWatching()` returns if already watching (`:713-715`). Section 1, row L137; section 2, items 31 and 34.
- Doc pointed the WIDGET_STATE listener removal note at `:446`. The note is at `helper widget.tsx:534-535`; `:446` is a `timestamp: Date.now()` line inside `checkUrlParameters`. Updated because the line sits in the block already being corrected. Section 1, row L132.

Left as is (not behavioral): section 1 rows L12 and L13 (file line counts, 1999 and 838 in the tree) and row L183 (release stamp).

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-01.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/helper-simple/src/config.ts` | 9 |
| `widgets/helper-simple/src/runtime/widget-placement.ts` | 122 |
| `widgets/helper-simple/src/runtime/widget.tsx` | 838 |
| `widgets/helper-simple/tests/widget.test.tsx` | 405 |
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/runtime/direct-query.ts` | 220 |
| `widgets/query-simple/src/runtime/graphics-layer-utils.ts` | 572 |
| `widgets/query-simple/src/runtime/hash-utils.ts` | 221 |
| `widgets/query-simple/src/runtime/managers/accumulated-records-manager.ts` | 216 |
| `widgets/query-simple/src/runtime/managers/event-manager.ts` | 222 |
| `widgets/query-simple/src/runtime/managers/graphics-layer-manager.ts` | 393 |
| `widgets/query-simple/src/runtime/managers/map-view-manager.ts` | 90 |
| `widgets/query-simple/src/runtime/managers/selection-restoration-manager.ts` | 608 |
| `widgets/query-simple/src/runtime/managers/url-consumption-manager.ts` | 174 |
| `widgets/query-simple/src/runtime/managers/widget-visibility-manager.ts` | 224 |
| `widgets/query-simple/src/runtime/query-result-item.tsx` | 1206 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-task-list-inline.tsx` | 164 |
| `widgets/query-simple/src/runtime/query-task-list-popper-wrapper.tsx` | 233 |
| `widgets/query-simple/src/runtime/query-task-list.tsx` | 610 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/result-feature-layer-factory.ts` | 463 |
| `widgets/query-simple/src/runtime/result-feature-layer-popup.ts` | 318 |
| `widgets/query-simple/src/runtime/tabs/SpatialTabContent.tsx` | 1424 |
| `widgets/query-simple/src/runtime/widget-config.ts` | 21 |
| `widgets/query-simple/src/runtime/widget-context.tsx` | 5 |
| `widgets/query-simple/src/runtime/widget.tsx` | 1716 |
| `widgets/query-simple/src/version.ts` | 18 |
| `widgets/query-simple/tests/widget.test.tsx` | 156 |
| `widgets/shared-code/mapsimple-common.ts` | 23 |
| `widgets/shared-code/mapsimple-common/mobile-popup-behavior.ts` | 84 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |

Names in the report not resolved to a scope file: `widgets/feed-simple/src/runtime/feed-card.tsx`, `widgets/feed-simple/src/runtime/widget.tsx`, `widgets/feed-simple/src/utils/feed-fetcher.ts`
