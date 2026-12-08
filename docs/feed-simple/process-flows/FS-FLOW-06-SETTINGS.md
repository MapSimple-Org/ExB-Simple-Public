# FS-FLOW-06: Settings Panel Configuration

## Overview

Describes the settings panel used by builders to configure the FeedSimple widget.
The panel is organized into 14 rendered sections, plus one CSV Export section wrapped in
`{false && ...}` that never renders (setting.tsx:1524 at c8a281d), and follows a "discover
then configure" pattern where feed fields are fetched before template and filter options
are available.

**Key files:**
- `feed-simple/src/setting/setting.tsx` -- settings panel (2243 lines at c8a281d)
- `feed-simple/src/utils/data-source-builder.ts` -- output DS registration (66 lines)
- `feed-simple/src/utils/feed-fetcher.ts` -- feed fetch for Discover (115 lines)
- `feed-simple/src/utils/parsers/custom-xml.ts` -- parser used by Discover (176 lines)
- `feed-simple/src/utils/markdown-template-utils.ts` -- Thin wrapper: re-exports `convertTemplateToHtml` from shared-code; keeps FS-specific `renderPreview()` locally (r004.001)

Line references in the flow diagrams below (Discover, token insertion, DS selection, output DS, `componentDidMount`) predate the current file size and are not renumbered here; the section list directly below and the corrections section at the end carry anchors current at c8a281d.

---

## Settings Panel Sections

```
 Setting (class at setting.tsx:108, render at :752)     c8a281d
      |
      +-- [1]  Feed Source                   :764-849
      |        Feed URL, Root item element, Discover Fields, manual field entry
      |
      +-- [2]  Card Template                 :852-1009
      |        Template editor, table builder, field token buttons,
      |        mobile template, live preview
      |
      +-- [3]  Card Colors                   :1012-1264
      |        Status field, color mode, exact pickers / range break editor,
      |        show color legend
      |
      +-- [4]  Hover Text                    :1268-1285
      |        Tooltip field dropdown (section gated by hasFields)
      |
      +-- [5]  Polling                       :1289-1316
      |        Refresh interval, show last updated, highlight toggle
      |
      +-- [6]  Sorting                       :1319-1372
      |        Enable sort controls, sort field, sort direction,
      |        reverse feed order, sortable fields
      |
      +-- [7]  Display Limits                :1375-1449
      |        Max items, numeric filter, show status values checkboxes
      |
      +-- [8]  Search                        :1452-1477
      |        Enable search bar, placeholder, search fields
      |
      +-- [9]  Pagination & Labels           :1480-1521
      |        Show more label, show-all button, item labels
      |
      +-- [--] CSV Export                    :1524-1595
      |        Wrapped in {false && ...}; never rendered
      |
      +-- [10] Feed Map Layer                :1598-1831
      |        Runtime side is FS-FLOW-07
      |
      +-- [11] Map Integration               :1834-1937
      |        DataSourceSelector, join fields, MapWidgetSelector, active banner
      |
      +-- [12] Mobile Popup Behavior         :1946-2025
      |        Gated at :1942-1945 (mapWidgetId plus a configured
      |        Feed Map Layer or spatial join)
      |
      +-- [13] Zoom & Click Behavior         :2034-2116
      |        Zoom on click, center on click, Zoom Level, Zoom Buffer;
      |        gated at :2030-2033 (same condition as [12])
      |
      +-- [14] Card Options                  :2121-2238
               Card expand, Link URL Template (externalLinkTemplate),
               Link Field, toolbar position, source attribution;
               gated by hasFields at :2120
```

There is no External Link section; `externalLinkTemplate` is written from Card Options
(setting.tsx:2138-2144). Zoom Level and Zoom Buffer render in Zoom & Click Behavior
(:2072-2109), not in Map Integration.

**Write plumbing.** Most controls write inline through the generic setter
`setConfigValue(key, value)` (setting.tsx:591-596), which calls `onSettingChange` with
`config.set(key, value)`. Named handlers exist for a smaller set: `onFeedUrlChange` (:257),
`onCardTemplateChange` (:284), `onStatusFieldChange` (:322), `onStatusColorChange` (:333),
`onColorModeChange` (:342), `onAddRangeBreak` (:349), `onUpdateRangeBreak` (:358),
`onRemoveRangeBreak` (:387), `onRefreshIntervalChange` (:632), `onMaxItemsChange` (:637),
`onFilterByStatusToggle` (:641), `onSpatialJoinDsChange` (:675), `onJoinFieldServiceChange`
(:708), `onJoinFieldFeedChange` (:713). A few controls call `this.props.onSettingChange`
directly with the same shape (zoom factors :2079-2083 and :2101-2105, Map Integration map
widget :1907-1913, mobile popup switches :1957-2023). Coercion lives in the handler or the
inline arrow, never in a shared validator (see the handlers table and the validation note
below).

