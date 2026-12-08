# FLOW-12: Data Source Rebinding

## Overview

When a user replaces a layer in their web map (e.g., swaps an AGS service
endpoint for a hosted feature layer), all query items referencing the old
data source break. The settings panel cannot load the layer's schema, filters
fail to resolve, and the query items become unusable. Without this tool, the
only fix is manual JSON editing of the widget config to update every
`useDataSource`, `sqlExprObj`, template expression, and field reference.

The rebind tool provides a guided UI for selecting a replacement data source,
analyzing field compatibility, and applying the rebinding across all affected
query items in one operation.

**Key files:**
- `query-simple/src/setting/rebind-tool.tsx` -- rebinding UI component (516 lines)
- `query-simple/src/setting/rebind-utils.ts` -- pure functions for analysis and remapping (350 lines)
- `query-simple/src/setting/query-item-list.tsx` -- broken DS detection and banner (lines 49-66, 159-171)
- `query-simple/src/setting/setting.tsx` -- `updateConfigForOptions` / `getAllDataSources` host
- `query-simple/src/config.ts` -- QueryItemType definition

---

## End-to-End Flow

```
 [User replaces layer in web map]
      |
      v
 DataSourceTip fires onStatusChange(false)       <- query-item-list.tsx:54
      |
      v
 brokenDsRef tracks broken indices (ref, not state)
      |
      v
 Yellow banner: "X queries have an inaccessible   <- query-item-list.tsx:161-170
   data source. Use Data Source Management below
   to rebind."
      |
      v
 User expands "Data Source Management" section     <- rebind-tool.tsx:290-314
      |
      v
 Deduplicated DS list built via useMemo            <- rebind-tool.tsx:141-183
      |
      v
 User clicks "Rebind" on a DS entry
      |
      v
 DataSourceSelector opens for target selection     <- rebind-tool.tsx:370-378
      |
      v
 handleNewDsSelected reads schema fields           <- rebind-tool.tsx:188-216
      |
      v
 analyzeRebinding() compares old vs new fields     <- rebind-utils.ts:137-167
      |
      +-- All fields match -----> Auto-heal mode (one-click Apply)
      |
      +-- Fields differ --------> Field mapping table (manual or skip)
      |
      v
 applyRebinding() deep clones + remaps items       <- rebind-utils.ts:267-343
      |
      v
 updateConfigForOptions(['queryItems', ...,         <- rebind-tool.tsx:265
   { dsUpdateRequired: true }])
      |
      v
 getAllDataSources() rebuilds useDataSources         <- setting.tsx:243-246
   from each item's useDataSource plus its
   spatialRelationUseDataSources
      |
      v
 Old DS excluded -- no query items reference it
```

---

## 1. Discovery: Broken Data Source Detection

When the settings panel renders, each query item mounts a `DataSourceTip`
component. If the underlying layer is missing or inaccessible,
`DataSourceTip` fires `onStatusChange(false)`. That callback only runs from
the framework `DataSourceComponent` handlers (data-source-tip.tsx:41-58 and
:65-69), and the component is mounted only when `useDataSourceExists` finds
the id in the widget JSON `useDataSources` (data-source-tip.tsx:37, :105;
use-ds-exists.tsx:21-22). An id absent from that array shows the error icon
(data-source-tip.tsx:77-80) but fires no callback, so it is not counted in
the banner total.

**query-item-list.tsx:49-66** -- Broken DS tracking:

```
 DataSourceTip.onStatusChange(false)
      |
      v
 handleDsStatusChange(index, enabled=false)
      |
      +-- brokenDsRef.current.add(index)          <- ref, NOT state
      +-- setBrokenDsCount(prev.size)              <- batched state for banner
      |
      v
 hasBrokenDs === true  -->  yellow banner renders
```

The `brokenDsRef` (a `React.useRef<Set<number>>`) is critical here.
`DataSourceTip` fires `onStatusChange` on mount, so if the broken set were
tracked via `useState` directly, each status change would trigger a re-render,
which would remount `DataSourceTip`, which would fire again -- creating an
infinite re-render loop. The ref accumulates broken indices without triggering
renders, and `setBrokenDsCount` is called only when the set actually changes.

**Banner text (query-item-list.tsx:168-169):**

> "{N} queries have an inaccessible data source. Use **Data Source Management**
> below to rebind."

---

## 2. Rebind Tool UI (rebind-tool.tsx)

