# FLOW-07: Settings Panel

## Overview

The settings panel provides a multi-stage wizard for configuring query items,
layout options, and results display. Each query item goes through three stages:
data source selection, map mode, and data mode.

**Key files:**
- `query-simple/src/setting/setting.tsx` -- main settings container (935 lines)
- `query-simple/src/setting/query-item-list.tsx` -- drag/drop query list UI
- `query-simple/src/setting/query-item-setting.tsx` -- three-stage wizard controller
- `query-simple/src/setting/query-item-main-mode.tsx` -- Stage 0: data source selection
- `query-simple/src/setting/query-item-map-mode.tsx` -- Stage 1: map selection
- `query-simple/src/setting/query-item-data-mode.tsx` -- Stage 2: spatial relations
- `query-simple/src/setting/results.tsx` -- results display configuration
- `query-simple/src/setting/query-item-builders.ts` -- builders for the query item (new, new data source, same-layer retarget, duplicate, filter change) and the `text-case-mode-set` log (r028.170)
- `query-simple/src/setting/text-case-advice.tsx`, `text-case-check-all.tsx`, `text-case-check.ts`, `text-case-count.ts`, and `query-simple/src/runtime/text-case-detect.ts`, `field-name.ts` -- the text case check (r028.171)
- `query-simple/src/config.ts` -- all type definitions and enums

---

## Settings Component Hierarchy

```
 Setting (setting.tsx)
      |
      +-- Arrangement (arrangement.tsx)
      |   +-- Block / Inline / Popper selector
      |   +-- Wrap toggle (Inline mode)
      |
      +-- QueryItemList (query-item-list.tsx)
      |   +-- Add / Duplicate / Remove / Reorder
      |   +-- Drag/drop via tree-based list UI
      |
      +-- QueryItemSetting (query-item-setting.tsx)       <- active edit
          |
          +-- Stage 0: QueryItemSettingMain
          |   (query-item-main-mode.tsx)
          |   +-- DataSourceSelector
          |   +-- Name, shortId, searchAlias fields
          |   +-- Group assignment
          |   +-- ResultsSetting (results.tsx)      <- mounted here (main-mode.tsx:415)
          |       +-- FieldsType selector
          |       +-- Title/Content expression editors
          |       +-- Display fields picker
          |       +-- Sort options
          |
          +-- Stage 1: QueryItemSettingMapMode
          |   (query-item-map-mode.tsx)
          |   +-- Spatial filter map widget selection
          |
          +-- Stage 2: QueryItemSettingDataMode
              (query-item-data-mode.tsx)
              +-- Spatial relation data sources
              +-- Spatial relationship rules
```

---

## Data Source Update Flow

```
 User changes data source or query item
      |
      v
 updateConfigForOptions(...[key, value, options])   <- setting.tsx:97
      |   (variadic: each argument is a [key, value, options] tuple, so one
      |    call can write several keys; multi-pair use at setting.tsx:787)
      |
      +-- For each tuple: config = config.set(key, value)        :99-104
      |
      +-- key === 'queryItems' AND options.dsUpdateRequired?      :100
      |   +-- YES -> getAllDataSources(queryItems)    :235-308
      |   |   +-- Fold useDataSource AND spatialRelationUseDataSources
      |   |   |   from every queryItem into one useDataSourceMap   :243
      |   |   +-- Merge per-DS fields (title tokens, SelectAttributes
      |   |   |   display fields, sort fields) and set
      |   |   |   useFieldsInPopupInfo when the item is not
      |   |   |   SelectAttributes                                :267-280
      |   |   +-- Generate output data sources
      |   |   +-- Call onSettingChange() with config + useDataSources
      |   |       + outputDataSources                             :106-112
      |   +-- NO -> Call onSettingChange() with config only       :114
      |
      v
 ExB builder updates widget configuration
```

---

## Widget-Level Configuration

