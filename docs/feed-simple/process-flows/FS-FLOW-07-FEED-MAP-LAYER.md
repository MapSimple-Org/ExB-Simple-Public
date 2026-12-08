# FS-FLOW-07: Feed Map Layer (Mode C)

## Overview

Describes the client-side FeatureLayer generated from feed item coordinates,
including layer creation, poll-cycle sync, bidirectional card-map click behavior,
and CustomContent popup rendering.

**Key files:**
- `feed-simple/src/runtime/widget.tsx` -- layer lifecycle orchestration (1612 lines)
- `feed-simple/src/utils/feed-layer-manager.ts` -- layer creation, sync, destroy, popups, navigation (800 lines)

Line references in this doc predate the current file sizes (r003.005 era; the
files are now 1654 and 760 lines respectively) and are not renumbered here.
Function names and behavior are the durable anchors; see the corrections
section at the end for the specific behavioral fixes verified 2026-09-12.

---

## Configuration Requirements

Feed Map Layer requires four config values (checked by `isFeedMapLayerConfigured`):

| Requirement | Config Field | Example |
|-------------|-------------|---------|
| Feature enabled | `enableFeedMapLayer` | `true` |
| Latitude field | `latitudeField` | `origin.latitude.value` |
| Longitude field | `longitudeField` | `origin.longitude.value` |
| Map widget | `mapWidgetId` | `widget_3` |

```
 isFeedMapLayerConfigured(config)             <- feed-layer-manager.ts:79
      |
      +-- config.enableFeedMapLayer?
      +-- config.latitudeField?
      +-- config.longitudeField?
      +-- config.mapWidgetId?
      --> All four must be truthy
```

---

## Layer Creation

Triggered when `mapView`, config, and parsed items are all available. In r002,
layer creation also happens in the `setState` callback after items arrive from
`loadFeed()`, fixing a race condition where the layer could be created before
state was committed.

```
 componentDidUpdate / onActiveViewChange /    <- widget.tsx
 setState callback (r002)                     (race condition fix)
      |
      +-- isFeedMapLayerConfigured(config)?
      |   +-- NO --> skip
      |   +-- YES --> continue
      |
      +-- mapView available?
      |   +-- NO --> skip
      |   +-- YES --> continue
      |
      +-- initFeedLayer(items, fieldNames)       <- widget.tsx:485
      |
      +-- createFeedFeatureLayer(                <- feed-layer-manager.ts:94
      |     widgetId, config, fieldNames)
      |
      +-- Build field mapping                    :101
      |   buildFieldMapping(fieldNames)
      |   original.key -> sanitized_key
      |   (dots and `[` replaced with `_`, `@` with `_at_`,
      |    `]` removed; see Field Name Sanitization below)
      |   Cached by fieldNames reference (r003.005)
      |
      +-- Define FeatureLayer fields             :110-121
      |   All fields as type 'string'
      |   + OBJECTID as oid
      |   + FEED_ITEM_ID as string
      |   (statusField stored as 'double' when ClassBreaksRenderer active)
      |
      +-- Build renderer                         :124
      |   buildRenderer(config)
      |   ClassBreaksRenderer when colorMode='range' + rangeColorBreaks
      |   SimpleRenderer otherwise (color, size, style from config)
      |
      +-- new FeatureLayer({                     :126-138
      |     id: LAYER_ID_PREFIX + widgetId,
      |     source: [],
      |     objectIdField: 'OBJECTID',
      |     listMode: 'show',
      |     renderer
      |   })
      |
      +-- mapView.map.add(layer)                 <- widget.tsx:498
      |
      +-- Build + assign PopupTemplate           <- widget.tsx:502-509
      |   buildPopupTemplate(config, fieldNames,  <- feed-layer-manager.ts:155
      |     filterCtx, fieldMapping)
      |
      +-- syncFeedItemsToLayer(layer, items,     <- widget.tsx:512-518
      |     config, fieldNames, getItemId)
      |   (initial population)
      |
      +-- setupFeedLayerClickHandler()           <- widget.tsx:521
```

---

## Poll-Cycle Sync

After each successful feed fetch, items are synced to the existing layer.
Sync happens inside the `setState` callback to ensure committed state
is used. `syncFeedLayerWithProcessedItems` syncs the layer with
pipeline output (post filter/search/sort) rather than raw items.

