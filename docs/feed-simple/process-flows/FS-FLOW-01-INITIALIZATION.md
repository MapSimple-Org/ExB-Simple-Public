# FS-FLOW-01: Widget Initialization

## Overview

Describes the startup sequence for the FeedSimple widget. The widget extends
`React.PureComponent` and orchestrates feed fetching, polling, page visibility
awareness, and optional map integration on mount.

Line references below (`widget.tsx:NN`) predate the current file sizes (widget.tsx is 1655 lines
and feed-card.tsx 547 lines at c8a281d) and are not renumbered here; where a behavior was corrected,
the current anchor sits next to the old one, and the corrections section at the end lists them all.

**Key files:**
- `feed-simple/src/runtime/widget.tsx` -- main widget class (783 lines)
- `feed-simple/src/runtime/feed-card.tsx` -- presentational card component (139 lines)
- `feed-simple/src/config.ts` -- FeedSimpleConfig interface
- `feed-simple/src/version-manager.ts` -- config migration between versions

---

## Entry Point

Widget mounts when ExB renders the widget component. The widget class extends
`React.PureComponent<AllWidgetProps<IMConfig>, State>`.

---

## Initialization Sequence

```
 Widget Constructor                           <- widget.tsx:76
      |
      +-- Initialize state                    :78-91
      |   items: []
      |   fieldNames: []
      |   isLoading: false
      |   error: null
      |   fetchError: null
      |   lastFetchTime: null
      |   previousItemIds: Set<string>
      |   highlightedIds: Set<string>
      |   consecutiveFailures: 0
      |   pollPaused: false
      |   geometryMap: Map()
      |   selectedItemId: null
      |   noGeometryItemId: null                (widget.tsx:139)
      |   showScrollTop: false                  (widget.tsx:140)
      |   searchQuery: ''
      |   runtimeSortField: ''                  (widget.tsx:142, empty string, not null)
      |   runtimeSortDirection: 'asc'           (widget.tsx:143, not null)
      |   visibleCount: 0
      |
      +-- Initialize private members          :68-74 (now widget.tsx:104-122)
      |   pollTimerId: null
      |   highlightTimerId: null
      |   noGeometryTimerId: null               (:106)
      |   handleVisibilityChange: null
      |   previousJoinIds: Set<string>
      |   mapView: null
      |   feedFeatureLayer: null                (:113)
      |   feedLayerClickHandler: null           (:115)
      |   cachedPipeline: null                  (:117)
      |   cachedPipelineKey: ''                 (:119)
      |   cachedFilterByStatusRef: null         (:121)
      |   cachedSearchFieldsRef: null           (:122)
      |   scrollContainerRef: React.createRef() (:149, declared after the constructor)
      |
      v
 componentDidMount()                         <- widget.tsx:98
      |
      +-- [1] Log mount event                 :99 (now :156-167)
      |   debugLogger.log('FETCH', { action: 'widget-mounted', version: WIDGET_VERSION })
      |   then, when props.theme reports a color mode,
      |   debugLogger.log('DARK-MODE', { action: 'initial-mode', ... })   :158-167
      |
      +-- [2] Conditional initial fetch       :100-103
      |   if (config.feedUrl) → this.loadFeed()
      |   (see FS-FLOW-02 for full fetch/parse pipeline)
      |
      +-- [3] Start polling timer             :104
      |   this.startPolling()
      |   (see FS-FLOW-04 for polling lifecycle)
      |
      +-- [4] Setup Page Visibility API       :105
      |   this.setupVisibilityListener()
      |   (see FS-FLOW-04 for visibility details)
      |
      v
 [DEFERRED] JimuMapViewComponent callback
      |
      +-- onActiveViewChange()                <- widget.tsx:286 (now :465-482)
      |   if a prior mapView exists: cleanupFeedLayer() when a
      |     feed layer is present, and clearFilterEffect() on the
      |     joined DS                                    (:467-473)
      |   this.mapView = jimuMapView?.view ?? null        (:475)
      |   if mapView + isFeedMapLayerConfigured + items loaded:
      |     initFeedLayer(items, fieldNames)              (:479-481)
      |     (initFeedLayer :522 also installs a map click handler,
      |      setupFeedLayerClickHandler :558 / :647-678, which sets
      |      selectedItemId and scrolls the card into view through
      |      document.querySelector on data-feed-item-id, :670)
      |   (only fires if config.mapWidgetId is set)
      |
      v
 [DEFERRED] DataSourceComponent callback
      |
      +-- onOriginDsCreated()                 <- widget.tsx:292
          if items loaded + map integration configured
          → this.runQueryGeometries(items)
          (see FS-FLOW-05 for map integration)
```