| Option | Type | Default | Purpose |
|--------|------|---------|---------|
| `queryItems` | `ImmutableArray<QueryItemType>` | `[]` | All configured queries |
| `arrangeType` | `QueryArrangeType` | `Block` | Layout: Block, Inline, Popper |
| `arrangeWrap` | `boolean` | `false` | Wrap items in Inline mode |
| `highlightMapWidgetId` | `string` | -- | Map widget for result highlighting |
| `addResultsAsMapLayer` | `boolean` | `false` | Show results in LayerList |
| `resultsLayerTitle` | `string` | `'QuerySimple Results'` | Layer name in LayerList |
| `highlightFillColor` | `string` | `'#DF00FF'` | Polygon fill color |
| `highlightFillOpacity` | `number` | `0.25` | Polygon fill opacity |
| `highlightOutlineColor` | `string` | `'#DF00FF'` | Polygon outline color |
| `highlightOutlineWidth` | `number` | `2` | Polygon outline width (px) |
| `highlightPointSize` | `number` | `12` | Point marker size |
| `highlightPointStyle` | `string` | `'circle'` | Point style |
| `hoverPinColor` | `string` | `'#EA4335'` | Hover preview pin color |
| `zoomOnResultClick` | `boolean` | `false` | Auto-zoom on result click |

---

## Per-Query Configuration

| Option | Type | Default | Purpose |
|--------|------|---------|---------|
| `useDataSource` | `UseDataSource` | -- | Input feature layer |
| `outputDataSourceId` | `string` | auto | Generated: `{widgetId}_output_{configId}` |
| `configId` | `string` | auto | Unique query identifier |
| `name` | `string` | -- | Display name |
| `shortId` | `string` | -- | URL hash parameter key |
| `searchAlias` | `string` | -- | Friendly name for exports |
| `groupId` | `string` | -- | Query group assignment |
| `order` | `number` | -- | Display order |
| `useAttributeFilter` | `boolean` | `true` | Enable attribute search |
| `useSpatialFilter` | `boolean` | `true` | Enable spatial search |
| `resultFieldsType` | `FieldsType` | `PopupSetting` | Field display mode |
| `resultTitleExpression` | `string` | -- | Title template with `{{FIELD}}` tokens (the builder emits double-brace, `results.tsx:184`; single-brace `{FIELD}` is the legacy form detected at `results.tsx:99` with a migrate button at `results.tsx:393-399`) |
| `resultContentExpression` | `string` | -- | Content template (CustomTemplate) |
| `resultDisplayFields` | `string[]` | -- | Fields for SelectAttributes mode |
| `resultFieldAliases` | `{ [fieldName: string]: string }` | -- | Per-field display-label overrides for SelectAttributes mode (r028.117); sibling map keyed by field name |
| `textCaseMode` | `'mixed' \| 'upper' \| 'lower'` | none (runs as `upper`); new queries `mixed` | Text case of the data (r028.170); see the section below |
| `zoomToSelected` | `boolean` | `true` | Auto-zoom after query |
| `sortOptions` | `OrderByOption[]` | `[]` | Result sort configuration |

### Operations not described here

The two tables above are a subset. `SettingConfig` (`config.ts:195-273`) and
`QueryItemType` (`config.ts:125-193`) declare more keys than the tables list,
and the panel exposes a control for most of them that this document does not
walk through. The per-control detail lives in the configuration flow docs in
this directory; it is not repeated here:

- CFG-01: widget load, data source binding, rebind, output data source ids
- CFG-02: query item lifecycle (new, duplicate, remove, reorder, open)
- CFG-03: query item identity (label, icon, short id, group, search alias, order)
- CFG-04: attribute filter and SQL expression (suggest settings included)
- CFG-05: spatial filter section, map stage, data stage, spatial tab settings
- CFG-06: results display (label, select mode, display fields, aliases, sort)
- CFG-07: result title and content templates (expression builders, migrate, table builder)
- CFG-08: tab help text and popover color
- CFG-09: highlight symbology, hover pin and highlight, results map layer
- CFG-10: layout and behavior flags (header, list direction, zoom/pan, mobile popup)
- CFG-11: copy to widget and the framework extension points under `tools/`
- CFG-12: HelperSimple managed widget

---

## FieldsType Modes

