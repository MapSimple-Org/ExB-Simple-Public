# FLOW-13: Popup Rendering

## Overview

Popup content rendering for query results across three display contexts:
on-screen map click (Path 3 FeatureLayer), result-list card click, and
Results Panel card. The on-map popup, the card-click popup (CustomTemplate and
SelectAttributes), and the SelectAttributes card route through a single shared
rendering function (`renderPopupContent`). The CustomTemplate card does not call
it; `query-result-item.tsx:1042-1044` runs `substituteTokens`,
`substituteLegacyTokens`, and `convertTemplateToHtml` inline on `rawTemplate`.

**Key files:**
- `query-simple/src/runtime/popup-render-utils.ts` — shared rendering function (r028.043)
- `query-simple/src/runtime/result-feature-layer-popup.ts` — on-screen popup integration (Path 3)
- `query-simple/src/runtime/query-result.tsx` — result-list click popup (`openPopupForRecord`)
- `query-simple/src/runtime/query-result-item.tsx` — Results Panel card rendering

---

## The Problem This Solves

Before r028.043, three separate implementations rendered popup content
independently. Each had its own copy of mode detection, token substitution,
and HTML generation logic. When one was updated, the others could drift.
The on-screen popup (Path 3) had an additional bug: it read `QUERY_CONFIG_ID`
from the lean 4-field graphic, and when that value was empty, it fell through
to a generic field table instead of the configured CustomTemplate.

---

## Rendering Modes

The query config's `resultFieldsType` determines which rendering mode is used:

| Mode | Config Value | Source | Rendering |
|------|-------------|--------|-----------|
| CustomTemplate | `resultFieldsType: 'CustomTemplate'` | `resultContentExpression` | `{{field}}` token substitution + markdown to HTML |
| SelectAttributes | `resultFieldsType: 'SelectAttributes'` | `resultDisplayFields` | Markdown field table: alias labels + formatted values (r028.110) |
| PopupSetting | `resultFieldsType: 'PopupSetting'` | Source layer `popupTemplate` | Rebuilt from web map popup config (fields/text) |
| AllAttributesFallback | (none of the above) | Record attributes | All fields except `__`-prefixed keys, literal `OBJECTID`, and literal `Shape`, as markdown table (`popup-render-utils.ts:143-145`) |

**r028.110–112 — field-table unification (Option 3).** SelectAttributes,
PopupSetting, and AllAttributesFallback no longer emit hand-built HTML. They build
a headerless striped **Markdown** table (label + value) and render it through the
same `convertTemplateToHtml` engine CustomTemplate uses, so every mode shares one
renderer. Labels use the field **alias**; values are display-formatted by
`value-formatter.ts` (see below). The result **card** (`query-result-item.tsx`)
and the **card-click popup** (`query-result.tsx`) route SelectAttributes through
this same path too, so card == on-map popup == card-click popup by construction.
PopupSetting / web-map popups (which may carry media, charts, attachments) still
fall through to Esri `FeatureInfo` on the card.

---

## Shared Rendering Function

`popup-render-utils.ts` exports three functions:

| Function | Purpose |
|----------|---------|
| `renderPopupContent(attributes, queryConfig, sourcePopupTemplate?, fieldMeta?)` | Returns `{ title, contentHtml, mode }`. `fieldMeta` (r028.110) supplies alias/type/domain for field-table modes. r028.117: merges `queryConfig.resultFieldAliases` (admin per-field label overrides) into `fieldMeta` at the top, so all three render paths inherit them via `meta.alias ?? name` |
| `resolvePopupTitle(attributes, queryConfig, sourcePopupTemplate?)` | Title-only resolution (same priority chain). Handles BOTH `{{double}}` and `{single}` brace tokens |
| `createPopupContentDiv(html)` | Wraps HTML in a styled DOM div for JSAPI popup display |

**Field-table value formatting (`value-formatter.ts`, r028.109):** for the table
modes, each value is formatted by field type before going into the Markdown cell —
coded-value **domain decode** (code → label), **dates** via Esri's public
`@arcgis/core/intl.formatDate` (takes epoch-ms directly; default
`short-date-short-time`), **numbers** via `intl.formatNumber` (`oid` excluded),
strings raw. `fieldMeta` (name → {alias, type, domain}) is built by
`buildFieldMetaMap` from the loaded layer's `fields`. On the on-map popup it is
captured at `registerRecords` time (the live layer is gone by popup-open); on the
card and card-click popup it is read from the record's stamped `feature.layer.fields`.