---

## State Shape

| State Field | Type | Purpose |
|-------------|------|---------|
| `items` | `FeedItem[]` | Parsed feed items (current cycle) |
| `fieldNames` | `string[]` | Discovered XML element names |
| `isLoading` | `boolean` | Full loading spinner (first load only) |
| `error` | `string | null` | Blocking error (first load failed) |
| `fetchError` | `string | null` | Non-blocking error (stale data shown) |
| `lastFetchTime` | `number | null` | Timestamp of last successful fetch |
| `previousItemIds` | `Set<string>` | IDs from last cycle (change detection) |
| `highlightedIds` | `Set<string>` | Currently highlighted new/changed items |
| `consecutiveFailures` | `number` | Failure count for backoff logic |
| `pollPaused` | `boolean` | Polling paused after PAUSE_THRESHOLD |
| `geometryMap` | `Map<string, RestGeometry>` | Cached geometries from feature service |
| `selectedItemId` | `string | null` | Currently selected card (toggle behavior) |
| `noGeometryItemId` | `string | null` | Card currently showing the "no geometry" message, auto-clears after 3 s (widget.tsx:88, :1043-1050) |
| `showScrollTop` | `boolean` | Whether the scroll-to-top button is visible (widget.tsx:90) |
| `searchQuery` | `string` | Current text search filter (r002) |
| `runtimeSortField` | `string` | User-selected sort field override; empty string means use the config default (r002; widget.tsx:94) |
| `runtimeSortDirection` | `'asc' | 'desc'` | User-selected sort direction override, initialized to `'asc'` (r002; widget.tsx:96) |
| `visibleCount` | `number` | Count of items visible after pipeline processing (r002) |

---

## Private Members (Instance Variables)

| Member | Type | Purpose |
|--------|------|---------|
| `pollTimerId` | `ReturnType<typeof setInterval>` | Active polling timer reference |
| `highlightTimerId` | `ReturnType<typeof setTimeout>` | Highlight auto-dismiss timer |
| `handleVisibilityChange` | `(() => void) | null` | Bound visibility listener for cleanup |
| `previousJoinIds` | `Set<string>` | Cached join IDs for skip optimization |
| `mapView` | `MapView | SceneView | null` | JSAPI map view for goTo/popup |
| `noGeometryTimerId` | `ReturnType<typeof setTimeout> | null` | Auto-clear timer for the no-geometry message (widget.tsx:106) |
| `feedFeatureLayer` | `FeatureLayer | null` | Auto-generated feature layer built from feed coordinates (widget.tsx:113) |
| `feedLayerClickHandler` | `Handle | null` | Map click handle for map-to-card sync on the feed layer (widget.tsx:115) |
| `cachedPipeline` | `PipelineResult | null` | Memoized `getProcessedItems()` result (widget.tsx:117) |
| `cachedPipelineKey` | `string` | String cache key for the pipeline memo (widget.tsx:119) |
| `cachedFilterByStatusRef` | `any` | Reference check for the `filterByStatus` ImmutableObject (widget.tsx:121) |
| `cachedSearchFieldsRef` | `any` | Reference check for the `searchFields` ImmutableObject (widget.tsx:122) |
| `scrollContainerRef` | `React.RefObject<HTMLDivElement>` | Ref for the scrollable card list container (widget.tsx:149) |