---

## Discover Fields Flow

The "Discover Fields" button fetches the feed and extracts field names, populating
dropdowns and token insertion buttons throughout the settings panel.

```
 onDiscoverFields()                          <- setting.tsx:63
      |
      +-- Guard: no feedUrl?                 :65-67
      |   → set discoverError, return
      |
      +-- setState({ isDiscovering: true })  :70
      |
      +-- fetchFeed(feedUrl)                 :73
      |   (same fetcher used by runtime)
      |
      +-- parser.parse(text, rootItemElement) :74
      |
      +-- setState({                         :75-80
      |     discoveredFields: parsed.fieldNames,
      |     discoveredItems: parsed.items,
      |     isDiscovering: false
      |   })
      |
      +-- catch → setState({ discoverError }) :81-87
```

### Settings State

| State Field | Type | Purpose |
|-------------|------|---------|
| `discoveredFields` | `string[]` | Field names from last Discover |
| `discoveredItems` | `FeedItem[]` | Full items (for extracting unique status values) |
| `isDiscovering` | `boolean` | Loading indicator for Discover button |
| `discoverError` | `string | null` | Error message from failed Discover |
| `spatialJoinFields` | `string[]` | Fields from the selected Map Integration layer |

---

## Card Template Editor

The template section provides a Markdown editor with:

1. **Textarea** with monospace font (setting.tsx:391-412)
   - `ref={templateTextareaRef}` for cursor position tracking
2. **Field token buttons** (setting.tsx:419-448)
   - Only shown after Discover
   - Click inserts `{{fieldName}}` at cursor position
3. **Live preview** (setting.tsx:450-471)
   - Only shown when template is non-empty
   - Uses `renderPreview()` which shows tokens as styled badges

### Token Insertion Flow

```
 onInsertFieldToken(fieldName)               <- setting.tsx:119
      |
      +-- Build token string: {{fieldName}}  :121
      |
      +-- Has textarea ref?                  :124
      |   +-- YES → insert at cursor position :125-127
      |   |   substring(0, start) + token + substring(end)
      |   |   requestAnimationFrame → focus + set cursor :134-139
      |   |
      |   +-- NO  → append to end of template :142-144
      |
      +-- onSettingChange({ cardTemplate })  :129-131 or :142-144
```

---

## Card Colors Configuration (r002.027)

Renamed from "Status Colors" to "Card Colors" to reflect broader color coding.

```
 Status Field dropdown                       <- setting.tsx
      |
      +-- Populated from discoveredFields
      +-- Includes "(None)" option
      +-- onChange → onStatusFieldChange
      |   Resets statusColorMap to {}
      |
      v
 Color Mode dropdown                         <- setting.tsx
      |
      +-- "Exact match" (default)
      +-- "Numeric range"
      +-- onChange → onColorModeChange
      |
      v
 [If colorMode === 'exact']
      |
      +-- Color pickers per status value
      |   getUniqueValuesForField(statusField)
      |   Scans discoveredItems for unique values
      |   Returns sorted array
      |   For each value: <input type="color">
      |   onChange → onStatusColorChange(val, color)
      |
 [If colorMode === 'range']
      |
      +-- Range break editor
      |   For each break in rangeColorBreaks:
      |     - Color picker
      |     - Min NumericInput (null = unbounded)
      |     - Max NumericInput (null = unbounded)
      |     - Label TextInput
      |     - Remove button
      |   onUpdateRangeBreak(index, field, value)
      |   onRemoveRangeBreak(index)
      |
      +-- "+ Add Range" button
          onAddRangeBreak() → appends { min: null, max: null, color: '#FFD700', label: '' }
          (setting.tsx:351 at c8a281d)
```

### RangeColorBreak Type

```typescript
interface RangeColorBreak {
  min: number | null    // Lower bound (inclusive). null = no lower bound.
  max: number | null    // Upper bound (exclusive). null = no upper bound.
  color: string         // Background hex color
  label: string         // Display label (e.g., "Low", "Moderate", "Severe")
  mapColor?: string     // Optional map symbol color override (falls back to color)
  size?: number         // Optional marker size override for the feed map layer
  markerStyle?: 'circle' | 'square' | 'diamond' | 'cross' | 'x'  // Optional marker style override
}
```

