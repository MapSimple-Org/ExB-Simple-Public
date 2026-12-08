# FS-FLOW-05: Map Integration (Mode B)

## Overview

Describes the spatial join between feed items and a feature service, including
geometry querying via the JSAPI FeatureLayer (respects definitionExpression),
card click behavior (zoom + popup + no-geometry feedback), and the ID-based
skip optimization that prevents redundant feature service requests.

**Key files:**
- `feed-simple/src/runtime/widget.tsx` -- map integration orchestration
- `feed-simple/src/runtime/feed-card.tsx` -- card component with noGeometryMessage prop
- `feed-simple/src/utils/map-interaction.ts` -- pure utility functions
- `feed-simple/src/utils/feature-join.ts` -- JSAPI FeatureLayer queries (respects definitionExpression)
- `feed-simple/src/utils/data-source-builder.ts` -- output DS JSON for settings

Line references in the diagrams below predate the current file sizes (`widget.tsx` 1654 lines, `map-interaction.ts` 363, `feature-join.ts` 143, `feed-layer-manager.ts` 760 at c8a281d) and are not renumbered here; anchors given in the corrections section at the end of this doc are current at c8a281d.

---

## Configuration Requirements

Map integration requires three config values (checked by `isMapIntegrationConfigured`):

| Requirement | Source | Config Field |
|-------------|--------|--------------|
| Feature layer DataSource | `useDataSources[0]` | (widget useDataSources array) |
| Join field on service | `config.joinFieldService` | `joinFieldService` |
| Join field on feed | `config.joinFieldFeed` | `joinFieldFeed` |
| Map widget (for zoom/popup) | `config.mapWidgetId` | `mapWidgetId` |

```
 isMapIntegrationConfigured()                <- map-interaction.ts:23
      |
      +-- useDataSources?.length > 0?
      +-- config.joinFieldService?
      +-- config.joinFieldFeed?
      → All three must be truthy
```

---

## Geometry Query Pipeline

Triggered after every successful feed fetch (widget.tsx:619) and on DS creation
(widget.tsx:347-349).

```
 loadFeed() success                          <- widget.tsx:619
      |
      +-- isMapIntegrationConfigured()?
      |   +-- YES → runQueryGeometries(sortedItems)
      |   +-- NO  → log and skip
      |
      v
 runQueryGeometries(items)                   <- widget.tsx:356
      |
      +-- Guard: missing joinFieldFeed,
      |   joinFieldService, or dataSourceId
      |   → return
      |
      +-- queryGeometries({                  <- widget.tsx:361
      |     items, joinFieldFeed,
      |     joinFieldService, dataSourceId,
      |     mapView: this.mapView,           (r001.035)
      |     previousJoinIds
      |   })
      |
      v
 queryGeometries(params)                     <- map-interaction.ts:205 (c8a281d)
      |
      +-- Guard: no mapView available?       :208-211
      |   → bail { skipped: true, newJoinIds: previousJoinIds }
      |
      +-- findJoinedFeatureLayer(            :215 → helper at :265-278
      |     mapView, dataSourceId)
      |   → DataSourceManager.getDataSource(dataSourceId)
      |   → dsUrl = getDataSourceJson().url, null if empty
      |   → mapView.map.allLayers.find(
      |       l.type === 'feature' && l.url &&
      |       dsUrl.toLowerCase().includes(l.url.toLowerCase()))
      |   → This layer carries the web map's
      |     definitionExpression and filters
      |   → bail { skipped: true, newJoinIds: previousJoinIds }
      |     if the helper returns null       :216-219
      |
      +-- Collect join values from items     :200-203
      |   items.map(item => item[joinFieldFeed])
      |   filter(Boolean)
      |   → bail if empty
      |
      +-- Skip optimization:                 :208-215
      |   newJoinIds === previousJoinIds?
      |   (same size + every ID matches)
      |   +-- YES → return { skipped: true }
      |   +-- NO  → continue to query
      |
      +-- queryFeatureLayerByIds()           :207
      |   (see Feature Layer Query below)
      |
      +-- Return { geometryMap, newJoinIds }
      |
      v
 Back in runQueryGeometries()                <- widget.tsx:369-372
      |
      +-- if (!result.skipped)
          this.previousJoinIds = result.newJoinIds
          setState({ geometryMap: result.geometryMap })
```

---

## Feature Layer Query (r001.035)

`queryFeatureLayerByIds()` (feature-join.ts:55-102) queries via the JSAPI
`FeatureLayer.queryFeatures()` API, which respects the layer's
`definitionExpression` and web map filters. This replaced the previous direct
`esriRequest` REST approach which bypassed all map-level filters.