The `RebindTool` component renders inside the settings panel as a collapsible
`SettingSection` titled "Data Source Management".

### 2a. Building the DS Entry List

`dsEntries` is computed via `useMemo` from the current `queryItems` prop
(rebind-tool.tsx:141-183):

```
 queryItems
      |
      v
 forEach: extract dsId from useDataSource.dataSourceId
   or useDataSource.mainDataSourceId
      |
      v
 Deduplicate into Map<dsId, DataSourceEntry>
      |
      +-- For each unique dsId:
      |     try { DataSourceManager.getDataSource(dsId) }
      |     catch { log error, ds = null }
      |
      +-- Label resolution:
      |     1. ds.getLabel() or ds.getDataSourceJson().label
      |     2. First query item name referencing this DS
      |     3. Raw dsId (last resort)
      |
      v
 DataSourceEntry[] -- each with dsId, label, queryCount, queryIndices
```

`DataSourceManager.getInstance().getDataSource()` is wrapped in a try/catch
(rebind-tool.tsx:152-156) because it **throws** on broken/removed DS IDs
rather than returning null. Without the try/catch, the entire settings tab
locks up (r026.024 fix).

### 2b. Rebind Activation

Each DS entry row shows a "Rebind" button. Clicking it:
1. Sets `rebindState.activeDsId` to that entry's `dsId`
2. Expands the rebind panel below that entry, containing a `DataSourceSelector`
3. `DataSourceSelector` is configured for single-selection with layer types
   (FeatureLayer, SceneLayer, BuildingComponentSubLayer,
   OrientedImageryLayer, ImageryLayer, SubtypeSublayer)

---

## 3. Analysis Flow (rebind-utils.ts)

### 3a. Schema Field Read

When the user selects a new target DS via `DataSourceSelector`,
`handleNewDsSelected` (rebind-tool.tsx:188-216) fires:

1. Resolves the new DS via `DataSourceManager.getDataSource(newDs.dataSourceId)`
2. Reads `ds.getSchema().fields` to get field names
3. Calls `analyzeRebinding(oldDsId, newFieldSet, queryItems)`

### 3b. analyzeRebinding (rebind-utils.ts:137-167)

```
 analyzeRebinding(oldDsId, newFieldNames, queryItems)
      |
      v
 For each query item where
   (useDataSource.dataSourceId ?? useDataSource.mainDataSourceId) === oldDsId:
      +-- Record index in affectedIndices
      +-- extractFieldReferences(item) --> union into allOldFields
      |
      v
 Compare old fields to new field set:
      +-- matchedFields:   old fields present in new DS
      +-- unmatchedFields: old fields NOT in new DS
      +-- autoHealEligible: unmatchedFields.length === 0
      |
      v
 AnalysisResult { affectedIndices, oldFieldNames,
   matchedFields, unmatchedFields, autoHealEligible }
```

**Two outcomes:**

- `autoHealEligible === true`: Green banner, one-click "Apply" button.
  All field names match; the DS reference swap is safe.

- `autoHealEligible === false`: Yellow banner with field mapping table.
  Each unmatched old field gets a dropdown to select the corresponding new
  field. A "Leave unmapped fields as-is" checkbox allows skipping.

### 3c. extractFieldReferences (rebind-utils.ts:45-88)

Walks all field reference locations in a single query item:

| Source                       | How fields are found                              |
|------------------------------|---------------------------------------------------|
| `useDataSource.fields`       | Direct array iteration                            |
| `sqlExprObj`                 | Recursive `walkSqlParts()` -- extracts `jimuFieldName` from each `SqlClause` |
| `resultTitleExpression`      | Regex: `{{fieldName}}` and `{{fieldName \| filter}}` via `RE_NEW_TOKEN`, plus legacy `{fieldName}` via `RE_LEGACY_TOKEN` |
| `resultContentExpression`    | Same token extraction as above                    |
| `resultDisplayFields`        | Direct array iteration                            |
| `sortOptions`                | `opt.jimuFieldName` from each sort option         |
| `resultTitleFields` (legacy) | Direct array iteration                            |

All extracted field names are collected into a `Set<string>` for deduplication.

---

## 4. Apply Flow (rebind-utils.ts:267-343)

`applyRebinding()` processes each query item in the config array. Items whose
`useDataSource.dataSourceId` (falling back to `mainDataSourceId` when that is
nullish, rebind-utils.ts:274) does not match `oldDsId` pass through unchanged.
Affected items are deep-cloned via `JSON.parse(JSON.stringify(...))` and
remapped:

