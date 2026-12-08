# FS-FLOW-09: RESPONSIVE RENDERING

Responsive card template, toolbar position, and popup template rendering for
mobile viewports. Card layout and popup body use CSS `@media` queries at the
600px breakpoint. Popup title selection (feed-layer-manager.ts:185-186),
collapsed state (feed-layer-manager.ts:671), and dock and action bar handling
(shared-code/mapsimple-common/mobile-popup-behavior.ts:38) read `mapView.width`
in JavaScript at popup time.

## Key Files

| File | Role |
|------|------|
| `config.ts` | `cardTemplateMobile`, `toolbarPositionMobile`, `feedMapLayerPopupTemplateMobile`, `feedMapLayerPopupTitleMobile`, `mobilePopupCollapsed`, `mobilePopupDockPosition`, `mobilePopupHideDockButton`, `mobilePopupHideActionBar` fields |
| `feed-card.tsx` | Responsive card content + toolbar rendering with CSS media query toggle |
| `feed-layer-manager.ts` | Responsive popup template rendering in `buildPopupTemplate()`; calls `applyMobilePopupBehavior()` from shared-code |
| `map-interaction.ts` | Calls `applyMobilePopupBehavior()` from shared-code for spatial join popups |
| `shared-code/mobile-popup-behavior.ts` | Exports `applyMobilePopupBehavior()` (used by FS at feed-layer-manager.ts:741 and map-interaction.ts:157, and by QS at query-result.tsx:969) and `getPopupCollapsedOption()` (called by QS at query-result.tsx:970 only; FS builds the collapsed option itself in `buildPopupOpenOptions`, feed-layer-manager.ts:664-675, and inline at map-interaction.ts:165-167) |
| `widget.tsx` | Passes mobile config props; popup change detection in `componentDidUpdate` |
| `setting.tsx` | "Card Template (Mobile)", "Toolbar Position (Mobile)", "Popup Template (Mobile)", "Mobile Popup Behavior" UI |

## Overview

Three independent responsive overrides, each following the same pattern:

1. **Mobile Card Template** (`cardTemplateMobile`) — simplified card content at ≤ 600px
2. **Mobile Toolbar Position** (`toolbarPositionMobile`) — different toolbar layout at ≤ 600px
3. **Mobile Popup Template** (`feedMapLayerPopupTemplateMobile`) — simplified popup at ≤ 600px

All three are optional. When empty, the desktop setting is used on all screen
sizes and no responsive wrapper divs are emitted.

---

## Flow 1: Card Rendering (feed-card.tsx)

```
FeedCard render
  |
  +-- Compute desktopPos, mobilePos, hasMobileContent, hasMobileToolbarOverride
  |
  +-- needsResponsive = hasMobileContent || hasMobileToolbarOverride ?
  |     |
  |     NO --> renderCardLayout() — simple path
  |     |       Single flex container, single content, single toolbar
  |     |       No media query wrappers
  |     |
  |     YES --> renderCardLayout() — responsive path
  |              |
  |              +-- Desktop layout div (hidden at ≤ 600px)
  |              |     flex-direction: row (right/menu) or column (bottom)
  |              |     Desktop content + renderToolbarForPosition(desktopPos)
  |              |
  |              +-- Mobile layout div (hidden at > 600px)
  |                    flex-direction: row (right/menu) or column (bottom)
  |                    Mobile content + renderToolbarForPosition(mobilePos)
```

### Toolbar Position Dispatch (renderToolbarForPosition)

```
renderToolbarForPosition(pos)
  |
  +-- pos === 'menu'   --> renderKebabMenu()
  |                          jimu-ui Dropdown (portal-based, no clipping)
  |                          DropdownButton with KebabIcon (three dots)
  |                          DropdownItems for zoom/pan/link/expand
  |
  +-- pos === 'right'  --> renderButtonToolbar(vertical=true)
  |                          Vertical strip with left border
  |
  +-- pos === 'bottom' --> renderButtonToolbar(vertical=false)
                             Horizontal row with top border
```

### CSS Media Query Pattern

The toggle is written with the Emotion `css` prop (class rules), not inline
`style` attributes (feed-card.tsx:420-425 and :430-435):

```tsx
{/* Desktop layout */}
<div css={css`
  display: flex;
  flex-direction: ${desktopSide && hasToolbar ? 'row' : 'column'};
  @media (max-width: ${MOBILE_BREAKPOINT_PX}px) { display: none !important; }
`}>
  <div>...desktop content...</div>
  {renderToolbarForPosition(desktopPos)}
</div>

{/* Mobile layout */}
<div css={css`
  display: none;
  flex-direction: ${mobileSide && hasToolbar ? 'row' : 'column'};
  @media (max-width: ${MOBILE_BREAKPOINT_PX}px) { display: flex !important; }