---

## componentDidUpdate — Config Change Handling

```
 componentDidUpdate(prevProps)                <- widget.tsx:108 (now :176-280)
      |   (branches listed in code order)
      |
      +-- Theme mode changed?                 :177-188
      |   debugLogger.log('DARK-MODE', { action: 'theme-mode-changed', ... })
      |
      +-- Feed URL changed?                   :115-118 (now :196-199)
      |   if (prevUrl !== currUrl && currUrl)
      |   → loadFeed() + startPolling()
      |
      +-- Refresh interval changed?           :121-123 (now :202-204)
      |   if (prevInterval !== currInterval)
      |   → startPolling()
      |
      +-- maxItems, filterByStatus,           :207-221 (r002)
      |   filterNumericMin or filterNumericMax changed?
      |   → setState({ visibleCount: 0 }), then in the setState
      |     callback syncFeedLayerWithProcessedItems() and
      |     syncJoinedLayerFilterEffect()               (:217-220)
      |
      +-- enableFeedMapLayer toggled?         :224-232
      |   on → off: cleanupFeedLayer()
      |   off → on: initFeedLayer(items, fieldNames) when
      |             mapView exists and items are loaded
      |
      +-- Feed layer style, range renderer,   :235-252
      |   or popup config changed?
      |   (only when a feed layer exists and enableFeedMapLayer is on)
      |   six style keys (:236), colorMode / statusField /
      |   rangeColorBreaks (:239-242), eight popup keys (:244)
      |   → cleanupFeedLayer(), then initFeedLayer() when
      |     mapView exists and items are loaded       (:246-251)
      |
      +-- Spatial join DS changed?            :126-134 (now :255-267)
      |   if (prevDsId !== currDsId)
      |   → clearFilterEffect(mapView, prevDsId) when both exist (:259-261)
      |   → reset previousJoinIds, geometryMap, selectedItemId
      |   → if currDsId + items exist + map configured → runQueryGeometries()
      |
      +-- colorMode, statusField or           :270-279
          rangeColorBreaks changed, items loaded?
          → clone items, enrichItems(cloned), setState({ items: cloned })
```

---

## componentWillUnmount — Cleanup

```
 componentWillUnmount()                      <- widget.tsx:137 (now :282-294)
      |
      +-- stopPolling()                       :138 (now :283)
      |   (clears setInterval timer)
      |
      +-- clearHighlightTimer()               :139 (now :284)
      |   (clears setTimeout for highlight auto-dismiss)
      |
      +-- clearTimeout(noGeometryTimerId)     :285
      |   (when the no-geometry message timer is pending)
      |
      +-- teardownVisibilityListener()        :140 (now :286)
      |   (removes 'visibilitychange' event listener)
      |
      +-- cleanupFeedLayer()                  :287
      |   (removes the feed layer click handle, destroys the feed layer)
      |
      +-- clearFilterEffect(mapView, dsId)    :289-292
      |   (when a mapView and a joined DS exist)
      |
      +-- Log unmount                         :141 (now :293, tag 'POLL')
```

---

## Component Hierarchy (Render Tree)