```
 applyRebinding(oldDsId, newUseDataSource, queryItems, fieldMap)
      |
      v
 For each affected query item (deep clone):
      |
      +-- 0. Set textCaseMode = 'mixed' (r028.170)
      |       rebind-utils.ts:285; applies to every rebound item,
      |       including one with no saved mode
      |
      +-- 1. Swap useDataSource
      |       new DS reference + fields remapped via fieldMap
      |
      +-- 2. Remap sqlExprObj
      |       remapSqlExpression() -- recursive walk of parts,
      |       replaces jimuFieldName per fieldMap,
      |       clears sql + displaySQL (framework regenerates)
      |
      +-- 3. Remap resultTitleExpression
      |       replaceFieldTokensInTemplate() -- handles
      |       {{field | filter}} and legacy {field} syntax,
      |       preserves filter chains
      |
      +-- 4. Remap resultContentExpression
      |       Same template replacement as above
      |
      +-- 5. Remap resultDisplayFields
      |       Array map: fieldMap[f] ?? f
      |
      +-- 5b. Remap resultFieldAliases keys (r028.117)
      |       Map keyed by field name; rebuild with
      |       fieldMap[oldName] ?? oldName, value (label) preserved
      |       (rebind-utils.ts:314-322)
      |
      +-- 6. Remap sortOptions
      |       Each opt.jimuFieldName replaced via fieldMap
      |
      +-- 7. Remap resultTitleFields (legacy)
      |       Array map: fieldMap[f] ?? f
      |
      +-- 8. Preserve outputDataSourceId (unchanged)
      |
      v
 Return updated QueryItemType[]
```

**Text case (r028.170).** A rebound query points at another layer, whose text may
be stored in any case, so `applyRebinding()` sets `textCaseMode: 'mixed'` on every
rebound query (rebind-utils.ts:285), including a query that had no saved mode and
one that was set to Uppercase or Lowercase before. Mixed is always correct but is
slower than Uppercase on a large non-hosted layer, so an app rebound to a new web
map loses the fast path on every rebound query until its author picks another mode
in the query's Attribute filter section ("Text case of the data"). Items that are
not affected pass through unchanged and keep their mode. Since r028.171 settings
checks the data under that dropdown and advises, and the widget's "Text case check"
section can check every query at once (FLOW-07, Text case check); neither saves a
mode without a click.

After `applyRebinding()` returns, the Apply handler (rebind-tool.tsx:244-247) logs
one `text-case-mode-set` event on the `TASK` tag, with reason `rebind`, for each
item that was changed (`configId`, `mode: 'mixed'`).

For auto-heal mode, `buildIdentityFieldMap()` creates a map where each field
maps to itself (rebind-utils.ts:349-354). This ensures `applyRebinding()`
still runs the full DS swap logic while leaving field names unchanged.

---

## 5. Cleanup Flow

After `applyRebinding()` returns the updated query items, the rebind tool
triggers cleanup via the config update mechanism:

```
 updateConfigForOptions(['queryItems', updatedItems,
   { dsUpdateRequired: true }])                        <- rebind-tool.tsx:265
      |
      v
 setting.tsx receives dsUpdateRequired flag
      |
      v
 getAllDataSources() called
      +-- Iterates current queryItems
      +-- Builds useDataSourceMap from item.useDataSource plus
      |     item.spatialRelationUseDataSources (setting.tsx:243-246)
      +-- Only DS IDs still referenced by a query item are included
      |
      v
 Old DS naturally excluded -- zero query items reference it
      |
      v
 updateWidgetJson() passes new useDataSources
   + outputDataSources to onSettingChange
      |
      v
 Framework updates widget config, old DS reference removed
```

The `dsUpdateRequired` flag is the sole mechanism for orphan DS cleanup.
Without it, `getAllDataSources()` would not re-run and the old DS ID would
remain in the widget's `useDataSources`, causing framework warnings.

The write plumbing behind `updateConfigForOptions` (`config.set`, the
`useDataSources` rebuild, the `outputDataSources` argument to
`onSettingChange`) is documented in `CFG-01-DATA-SOURCE-BINDING.md`; this
flow does not repeat it.

Two neighbours share the same host but are not on the rebind call chain:

- `ds-conflict-guard.tsx` is mounted next to `RebindTool` (setting.tsx:324-328)
  and recomputes `detectConflict(widgetId, queryItems)` whenever `queryItems`
  changes (ds-conflict-guard.tsx:198-200), so a rebind write re-runs its
  detection. Nothing in rebind-tool.tsx:265 -> setting.tsx:97 calls into it.