As of r003.005, sync uses a **diff-based** approach: it compares
`FEED_ITEM_ID` values between the existing layer features and the
incoming items to determine targeted adds, updates, and deletes —
instead of the previous delete-all/add-all full-replace strategy.

Items are stamped with `_feedItemId` at fetch time in `loadFeed()`
(widget.tsx:801-804) via `computeItemId()`, which uses `joinFieldFeed`
if configured or hashes all field values as a fallback. This cached
stamp is read by `getItemId()` (widget.tsx:360) and passed as the
`getItemId` callback to `syncFeedItemsToLayer`.

```
 loadFeed() setState callback                 <- widget.tsx:833-842
      |
      +-- feedLayer exists?
      |   +-- NO --> syncFeedLayer() (creates layer if needed)
      |   +-- YES --> continue
      |
      +-- syncFeedLayerWithProcessedItems()      <- widget.tsx:552
      |   reads from getProcessedItems().allProcessed
      |   (syncs post-pipeline items, not raw items)
      |
      +-- syncFeedItemsToLayer(                  <- feed-layer-manager.ts:384
      |     layer, items, config, fieldNames, getItemId)
      |
      +-- buildFieldMapping(fieldNames)          :391  (cached by reference)
      |
      +-- Build new Graphics                     buildGraphicFromItem() :287
      |   For each item:
      |     Parse lat/lon, skip invalid
      |     Sanitize field names for attributes
      |     Store FEED_ITEM_ID from getItemId()
      |     new Graphic({ Point, attributes })
      |
      +-- Query existing features                :447 layer.queryFeatures()
      |   outFields: [OBJECTID, FEED_ITEM_ID]
      |
      +-- Diff by FEED_ITEM_ID                   :458-488
      |   +-- existingIdMap: FEED_ITEM_ID -> OBJECTID
      |   +-- toAdd:    new IDs not on layer
      |   +-- toUpdate: IDs in both (reuse OBJECTID)
      |   +-- toDelete: old IDs not in incoming
      |
      +-- Debug log: sync-diff                   :490 (counts for each)
      |
      +-- Apply targeted edits                   :504-512
      |   +-- batchApplyEdits(deleteFeatures)    (if toDelete > 0)
      |   +-- batchApplyEdits(updateFeatures)    (if toUpdate > 0)
      |   +-- batchApplyEdits(addFeatures)       (if toAdd > 0)
      |   Each batched in groups of 500          :344
      |
      +-- Debug log: sync-complete               :515
          added, updated, deleted, errors, skippedCoords
```

### Diff-Based Sync Performance (r003.005)

On a typical poll cycle where most items are unchanged:
- **Delete**: 0 (no items removed from feed)
- **Update**: N (all existing items refreshed in-place)
- **Add**: 0 (no new items)

This avoids the expensive delete-all + add-all pattern which caused
visible flicker and unnecessary OBJECTID churn. The `FEED_ITEM_ID`
attribute (stamped on items at fetch time via `_feedItemId`) is the
stable key used for diffing.

---

## CustomContent Popup

Popups use JSAPI's `CustomContent` for reliable HTML from both programmatic
opens and native map clicks.

```
 buildPopupTemplate(config, fieldNames,       <- feed-layer-manager.ts:155
   filterContext, fieldMapping)
      |
      +-- Determine template                     :161
      |   config.feedMapLayerPopupTemplate
      |   || config.cardTemplate
      |
      +-- Build dynamic title function           :168-187
      |   Uses popupTitleTemplate / popupTitleTemplateMobile
      |   Picks mobile vs desktop based on mapView.width
      |
      +-- No template? Return fields-only        :189-201
      |   PopupTemplate with 'fields' content
      |   (first 20 fields)
      |
      +-- new CustomContent({                    :208-256
      |     creator: (event) => {
      |       graphic = event.graphic
      |       attrs = graphic.attributes
      |
      |       reconstructFeedItem(attrs,          :218
      |         fieldMapping.toOriginal)
      |       Reverse-map sanitized field names
      |       back to original dot-path keys
      |
      |       substituteTokens(template, item)    :219
      |       convertTemplateToHtml(result)        :220
      |
      |       Mobile responsive: if mobileTemplate :230-245
      |       differs, render both with CSS media
      |       query toggle at 600px
      |
      |       Return div element
      |     }
      |   })
      |
      +-- new PopupTemplate({                    :258-262
          title (dynamic or static),
          content: [customContent]
        })
```