The three optional fields are declared at `config.ts:26-30` (c8a281d) and edited per break
in the range editor (setting.tsx:1186-1221) through `onUpdateRangeBreak`.

### Template Syntax Help Panel (r002.026)

An expandable help panel replaces the outdated hint text below the card template
editor. Toggled by `templateHelpOpen` state.

```
 Help panel toggle button                    <- setting.tsx
      |
      +-- "Template syntax reference" with a rotating ▶ glyph
      |   (setting.tsx:471-472 at c8a281d)
      |   onClick → toggles templateHelpOpen state
      |
      +-- [If open] Renders sections:
          - Tokens: {{fieldName}} only (setting.tsx:506-509)
          - Markdown: headings, bold, italic, links, lists
          - Filters: autolink, externalLink
          - Math: /N, *N, +N, -N, round:N, prefix:, suffix:
          - Date: YYYY, MM, DD, HH, hh, mm, ss, A, Z
          - Example: chained pipe filters
```

Dark theme compatible: uses `color: inherit` and `rgba(255,255,255,0.08)` code
backgrounds instead of hardcoded dark colors.

---

## Map Integration Configuration

The Map Integration section follows a progressive disclosure pattern -- each
subsection only appears when its prerequisites are met.

```
 [Always visible]
      |
      +-- DataSourceSelector                 <- setting.tsx:716-728
      |   types: [FeatureLayer]
      |   isMultiple: false
      |   onChange → onSpatialJoinDsChange()
      |
      v
 [Visible when layer selected]
      |
      +-- Join Field (Layer) dropdown        <- setting.tsx:731-755
      |   Populated from spatialJoinFields
      |   (loaded from DS schema on selection)
      |   onChange → onJoinFieldServiceChange()
      |
      +-- Join Field (Feed) dropdown         <- setting.tsx:757-782
      |   Populated from discoveredFields
      |   (requires Discover to be run first)
      |   onChange → onJoinFieldFeedChange()
      |
      v
 [Visible when both join fields filled]
      |
      +-- MapWidgetSelector                  <- setting.tsx:785-802
      |   Selects which map widget for zoom/popup
      |
      v
 [Visible when both join fields and the map widget are filled]
      |
      +-- "Map integration active" banner    <- setting.tsx:1924-1936 (c8a281d)
          (condition also requires config.mapWidgetId, :1924)
```

Zoom Level and Zoom Buffer are not in this section. They render in Zoom & Click Behavior
(setting.tsx:2034-2116), gated at :2030-2033 on `mapWidgetId` plus either a configured
Feed Map Layer or a configured spatial join:

```
      +-- Zoom Level (Points) NumericInput   <- setting.tsx:2073-2086
      |   NumericInput props min={0} max={23} step={1}; displayed default 15
      |   onAcceptValue writes the raw value to zoomFactorPoint (:2083)
      |
      +-- Zoom Buffer (Lines/Polys) Numeric  <- setting.tsx:2096-2108
          NumericInput props min={1.0} step={0.1}, no max; displayed default 1.5
          shown only when the spatial join is configured (:2093)
          onAcceptValue writes the raw value to zoomFactorPoly (:2105)
```

### Data Source Selection Flow

```
 onSpatialJoinDsChange(useDataSources)       <- setting.tsx:270
      |
      +-- No DS selected? (cleared)          :273-283
      |   → reset joinFieldService/Feed to ''
      |   → onSettingChange({ useDataSources: [] }, [])
      |   → clear spatialJoinFields
      |   → deregister output DS
      |
      +-- DS selected:                       :287-297
          loadSpatialJoinFields(dsId)         :287
          reset joinFieldService to ''        :290
          onSettingChange({ useDataSources })  :293
```

### Output Data Source Registration

When all Map Integration fields are filled, the widget registers an output DS
with ExB's framework:

```
 saveConfigWithOutputDs(newConfig)            <- setting.tsx:314
      |
      +-- All filled? (DS + joinFieldService + joinFieldFeed)  :318
      |   |
      |   +-- YES → buildOutputDataSourceJson()               :323
      |   |   ← data-source-builder.ts:37
      |   |   id: {widgetId}_output
      |   |   label: 'FeedSimple Output'
      |   |   type, geometryType, url from origin DS
      |   |   originDataSources: [originUseDataSource]
      |   |   → onSettingChange(config, [outputDsJson])        :324-327
      |   |
      |   +-- NO  → onSettingChange(config, [])                :333-336
      |       (deregister output DS)
```

### Spatial Join Field Loading