**Cell safety (`escapeMarkdownCell`):** `convertTemplateToHtml`'s table parser does
no backslash-escaping and no HTML-escaping, so field values are entity-encoded
(`& < > " | * _ \` [ ]`) before insertion — a raw `|` would split the cell, raw HTML
would inject. Entities render as the literal glyph.

**Why this fixed the `}` title bug:** the result card previously rendered its title
via Esri `FeatureInfo`, which only understands single-brace `{field}`; a configured
double-brace title like `{{ActivityID}}` rendered as a bare `}`. The SelectAttributes
card gets its title from `renderPopupContent`, which calls `resolvePopupTitle`
(`popup-render-utils.ts:127`; both brace styles). The CustomTemplate card resolves
its title inline at `query-result-item.tsx:1045-1047`: `popupTemplate.title` through
`substituteTokens` then `substituteLegacyTokens`, with no `searchAlias` / `name`
fallback. Both routes run both brace styles.

**Title resolution priority (`resolvePopupTitle`, `popup-render-utils.ts:161-186`):**
1. `queryConfig.resultTitleExpression` when truthy (`:167`). This branch does not
   check `resultFieldsType`, so a PopupSetting config carrying a title expression
   also takes it
2. `sourcePopupTemplate.title` when it is a non-blank string (`:175-177`)
3. `queryConfig.searchAlias || queryConfig.name || 'Query Result'` (`:185`)

**Content pipeline (CustomTemplate):**
```
resultContentExpression
      |
      v
substituteTokens(template, attributes)      <- shared-code/token-renderer.ts
      |
      v
substituteLegacyTokens(substituted, attrs)  <- shared-code/token-renderer.ts
      |
      v
convertTemplateToHtml(substituted)           <- shared-code/markdown-template-utils.ts
      |
      v
HTML string
```

---

## Flow Diagram: Three Popup Contexts

```
                    +---------------------------+
                    |  Query result record with  |
                    |  full attributes +         |
                    |  __queryConfigId            |
                    +---------------------------+
                               |
              +----------------+----------------+
              |                |                |
              v                v                v
     ON-SCREEN CLICK    CARD CLICK       RESULTS PANEL
     (Path 3 only)      (all paths)      (all paths)
              |                |                |
              v                v                v
  result-feature-      query-result.tsx   query-result-item.tsx
  layer-popup.ts       openPopupForRecord  dangerouslySetInnerHTML
              |                |                |
              |   +------------+                |
              |   |                             |
              v   v                             |
  +-----------+-----------+                     |
  | Look up queryConfig   |                     |
  | by configId           |                     |
  +-----------+-----------+                     |
              |                                 |
              v                                 |
  +-----------+-----------+     +---------------+
  |  renderPopupContent() |     | (uses rawTemplate
  |  popup-render-utils.ts|     |  from cached
  +-----+---------+-------+     |  getPopupTemplate)
        |         |             |
        v         v             |
    { title,   { contentHtml,   |
      mode }     mode }         |
        |         |             |
        v         v             v
  +-----+---------+-------+  +-+---------------+
  | createPopupContentDiv |  | React render via |
  | (DOM div + style tag) |  | dangerouslySet-  |
  +-----------+-----------+  | InnerHTML        |
              |              +--------+---------+
              v                       |
  On-screen: div returned      Panel card display
  from the CustomContent       (same HTML output)
  creator to JSAPI
  (result-feature-layer-popup.ts:234)
  Card click: mapView.openPopup({
    title, content: div,
    location, ...
  }) (query-result.tsx:987-993)
```

The panel-card column above describes the SelectAttributes card. The CustomTemplate
card runs the three-function pipeline inline on `rawTemplate`
(`query-result-item.tsx:1042-1044`) and does not call `renderPopupContent`.

---

## On-Screen Click Detail (Path 3)

The on-screen popup uses JSAPI's native popup routing. The FeatureLayer
has a `PopupTemplate` with a `CustomContent` creator that fires when
JSAPI renders the popup.