- `src/tools/app-config-operations.ts` and `src/tools/builder-operations.ts`
  are framework extension points registered in `manifest.json:49-60`, not
  imports of this flow. They are covered in `CFG-11-COPY-AND-TOOLS.md`.

---

## 6. Key Patterns and Gotchas

### DataSourceTip.onStatusChange fires on mount
`DataSourceTip` calls `onStatusChange` immediately when it mounts, not just
when status actually changes. If broken DS indices were tracked in state
(`useState`), each callback would trigger a re-render, remounting the tip,
firing again -- infinite loop. The fix uses a `useRef<Set>` to
accumulate indices silently, then calls `setBrokenDsCount` only when the set
size actually changes (query-item-list.tsx:53-70). The two repo records
disagree on its version: the code comment at query-item-list.tsx:53 says
r026.023, `docs/query-simple/CHANGELOG.md:3384` files it under r026.024.

### DataSourceManager.getDataSource() throws on broken IDs
Unlike many DataSourceManager methods that return null/undefined for missing
data, `getDataSource()` can **throw** when the DS ID references a removed
layer. The entry-list call is wrapped in try/catch to prevent the settings
panel from locking up (rebind-tool.tsx:152-156, r026.024). The second call,
in `handleNewDsSelected` (rebind-tool.tsx:193), is not wrapped; it reads the
result with optional chaining (`ds?.getSchema?.()`, :194) but a thrown error
there is not caught in this file.

### DS resolution is unreliable in settings context
During initial settings load, child data sources may not be fully hydrated
(lazy loading). An earlier implementation (pre-r026.023) showed green/red
status dots next to each DS entry, but these were removed because
`getDataSource()` could return a valid object for a DS that was actually
broken. Status indication is now deferred entirely to ExB's built-in
`DataSourceTip` on individual query items.

### dsUpdateRequired is the orphan cleanup trigger
The `dsUpdateRequired: true` option passed in the config update is what
causes `getAllDataSources()` to rebuild the widget's data source list from
scratch. This is the only mechanism that removes the old DS reference from
`useDataSources`. Forgetting this flag leaves an orphan DS in the widget
config.

### Template token replacement preserves filter chains
`replaceFieldTokensInTemplate()` (rebind-utils.ts:180-213) matches the full
`{{field | filter}}` syntax but only replaces the field name portion. Filter
chains (e.g., `| uppercase`, `| dateFormat`) and whitespace around the field
name are preserved in the output.

### textCaseMode is reset to mixed on every rebound query
The new layer's stored text may not match the old layer's case, and nothing here
detects it, so the mode is set to `'mixed'` (always correct) rather than carried
over. The author can choose Uppercase or Lowercase again afterward. See section 4.
Since r028.171 the dropdown's check suggests a faster mode when the data allows it.

### outputDataSourceId is intentionally preserved
Each query item's `outputDataSourceId` is not changed during rebinding.
The `getAllDataSources()` rebuild handles updating the output DS metadata
(URL, geometry type, etc.) from the new source data source automatically.

---

*Last updated: r028.170 (2026-12-07) -- rebind sets textCaseMode 'mixed' on every rebound query and logs text-case-mode-set (reason rebind); applyRebinding and rebind-tool refs resynced. Prior: r028.118 (2026-06-02) -- documented the resultFieldAliases alias-map key remap (r028.117): on rebind, `applyRebinding()` rebuilds the alias map keyed by the new field names (`fieldMap[oldName] ?? oldName`) alongside `resultDisplayFields`, preserving per-field labels (rebind-utils.ts:309-317). Accuracy pass: corrected file line counts (rebind-tool.tsx 517->516, rebind-utils.ts 341->350) and drifted refs (applyRebinding :267-328->:267-338, buildIdentityFieldMap :334-340->:344-350). Drift corrections 2026-09-12 (review), no code change.*

## Corrections applied 2026-09-12 (flow drift verification)

Anchors are path:line at c8a281d (working tree read; `widgets/` and this doc are identical to that commit). Row numbers refer to `.review/2026-09-12/flow-drift/FLOW-12.md`.