```
 queryFeatureLayerByIds(featureLayer, joinField, ids) <- feature-join.ts:55
      |
      +-- Guard: empty layer/field/ids       :60-62
      |   → return empty Map
      |
      +-- Deduplicate IDs                    :65
      |
      +-- Log: layer title, joinField,       :68-76
      |   idCount, batch count,
      |   hasDefinitionExpression             (r001.035)
      |
      +-- Batch into groups of 500           :79
      |   (BATCH_SIZE constant)
      |
      +-- For each batch:                    :79-95
      |   queryBatch(featureLayer, joinField, batch)
      |   → merge results into geometryMap
      |   → catch: log error, continue
      |   (partial results are acceptable)
      |
      v
 queryBatch(featureLayer, joinField, ids)    <- feature-join.ts:110
      |
      +-- buildWhereClause()                 :117
      |   allNumeric? → joinField IN (1,2,3)
      |   strings?    → joinField IN ('a','b','c')
      |   (escapes single quotes with '')
      |
      +-- featureLayer.createQuery()         :121
      |   → Pre-populates query.where with
      |     the layer's definitionExpression
      |
      +-- Combine with IN clause:            :122-126
      |   if (query.where && != '1=1')
      |     query.where = (defExpr) AND (inClause)
      |   else
      |     query.where = inClause
      |
      +-- featureLayer.queryFeatures(query)  :130
      |   (JSAPI handles auth automatically)
      |
      +-- Extract geometries                 :132-137
          For each feature:
            joinValue = String(feature.attributes[joinField])
            if geometry exists:
              geom = feature.geometry.toJSON()
              result.set(joinValue, geom)
```

**Key design decision (r001.035):** We find the layer on `mapView.map.allLayers`
rather than using `ds.layer` from the DataSource. The DataSource's layer is a
separate instance that does NOT carry the web map's `definitionExpression`. The
map's layer does.

---

## Card Click Flow

When a user clicks a feed card, the click handler routes through a priority
chain: Feed Map Layer → Spatial Join → External Link.

```
 onCardClick(item, evt)                      <- widget.tsx:656
      |
      +-- Link inside card? (evt.target <a>) :658
      |   --> return (don't intercept)
      |
      +-- Priority 1: Feed Map Layer?        :664
      |   (isFeedMapLayerConfigured + mapView)
      |   +-- YES --> see FS-FLOW-07
      |   |   mode = enableCenterOnClick === true ? 'pan'
      |   |        : enableZoomOnClick !== false ? 'zoom' : 'select'
      |   |   navigateToFeedPoint(mapView, item, config, mode)
      |   |     (widget.tsx:953-957; feed-layer-manager.ts:691-753 at c8a281d)
      |   |   if it resolves false → showNoGeometryMessage()
      |   +-- NO --> continue
      |
      +-- Priority 2: Spatial Join?          :684
      |   (isMapIntegrationConfigured)
      |   |
      |   +-- Same card already selected?    :688
      |   |   --> close popup, deselect
      |   |   --> return (toggle off)
      |   |
      |   +-- Has geometry for this item?    :697
      |   |   +-- YES --> zoom + identify
      |   |   |   inferGeometryType()
      |   |   |   new Graphic({ attrs, geom })
      |   |   |   |
      |   |   |   +-- enableCenterOnClick === true?    (widget.tsx:1002-1009)
      |   |   |   |   YES → goTo(buildPanTarget).then(doIdentify)
      |   |   |   +-- else enableZoomOnClick !== false? (:1010-1016)
      |   |   |   |   YES → goTo(buildGoToTarget).then(doIdentify)
      |   |   |   +-- else → doIdentify() immediately   (:1017-1020)
      |   |   |   |
      |   |   |   +-- setState({ selectedItemId })
      |   |   |
      |   |   +-- NO --> card click feedback  (r001.035)
      |   |       log 'card-click-no-geometry'
      |   |       setState({ selectedItemId })
      |   |       showNoGeometryMessage(itemId)
      |   |       → blue border + info banner
      |   |
      |   +-- return
      |
      +-- Priority 3: External Link?         :742
          externalLinkTemplate?
          +-- YES --> resolveExternalLinkUrl(template, item)
          |   (shared-code/mapsimple-common/token-renderer.ts:403-417;
          |    returns undefined when isDangerousUrl, :415 → no-op)
          |   window.open(url, '_blank', 'noopener')   (widget.tsx:1039)
          +-- NO --> no-op
```