```
 User clicks Path 3 feature on map
      |
      v
 JSAPI popup routing invokes PopupTemplate
      |
      +-- titleFn(feature)            <- result-feature-layer-popup.ts
      |   |
      |   +-- Read COMPOSITE_KEY + QUERY_CONFIG_ID from lean graphic
      |   +-- Join back to record via _recordsByWidget registry
      |   +-- Get full attributes from record
      |   +-- effectiveConfigId = graphicConfigId     (r028.043)
      |   |                    || attributes.__queryConfigId
      |   |                    || ''
      |   +-- Find queryConfig by effectiveConfigId
      |   +-- resolvePopupTitle(attrs, queryConfig, sourcePopupTemplate)
      |   +-- Return title string
      |
      +-- CustomContent.creator(event)
          |
          +-- Read COMPOSITE_KEY + QUERY_CONFIG_ID from lean graphic
          +-- Join back to record via _recordsByWidget registry
          |   (record not found? -> "Record no longer available")
          +-- Dispatch QUERYSIMPLE_POPUP_FEATURE_IDENTIFIED event
          |   (triggers card scroll/flash in Results Panel)
          +-- Get full attributes from record
          +-- effectiveConfigId = graphicConfigId     (r028.043)
          |                    || attributes.__queryConfigId
          |                    || ''
          +-- Find queryConfig by effectiveConfigId
          +-- Get sourcePopupTemplate from record's source layer
          +-- renderPopupContent(attrs, queryConfig, sourcePopupTemplate)
          +-- createPopupContentDiv(result.contentHtml)
          +-- Return styled div to JSAPI
```

### ConfigId Fallback (r028.043)

The lean 4-field graphic carries `QUERY_CONFIG_ID`, which is set from
`record.feature.attributes.__queryConfigId` at add time. If `__queryConfigId`
was not stamped on the record during query execution, the graphic's
`QUERY_CONFIG_ID` will be empty.

Before r028.043, an empty `QUERY_CONFIG_ID` caused the config lookup to
fail, bypassing CustomTemplate/SelectAttributes and falling through to
the generic field table. The fix: after joining back to the full record,
use `attributes.__queryConfigId` as a fallback.

```
effectiveConfigId = graphic.QUERY_CONFIG_ID    // lean graphic field
                 || attributes.__queryConfigId  // full record attribute
                 || ''                          // final fallback
```

### Stamping Order (r028.046)

`__queryConfigId` and `__originDSId` are stamped on each record's
feature attributes by `query-execution-handler.ts` during Add and New
mode execution. Before r028.046, the stamping loop ran AFTER
`onAccumulatedRecordsChange()`, so the first sync cycle in
`syncResultFeatureLayers` would read empty `__queryConfigId` values
and produce malformed composite keys (e.g. `||12345` instead of
`configA||12345`). This broke flash/scroll for alternate data sources
because the popup-feature-identified event dispatched a key that did
not match any card's `data-composite-key`.

The fix reorders the stamping to run BEFORE `onAccumulatedRecordsChange()`.
No new logic; pure reorder of existing code blocks in both Add and New
mode branches.

---

## Result-List Click Detail

When the user clicks a result card, `openPopupForRecord()` in
`query-result.tsx` opens a popup at the feature's location.

```
 User clicks result card
      |
      v
 openPopupForRecord(record)         <- query-result.tsx
      |
      +-- Get feature + geometry from record
      +-- Calculate popup location (labelPointOperator)
      +-- Apply mobile popup behavior
      +-- Read __queryConfigId from feature attributes
      +-- Find queryConfig by configId
      |
      +-- recordConfig found AND resultFieldsType is
      |   'CustomTemplate' or 'SelectAttributes'?     (query-result.tsx:980)
      |   |
      |   +-- YES:
      |   |   fieldMeta = buildFieldMetaMap(clickedFeature.layer?.fields)   (:984)
      |   |   result = renderPopupContent(attributes, recordConfig,
      |   |                               undefined, fieldMeta)             (:985)
      |   |   result.mode is 'CustomTemplate' or 'SelectAttributes'?         (:986)
      |   |     YES: createPopupContentDiv(result.contentHtml)
      |   |          mapView.openPopup({ title, content: div, location,
      |   |                              shouldFocus: false, collapsed })    (:987-993)
      |   |     NO:  fall through to the default below
      |   |
      |   +-- NO (PopupSetting, no matching config, or a mode other than
      |       the two above):
      |       mapView.openPopup({ features: [clickedFeature] })             (:1006-1011)
      |       (JSAPI renders with layer's native PopupTemplate)
      |
      v
 Popup displayed on map
```