```
Widget (widget.tsx)
  |
  +-- No feedUrl configured?                  :589-597
  |   "Configure a feed URL in settings"
  |
  +-- isLoading?                              :599-603
  |   "Loading..."
  |
  +-- error? (first load failed)              :606-617
  |   Red error box
  |
  +-- pollPaused?                             :620-653
  |   "Feed unavailable — click to retry"
  |   (role=button, onClick resets + retries)
  |
  +-- fetchError? (non-blocking)              :656-675 (now :1268-1287)
  |   Yellow warning banner, shows stale data age
  |   (rendered only when pollPaused is false)
  |
  +-- Controls and items block                :1290-1535
  |   (items loaded, not loading, no blocking error)
  |   pipeline = this.getProcessedItems()     :1171
  |   items = pipeline.visible                :1172
  |   +-- FeedControls (search + sort)        :1296-1314
  |   +-- ColorLegend                         :1317-1323
  |   |   (showColorLegend not false + statusField set)
  |   +-- "No matching ... found." message    :1326-1336
  |   |   (items.length === 0)
  |   +-- Items rendering                     :1338-1414
  |   |   filterCtx built once               :1340-1343
  |   |   toolbar visibility computed once   :1345-1362
  |   |   items.map() → per-item hasGeometry :1369-1379
  |   |              → FeedCard components   :1383-1411
  |   +-- Show more / Show all buttons       :1417-1461
  |   +-- "Showing X of Y" count label       :1464-1473
  |   +-- CSV export button                  :1476-1502
  |   +-- Source attribution footer          :1505-1530
  |       (sourceLabel or sourceUrl set)
  |       <a href={config.sourceUrl} target="_blank"
  |          rel="noopener noreferrer">      :1515-1518
  |       label: config.sourceLabel || config.sourceUrl   :1525
  |
  +-- DataSourceComponent                     :709-714
  |   (only if map integration configured)
  |   onDataSourceCreated → onOriginDsCreated
  |
  +-- JimuMapViewComponent                    :716-721
  |   (only if config.mapWidgetId set)
  |   onActiveViewChange → stores mapView ref
  |
  +-- Scroll-to-top button                    :1553-1592
  |   (state.showScrollTop, set by onScrollContainer :1055-1061
  |    when scrollTop > 200; click → scrollToTop :1064-1066)
  |
  +-- Footer                                  :724-779
      RSS icon + "FeedSimple by MapSimple"
      Version display
      "Last updated: TIME" (if showLastUpdated)
```

---

## Constants

| Constant | Value | Purpose |
|----------|-------|---------|
| `MIN_POLL_INTERVAL` | 15 | Minimum polling interval in seconds |
| `HIGHLIGHT_DURATION_MS` | 2000 | Duration of new/changed card flash animation |
| `BACKOFF_THRESHOLD` | 3 | Consecutive failures before doubling interval |
| `PAUSE_THRESHOLD` | 6 | Consecutive failures before pausing polling |

---

*Last updated: r002.022 (2026-03-14); drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

All anchors are `path:line` at c8a281d; the working tree was diffed against c8a281d and c9ab15d with `git diff --stat c8a281d HEAD -- widgets/feed-simple widgets/shared-code docs/feed-simple` and `git diff --stat c9ab15d c8a281d -- widgets/feed-simple docs/feed-simple`, both empty. Source: `.review/2026-09-12/flow-drift/FS-FLOW-01.md`, section 1 rows and section 2 items as cited.

- Constructor state (row L29-45): the doc listed 15 fields with `runtimeSortField: null` and `runtimeSortDirection: null`. The code also initializes `noGeometryItemId: null` and `showScrollTop: false`, and initializes `runtimeSortField` to `''` and `runtimeSortDirection` to `'asc'`. `widgets/feed-simple/src/runtime/widget.tsx:126-145` (fields at :139, :140, :142, :143).
- Private members (rows L47-52, L115-121): the doc listed five. The class declares twelve at `widgets/feed-simple/src/runtime/widget.tsx:104-122` plus `scrollContainerRef` at :149; added `noGeometryTimerId` (:106), `feedFeatureLayer` (:113), `feedLayerClickHandler` (:115), `cachedPipeline` (:117), `cachedPipelineKey` (:119), `cachedFilterByStatusRef` (:121), `cachedSearchFieldsRef` (:122), `scrollContainerRef` (:149).
- Mount log (row L57-58; section 2 item 1): the payload carries `version: WIDGET_VERSION` and a `DARK-MODE` log follows when a theme mode is present. `widgets/feed-simple/src/runtime/widget.tsx:156-167`.
- `onActiveViewChange` (row L76; section 2 items 9, 10): the doc described only the `mapView` assignment. The method first cleans up an existing feed layer and clears the joined-layer filter effect (:467-473), assigns `jimuMapView?.view ?? null` (:475), then calls `initFeedLayer` when configured and items exist (:479-481). `initFeedLayer` (:522) calls `setupFeedLayerClickHandler` (:558), defined at :647-678, which selects the card and runs `document.querySelector` on an interpolated item id (:670). All in `widgets/feed-simple/src/runtime/widget.tsx`.
- State Shape table (row L92-109): added `noGeometryItemId` (`widgets/feed-simple/src/runtime/widget.tsx:88`) and `showScrollTop` (:90); `runtimeSortField` is `string` (:94) and `runtimeSortDirection` is `'asc' | 'desc'` (:96), neither nullable.
- `componentDidUpdate` order and branches (rows L138-141, L143-145, L147-149; section 2 items 1-4): the doc said `maxItems` and `filterByStatus` changes only trigger a re-render, listed the DS branch before them, and omitted four branches. The code runs, in order: theme-mode log (`widgets/feed-simple/src/runtime/widget.tsx:177-188`), feed URL (:196-199), interval (:202-204), `maxItems` / `filterByStatus` / `filterNumericMin` / `filterNumericMax` with `setState({ visibleCount: 0 })` and a callback that calls `syncFeedLayerWithProcessedItems()` and `syncJoinedLayerFilterEffect()` (:207-221), `enableFeedMapLayer` toggle (:224-232), style / range renderer / popup recreation (:235-252), DS change with `clearFilterEffect` on the prior DS (:255-267, effect clear at :259-261), range-label re-enrichment (:270-279).
- `componentWillUnmount` (row L165-166; section 2 item 11): added the `noGeometryTimerId` clear (`widgets/feed-simple/src/runtime/widget.tsx:285`), `cleanupFeedLayer()` (:287) and `clearFilterEffect` (:289-292); the unmount log tag is `'POLL'` (:293).
- fetchError banner (row L191-192): rendered only when `pollPaused` is false. `widgets/feed-simple/src/runtime/widget.tsx:1268`.
- Items rendering (row L194-196): the doc named `getDisplayItems()`. Render calls `this.getProcessedItems()` and maps `pipeline.visible` (`widgets/feed-simple/src/runtime/widget.tsx:1171-1172`, :1366). Absence check: `grep -n "getDisplayItems" widgets/feed-simple/src/runtime/widget.tsx` printed nothing (exit 1); positive control `grep -n "getProcessedItems" widgets/feed-simple/src/runtime/widget.tsx` printed :116, :592, :615, :704, :809, :1171.
- Render tree elements (section 2 items 6, 7, 8): added `FeedControls` (`widgets/feed-simple/src/runtime/widget.tsx:1296-1314`), `ColorLegend` (:1317-1323), the no-results message (:1326-1336), per-card toolbar computation (:1345-1362) and `hasGeometry` (:1369-1379), Show more / Show all (:1417-1461), the count label (:1464-1473), the CSV export button (:1476-1502), the source footer with `<a href={config.sourceUrl} target='_blank' rel='noopener noreferrer'>` (:1505-1530, href at :1516), and the scroll-to-top button (:1553-1592) driven by `onScrollContainer` (:1055-1061) and `scrollToTop` (:1064-1066).
- Not changed: rows the report marked as line-number-only drift (constructor, `componentDidMount`, `onOriginDsCreated`, render anchors, footer) keep their original numbers per the note under Overview. Stated file sizes in Key files are covered by the same note. The i18n keys behind the "no feed" and "Loading..." strings (rows L178-182) were not treated as behavioral.