```
 loadSpatialJoinFields(dsId)                 <- setting.tsx:250
      |
      +-- DataSourceManager.getDataSource(dsId) :252
      |
      +-- Guard: DS null?                    :253-255
      |   → setState({ spatialJoinFields: [] })
      |
      +-- ds.getSchema()                     :257
      +-- Object.keys(schema.fields).sort()  :258
      +-- setState({ spatialJoinFields })    :259
```

---

## Config Change Handlers Summary

| Handler | Config Field | Notes |
|---------|-------------|-------|
| `onFeedUrlChange` | `feedUrl` | Text input |
| `onCardTemplateChange` | `cardTemplate` | Textarea onChange |
| `onStatusFieldChange` | `statusField`, `statusColorMap` | Resets color map when field changes |
| `onStatusColorChange` | `statusColorMap` | Updates single key in map |
| inline `setConfigValue('hoverTextField', ...)` | `hoverTextField` | Dropdown (setting.tsx:1274); no handler of the name `onHoverTextFieldChange` |
| `onRefreshIntervalChange` | `refreshInterval` | Handler (:632-635) computes `value > 0 && value < 15 ? 15 : Math.max(0, Math.floor(value))`; 3600 exists only as the NumericInput `max` prop (:1295), not in the handler |
| inline `setConfigValue('showLastUpdated', ...)` | `showLastUpdated` | Toggle switch (:1307) |
| inline `setConfigValue('highlightNewItems', ...)` | `highlightNewItems` | Toggle switch (:1313) |
| inline `setConfigValue('sortField', ...)` | `sortField` | Dropdown (:1333) |
| inline `setConfigValue('sortDirection', ...)` | `sortDirection` | 'asc' or 'desc' (:1352) |
| inline `setConfigValue('reverseFeedOrder', ...)` | `reverseFeedOrder` | Toggle, only when no sortField (:1359-1365) |
| `onMaxItemsChange` | `maxItems` | Handler (:637-639) computes `Math.max(0, Math.floor(value))`; 500 exists only as the NumericInput `max` prop (:1381), not in the handler |
| `onFilterByStatusToggle` | `filterByStatus` | Array toggle (add/remove status value) |
| inline `setConfigValue('externalLinkTemplate', ...)` | `externalLinkTemplate` | Text input in Card Options (:2143) |
| `onSpatialJoinDsChange` | `useDataSources`, join fields | DS selector + output DS registration |
| `onJoinFieldServiceChange` | `joinFieldService` | Triggers output DS re-registration |
| `onJoinFieldFeedChange` | `joinFieldFeed` | Triggers output DS re-registration |
| `onColorModeChange` | `colorMode` | 'exact' or 'range' (r002.027) |
| `onAddRangeBreak` | `rangeColorBreaks` | Appends default break (r002.027) |
| `onUpdateRangeBreak` | `rangeColorBreaks` | Updates single break field by index (r002.027) |
| `onRemoveRangeBreak` | `rangeColorBreaks` | Removes break by index (r002.027) |

Handler names in the table are as they exist at c8a281d. `grep -c <name> setting/setting.tsx`
returns 0 for `onHoverTextFieldChange`, `onShowLastUpdatedChange`, `onHighlightNewItemsChange`,
`onSortFieldChange`, `onSortDirectionChange`, `onReverseFeedOrderChange`, and
`onExternalLinkTemplateChange`; those writes go through the generic `setConfigValue`
(setting.tsx:591-596) from inline arrows in `render`.

**Validation on `feedUrl` and `cardTemplate`.** The `feedUrl` write is
`config.set('feedUrl', value)` (setting.tsx:260) and the `cardTemplate` write is
`config.set('cardTemplate', evt.target.value)` (:287). At c8a281d,
`grep -nE '\.trim\(\)|encodeURI|new URL\(|startsWith\(.https?|sanitize|DOMPurify|isValidUrl|validate' widgets/feed-simple/src/setting/setting.tsx`
returns only :182, :202, and :828 (`manualFieldInput.trim()` and a status value trim),
which serve as the positive control; the pattern did not match any trim, scheme check,
or URL parse applied to either value in the settings panel. `fetchFeed` rejects only an
empty string (utils/feed-fetcher.ts:17-19).

**Config key with no settings control.** `dateFormatString` is declared at `config.ts:64`;
`grep -n dateFormatString widgets/feed-simple/src/setting/setting.tsx` returns no line
(exit 1) at c8a281d. Positive control: the same pattern over `runtime/widget.tsx` hits
:541 and :1342, where the runtime reads it.

---

## componentDidMount — Restore State