**Why the split?** The Esri-native `features: [...]` path applies to PopupSetting
configs, records with no matching config, and any `renderPopupContent` result whose
mode is not CustomTemplate or SelectAttributes. For those, the original feature
carries the source layer's full `PopupTemplate`, and JSAPI renders it (field
formatting, coded value domains, media). CustomTemplate and SelectAttributes go
through the shared renderer so the card-click popup matches the card and the on-map
popup. `sourcePopupTemplate` is passed as `undefined` here (`query-result.tsx:985`),
so a CustomTemplate config with an empty `resultContentExpression` falls through
`renderPopupContent` to `AllAttributesFallback` (`popup-render-utils.ts:111-119`,
`:143-150`) and therefore reaches the Esri-native `openPopup({features})` call.

---

## Results Panel Card Detail

The Results Panel card in `query-result-item.tsx` uses a cached popup
template from `getPopupTemplate()` (via `simple-list.tsx`). CustomTemplate and
SelectAttributes both render inline with `dangerouslySetInnerHTML`; PopupSetting /
web-map popups fall through to Esri `FeatureInfo`:

```
 simple-list.tsx caches popup templates per __queryConfigId
      |
      +-- getPopupTemplate(outputDS, queryConfig, originDSOverride)
      |   Returns { popupTemplate, isCustomTemplate, rawTemplate, isSelectAttributes,
      |             resultFieldAliases, defaultPopupTemplate }
      |   (resultFieldAliases on the SelectAttributes returns, query-utils.ts:419, :434;
      |    defaultPopupTemplate on the PopupSetting returns, :507, :524, :528;
      |    simple-list.tsx:221-228 caches all six)
      |
      v
 query-result-item.tsx receives props
      |
      +-- isCustomTemplate && rawTemplate?
      |   |
      |   +-- YES: substituteTokens → substituteLegacyTokens → convertTemplateToHtml
      |           <div dangerouslySetInnerHTML={{ __html: html }} />
      |
      +-- isSelectAttributes? (r028.111)
      |   |
      |   +-- YES: renderPopupContent(attributes, {SelectAttributes, displayFields,
      |           title, resultFieldAliases}, undefined, fieldMeta), the SAME fn as
      |           the on-map popup. fieldMeta from data.feature.layer.fields.
      |           displayFields is rebuilt from popupTemplate.fieldInfos[].fieldName
      |           (query-result-item.tsx:1028-1035). <div dangerouslySetInnerHTML />
      |
      +-- NO (PopupSetting / web-map popup):
              <FeatureInfo graphic={...} popupTemplate={...} />
              (Esri Feature widget handles rendering — media/charts/attachments)
```

**r028.111:** The card now calls `renderPopupContent()` directly for
SelectAttributes, so card == on-map popup. The reconstructed config always sets
`resultFieldsType: 'SelectAttributes'` (`query-result-item.tsx:1031-1033`) and the
SelectAttributes branch at `popup-render-utils.ts:122` accepts an empty
`resultDisplayFields` array, so the card renders "No fields to display" (`:252`) in
that case rather than reaching `AllAttributesFallback`. Only the CustomTemplate
branch still substitutes inline (it predates the shared fn and the DOM/Emotion
wrapper differs). PopupSetting stays on `FeatureInfo` by design. A CustomTemplate
config with an empty `rawTemplate` also falls to `FeatureInfo`
(`query-result-item.tsx:953`), carrying the `CustomContent` template built at
`query-utils.ts:444` (see "Side effects and second render paths" below).

---

## Side effects and second render paths

Facts on this path that the sections above do not state (anchors at c8a281d):

- **`getPopupTemplate` mutates the data source's `popupInfo`.** In the
  SelectAttributes branch, when a configured display field matches an entry in
  `popupInfo.fieldInfos`, `query-utils.ts:396` sets `fieldInfo.visible = true` on
  that entry itself, not on a copy.
- **A second CustomTemplate `innerHTML` path lives in `query-utils.ts`.** The
  CustomTemplate branch of `getPopupTemplate` (`query-utils.ts:441-484`) builds an
  Esri `CustomContent` whose creator repeats the pipeline (`substituteTokens`
  `:454`, `substituteLegacyTokens` `:455`, `convertTemplateToHtml` `:456`), appends
  a `<style>` element carrying its own inline CSS string (`:465`, near-duplicate of
  `POPUP_CONTENT_CSS` plus an `hr` rule), sets `font-style: italic` on the
  container (`:461`), and writes `div.innerHTML += html` (`:467`). A `try/catch`
  returns an empty div on error (`:468-472`). This template is what `FeatureInfo`
  receives when the card's inline branch is not taken.