---

## Bidirectional Click Sync

### Card Click --> Map

```
 onCardClick(item, evt)                       <- widget.tsx:889
      |
      +-- Feed Map Layer configured?             :897
      |   +-- NO --> fall through to spatial join / external link
      |   +-- YES --> continue
      |
      +-- Same card already selected?            :899
      |   +-- YES --> close popup, deselect      :900-906
      |   +-- NO  --> continue
      |
      +-- ensureFeedLayerVisible()               :909  (r001.039)
      |   if layer.visible === false:
      |     layer.visible = true
      |     log 'layer-visibility-restored'
      |
      +-- Determine mode from config             :912-915
      |   enableCenterOnClick → 'pan'
      |   enableZoomOnClick   → 'zoom' (default)
      |   both false          → 'select'
      |
      +-- navigateToFeedPoint(mapView, item,     :916
      |     config, mode)
      |                                          <- feed-layer-manager.ts:731
      |
      +-- Parse lat/lon from item                :737-743
      |
      +-- Navigate (conditional on mode)         :753-758
      |   'zoom': mapView.goTo({ target: point, zoom })
      |   'pan':  mapView.goTo({ center: point })
      |   'select': skip navigation
      |
      +-- Popup (only when the 100 m queryFeatures returns features, feed-layer-manager.ts:732-742)                         :762-783
      |   Lazy-init popup if needed
      |   Query feed layer for nearby feature
      |   applyMobilePopupBehavior()             :781
      |   popup.open({ features, location })
      |
      +-- setState({ selectedItemId })           :920
```

### Toolbar Zoom / Pan --> Map

Both toolbar buttons delegate to `handleMapNavigation(item, mode)`,
which consolidates zoom/pan logic. The old `onCardZoom` / `onCardPan`
remain as one-liner delegates for JSX callback compatibility:

```
 onCardZoom(item)                             <- widget.tsx:1107
 onCardPan(item)                              <- widget.tsx:1110
      |  (one-liner delegates)
      v
 handleMapNavigation(item, mode)              <- widget.tsx:1061
      |
      +-- Feed Map Layer configured?             :1066
      |   +-- NO --> fall through to spatial join
      |   +-- YES --> continue
      |
      +-- ensureFeedLayerVisible()               :1067  (r001.039)
      |
      +-- navigateToFeedPoint(mapView, item,     :1068
      |     config, mode)
      |                                          <- feed-layer-manager.ts:731
      |
      +-- setState({ selectedItemId })           :1072
```

### Map Click --> Card

```
 setupFeedLayerClickHandler()                 <- widget.tsx:610
      |
      +-- mapView.on('click', async (event))     :613
      |
      +-- hitTest(event)                         :616
      |   Filter to feed layer only
      |
      +-- Hit found?                             :624
      |   +-- NO --> return
      |   +-- YES --> extract FEED_ITEM_ID       :626
      |
      +-- setState({ selectedItemId })           :628
      |
      +-- Find matching card DOM element         :633
      |   querySelector(`[data-feed-item-id="${id}"]`)
      |
      +-- scrollIntoView({ behavior: 'smooth' }) :635
```

---

## Layer Destruction

```
 destroyFeedFeatureLayer(mapView, widgetId)   <- feed-layer-manager.ts:534
      |
      +-- Find layer by LAYER_ID_PREFIX + widgetId :538-539
      +-- mapView.map.remove(layer)              :541
      +-- layer.destroy()                        :542
      +-- Debug log: layer-destroyed             :543
```

Called from widget.tsx `cleanupFeedLayer()` (:646-655) in three scenarios:
- Widget unmount (`componentWillUnmount`)      :252
- Config disable (enableFeedMapLayer -> false)
- Map view change (old layer cleaned up before new one created)

---

## Field Name Sanitization

JSAPI FeatureLayer field names cannot contain `.`, `@`, or `[]`.