`}>
  <div>...mobile content...</div>
  {renderToolbarForPosition(mobilePos)}
</div>
```

### Template Content Chain (feed-card.tsx:211-215)

Both `content` (feed-card.tsx:229) and `mobileContent` (feed-card.tsx:231) come
from `renderTemplateContent(tmpl)`:

1. `substituteTokens(tmpl, item, filterContext)` (feed-card.tsx:212; engine
   `shared-code/mapsimple-common/token-renderer.ts:141`). Each substituted item
   value passes `escapeHtml` at token-renderer.ts:156, which encodes `& < > " '`
   (token-renderer.ts:61-67). Null or undefined values become `''`.
2. `convertTemplateToHtml(substituted)` (feed-card.tsx:213; engine
   `shared-code/mapsimple-common/markdown-template-utils.ts:121`). The template
   text passes through this step without entity encoding: `grep -n escapeHtml`
   over markdown-template-utils.ts returned no match (exit 1); the positive
   control for the same pattern over token-renderer.ts matched at :46, :54, :69.
3. `<div css={templateCss} dangerouslySetInnerHTML={{ __html: rendered }} />`
   (feed-card.tsx:214).

When `cardTemplate` is empty, `renderRawFields()` renders keys and values as JSX
text nodes instead (feed-card.tsx:217-226, selected at :229).

---

## Flow 2: Popup Template (feed-layer-manager.ts)

```
buildPopupTemplate()
  |
  +-- template = feedMapLayerPopupTemplate || cardTemplate       (desktop)
  +-- mobileTemplate = feedMapLayerPopupTemplateMobile
  |                     || cardTemplateMobile                    (cascade)
  |                     || ''                                    (empty = no mobile)
  |
  +-- CustomContent creator (runs per popup open)
        |
        +-- Reconstruct FeedItem from sanitized JSAPI attributes
        +-- substituteTokens(template) → desktop HTML
        |
        +-- mobileTemplate && mobileTemplate !== template ?
              |
              NO --> Single template, no wrapper divs
              |
              YES --> Both templates with CSS media query toggle
                       .feed-popup-desktop / .feed-popup-mobile
                       @media(max-width:600px) toggle display
```

### Mobile Popup Cascade

Priority order (first non-empty wins):

```
1. feedMapLayerPopupTemplateMobile   (explicit mobile popup)
2. cardTemplateMobile                (mobile card template)
3. feedMapLayerPopupTemplate         (desktop popup — same as desktop, no toggle)
4. cardTemplate                     (desktop card template — same as desktop)
```

If the resolved mobile template matches the desktop template, no responsive
wrapper is emitted — identical to non-responsive behavior.

---

## Flow 3: Config Change Detection (widget.tsx)

```
componentDidUpdate()
  |
  +-- popupFields (widget.tsx:244), any changed --> popupChanged
  |     feedMapLayerPopupTemplate
  |     feedMapLayerPopupTemplateMobile
  |     feedMapLayerPopupTitle
  |     feedMapLayerPopupTitleMobile
  |     mobilePopupCollapsed
  |     mobilePopupDockPosition
  |     mobilePopupHideDockButton
  |     mobilePopupHideActionBar
  |
  +-- popupChanged || styleChanged || rangeRendererChanged ?
        |
        YES --> cleanupFeedLayer() + initFeedLayer()
                Rebuilds PopupTemplate with current config
```

**Note (r002.039 fix):** Prior to this release, popup template and title
changes did NOT trigger layer recreation. The popup was only built during
initial layer creation.

---

## Flow 4: Settings UI (setting.tsx)

### Card Template Section

```
Card Template (desktop)        ← textarea, monospace
Card Template (Mobile)         ← textarea, "(Desktop template used on all screens if empty)"
Preview                        ← rendered preview of desktop template
```

### Card Options Section

```
Toolbar Position               ← Select: Bottom / Right / Menu (⋮)
Toolbar Position (Mobile)      ← Select: Default / Bottom / Right / Menu (⋮)
```

### Feed Map Layer Section

```
Popup Title                    ← TextInput with {{token}} support
Popup Template                 ← textarea with markdown help
Popup Title (Mobile)           ← TextInput, feedMapLayerPopupTitleMobile (setting.tsx:1768-1770)
Popup Template (Mobile)        ← textarea, "(Desktop template used on all screens if empty)"
```

### Mobile Popup Behavior Section

```
Hide Action Bar                ← Switch, mobilePopupHideActionBar (setting.tsx:2016-2020)
```

---

## Configuration Fields

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `cardTemplateMobile` | `string` | `''` | Mobile card template (≤ 600px) |
| `toolbarPositionMobile` | `'' \| 'bottom' \| 'right' \| 'menu'` | `''` | Mobile toolbar override |
| `feedMapLayerPopupTemplateMobile` | `string` | `''` | Mobile popup template (≤ 600px) |
| `mobilePopupCollapsed` | `boolean` | `false` | Open popup collapsed on mobile |
| `mobilePopupDockPosition` | `'' \| 'top-center' \| 'bottom-center'` | `''` | Dock popup position on mobile |
| `mobilePopupHideDockButton` | `boolean` | `false` | Hide dock toggle on mobile |
| `feedMapLayerPopupTitleMobile` | `string` | `''` | Mobile popup title template (config.ts:140); chosen by `mapView.width` in the title function (feed-layer-manager.ts:178-197) |
| `mobilePopupHideActionBar` | `boolean` | `false` | Hide popup action bar on mobile (config.ts:152; applied at mobile-popup-behavior.ts:56-66) |

---

## Flow 5: Mobile Popup Behavior (feed-layer-manager.ts, map-interaction.ts)

```
popup.open() called (zoom, pan, or identify)
  |
  +-- applyMobilePopupBehavior(mapView, config)
  |     |
  |     +-- mapView.width <= 600 ?
  |     |     |
  |     |     YES + mobilePopupDockPosition set?
  |     |     |     |
  |     |     |     YES --> popup.dockEnabled = true
  |     |     |     |       popup.dockOptions.position = config value
  |     |     |     |       popup.dockOptions.buttonEnabled = !hideDockButton
  |     |     |     |
  |     |     |     NO --> No dock changes
  |     |     |
  |     |     NO (desktop) --> Restore defaults
  |     |           popup.dockEnabled = false
  |     |           popup.dockOptions = { buttonEnabled: true, position: 'auto' }
  |     |
  |     +-- mapView.width <= 600 && mobilePopupHideActionBar ?     (mobile-popup-behavior.ts:56-66)
  |           YES --> popup.visibleElements.actionBar = false
  |           NO (desktop) --> popup.visibleElements.actionBar = true
  |
  +-- Build open options
  |     |
  |     +-- mobilePopupCollapsed && mapView.width <= 600 ?
  |           |
  |           YES --> openOptions.collapsed = true
  |           NO  --> collapsed not set (JSAPI default = expanded)
  |
  +-- popup.open(openOptions)
```

### Where Applied

| Call site | File | Purpose |
|-----------|------|---------|
| `navigateToFeedPoint(mapView, item, config, mode)` | feed-layer-manager.ts:691 | Card click and toolbar zoom/pan → 'zoom', 'pan', or 'select' + popup (Feed Map Layer); replaces the former `zoomToFeedPoint` / `panToFeedPoint` (comment at :685). `applyMobilePopupBehavior(mapView, config)` at :741, `popup.open(buildPopupOpenOptions(...))` at :742 |
| `identifyFeatureOnMap(params)` | map-interaction.ts:127 | Card click → identify + popup (Spatial Join); `applyMobilePopupBehavior(mapView, params)` at :157, collapsed check inline at :165-167 |

`grep -rnE 'zoomToFeedPoint|panToFeedPoint' widgets/feed-simple/src` matches only
the comment at feed-layer-manager.ts:685; positive control `navigateToFeedPoint`
matches widget.tsx:40, :957, :1109.

### Config Change Detection (widget.tsx)

The four mobile popup behavior fields (`mobilePopupCollapsed`,
`mobilePopupDockPosition`, `mobilePopupHideDockButton`,
`mobilePopupHideActionBar`) are included in the eight-entry `popupFields` change
detection array (widget.tsx:244). Changing any of them triggers
`cleanupFeedLayer()` + `initFeedLayer()` to rebuild the layer with updated popup
behavior.

---

## Design Decisions

1. **CSS media queries over JS detection**: The `@media` approach works
   dynamically on resize (e.g., rotating a tablet), requires no event listeners,
   and has zero performance overhead. ExB's `useCheckSmallBrowserSizeMode()`
   hook was considered but would only detect at build time.

2. **Dual-render pattern**: Both desktop and mobile variants are rendered in the
   DOM simultaneously. Only one is visible at a time. This avoids re-rendering
   on resize and ensures instant switching.

3. **600px breakpoint**: Chosen to match common mobile breakpoints. JSAPI popup
   docking also defaults to similar breakpoints.

4. **Kebab over hamburger**: Material Design 3 and Apple HIG reserve hamburger
   for app-level navigation. Kebab (three dots) is the standard for item-level
   contextual actions.

5. **jimu-ui Dropdown**: Portal-based rendering via `appendToBody` (default)
   prevents menu clipping inside scrollable containers. Already used in
   query-simple's `results-menu.tsx`.

6. **`mapView.width` over CSS for popup behavior**: Unlike card/template
   rendering (CSS media queries), popup collapsed/dock settings are imperative
   JSAPI Popup properties — they must be set via JavaScript before
   `popup.open()`. `mapView.width` provides the viewport width at call time.

---

*Last updated: r005.017 (2026-05-08); drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

Source: `.review/2026-09-12/flow-drift/FS-FLOW-09.md`. Anchors are path:line at
c8a281d (working tree identical for these files).

- Opening paragraph (report row L3-5). Doc said no JavaScript viewport detection
  is needed. Code: cards and popup body use CSS `@media`
  (`widgets/feed-simple/src/runtime/feed-card.tsx:424`, `:434`,
  `feed-layer-manager.ts:246-248`); the popup title function reads
  `mapView.width` (`widgets/feed-simple/src/utils/feed-layer-manager.ts:185-186`),
  `buildPopupOpenOptions` reads it for `collapsed` (`feed-layer-manager.ts:671`),
  and `applyMobilePopupBehavior` reads it for dock and action bar
  (`widgets/shared-code/mapsimple-common/mobile-popup-behavior.ts:38`).
- Key Files, `shared-code/mobile-popup-behavior.ts` row (report row L15). Doc
  said `getPopupCollapsedOption()` is used by both FS and QS. Code:
  `grep -rnE 'getPopupCollapsedOption' widgets/feed-simple/src widgets/shared-code/mapsimple-common widgets/query-simple/src`
  matched the definition at `mobile-popup-behavior.ts:75` and QS at
  `widgets/query-simple/src/runtime/query-result.tsx:52` (import) and `:970`
  (call); no match under `widgets/feed-simple/src`. FS uses
  `buildPopupOpenOptions` (`feed-layer-manager.ts:664-675`) and an inline check
  (`widgets/feed-simple/src/utils/map-interaction.ts:165-167`).
- CSS Media Query Pattern (report row L75-87). Doc showed inline `style="..."`
  attributes. Code: Emotion `css` prop template literals at
  `feed-card.tsx:420-425` (desktop) and `feed-card.tsx:430-435` (mobile).
- Template Content Chain, new subsection (report section 2, items 1-5). Doc did
  not describe the path from template to the card's HTML sink. Code:
  `renderTemplateContent` at `feed-card.tsx:211-215`; `substituteTokens` engine
  at `widgets/shared-code/mapsimple-common/token-renderer.ts:141` with
  `escapeHtml` on substituted values at `token-renderer.ts:156` (map at
  `:61-67`); `convertTemplateToHtml` engine at
  `widgets/shared-code/mapsimple-common/markdown-template-utils.ts:121`, where
  `grep -n escapeHtml` returned no match (exit 1; control over
  token-renderer.ts matched `:46`, `:54`, `:69`); sink at `feed-card.tsx:214`.
- Flow 3 diagram (report row L134-138). Doc listed three `popupChanged` fields.
  Code: `popupFields` at `widgets/feed-simple/src/runtime/widget.tsx:244` has
  eight entries, adding `feedMapLayerPopupTitleMobile`, `mobilePopupCollapsed`,
  `mobilePopupDockPosition`, `mobilePopupHideDockButton`,
  `mobilePopupHideActionBar`.
- Flow 4 settings, Configuration Fields table, and Key Files `config.ts` row
  (report section 2, items 9-10). Doc omitted `feedMapLayerPopupTitleMobile` and
  `mobilePopupHideActionBar`. Code: `widgets/feed-simple/src/config.ts:140` and
  `:152`; settings inputs at `widgets/feed-simple/src/setting/setting.tsx:1768-1770`
  and `:2016-2020`; title selection at `feed-layer-manager.ts:178-197`; action
  bar handling at `mobile-popup-behavior.ts:56-66`.
- Flow 5 diagram (report section 2, item 10). Doc had no action bar step. Code:
  `mobile-popup-behavior.ts:56-66` sets `popup.visibleElements.actionBar` to
  `false` on mobile when configured and `true` on desktop.
- Where Applied table (report rows L227-228). Doc listed `zoomToFeedPoint()` and
  `panToFeedPoint()`. Code: `grep -rnE 'zoomToFeedPoint|panToFeedPoint' widgets/feed-simple/src`
  matched only the comment at `feed-layer-manager.ts:685`; the function is
  `navigateToFeedPoint` at `feed-layer-manager.ts:691`, called from
  `widget.tsx:957` and `:1109`. `identifyFeatureOnMap` is at
  `map-interaction.ts:127` and passes `params` to `applyMobilePopupBehavior` at
  `:157`.
- Config Change Detection paragraph (report row L233-235). Doc said three mobile
  popup settings. Code: four are in `popupFields` (`widget.tsx:244`).