```
 componentDidMount()                         <- setting.tsx:49
      |
      +-- Load spatial join fields if DS already configured  :51-54
          (handles settings panel being reopened after initial config)
          if (useDataSources[0])
          → loadSpatialJoinFields(dsId)
```

---

*Last updated: r005.004 (2026-04-06); drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

Source: `.review/2026-09-12/flow-drift/FS-FLOW-06.md`. Anchors re-read from the working tree, which matches c8a281d for every FeedSimple and shared-code file (`git diff --stat c8a281d HEAD -- widgets/feed-simple widgets/shared-code` printed nothing). `S:` is `widgets/feed-simple/src/setting/setting.tsx:`.

- Doc said seven sections (nine listed) in an 862-line file, component `SettingPanel` at :339, with an External Link section and zoom settings inside Map Integration. Code has 14 rendered `SettingSection` blocks plus CSV Export inside `{false && ...}` (S:1524) in a 2243-line file (`wc -l`), class `Setting` at S:108 with `render` at S:752; `externalLinkTemplate` is written from Card Options (S:2138-2144) and the zoom controls sit in Zoom & Click Behavior (S:2034-2116). Section list with ranges replaces the old block. Report rows L6, L10, L21, L23-48; section 2 (section headings).
- Doc gave file sizes 54 / 33 / 67 lines for data-source-builder, feed-fetcher, custom-xml. `wc -l` at c8a281d: 66 / 115 / 176. Report rows L11-13.
- Doc listed nine handlers by name. Seven do not exist (`grep -c` returns 0 for `onHoverTextFieldChange`, `onShowLastUpdatedChange`, `onHighlightNewItemsChange`, `onSortFieldChange`, `onSortDirectionChange`, `onReverseFeedOrderChange`, `onExternalLinkTemplateChange`); those writes are inline `setConfigValue` calls at S:1274, :1307, :1313, :1333, :1352, :1363, :2143 through the setter at S:591-596. `onRefreshIntervalChange` (S:632) and `onMaxItemsChange` (S:637) do exist; the tree wins over the task brief's count of nine, so this is seven missing names plus the two clamp corrections in the next bullet. Report rows L313, L315-319, L322.
- Doc said `refreshInterval` is clamped to max 3600 and `maxItems` to max 500 in the handlers. Handlers compute `value > 0 && value < 15 ? 15 : Math.max(0, Math.floor(value))` (S:633) and `Math.max(0, Math.floor(value))` (S:638); 3600 and 500 appear only as NumericInput `max` props (S:1295, S:1381). Report rows L314, L320.
- Doc said Add Range appends `color: '#cccccc'`. Code appends `color: '#FFD700'` (S:351). Report row L165-166.
- Doc's `RangeColorBreak` had four fields. Interface also declares optional `mapColor`, `size`, `markerStyle` (`widgets/feed-simple/src/config.ts:26-30`), edited at S:1186-1221. Report row L171-177.
- Doc said Zoom Level has min 1 and, with Zoom Buffer, renders under Map Integration once a map widget is selected. Zoom Level NumericInput has `min={0} max={23}` (S:2075-2076) and writes the raw value (S:2083); both controls render in Zoom & Click Behavior gated at S:2030-2033; Zoom Buffer additionally requires the spatial join (S:2093); the active banner also requires `mapWidgetId` (S:1924). Report rows L240-241, L243-244, L246.
- Doc said the help toggle reads "Template Syntax Help" and the Tokens section lists `{{field.nested.path}}`. Rendered label is "Template syntax reference" with a rotating glyph (S:471-472); Tokens lists `{{fieldName}}` only (S:506-509). Report rows L188, L192.
- Doc did not state whether `feedUrl` and `cardTemplate` are validated at write time. Added the grep pattern, its output (S:182, :202, :828 as positive control), and the finding that it did not match any trim, scheme check, or URL parse on either value; `fetchFeed` rejects only an empty string (`utils/feed-fetcher.ts:17-19`). Report section 2, first two entries.
- Doc did not mention `dateFormatString`. Added: declared at `config.ts:64`, `grep -n dateFormatString setting/setting.tsx` returns no line, runtime reads it at `runtime/widget.tsx:541` and `:1342`. Report section 2, final paragraph.
- Not renumbered: line ranges in rows L59, L96-103, L108, L213-235, L252, L272, L277, L291, L336 moved but the described behavior matches; a sentence near the top states that line references predate the current file size.
- Left as is: the per-control walk in report section 2 (55 controls) is summarized by the section list and write-plumbing paragraph rather than re-listed; `componentDidMount` also auto-running `onDiscoverFields` (S:137-139) and the extra state fields (S:91-105) sit in rows marked matches and are noted here only.