**Key design decision (r001.034):** Zoom and identify are independent.
`enableZoomOnClick` controls only the `goTo` animation. Popups and feature
identification always run, regardless of zoom setting. `enableCenterOnClick === true`
selects a pan `goTo` (`buildPanTarget`, map-interaction.ts:97-106) instead of the zoom
one and takes precedence over `enableZoomOnClick` (widget.tsx:1001-1009 at c8a281d);
identify still runs after it.

---

## No-Geometry Card Feedback (r001.035)

When a card click fails to interact with the map, the widget shows a temporary
info banner below the card that auto-dismisses after 3 seconds.

```
 showNoGeometryMessage(itemId)               <- widget.tsx:757
      |
      +-- Clear any existing timer           :758
      +-- setState({ noGeometryItemId })     :759
      +-- setTimeout(3000)                   :760-763
          → setState({ noGeometryItemId: null })
```

The `noGeometryItemId` state is compared to each card's ID in the render loop.
When matched, the `noGeometryMessage` prop is passed to `FeedCard`:

```
 FeedCard render                             <- feed-card.tsx:137-158
      |
      +-- noGeometryMessage prop truthy?
          +-- YES → render info bar:
          |   - Light blue background (#e8f0fe)
          |   - ℹ icon + message text
          |   - fadeIn animation (0.2s)
          |   - "Feature not found on map" (spatial join)
          |   - "No valid coordinates" (feed map layer)
          +-- NO → nothing
```

| Path | Message (i18n key) | Trigger |
|------|-------------------|---------|
| Spatial join | `noGeometryOnMap` | `geometryMap` has no entry for join value |
| Feed Map Layer | `noValidCoordinates` | `navigateToFeedPoint` resolves false (missing/NaN coords at feed-layer-manager.ts:697-703, or its catch at :746-752) |

---

## Geometry Type Inference

REST API JSON omits the `type` property that JSAPI requires for autocasting:

```
 inferGeometryType(restGeom)                 <- map-interaction.ts:40
      |
      +-- x + y defined?     → type = 'point'
      +-- rings defined?     → type = 'polygon'
      +-- paths defined?     → type = 'polyline'
      +-- points defined?    → type = 'multipoint'
```

---

## Zoom Target Computation

```
 buildGoToTarget(graphic, geomType, pointZoom, polyBuffer) <- map-interaction.ts:60
      |
      +-- Point geometry?
      |   → { target: graphic, zoom: zoomFactorPoint }
      |
      +-- Line/Polygon geometry?
          → geometry.extent.expand(zoomFactorPoly)
```

| Config | Default | Purpose |
|--------|---------|---------|
| `zoomFactorPoint` | 15 | Map zoom level for point features (no hard max — JSAPI clamps to basemap) |
| `zoomFactorPoly` | 1.5 | Extent expansion factor (1.0 = tight, 2.0 = double) |
| `enableZoomOnClick` | true | When false, zoom is skipped but identify/popup still runs |
| `enableCenterOnClick` | false (checked `=== true`) | When true, card click pans to the feature without changing zoom; identify/popup still runs (widget.tsx:1002-1009, :954-957 at c8a281d) |

All `goTo` calls on this path pass a literal `duration: 800` (widget.tsx:1007, :1014,
:1134; feed-layer-manager.ts:715, :717 at c8a281d). `constants.ts:9` defines
`MAP_ANIMATION_DURATION_MS = 800`. `grep -n constants widgets/feed-simple/src/runtime/widget.tsx`
returns no line (exit 1; positive control: `utils/map-interaction.ts:18` and
`utils/feed-layer-manager.ts:23` both import `MOBILE_BREAKPOINT_PX` from `../constants`),
so the constant is not consumed by `widget.tsx`, and `feed-layer-manager.ts` imports the
module without using that constant.

---

## Feature Identification (Popup)

The widget identifies the feature on the map layer and opens its configured
popup. When zoom or center is enabled, this runs after the `goTo` animation completes.
When neither is enabled (`enableZoomOnClick === false` and `enableCenterOnClick` not
`true`), it runs immediately.