- Doc said `getAllDataSources()` rebuilds `useDataSources` "from current query items only" / "from item.useDataSource references". Code folds each item's `spatialRelationUseDataSources` into the same map alongside `useDataSource`. `widgets/query-simple/src/setting/setting.tsx:243-246`. Section 1 rows for doc lines 71-72 and 292-294.
- Doc said an item is affected when `useDataSource.dataSourceId === oldDsId`. Code compares `item.useDataSource?.dataSourceId ?? item.useDataSource?.mainDataSourceId`, in both the analysis and the apply pass. `widgets/query-simple/src/setting/rebind-utils.ts:147` and `:274`. Section 1 row for doc line 181 (and the same fallback noted against row 223-228).
- Doc said "all calls in the rebind tool are wrapped in try/catch". Only the entry-list call is wrapped (`widgets/query-simple/src/setting/rebind-tool.tsx:152-156`); the `handleNewDsSelected` call at `rebind-tool.tsx:193` is not. `grep -n 'getDataSource(' rebind-tool.tsx` returns lines 11 (comment), 150 (comment), 153, 193. Section 1 row for doc lines 323-327; section 2 item 6.
- Doc said a missing or inaccessible layer makes `DataSourceTip` fire `onStatusChange(false)`. The only `onStatusChange` calls are inside `handleDsInfoChange` and `handleDsCreateFailed` (`widgets/shared-code/mapsimple-common/data-source-tip.tsx:46,49,52,55,68`; `grep -n onStatusChange` on that file lists lines 24,35,46,49,52,55,58,68,69), both wired to `DataSourceComponent` (`:106-111`), which renders only when `dsExists` (`:105`). `dsExists` comes from `useDataSourceExists` (`:37`), a Redux selector over `appConfig.widgets[widgetId].useDataSources` (`widgets/shared-code/mapsimple-common/use-ds-exists.tsx:21-22`). An id absent from that array shows the error icon (`data-source-tip.tsx:77-80`) and fires no callback. Section 1 row for doc lines 82-84; section 2 item 28.
- Doc attributed the ref fix to r026.023. The code comment at `widgets/query-simple/src/setting/query-item-list.tsx:53` says r026.023; `docs/query-simple/CHANGELOG.md:3384` records the same fix under r026.024. The doc now states both records rather than picking one. The line range inside the same sentence was moved from :49-66 to :53-70 (`brokenDsRef` at `:56`, handler `:58-68`, `hasBrokenDs` `:70`). Section 1 row for doc lines 315-321.
- Added pointers, not corrections: `CFG-01-DATA-SOURCE-BINDING.md` carries the `updateConfigForOptions` / `updateWidgetJson` write sites (its line 24 cites `setting.tsx:97-116`); `ds-conflict-guard.tsx` is reached by mount adjacency only (`setting.tsx:324-328`, recompute at `ds-conflict-guard.tsx:198-200`, its own write at `:203-212`); `src/tools/app-config-operations.ts` and `src/tools/builder-operations.ts` are manifest extension points (`widgets/query-simple/manifest.json:49-60`) documented in `CFG-11-COPY-AND-TOOLS.md`. I did not find an import of either tools file under `widgets/query-simple/src` outside `src/tools/` (`grep -rn --include='*.ts' --include='*.tsx' 'builder-operations\|app-config-operations' widgets/query-simple/src | grep -v '/tools/'`, no lines, exit 1; control: the same pattern matches `manifest.json:53` and `:58`). Section 2 items 32 and 33 and the 2f inventory.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-12.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/setting/ds-conflict-guard.tsx` | 276 |
| `widgets/query-simple/src/setting/query-item-list.tsx` | 373 |
| `widgets/query-simple/src/setting/rebind-tool.tsx` | 516 |
| `widgets/query-simple/src/setting/rebind-utils.ts` | 350 |
| `widgets/query-simple/src/setting/setting-utils.ts` | 16 |
| `widgets/query-simple/src/setting/setting.tsx` | 935 |
| `widgets/query-simple/src/setting/translations/default.ts` | 168 |
| `widgets/query-simple/src/tools/app-config-operations.ts` | 62 |
| `widgets/query-simple/src/tools/builder-operations.ts` | 99 |
| `widgets/shared-code/mapsimple-common.ts` | 23 |
| `widgets/shared-code/mapsimple-common/data-source-tip.tsx` | 127 |
| `widgets/shared-code/mapsimple-common/debug-logger.ts` | 245 |
| `widgets/shared-code/mapsimple-common/use-ds-exists.tsx` | 29 |

Names in the report not resolved to a scope file: `widgets/query-simple/manifest.json`