```
 buildFieldMapping(fieldNames)               <- feed-layer-manager.ts:54
      |
      +-- Cache check: same fieldNames ref?      :58
      |   +-- YES --> return cached result (r003.005)
      |   +-- NO  --> rebuild maps
      |
      +-- For each field name:                   :64-68
      |   sanitized = name
      |     .replace(/@/g, '_at_')
      |     .replace(/\./g, '_')
      |     .replace(/\[/g, '_')
      |     .replace(/\]/g, '')
      |
      +-- Cache result + fieldNames ref          :69-71
      |
      +-- Return { toSanitized, toOriginal } maps
          toSanitized: original --> sanitized
          toOriginal:  sanitized --> original
```

The `toOriginal` map is used by `CustomContent` popup creators to
reconstruct the original FeedItem from sanitized feature attributes.
The cache avoids rebuilding two Maps + n iterations on every poll cycle
when field names haven't changed (r003.005).

---

## Mobile Popup Behavior

`getMobilePopupParams()` (widget.tsx:1088) extracts the four mobile popup
config values into a plain object. It is spread into the `identifyFeatureOnMap`
params on the two spatial-join identify calls only (widget.tsx:997 and :1136).
The Feed Map Layer paths (card click at widget.tsx:957 and toolbar zoom/pan at
widget.tsx:1109) pass the full `IMConfig` to `navigateToFeedPoint`, which
forwards `config` to `applyMobilePopupBehavior` (feed-layer-manager.ts:741).

`applyMobilePopupBehavior()` lives in shared code
(`shared-code/mapsimple-common/mobile-popup-behavior.ts:33`, imported at
feed-layer-manager.ts:24). It sets dock position (mobile-popup-behavior.ts:40-53)
and hides the action bar (mobile-popup-behavior.ts:56-66) based on
`mapView.width` vs `MOBILE_BREAKPOINT_PX`. It does not set collapsed state
(comment at mobile-popup-behavior.ts:30-31). Collapsed state is added to the
`popup.open()` options by `buildPopupOpenOptions()`
(feed-layer-manager.ts:664-675) when `mobilePopupCollapsed` is set and the
viewport is at or below the breakpoint (:671).

---

*Last updated: r003.005 (2026-03-16); drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

Source: `.review/2026-09-12/flow-drift/FS-FLOW-07.md`. Anchors are path:line at
c8a281d (working tree identical for these files). Line-offset-only rows from
that report are covered by the note under Key files and were not renumbered.

- Layer Creation, field mapping step (report row L62-66). Doc said dots, `@`,
  and `[]` are replaced with `_`. Code: `sanitizeFieldName` replaces `@` with
  `_at_`, `.` and `[` with `_`, and `]` with the empty string
  (`widgets/feed-simple/src/utils/feed-layer-manager.ts:48-54`). The regex list
  under Field Name Sanitization already matched; the summary line did not.
- Mobile Popup Behavior, first paragraph (report row L375-378). Doc said
  `getMobilePopupParams()` is shared by card click, toolbar zoom/pan, and spatial
  join identify. Code: it is defined at
  `widgets/feed-simple/src/runtime/widget.tsx:1088` and spread only into the two
  `identifyFeatureOnMap` calls (`widget.tsx:997`, `widget.tsx:1136`). The feed
  layer paths call `navigateToFeedPoint(this.mapView, item, this.props.config,
  mode)` (`widget.tsx:957`, `widget.tsx:1109`), and that function passes
  `config` to `applyMobilePopupBehavior` (`feed-layer-manager.ts:741`).
- Mobile Popup Behavior, second paragraph (report row L380-382). Doc placed
  `applyMobilePopupBehavior()` at feed-layer-manager.ts:665 and said it manages
  collapsed state. Code: the function is exported from
  `widgets/shared-code/mapsimple-common/mobile-popup-behavior.ts:33` and
  imported at `feed-layer-manager.ts:24`; dock handling is at
  `mobile-popup-behavior.ts:40-53`, action bar at `:56-66`, and the doc comment
  at `:30-31` states it does not handle collapsed state. Collapsed is set by
  `buildPopupOpenOptions` (`feed-layer-manager.ts:664-675`, condition at `:671`),
  whose result is passed to `mapView.popup.open` at `feed-layer-manager.ts:742`.
- Doc said the identify path opens the popup always. Code opens it only when `feedLayer.queryFeatures` (100 m, meters) returns at least one feature: `widgets/feed-simple/src/utils/feed-layer-manager.ts:732-742` at c8a281d. Drift report row L264-268. Applied 2026-09-12 20:00 on the owner's instruction after the batch pass left it as unclassified.