- **`FeatureInfo` mutates the shared layer object.** `createFeature` assigns
  `graphic.popupTemplate` (`components/feature-info.tsx:258-264`) and, when the
  layer has no `popupTemplate`, assigns `layer.popupTemplate` from the prop or the
  default template (`:266-267`). `destroyFeature` clears its container with
  `innerHTML = ''` (`:224`, constant string).
- **PopupSetting in `getPopupTemplate` performs a JSAPI layer load.** When the
  origin data source has no `layer`, `createJSAPILayerByDataSource()` runs and
  `layerObject.load()` is awaited (`query-utils.ts:488-495`); the configured popup
  is `associatedLayer?.popupTemplate || popupTemplate` (`:503`).
- **`createPopupContentDiv` re-parses its own style element.** It appends a
  `<style>` via `textContent` and then does `div.innerHTML += html`
  (`popup-render-utils.ts:202-205`), which serializes and re-parses the style
  element together with the content.
- **Empty CustomTemplate content does not return early.** With
  `resultContentExpression` empty, `renderPopupContent` falls through the
  CustomTemplate check to SelectAttributes, PopupSetting, then
  `AllAttributesFallback` (`popup-render-utils.ts:111-119`).

---

## HTML-producing chains (string to sink)

Each chain lists the functions a string passes through, which of them escape or
filter, and where each input enters. Anchors at c8a281d. Abbreviations: `pru` =
`popup-render-utils.ts`, `tr` = `shared-code/mapsimple-common/token-renderer.ts`,
`mtu` = `shared-code/mapsimple-common/markdown-template-utils.ts`, `qr` =
`query-result.tsx`, `qri` = `query-result-item.tsx`, `qu` = `query-utils.ts`,
`rflp` = `result-feature-layer-popup.ts`, `vf` = `value-formatter.ts`, `fi` =
`components/feature-info.tsx`.

Escape functions on these chains:
- `escapeHtml` in `tr:69` encodes `& < > " '`. It is applied to each `{{key}}`
  attribute value at `tr:156` (before any pipe filters) and to each legacy `{key}`
  value at `tr:449`. Template text outside tokens is not touched.
- `escapeMarkdownCell` at `pru:384-388` collapses `\r?\n` to a space, then
  entity-encodes `& < > " | * _ \` [ ]` (`pru:381-382`). It does not encode `'`.
- `escapeHtml` in `pru:391-397` encodes `& < > "` and is applied only to the
  unsupported element `type` string at `pru:301`.
- `convertTemplateToHtml` (`mtu:121`) performs no entity encoding. Its table
  parser splits cells on a plain `|` (`mtu:340-343`) and `applyInlineFormatting`
  (`mtu:271`) turns `![alt](url)` and `[text](url)` into `<img>` / `<a>` unless
  `isDangerousUrl` (`mtu:51`, rejects `javascript:`, `data:`, `vbscript:` after
  whitespace strip and lowercase).

**Chain A: CustomTemplate content, on-map and card-click.**
`queryConfig.resultContentExpression` (enters at `pru:111`) -> `renderCustomTemplateHtml`
(`pru:216`) -> `substituteTokens(template, attributes)` (`tr:141`): attribute value
`item[key]` enters at `tr:155`, escaped by `escapeHtml` at `tr:156` -> pipe filters:
`autolink` (`tr:379-388`) wraps URLs in the already-escaped value in
`<a href target="_blank" rel="noopener">`; `externalLink` (`tr:424`) calls
`resolveExternalLinkUrl` (`tr:403`), which substitutes raw `item[name]` values
(`tr:411-413`, no `escapeHtml`) and rejects only via `isDangerousUrl` (`tr:89`),
then emits `<a href="${url}">` (`tr:431`); on this path no `ctx` is passed
(`pru:220`), so `externalLinkTemplate` is undefined and `tr:430` returns the value
unchanged; `prefix` / `suffix` arguments (`tr:251-254`) come from the template
unescaped -> `substituteLegacyTokens` (`tr:443`, values escaped at `tr:449`) ->
`convertTemplateToHtml` (`mtu:121`, no entity encoding) -> sink:
`createPopupContentDiv` `div.innerHTML += html` (`pru:205`), returned to JSAPI from
the creator (`rflp:234`) or passed as `content` to `mapView.openPopup` (`qr:989`).

**Chain B: CustomTemplate content, Results Panel card.**
`rawTemplate` (config `resultContentExpression`, `qu:442` -> `qu:482` -> `sl:226`
-> `qri` props) -> `substituteTokens` (`qri:1042`, escaping as in A) ->
`substituteLegacyTokens` (`qri:1043`) -> `convertTemplateToHtml` (`qri:1044`) ->
wrapped in `<div class="esri-feature__text">` (`qri:1052`) -> sink
`dangerouslySetInnerHTML` (`qri:1015`).