```
 identifyFeatureOnMap(params)                <- map-interaction.ts:127 (c8a281d)
      |
      +-- Guard: no mapView? → return        :129
      |
      +-- findJoinedFeatureLayer(            :132 → helper at :265-278
      |     mapView, dataSourceId)
      |   (DS lookup, DS URL, case-insensitive
      |    URL containment; same helper as queryGeometries)
      |
      +-- Guard: no layer found?             :133-136
      |   → log and return
      |
      +-- featureLayer.queryFeatures()       :140-146
      |   where: buildWhereClause(joinField, [joinValue])
      |          (feature-join.ts:33-40: `joinField IN (...)`,
      |           numeric unquoted, strings quoted with '' escaping)
      |   outFields: ['*']
      |   returnGeometry: true
      |
      +-- ExB popup lazy-init workaround
      |   if (!mapView.popup?.open)
      |   → mapView.popup = new Popup({ view })
      |
      +-- mapView.popup.open({
          features: [feature],
          location: point or extent.center
        })
```

---

## Skip Optimization

The geometry query is expensive (network + REST API). The widget caches the set of
join IDs from the last query and skips re-querying if the IDs are identical:

```
previousJoinIds (instance variable)
      |
      +-- After loadFeed success:
      |   queryGeometries() compares newJoinIds vs previousJoinIds
      |   Same set? → skip query, return { skipped: true }
      |
      +-- On DS change (componentDidUpdate):
          previousJoinIds = new Set()  (force re-query)
```

This means polling cycles that return the same feed items with the same join
field values do NOT re-query the feature service.

---

## DataSourceComponent and JimuMapViewComponent

Both are rendered conditionally in the widget's render tree:

```
 DataSourceComponent                         <- widget.tsx:910-914
      |
      +-- Rendered if: isMapIntegrationConfigured()
      +-- useDataSource: props.useDataSources[0]
      +-- onDataSourceCreated → onOriginDsCreated()
          → triggers initial geometry query if items exist

 JimuMapViewComponent                        <- widget.tsx:917-920
      |
      +-- Rendered if: config.mapWidgetId is set
      +-- useMapWidgetId: config.mapWidgetId
      +-- onActiveViewChange → stores mapView ref
```

---

## Three Click Behaviors (Priority Order)

| Priority | Config State | Card Click Behavior |
|----------|-------------|---------------------|
| 1 | Feed Map Layer configured | Zoom to point (if enabled) + open popup; toggle off on re-click; info banner if no coords |
| 2 | Spatial Join configured | Zoom to feature (if enabled) + identify via popup; toggle off on re-click; info banner if no geometry |
| 3 | externalLinkTemplate only | Open substituted URL in new browser tab |
| -- | Neither configured | Cards are not interactive (no pointer cursor) |

`isCardClickable()` returns true if any click behavior is available.

---

## FeatureEffect on Joined Layer (r002.027)

When search or filter is active, non-matching features on the joined map layer
are dimmed using JSAPI's `FeatureEffect`. This provides visual feedback on the
map showing which features correspond to the currently visible cards.

### Effect Application Flow

```
 syncJoinedLayerFilterEffect()               <- widget.tsx
      |
      +-- Guard: no mapView or no DS?
      |   → return
      |
      +-- Collect filteredJoinValues from
      |   getProcessedItems().allProcessed
      |   (items after search/filter, before pagination)
      |
      +-- Collect allJoinValues from
      |   this.state.items (all items)
      |
      +-- applyFilterEffect({                 <- map-interaction.ts
      |     mapView, dataSourceId,
      |     joinField, filteredJoinValues,
      |     allJoinValues
      |   })
      |
      v
 applyFilterEffect(params)                   <- map-interaction.ts
      |
      +-- findJoinedFeatureLayer()           (map-interaction.ts:265-278)
      |   mapView.map.allLayers.find(
      |     l.type === 'feature' && l.url &&
      |     dsUrl.toLowerCase().includes(l.url.toLowerCase()))
      |   → bail if not found
      |
      +-- mapView.whenLayerView(layer)
      |   → get LayerView (async)
      |
      +-- No filter active?
      |   (filteredValues.length === allValues.length)
      |   → layerView.featureEffect = null
      |   → return (clear effect)
      |
      +-- Build WHERE clause:
      |   joinField IN ('val1','val2',...)
      |
      +-- layerView.featureEffect = new FeatureEffect({
          filter: new FeatureFilter({ where }),
          excludedEffect: 'grayscale(100%) opacity(30%)'
        })
```

### Effect Triggers

| Trigger | Location | Notes |
|---------|----------|-------|
| Search change | `onSearchChange` callback | After search query updates |
| Filter/maxItems change | `componentDidUpdate` | When config filtering changes |

### Effect Cleanup

| Trigger | Action |
|---------|--------|
| `componentWillUnmount` | `clearFilterEffect()` |
| `onActiveViewChange` | `clearFilterEffect()` (view switched) |
| DataSource change | `clearFilterEffect()` (DS reconfigured) |

```
 clearFilterEffect(mapView, dataSourceId)    <- map-interaction.ts
      |
      +-- findJoinedFeatureLayer()
      +-- mapView.whenLayerView(layer)
      +-- layerView.featureEffect = null
```

---

*Last updated: r002.030 (2026-03-14); drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

Source: `.review/2026-09-12/flow-drift/FS-FLOW-05.md`. Anchors re-read from the working tree, which matches c8a281d for every FeedSimple and shared-code file (`git diff --stat c8a281d HEAD -- widgets/feed-simple widgets/shared-code` printed nothing). Paths below are under `widgets/feed-simple/src/` unless prefixed.

- Doc said `queryGeometries` fetches the DataSource and URL inline, then guards `mapView`, then matches `dsUrl.includes(layer.url)`. Code guards `mapView` first (`utils/map-interaction.ts:208-211`), then calls `findJoinedFeatureLayer` (`:215`, helper `:265-278`), which does the DS lookup and matches `l.type === 'feature' && l.url && dsUrl.toLowerCase().includes(l.url.toLowerCase())` (`:273-275`). Bail returns carry `skipped: true` and `newJoinIds: previousJoinIds` (`:210`, `:218`, `:227`). Report rows L70-73, L76-77, L79-85; section 2 items 5 and 6.
- Doc said Priority 1 calls `zoomToFeedPoint with skipZoom`. Code calls `navigateToFeedPoint(this.mapView, item, this.props.config, mode)` with `mode` in `'zoom' | 'pan' | 'select'` chosen from `enableCenterOnClick` and `enableZoomOnClick`. `runtime/widget.tsx:953-957`; `utils/feed-layer-manager.ts:691-753`. `grep -rn zoomToFeedPoint widgets/feed-simple/src` hits only the comment at `feed-layer-manager.ts:685`. Report rows L188-193, L264-267; section 2 item 1.
- Doc said the spatial-join branch is two-way on `enableZoomOnClick`. Code is three-way: `enableCenterOnClick === true` pans via `buildPanTarget` (`widget.tsx:1002-1009`), else `enableZoomOnClick !== false` zooms (`:1010-1016`), else identifies immediately (`:1017-1020`). Report row L207-209; section 2 item 1.
- Doc said Priority 3 substitutes tokens and calls `window.open(url, '_blank')`. Code resolves through `resolveExternalLinkUrl` (`widgets/shared-code/mapsimple-common/token-renderer.ts:403-417`, undefined when `isDangerousUrl` at `:415`) and calls `window.open(url, '_blank', 'noopener')` (`widget.tsx:1035-1039`). Report row L221-225.
- Doc said `identifyFeatureOnMap` does its own DS/URL lookup and queries `where: joinField = joinValue`. Code uses `findJoinedFeatureLayer` (`map-interaction.ts:132`) and `buildWhereClause(joinField, [joinValue])` (`:140`), which emits an `IN (...)` clause (`utils/feature-join.ts:33-40`). Report rows L315-324, L326-329.
- Doc did not mention `goTo` durations. Code passes the literal `800` at `widget.tsx:1007`, `:1014`, `:1134` and `feed-layer-manager.ts:715`, `:717`; `constants.ts:9` defines `MAP_ANIMATION_DURATION_MS = 800`; `grep -n constants runtime/widget.tsx` returns no line (exit 1; positive controls `utils/map-interaction.ts:18`, `utils/feed-layer-manager.ts:23`). Report section 2 item 12.
- Doc's FeatureEffect block repeated the old `dsUrl.includes(layer.url)` comparison for the same helper; updated to the case-insensitive form at `map-interaction.ts:273-275`. Same row as the first bullet (L79-85); the surrounding block (row L426-449) otherwise matched.
- Not renumbered: line ranges in rows L31, L43, L44, L54, L68, L98, L183, L195, L240, L252, L276, L289, L313, L369, L376 moved but the described behavior matches; a sentence near the top states that line references predate the current file sizes.
- Left as is: section 2 items 2, 3, 4, 7-11, 13-16 (toolbar buttons, `ensureFeedLayerVisible`, mobile popup params, map-to-card sync, `resolveLinkUrl`, extra debug actions) describe code the doc never claimed and were not flagged as drift; the `'1=0'` where clause when `filteredJoinValues` is empty (`map-interaction.ts:326-328`) sits in a row marked matches and is noted here only.