| Mode | Config Key | Fields Requested |
|------|-----------|-----------------|
| `PopupSetting` | Popup fieldInfos | Visible popup fields + objectId |
| `SelectAttributes` | `resultDisplayFields` | Selected fields + title tokens + objectId |
| `CustomTemplate` | `resultTitleExpression` + `resultContentExpression` | All expression tokens + objectId |

See FLOW-02-QUERY-EXECUTION.md for the "Field Shredder" optimization that limits
service requests to only the required fields.

---

## Text Case of the Data (r028.170)

Attribute filter section, a dropdown labelled "Text case of the data" (`attribute-filter.tsx:137-152`, help
text `:153-161`) that sets the query's `textCaseMode`. Options: "Mixed case (always correct)", "All uppercase
(faster)", "All lowercase (faster)". It is shown whenever the Attribute filter section is open. It has no
effect on layers that are not case sensitive (ArcGIS Online hosted layers), because Experience Builder sends
the bare field for those. What each mode sends at runtime is in FLOW-02 (Text Case Step); the key and its
trace are in CFG-04 (B67).

For a query with no saved mode the control shows "All uppercase (faster)", which is what it runs as, without
saving anything.

**The item-building code lives in `setting/query-item-builders.ts`** (moved out of `query-item-main-mode.tsx`,
`query-item-list.tsx` and `attribute-filter.tsx` so it can be tested): `createNewQueryItem`,
`rebuildQueryItemForNewDataSource`, `retargetQueryItemToSameMainDataSource`, `buildDuplicateQueryItem`,
`buildItemForSqlExpressionChange`, and `logTextCaseModeSet`. Each builder returns a new item and does not
mutate its input.

**When a mode is written.** Only on an author action. Mounting or displaying a query writes nothing.

| Author action | `textCaseMode` written | Log reason |
|---|---|---|
| New query | `mixed` | `new-query` |
| Filter fields changed (the set of field names in the attribute filter differs; every field counts) | `mixed` | `fields-changed` |
| A different data source picked for an existing query | `mixed` | `data-source-changed` |
| Another view of the same layer picked | kept as it was, including none | none |
| Rebind (FLOW-12) | `mixed` on every rebound query | `rebind` |
| Duplicate or copy to widget (CFG-11) | the source's value, including none | none |
| Author picks a value in the dropdown | that value | `author` |
| Author presses a switch button under the dropdown (r028.171) | the offered mode | `advice` |
| Author presses a switch button in Check all queries, one row or the bulk button (r028.171) | the offered mode, or `mixed` for the bulk button | `check-all` |

The render-time re-sync in `attribute-filter.tsx` (when ExB regenerates the display SQL, for example after a
time zone change) calls the same handler as the SQL builder, but the field names do not change, so no mode is
written. An author can set a query back to Uppercase after an edit if the data is all uppercase.

Each write logs `text-case-mode-set` on the `TASK` tag (`configId`, `mode`, `reason`). Type `text-case` in
the browser console's Filter box to find them.

### Text case check (r028.171)

Settings looks at the data and says whether the chosen mode fits. It writes nothing: only a switch button, or
the dropdown, writes a mode. The live app is unchanged (no request, no notice, no change in what a search
sends). Design and rulings: `docs/specs/TEXT_CASE_DETECTION_BRIEF.md`.

**Under the dropdown (`text-case-advice.tsx`, mounted by `attribute-filter.tsx`).** When the query's attribute
filter is opened, the fields the mode affects are checked once, with no click. Those are String fields used in
"is", "starts with", "ends with" or "contains" clauses that are not marked case sensitive. Fields used only
with "is any of", "is not" or "does not contain" are not checked, because the mode does not change those
clauses. The check runs again only when the query's data source or checked fields change, or when the Detect
button is pressed. Detect forgets the remembered counts for that layer and asks again. A second Detect while
one is running is ignored. The check does not run when the attribute filter is off.

**What it asks.** For each field, the count of `F <> UPPER(F)` and of `F <> LOWER(F)`, and `F IS NOT NULL` only
when both are 0. Counts run against the whole layer (`QueryScope.InAllData`), not the filtered data source,
with a 10 second timeout, and are remembered per layer and clause for the settings session, shared with Check
all. A count of 0 means "this mode finds every value on this layer", not "the values are stored in that case":
a server that ignores letter case answers 0 to both.

**What the author sees.**

| State | Shown | Button |
|---|---|---|
| The mode finds every value and no faster mode would | nothing | none |
| The mode would miss values | warning naming the fields (`role='alert'`) | "Switch to Mixed case" (always Mixed) |
| Mode is Mixed and a faster mode is safe | "Searches in All uppercase will find every value." (or lowercase) | "Switch to All uppercase" (or lowercase) |
| A request failed, a field name is not usable, the check timed out, or there is no data source | "Could not check the data. The setting above is unchanged." (any one field failing fails the whole query) | none |
| The layer is not case sensitive, the filter has no field the mode affects, or the fields hold no values | "Nothing to check." with the reason | none |

If the layer does not say whether it is case sensitive, it is checked anyway. A result is used only while it
still matches the query's data source and checked fields; otherwise it is dropped and
`text-case-detect-discarded` is logged.

**Widget level (`text-case-check-all.tsx`, mounted by `setting.tsx` above the data source rebinding tool).**
Shown when the widget has queries.
- The line "N of your queries have no saved text case mode and run as All uppercase." when N is above 0.
- "Check all queries" checks each query that has a filter, one at a time, with progress ("Checked 5 of 25") and
  Cancel. It lists a result per query and writes nothing.
- Each warning or suggestion row has its own switch button (log reason `check-all`).
- "Switch N queries to Mixed case" sets Mixed on the queries with a warning in one `updateConfigForOptions`
  call. A query edited after it was checked is skipped: "Changed since it was checked. Check again."

Logs, `TASK` tag: `text-case-detect-start`, `text-case-detect-result`, `text-case-detect-discarded`,
`text-case-check-all-start`, `text-case-check-all-done`. Fields are in the Debug Logger Guide.

**Recorded exception.** Settings normally never handles runtime logic. These count requests are the one
exception, read-only and for this check only (ruling F8, `CLAUDE.md`).

---

## Field-Table ("Customize") Display Configuration

The `resultFieldsType` selector (the "How to display" dropdown in
`results.tsx:252-266`) picks one of three display modes. The dropdown labels
come from i18n keys, not the enum values:

| `FieldsType` value | UI label (i18n key)             | What the admin configures              |
|--------------------|---------------------------------|----------------------------------------|
| `PopupSetting`     | "Use webmap settings" (`field_PopupSetting`)   | Nothing extra; reuses the layer's popup field infos |
| `SelectAttributes` | "Customize" (`field_SelectAttributes`)         | Field picker + per-field labels (the field-table path) |
| `CustomTemplate`   | "Custom template" (`field_CustomTemplate`)     | Markdown title + content templates (`{{field}}` tokens) |

Only `SelectAttributes` renders the field picker. `results.tsx:360-371` mounts
`ResultsFieldSetting` (`results-field.tsx`) only when
`resultFieldsType === FieldsType.SelectAttributes`.

### SelectAttributes: field picker + per-field aliases (r028.117)

`ResultsFieldSetting` (`results-field.tsx`) renders two config controls for the
"Customize" path:

1. **Field picker** — a framework `FieldSelector`
   (`results-field.tsx:130-138`, label i18n key `configFields` = "Display
   fields") plus a drag/drop reorder `List` shown once more than one field is
   selected (`results-field.tsx:140-164`). It writes `resultDisplayFields:
   string[]` back through `onPropertyChanged('resultDisplayFields', ...)`
   (`results.tsx:365`). Field order in the array is the display order in the
   field table.

2. **Per-field alias overrides** (r028.117) — one `TextInput` per selected field
   (`results-field.tsx:168-191`, section label i18n key `fieldAliases` = "Field
   labels (optional)", input placeholder i18n key `fieldAliasPlaceholder` =
   "Custom label"). Each row shows the schema label (schema alias, else field
   name) as a static `Label` and a text input for the override. These write a
   sibling map `resultFieldAliases: { [fieldName: string]: string }` through
   `onPropertyChanged('resultFieldAliases', ...)` (`results.tsx:369`). The alias
   inputs only render when the caller wires `onFieldAliasesChanged`, which
   `results.tsx` always does for SelectAttributes.

**Empty/whitespace fallback.** `handleAliasChange` (`results-field.tsx:63-73`)
trims the input: a non-empty value sets `next[fieldName] = value`; an
empty/whitespace value `delete`s the key. So a blank alias removes the override
entirely, and at render time that field falls back to the layer schema alias,
then the field name (`meta.alias ?? name` — see FLOW-13).

**Why a sibling map, not objects.** `resultDisplayFields` stays a `string[]`;
the aliases live in a separate `resultFieldAliases` map keyed by field name
(`config.ts:159-165`). Reshaping `resultDisplayFields` into objects was rejected
because ~15 consumers plus the framework `FieldSelector` already emit and expect
plain field-name strings; a sibling map is additive and backward compatible (a
config with no `resultFieldAliases` behaves exactly as before).

### Config -> render flow

```
 Admin (Customize mode) in results-field.tsx
   |
   +-- FieldSelector + reorder List
   |     -> onPropertyChanged('resultDisplayFields', string[])
   |
   +-- per-field alias TextInputs (r028.117)
         -> onPropertyChanged('resultFieldAliases', { field: alias })
   |
   v
 Query item config
   resultFieldsType = SelectAttributes
   resultDisplayFields: string[]        (which fields + order)
   resultFieldAliases:  { name: alias } (admin label overrides)
   |
   v
 Renderer (runtime)
   renderPopupContent() merges resultFieldAliases into fieldMeta,
   builds the markdown field table; blank/missing alias -> schema
   alias -> field name (meta.alias ?? name).
   -> see FLOW-13-POPUP-RENDERING.md for the render half.
```

On a layer rebind, `rebind-utils.ts:309-317` remaps the `resultFieldAliases`
keys through the same old-name -> new-name `fieldMap` it uses for
`resultDisplayFields`, so per-field labels survive a rebind. See
[FLOW-12: Data Source Rebinding](FLOW-12-DATA-SOURCE-REBINDING.md).

---

## Related Flows

**Data Source Rebinding:** When a layer is replaced in the web map and query items show "Data is inaccessible", see [FLOW-12: Data Source Rebinding](FLOW-12-DATA-SOURCE-REBINDING.md) for the rebind tool workflow that remaps query items to a new data source.

---

*Last updated: r028.171 (2026-12-07) -- added the Text case check subsection, the two new log reasons, and the new files. Prior: r028.170 (2026-12-07) -- added the Text case of the data section, the textCaseMode row, and query-item-builders.ts. Prior: r028.118 (2026-06-02) -- added field-table "Customize" display configuration (SelectAttributes field picker + per-field aliases, r028.117); cross-links FLOW-13 (render) and FLOW-12 (rebind). Accuracy pass: corrected setting.tsx line count (492->773) and drifted refs (updateConfigForOptions :84->:95, getAllDataSources :183-255->:233-306); moved ResultsSetting in the hierarchy diagram from Stage 2 (data-mode) to Stage 0 (main-mode), where it is actually mounted (query-item-main-mode.tsx:415); fixed hoverPinColor default (#FFC107->#EA4335). Drift corrections 2026-09-12 (review), no code change.*

## Corrections applied 2026-09-12 (flow drift verification)

Anchors are to c8a281d. Source: `.review/2026-09-12/flow-drift/FLOW-07.md`, section 1 rows named by their doc-line label, and section 2.

- Key files: doc said `setting.tsx` is 773 lines; `wc -l widgets/query-simple/src/setting/setting.tsx` = 935. Report row "10".
- Hierarchy diagram: doc listed an "Export toggle" under ResultsSetting; no control writes it. `grep -rn allowExport widgets/query-simple/src/setting/` returned no hit (exit 1); the same pattern also has no hit in `widgets/query-simple/src/config.ts` or `widgets/query-simple/src/default-query-item.ts` after r028.163 removed the key; positive control: the pattern matches `widgets/query-simple/src/version.ts:13`. Line removed. Report row "46".
- Data source update flow: doc gave `updateConfigForOptions(key, value, options)` at `setting.tsx:95`; the signature is variadic tuples `(...setByKeyPairs: ValueManSetByKeyType[])` at `widgets/query-simple/src/setting/setting.tsx:97`, multi-pair call at `setting.tsx:787`. Report row "66".
- Data source update flow: doc gated `getAllDataSources` on `options.dsUpdateRequired` alone; the gate is `key === 'queryItems' && options?.dsUpdateRequired` at `setting.tsx:100`. Report row "70-71".
- Data source update flow: doc cited `getAllDataSources` at `:233-306`; the function spans `setting.tsx:235-308`. Corrected because it sits inside the block being rewritten. Report row "71".
- Data source update flow: doc said it aggregates `useDataSource` from all queryItems; it folds `useDataSource` and `spatialRelationUseDataSources` (`setting.tsx:243`) and merges per-DS `fields` plus `useFieldsInPopupInfo` (`setting.tsx:267-280`). Report row "72".
- Data source update flow: doc said the YES branch calls `onSettingChange()` with config + outputDataSources; it also writes `useDataSources` (`setting.tsx:106-112`). Report row "74".
- Per-query table: doc said `resultTitleExpression` uses `{FIELD}` tokens; the builder emits `{{FIELD}}` (`widgets/query-simple/src/setting/results.tsx:184`); single-brace is the legacy form (`results.tsx:99`) with a migrate button (`results.tsx:393-399`). Report row "119".
- Both configuration tables: doc listed a subset of the keys the panel writes with no pointer to the rest; added "Operations not described here" pointing to CFG-01 to CFG-12 (`config.ts:125-193`, `config.ts:195-273`). Report rows "85-100 table as a whole", "106-125 table as a whole", and section 2.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-07.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/default-query-item.ts` | 74 |
| `widgets/query-simple/src/runtime/markdown-template-utils.ts` | 83 |
| `widgets/query-simple/src/runtime/popup-render-utils.ts` | 397 |
| `widgets/query-simple/src/setting/arrangement.tsx` | 65 |
| `widgets/query-simple/src/setting/attribute-filter.tsx` | 187 |
| `widgets/query-simple/src/setting/buffer.tsx` | 64 |
| `widgets/query-simple/src/setting/ds-conflict-guard.tsx` | 276 |
| `widgets/query-simple/src/setting/query-copy-utils.ts` | 65 |
| `widgets/query-simple/src/setting/query-item-data-mode.tsx` | 213 |
| `widgets/query-simple/src/setting/query-item-list.tsx` | 373 |
| `widgets/query-simple/src/setting/query-item-main-mode.tsx` | 421 |
| `widgets/query-simple/src/setting/query-item-map-mode.tsx` | 171 |
| `widgets/query-simple/src/setting/query-item-setting.tsx` | 58 |
| `widgets/query-simple/src/setting/rebind-tool.tsx` | 516 |
| `widgets/query-simple/src/setting/rebind-utils.ts` | 350 |
| `widgets/query-simple/src/setting/results-field.tsx` | 196 |
| `widgets/query-simple/src/setting/results.tsx` | 684 |
| `widgets/query-simple/src/setting/setting-config.ts` | 64 |
| `widgets/query-simple/src/setting/setting-utils.ts` | 16 |
| `widgets/query-simple/src/setting/setting.tsx` | 935 |
| `widgets/query-simple/src/setting/spatial-filter.tsx` | 100 |
| `widgets/query-simple/src/setting/titleComponent.tsx` | 24 |
| `widgets/query-simple/src/setting/translations/default.ts` | 168 |
| `widgets/shared-code/mapsimple-common.ts` | 23 |
| `widgets/shared-code/mapsimple-common/markdown-template-utils.ts` | 448 |

Names in the report not resolved to a scope file: `widgets/query-simple/config.json`