**Chain C: CustomTemplate content, `getPopupTemplate` CustomContent creator.**
`resultContentExpression` (`qu:442`) -> `substituteTokens(resultContentExpression,
graphic.attributes)` (`qu:454`) -> `substituteLegacyTokens` (`qu:455`) ->
`convertTemplateToHtml` (`qu:456`) -> sink `div.innerHTML += html` (`qu:467`).
Reached when `FeatureInfo` renders a CustomTemplate template (`qri:1057` with
`rawTemplate` falsy) through the Esri Feature widget.

**Chain D: field table (SelectAttributes, PopupSetting fields, AllAttributesFallback).**
Attribute value `attributes[field]` (`pru:247`, `pru:329`) -> `formatFieldValue`
(`vf:69`): returns the coded-value domain `name` from the layer schema (`vf:78`;
schema enters via `buildFieldMetaMap` `vf:130`), `formatDate` output (`vf:90`),
`formatNumber` output (`vf:103`), or `String(raw)` (`vf:112`) ->
`buildFieldTableMarkdown` (`pru:355`) -> `escapeMarkdownCell` (`pru:384`) ->
`| label | value |` line (`pru:358`) -> `convertTemplateToHtml` (`mtu:121`) ->
`parseTableBlock` (`mtu:334`) -> `splitCells` (`mtu:340`) ->
`applyInlineFormatting(cell)` (`mtu:382`): link and image forms need `[ ]`, and
bold and italic need `* _`, all of which were encoded -> `<td style=...>`
(`mtu:382`) -> sink `innerHTML` (`pru:205`) or `dangerouslySetInnerHTML`
(`qri:1015`). Labels go through the same `escapeMarkdownCell` (`pru:358`); the
label input is `meta.alias` from the layer schema (`vf:127`), the config
`resultFieldAliases` override merged at `pru:92-107`, `info.label` from the web
map `fieldInfos` (`pru:328`), or the field name.

**Chain E: PopupSetting text elements.**
`sourcePopupTemplate.content` string (`pru:272`) or `item.text` (`pru:296`) from
the web map popup definition (enters via `feature.layer.popupTemplate` at
`rflp:72`) -> `substituteTokens` -> `substituteLegacyTokens` (attribute values
escaped, template text untouched) -> `convertTemplateToHtml` -> sink `pru:205`.
Unsupported element types: `escapeHtml(type)` (`pru:301`).

**Chain F: titles.**
`queryConfig.resultTitleExpression` (`pru:167`) or `sourcePopupTemplate.title`
(`pru:176`) -> `substituteTokens` -> `substituteLegacyTokens` (values escaped,
template text untouched); fallback `queryConfig.searchAlias || queryConfig.name ||
'Query Result'` (`pru:185`, unescaped config strings). Sinks: on-map, returned as a
string to JSAPI `PopupTemplate.title` (`rflp:284`, `rflp:296`); card-click, the
`title` option of `mapView.openPopup` (`qr:988`); card, interpolated into
`<div class="esri-widget__heading">${title}</div>` inside `dangerouslySetInnerHTML`
(`qri:1051`, `qri:1015`). For the CustomTemplate card the title chain is
`qri:1045-1047` (same two substitute functions, no fallback).

**Chain G: constant strings.** `pru:252`, `pru:283`, `pru:334` ("No fields to
display", "(unsupported popup content type)") and `fi:224` (`''`) reach the sinks
as literals with no external input. `createFallbackDiv` (`rflp:310-317`) assigns
via `textContent` (`rflp:315`).

---

## Two Registries (Module-Level)

The on-screen popup creator operates outside the React tree, so it
reads from two module-level registries that stay current via explicit
register/unregister calls from the sync module:

| Registry | Key | Value | Updated by |
|----------|-----|-------|------------|
| `_recordsByWidget` | `widgetId -> (compositeKey -> SlimPopupRecord)` | Slim record: `attributes` + `sourcePopupTemplate` + `fieldMeta` (r028.047 slimmed; r028.110 added fieldMeta) | `registerRecords()` / `unregisterRecords()` / `clearRecordRegistry()` |
| `_queryConfigsByWidget` | `widgetId -> queryConfig[]` | Query configs for mode detection | `setQueryConfigs()` from React component |

---

## Test Coverage

| Test File | Tests | Covers |
|-----------|-------|--------|
| `result-feature-layer-popup.test.ts` | 40 | Creator routing, title resolution, field tables, registries, alias/formatting/escaping (r028.110) |
| `popup-render-utils.test.ts` | 11 | `renderPopupContent`/`resolvePopupTitle` direct: brace-style titles, aliases, formatting, escaping (r028.111), per-field alias override (r028.117) |
| `value-formatter.test.ts` | 22 | Domain decode, date/number via Esri intl, oid exclusion, meta mapping (r028.109) |
| `query-result.test.tsx` | 1 | Sticky expansion (popup covered by popup.test.ts) |

---

## CSS Constant

The popup content CSS is defined once in `popup-render-utils.ts` as
`POPUP_CONTENT_CSS` and used by `createPopupContentDiv()`. This covers
paragraph spacing, link colors, heading styles, and emphasis rendering
for markdown output in the JSAPI popup container.

---

*Last updated: r028.118 (2026-06-02) -- field-table render backend current through the r028.117 per-field alias override; no render change in r028.118 (that was the Spatial Draw include-results feature, see FLOW-09/10/11). Drift corrections 2026-09-12 (review), no code change; anchors re-read at c8a281d.*

## Corrections applied 2026-09-12 (flow drift verification)

Source: `.review/2026-09-12/flow-drift/FLOW-13.md`, sections 1 and 2. Every anchor
below was re-read from the working tree at c8a281d (`widgets/` identical to that
commit; only `.review/` files changed after it). The tree agreed with the report on
every row.

- **Overview (doc lines 5-8).** Said: all three contexts route through
  `renderPopupContent`. Code: the CustomTemplate card runs `substituteTokens` /
  `substituteLegacyTokens` / `convertTemplateToHtml` inline on `rawTemplate` and
  does not call `renderPopupContent` (`widgets/query-simple/src/runtime/query-result-item.tsx:1042-1044`). Report row 5-8.
- **Rendering modes table (doc line 38).** Said: AllAttributesFallback shows all
  non-internal fields. Code: the filter excludes `__`-prefixed keys and the literal
  `OBJECTID` and `Shape` (`widgets/query-simple/src/runtime/popup-render-utils.ts:143-145`). Report row 38.
- **`}` title bug paragraph (doc lines 78-81).** Said: the card title is routed
  through `resolvePopupTitle`. Code: true for the SelectAttributes card
  (`renderPopupContent` calls `resolvePopupTitle` at `popup-render-utils.ts:127`);
  the CustomTemplate card title is `popupTemplate.title` through `substituteTokens`
  then `substituteLegacyTokens`, no `searchAlias` / `name` fallback
  (`query-result-item.tsx:1045-1047`). Report row 78-81.
- **Title priority branch 1 (doc line 84).** Said: branch 1 applies to
  CustomTemplate or SelectAttributes. Code: `resolvePopupTitle` reads
  `queryConfig?.resultTitleExpression` with no `resultFieldsType` check
  (`popup-render-utils.ts:167`). Report row 83-86.
- **Three-contexts diagram (doc lines 145-154).** Said: `createPopupContentDiv`
  output goes to `mapView.openPopup` for both left-hand contexts. Code: on-screen,
  the div is returned from the `CustomContent` creator to JSAPI
  (`widgets/query-simple/src/runtime/result-feature-layer-popup.ts:234`);
  card-click passes it as `content` to `mapView.openPopup`
  (`widgets/query-simple/src/runtime/query-result.tsx:987-993`). Report row 145-154.
- **Card-click diagram (doc lines 254-263).** Said: the shared-render branch is
  CustomTemplate only. Code: the branch condition is `resultFieldsType ===
  'CustomTemplate' || resultFieldsType === 'SelectAttributes'` (`query-result.tsx:980`),
  and the shared open call additionally requires `result.mode` to be one of those
  two (`:986`); otherwise `openPopup({features})` at `:1006-1011`. Report row 254-263.
- **"Why the split?" (doc lines 269-273).** Said: non-CustomTemplate modes take the
  Esri-native path. Code: the Esri-native path applies to PopupSetting, no matching
  config, and non-matching `result.mode` (`query-result.tsx:980`, `:986`, `:1006`);
  `sourcePopupTemplate` is `undefined` on this call (`:985`), so an empty
  CustomTemplate expression falls to `AllAttributesFallback`
  (`popup-render-utils.ts:111-119`, `:143-150`) and then to the Esri-native call.
  Report rows 269-273 and section 2c `qr:985-986`.
- **`getPopupTemplate` return shape (doc lines 285-288).** Said: returns
  `{popupTemplate, isCustomTemplate, rawTemplate, isSelectAttributes}`. Code: the
  SelectAttributes returns also carry `resultFieldAliases`
  (`widgets/query-simple/src/runtime/query-utils.ts:419`, `:434`) and the
  PopupSetting returns carry `defaultPopupTemplate` (`:507`, `:524`, `:528`);
  `simple-list.tsx:221-228` caches all six. Report row 285-288.
- **Card SelectAttributes branch (doc lines 298-302).** Said: reconstructed config
  is `{SelectAttributes, displayFields, title}`. Code: it also carries
  `resultFieldAliases`, and `displayFields` is rebuilt from
  `popupTemplate.fieldInfos[].fieldName` (`query-result-item.tsx:1028-1035`).
  Report row 298-302 and section 2d `qri:1028-1030`.
- **r028.111 paragraph (doc line 310).** Said: the card calls `renderPopupContent`
  for SelectAttributes "and the all-fields fallback". Code: the card always sets
  `resultFieldsType: 'SelectAttributes'` (`query-result-item.tsx:1031-1033`) and the
  branch at `popup-render-utils.ts:122` accepts an empty array, so it renders "No
  fields to display" (`:252`); the report did not find a card path that reaches
  `AllAttributesFallback`. Report row 310 (status "could not locate", corrected
  here because the two cited anchors show which branch runs).
- **New section "Side effects and second render paths".** Added from report
  section 2: `fieldInfo.visible = true` mutation (`query-utils.ts:396`), the second
  CustomTemplate `innerHTML` path (`query-utils.ts:441-484`, sink `:467`),
  `FeatureInfo` layer mutation (`widgets/query-simple/src/runtime/components/feature-info.tsx:258-267`)
  and `innerHTML = ''` (`:224`), the PopupSetting layer load (`query-utils.ts:488-495`,
  `:503`), `createPopupContentDiv` re-parse (`popup-render-utils.ts:202-205`), and
  the empty-CustomTemplate fallthrough (`:111-119`). Report rows 2b, 2d.
- **New section "HTML-producing chains".** Added chains A to G from report
  section 2f with escape points: `escapeHtml` at
  `widgets/shared-code/mapsimple-common/token-renderer.ts:69` applied at `:156` and
  `:449`; `escapeMarkdownCell` at `popup-render-utils.ts:384-388` (set at
  `:381-382`); `escapeHtml` at `popup-render-utils.ts:391-397` applied at `:301`;
  `convertTemplateToHtml` with no entity encoding
  (`widgets/shared-code/mapsimple-common/markdown-template-utils.ts:121`,
  `:271`, `:340-343`, `:382`); `isDangerousUrl` at `token-renderer.ts:89` and
  `markdown-template-utils.ts:51`. Report section 2f.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-13.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/runtime/components/feature-info.tsx` | 324 |
| `widgets/query-simple/src/runtime/managers/event-manager.ts` | 222 |
| `widgets/query-simple/src/runtime/markdown-template-utils.ts` | 83 |
| `widgets/query-simple/src/runtime/popup-render-utils.ts` | 397 |
| `widgets/query-simple/src/runtime/query-execution-handler.ts` | 1102 |
| `widgets/query-simple/src/runtime/query-result-item.tsx` | 1206 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/query-utils.ts` | 764 |
| `widgets/query-simple/src/runtime/result-feature-layer-factory.ts` | 463 |
| `widgets/query-simple/src/runtime/result-feature-layer-popup.ts` | 318 |
| `widgets/query-simple/src/runtime/result-feature-layer-sync.ts` | 483 |
| `widgets/query-simple/src/runtime/simple-list.tsx` | 426 |
| `widgets/query-simple/src/runtime/sql-clause-utils.ts` | 61 |
| `widgets/query-simple/src/runtime/value-formatter.ts` | 134 |
| `widgets/query-simple/src/runtime/widget.tsx` | 1716 |
| `widgets/shared-code/mapsimple-common.ts` | 23 |
| `widgets/shared-code/mapsimple-common/markdown-template-utils.ts` | 448 |
| `widgets/shared-code/mapsimple-common/mobile-popup-behavior.ts` | 84 |
| `widgets/shared-code/mapsimple-common/token-renderer.ts` | 451 |
| `widgets/shared-code/mapsimple-common/utils.tsx` | 39 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |
