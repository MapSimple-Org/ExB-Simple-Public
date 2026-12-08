# CFG-01: Widget load, data source binding, rebind, and output data source ids

## Purpose

This is the builder task of binding a query item to a feature layer and repairing that binding later. It covers the six settings operations that create or rewrite `configId`, `name` (from the layer label), `useDataSource`, `outputDataSourceId`, and `spatialRelationUseDataSources`, plus the shared write plumbing that turns any `queryItems` write with `dsUpdateRequired` into the widget JSON's `useDataSources` array and the app-level output data source JSONs. At runtime the widget registers the whole config in the `widgetConfigManager` singleton, threads `queryItems` down as a prop, uses `configId` as the identity key on records and events, and hands `useDataSource.dataSourceId` and `outputDataSourceId` to the framework `DataSourceManager` and `DataSourceComponent`.

Path prefixes follow the plan: `S/` = `widgets/query-simple/src/setting/`, `RT/` = `widgets/query-simple/src/runtime/`, `WCM` = `widgets/shared-code/mapsimple-common/widget-config-manager.ts`, `HSR` = `widgets/helper-simple/src/runtime/widget.tsx`.

## Entry points

| Op | Control | File:line |
|---|---|---|
| B51 | `DataSourceSelector` (single, `disableRemove={() => true}`, `mustUseDataSource`), `onChange` passes `useDataSources?.[0]` | `S/query-item-main-mode.tsx:219-228`; mounted as stage 0 of the item panel at `S/query-item-setting.tsx:36` |
| B1 | red banner `<button>` "Fix: Regenerate IDs", rendered only when detection returns `own-conflict` | `S/ds-conflict-guard.tsx:233,246-254`; guard mounted at `S/setting.tsx:323-329` when `queryItems.length > 0` |
| B9 | per-data-source "Rebind" / "Cancel" `Button` | `S/rebind-tool.tsx:348-361`; tool mounted at `S/setting.tsx:339-345` |
| B10 | `DataSourceSelector` for the replacement layer | `S/rebind-tool.tsx:370-378` |
| B11 | `Select` per unmatched field (`:463-473`) and "leave unmapped" checkbox (`:487-491`) | `S/rebind-tool.tsx:463-473,487-491` |
| B11a | "Apply" `Button` (auto-heal branch `:398`, mapping branch `:500`, the latter gated by `canApply` `:281-286`) | `S/rebind-tool.tsx:398,500` |

## Shared write plumbing (described once here, referenced by CFG-02 through CFG-10)

Every query-item write in the side panel flows through `updateProperty` at `S/query-item-main-mode.tsx:190-198`: `value == null` removes the key with `queryItem.without(prop)` (`:193`), otherwise `queryItem.set(prop, value)` (`:195`), then `onQueryItemChanged(index, newItem, dsUpdateRequired)` (`:197`). Map-mode and data-mode carry their own `updateProperty` (`S/query-item-map-mode.tsx:56-59`, `S/query-item-data-mode.tsx:78-81`, cited from the plan, not opened here). `onQueryItemChanged` is `Setting.updateQueryItem` (`S/setting.tsx:210-229`, wired at `:336`): `Immutable.set(queryItems, index, queryItem)` (`:212`), the `isSpatialResultDefault` exclusivity step (`:214-226`, owned by CFG-06), then `updateConfigForOptions(['queryItems', queryItems, { dsUpdateRequired }])` (`:228`). New items arrive through `addQueryItem` (`:191-208`, wired at `:334`) which calls `updateQueryItem(existingItems.length, queryItem, true)` (`:207`).

`updateConfigForOptions` (`S/setting.tsx:97-116`) reduces the key/value pairs onto `this.props.config` with `config.set(key, value)` (`:103`). When the key is `queryItems` and `options?.dsUpdateRequired` is truthy it first calls `getAllDataSources(value)` (`:100-101`) and then calls `updateWidgetJson({ config, useDataSources: Object.values(allDataSources.useDataSourceMap) }, allDataSources.outputDataSources)` (`:105-112`); otherwise `updateWidgetJson({ config })` (`:114`). `updateWidgetJson` (`:91-95`) merges `{ id: this.props.id }` and calls `this.props.onSettingChange(widgetJson, ...restArgs)` (`:94`), so the output data source JSON array is the framework call's second argument.

### `getAllDataSources` (`S/setting.tsx:235-308`)

Input is the new `queryItems` array, deep-copied with `Immutable(queryItems).asMutable({ deep: true })` (`:237-238`). Per item:

- `sources = [queryItem.useDataSource, ...queryItem.spatialRelationUseDataSources]` (`:243`). There is no null check on either before the spread and the `useDs.dataSourceId` read at `:245` (the only `.trim(`/`.replace(`/`.test(` hit inside `:235-308` is the title-token strip at `:260`; control: the same pattern over the whole file also returns `:260` first).
- `useDataSourceMap[dsId]` keeps the first `useDs` object seen for that id (`:246`) and its `fields` become the de-duplicated union of fields already accumulated for that id, `useDs.fields`, title-expression tokens that exist in the schema (`:252-265`, `schemaFields[fieldName]` gate at `:261`), `resultDisplayFields` when `resultFieldsType === SelectAttributes` (`:272`), and `sortOptions[].jimuFieldName` (`:248-249,273`). `useFieldsInPopupInfo = true` when the item is not in `SelectAttributes` mode (`:278-280`). Those field-folding keys are owned by CFG-06 and CFG-07.
- The output data source JSON (`:288-300`) is built from `DataSourceManager.getInstance().getDataSource(queryItem.useDataSource?.dataSourceId)` (`:283`) passed through `getOutputJsonOriginDs` (`S/setting-utils.ts:3-16`, which returns `ds.getAssociatedDataSource()` for `SceneLayer` and `BuildingComponentSubLayer` types at `:8-12` and the data source itself otherwise at `:14`). Fields copied: `id: queryItem.outputDataSourceId` (`:289`), `label` from the i18n string `outputDsLabel: '{label} result'` (`S/translations/default.ts:3`) with `values: { label: queryItem.name }` (`:290`), `type` (subtype sublayer remapped to `FeatureLayer`, `:291`), `geometryType`, `url`, `itemId`, `portalUrl`, `layerId`, `isDataInDataSourceInstance` (`:292-298`), `originDataSources: [queryItem.useDataSource]` (`:296`), and for subtype sublayers a `query` built by `getQueryOfSubtypeSublayer` (`:54-77`, `:299`). Items whose origin data source does not resolve (`if (originDs)` at `:286`) produce no output JSON.

## Walk

### B51: pick or change the query item's data source

Entry `DataSourceSelector` `onChange` (`S/query-item-main-mode.tsx:227`) calls `handleUseDsChanged(useDataSources?.[0])` (`:146-188`). `if (!useDataSource) return` (`:147-149`). Three branches:

1. **Existing item, same main data source** (`:151-162`): `dataSourceUtils.areDerivedFromSameMain(queryItem.useDataSource.dataSourceId, useDataSource.dataSourceId)` (`:151`, jimu-core body outside the repo). Writes `useDataSource.dataSourceId` via `setIn` (`:152`), `name` set to `ds.getLabel()` (`:154,156,158`), and `useDataSource.dataViewId` set (`:156`) or removed with `.without('dataViewId')` (`:158`). `onQueryItemChanged(index, newItem, true)` (`:160`), so `dsUpdateRequired` is on.
2. **New item** (`queryItem == null`, `:172-174`): after `DataSourceManager.getInstance().createDataSourceByUseDataSource(Immutable(useDataSource))` resolves (`:164-165`; whether that call issues a network request was not read) and `getOutputJsonOriginDs(originDs)` (`:167`; when it returns null the code evaluates `Promise.reject(Error(''))` at `:168` without returning it, then returns the null at `:169`), `createNewQueryItem` (`:54-69`) builds `{ configId, name, useDataSource, outputDataSourceId, spatialRelationUseDataSources: [] }` with `configId = \`${Math.random()}\`.slice(2)` (`:59`), `name = outputJsonOriginDs?.getLabel()` (`:60,63`), `outputDataSourceId = \`${widgetId}_output_${nextConfigId}\`` (`:65`). Then `onQueryItemAdded(newItem)` (`:174`) which is `Setting.addQueryItem` (`S/setting.tsx:191-208`).
3. **Existing item, different data source** (`:175-186`): the item is replaced by a fresh `Immutable({...})` holding only `configId: queryItem.configId` (`:178`), `name: outputJsonOriginDs?.getLabel()` (`:179`), `useDataSource` (`:180`), `outputDataSourceId: queryItem.outputDataSourceId` (`:181`), `spatialRelationUseDataSources: []` (`:182`). Every other key on that item is dropped by construction (the comment at `:176` reads "only keep the configId when data source changed"). `onQueryItemChanged(index, newItem, true)` (`:185`).

Validation on write: I did not find a format or length check on the label copied into `name`, on `configId`, or on `outputDataSourceId` in this handler (pattern `\.trim\(|\.replace\(|\.test\(|\.match\(` over `S/query-item-main-mode.tsx:146-188` returns nothing; control: the same pattern matches `:207` `value.trim()` in `handleLabelAccept` and `:260` in `S/setting.tsx`). The selector's `types` allow-list is `dsTypes` (`:33-40`); enforcement of that list is inside `jimu-ui`, not read.

Config write: `queryItems[index]` via the plumbing above, `S/setting.tsx:228` then `:103`, with the `useDataSources` and output JSON side effect at `:105-112`.

Runtime read and consumer, per key:

- `queryItems` (container). `RT/widget.tsx:120,443,583` `widgetConfigManager.registerConfig(this.props.id, this.props.config)` (constructor, `componentDidMount`, and on `prevProps.config !== this.props.config`), stored as `configCache.set(widgetId, config)` (`WCM:58-60`), removed at unmount `RT/widget.tsx:493` (`WCM:66-68`). Render gate `if (!config.queryItems?.length)` returns `WidgetPlaceholder` (`RT/widget.tsx:1543-1544`); otherwise `queryItems={config.queryItems}` is a prop into `QueryTaskList` (`:1560,1593,1646`). A deep mutable copy also goes to the module-level `Map` in `RT/result-feature-layer-popup.ts:130-137` via `setQueryConfigs` (`RT/widget.tsx:669-670` when `addResultsAsMapLayer === true`, and `:927-928` on group-layer init).
- `configId`. Singleton path: `widgetConfigManager.getQueryItemByConfigId(widgetId, configId)` at `RT/query-task-form.tsx:117` (`WCM:413-414`, `find(q => q.configId === configId)` over `getQueryItems` `WCM:403-408`, which returns `[]` when unregistered `:406`), merged into defaults at `:125`; the `configId` prop arrives from `RT/tabs/QueryTabContent.tsx:393`. Record stamp: `record.feature.attributes.__queryConfigId = queryItem.configId` at `RT/tabs/QueryTabContent.tsx:300` (when not already set, `:299`), `RT/query-execution-handler.ts:529,779`. Read-back by `find(qi => qi.configId === queryConfigId)` at `RT/query-execution-handler.ts:875`, `RT/query-result.tsx:402`, `RT/results-management-utils.ts:149`, and `RT/result-feature-layer-popup.ts:214-218` (fallback `graphicConfigId || attributes.__queryConfigId || ''`, `graphicConfigId` from `attrs.QUERY_CONFIG_ID` at `:259`). Event payload: `queryItemConfigId` in `CustomEvent(QUERYSIMPLE_SELECTION_EVENT)` at `RT/managers/event-manager.ts:162-175`; the HelperSimple listener at `HSR:505-532` reads `widgetId`, `recordIds`, `dataSourceId` from the detail and does not read `queryItemConfigId`. I did not find a format check on `configId` or `outputDataSourceId` at runtime (pattern `(configId|outputDataSourceId)[^;]*\.(test|match)\(` over `RT/` and `shared-code/mapsimple-common/`, no hits; control: the same pattern over `S/` matches `S/ds-conflict-guard.tsx:54`).
- `useDataSource`. `RT/query-execution-handler.ts:876-878`: `if (!matchingQueryItem?.useDataSource) continue` then `dsManager.getDataSource(matchingQueryItem.useDataSource.dataSourceId)` and `getOriginDataSources?.()?.[0]`. `RT/results-management-utils.ts:150-155` accepts a string or an object and reads `.dataSourceId`. `RT/tabs/QueryTabContent.tsx:409-413` passes `queryItem.useDataSource` to the shared `DataSourceTip`, which mounts a framework `DataSourceComponent` on it (`widgets/shared-code/mapsimple-common/data-source-tip.tsx:105-110`) gated by `useDataSourceExists` (`:37`), a Redux selector over `appConfig.widgets[widgetId].useDataSources` (`widgets/shared-code/mapsimple-common/use-ds-exists.tsx:14-23`). That is the runtime consumer of the widget JSON `useDataSources` array written at `S/setting.tsx:109`. The settings panel reads the same selector at `S/query-item-main-mode.tsx:83` and hides the rest of the item panel when it returns false (`:231`). I did not find a runtime read of `useDataSource.fields` (pattern `useDataSource\??\.fields` over `RT/` and `shared-code/mapsimple-common/`, no hits; control: the same pattern matches `S/results.tsx:165` and `S/rebind-utils.ts:48`). The origin data source id travels in `DataRecordsSelectionChangeMessage` as `originDS.id` (`RT/selection-utils.ts:460-470`, `RT/results-management-utils.ts:523-525`).
- `outputDataSourceId`. `RT/query-task.tsx:540-547` builds `useOutputDs = Immutable({ dataSourceId, mainDataSourceId })` from it and mounts `<DataSourceComponent key={dsRecreationKey} useDataSource={useOutputDs} onDataSourceCreated={handleOutputDataSourceCreated} />` (`:1430-1435`, handler defined at `:650`). `RT/query-result.tsx:863-868` does the same for its own `DataSourceComponent` at `:1154`. The id is also the key into `info.widgetQueries[\`setFilter-${outputId}\`]` at `RT/query-task.tsx:569-574`. It leaves the widget as `outputDS.id` in `DataRecordSetChangeMessage` and `DataRecordsSelectionChangeMessage` (`RT/query-task.tsx:582-584`, `RT/selection-utils.ts:393-395,466-469,473-476`, `RT/query-utils.ts:743-750` where `name: outputDS.id` and `label: outputDS.getLabel()` also ride along). No null guard precedes the `Immutable({ dataSourceId: queryItem.outputDataSourceId })` construction at `RT/query-task.tsx:543` or `RT/query-result.tsx:865`.
- `spatialRelationUseDataSources` (reset to `[]` on this path). `RT/query-task.tsx:1317,1319`: `?.length > 0` is one leg of `showSpatialFilter`. `RT/geometry-from-ds.tsx:55,72-83,226-230`: each entry is keyed by `mainDataSourceId` in a Redux `dataSourcesInfo` selector and mounted as a `DataSourceComponent`. The values written by CFG-05 (B76) take the same read path.
- `name` (from the layer label). UI text at `RT/query-task.tsx:1511` `<QueryTaskLabel name={displayLabel ? name : ''} />` (React child). The title fallback `return queryConfig?.searchAlias || queryConfig?.name || 'Query Result'` at `RT/popup-render-utils.ts:185` (inside `resolvePopupTitle`, `:161-186`) is taken only when `resultTitleExpression` is falsy (`:167-168`) and the source popup template has no string title (`:175-181`). Which callers hand it a `queryConfig` that carries `name` decides where the value lands:
  - `RT/query-result-item.tsx:1031-1036` builds its `queryConfig` with only `resultFieldsType`, `resultDisplayFields`, `resultTitleExpression: popupTemplate?.title || ''`, and `resultFieldAliases`; no `name`, no `searchAlias`. `popupTemplate.title` is `resultTitleExpression` (`RT/query-utils.ts:411,431,478`). So the heading wrap at `:1051` and the `dangerouslySetInnerHTML` sink at `:1015` receive either the substituted title expression or the literal `'Query Result'`, never `name`. Classification for the ten in-repo sinks: `name` does not reach a sink on this path.
  - `RT/query-result.tsx:978-988` passes the full query item (`recordConfig`, found by `configId` at `:978`) to `renderPopupContent` (`:985`), whose `title` comes from `resolvePopupTitle` (`RT/popup-render-utils.ts:114,127`), then `mapView.openPopup({ title: result.title, ... })` (`:987-988`).
  - `RT/result-feature-layer-popup.ts:271-274` passes the full query item from the module `Map` to `resolvePopupTitle`; the result is returned by `titleFn` (`:284`) and set as `PopupTemplate` `title` at `:295-296`.
  Both of those are JSAPI popup title terminals outside the ten in-repo sinks. On the `:185` branch the value does not go through `substituteTokens`, so it does not ride the escapeHtml default (`token-renderer.ts:156`); `popup-render-utils.ts` defines `escapeHtml` at `:391` and applies it at `:301` and `escapeMarkdownCell` at `:358`, neither on the `:185` return. Recorded as: JSAPI popup title, outside-repo terminal, value not entity-encoded in this repo; the walk stops at the framework boundary. The value on this path is the layer label returned by `ds.getLabel()` (`S/query-item-main-mode.tsx:60,154,179`), not typed text; the typed-text write to `name` (B52) is owned by CFG-03, which records the same two terminals.
- Output data source JSON `label`. `outputDS.getLabel()` at `RT/query-utils.ts:748` is placed in the `DataRecordSetChangeMessage` payload; the framework owns any rendering of that label. Does not reach one of the ten sinks in this repo on the lines read.

### B1: fix output data source id conflict

Detection `detectConflict` (`S/ds-conflict-guard.tsx:39-88`) runs in a `useMemo` (`:198-201`). Direction 1: any item whose `outputDataSourceId` is non-empty and does not start with `` `${widgetId}_output_` `` (`:45-51`) and whose id matches `/^(widget_\d+)_output_/` (`:54`) returns `own-conflict` with the foreign widget's `label` read from `getAppConfigAction().appConfig?.widgets?.[foreignWidgetId]` (`:59-60`). Direction 2 scans other widgets with `uri === 'widgets/query-simple/'` for items whose id starts with this widget's prefix (`:67-85`) and returns `poached`, which renders the amber banner with no write control (`:258-273`).

Entry `<button onClick={handleFix}>` (`:246-253`) is rendered for `own-conflict` only (`:233`). `handleFix` (`:203-214`): deep-copies `queryItems`, and for every item sets `outputDataSourceId = \`${myPrefix}${qi.configId}\`` when it differs (`:205-211`), then `updateConfigForOptions(['queryItems', fixedItems, { dsUpdateRequired: true }])` (`:212`) and `setFixed(true)` (`:213`), which suppresses detection until remount (`:199`). `configId` values are preserved (only `outputDataSourceId` is rewritten, `:206-208`).

Validation on write: the only check is the string inequality at `:207`. Config write: `queryItems[*].outputDataSourceId`, `S/setting.tsx:103` via `:212`, with the `useDataSources` and output JSON rebuild at `S/setting.tsx:105-112` (every output JSON `id` is regenerated at `:289` from the rewritten ids). Runtime read and consumer: the `outputDataSourceId` bullet under B51. The success banner text at `:224-227` states the change needs an app save to persist.

### B9, B10, B11: rebind setup (local state only)

B9 `Button` `onClick` (`S/rebind-tool.tsx:351-357`) toggles `rebindState.activeDsId` between `entry.dsId` and the initial state; `handleCancel` (`:274-276`) resets. No config write. The list of rebindable data sources (`dsEntries`, `:141-183`) is derived from `item.useDataSource?.dataSourceId || item.useDataSource?.mainDataSourceId` (`:146`) with `DataSourceManager.getInstance().getDataSource(dsId)` wrapped in `try/catch` (`:152-156`) and a label fallback chain of data source label, first referencing item's `name`, then the raw id (`:159-167`).

B10 `DataSourceSelector` `onChange={handleNewDsSelected}` (`:370-378`, handler `:188-216`). Reads the new schema `Object.keys(schema.fields)` (`:193-195`) and calls `analyzeRebinding(rebindState.activeDsId, newFieldSet, items)` (`S/rebind-utils.ts:137-167`), which collects every field name referenced by items on the old data source through `extractFieldReferences` (`:45-88`: `useDataSource.fields`, `sqlExprObj.parts[].jimuFieldName` recursively `:93-105`, `{{token}}` and `{token}` names from both templates via `RE_NEW_TOKEN` `:19` and `RE_LEGACY_TOKEN` `:21`, `resultDisplayFields`, `sortOptions[].jimuFieldName`, `resultTitleFields`) and splits them into `matchedFields` / `unmatchedFields` against the new schema (`:157-158`); `autoHealEligible` is `unmatchedFields.length === 0` (`:165`). Result and an identity pre-map for matched fields go to local state (`:203-215`). No config write.

B11 `Select` `onChange` (`:466`) calls `handleFieldMapChange(oldField, value)` (`:220-225`), whose options are `rebindState.newFieldNames` (`:470-472`) plus an empty option (`:469`); the checkbox writes `skipUnmapped` (`:490`). No config write. `canApply` (`:281-286`) is true for auto-heal, for `skipUnmapped`, or when every unmatched field has a truthy mapping.

### B11a: apply the rebind

Entry `Button onClick={handleApply}` (`:398` or `:500`). `handleApply` (`:228-271`) returns early unless `activeDsId`, `newUseDataSource`, and `analysis` are all set (`:229`). `fieldMap` is `buildIdentityFieldMap(oldFieldNames)` (`S/rebind-utils.ts:344-350`) when auto-heal, else the user mapping (`:232-234`). `applyRebinding(activeDsId, newUseDataSource, items, fieldMap)` (`S/rebind-utils.ts:267-338`) maps every item; items whose `dataSourceId ?? mainDataSourceId` is not the old id are returned unchanged (`:274-277`). Affected items are deep-cloned with `JSON.parse(JSON.stringify(item))` (`:280`) and rewritten:

1. `useDataSource = { ...newUseDataSource, fields: (item.useDataSource?.fields || []).map(f => fieldMap[f] ?? f).filter(Boolean) }` (`:283-288`). An unmapped field maps to itself; a mapping to `''` (the empty option at `S/rebind-tool.tsx:469`) is removed by `filter(Boolean)`.
2. `sqlExprObj = remapSqlExpression(...)` (`:291`, body `:222-236`): deep clone, `jimuFieldName` rewritten per part recursively (`:241-252`), `sql = ''` and `displaySQL = ''` (`:232-233`, comment `:231` "the framework recalculates them from parts"). The runtime consumer of `sqlExprObj` is owned by CFG-04.
3. `resultTitleExpression` and `resultContentExpression = replaceFieldTokensInTemplate(...)` (`:294-301`, body `:180-213`): only the field-name capture inside `{{ }}` and legacy `{ }` tokens is replaced; filter chains, whitespace, and all other template text are returned as-is (`:189-210`). The runtime consumers of both templates, including the three HTML sinks, are owned by CFG-07.
4. `resultDisplayFields`, `resultFieldAliases` keys, `sortOptions[].jimuFieldName`, `resultTitleFields` (`:304-331`), owned by CFG-06 (and `resultTitleFields` has no runtime read per the plan section 5).
5. `outputDataSourceId` and `configId` are preserved (`:333-334` comment; neither is assigned).

Config write: `updateConfigForOptions(['queryItems', updatedItems, { dsUpdateRequired: true }])` (`S/rebind-tool.tsx:259`), so `getAllDataSources` rebuilds `useDataSources` from the current items (the old id drops out when no item references it) and rebuilds each output JSON's `url`, `type`, `geometryType`, `layerId` from the new origin data source (`S/setting.tsx:283-300`). Logged with `debugLogger.log('REBIND', { action: 'apply', ... })` at `:247-254` and `{ action: 'cleanup-complete' }` at `:261-265`; local state resets with a success message at `:267-270`.

Validation on write: the field-name mapping domain is the new schema key list (`S/rebind-tool.tsx:195,470-472`), and `analyzeRebinding` compares names with `Set.has` (`S/rebind-utils.ts:157-158`). I did not find a check on `newUseDataSource` beyond `if (!newDs) return` (`S/rebind-tool.tsx:190`) and the `:229` presence gate (pattern `\.trim\(|\.test\(|\.match\(|typeof` over `S/rebind-tool.tsx:188-271` returns nothing; control: the same pattern matches `S/rebind-utils.ts:117` `.trim()`).

Runtime read and consumer: the same bullets as B51 for `useDataSource`; the rewritten keys in steps 2 through 4 take the CFG-04, CFG-06, and CFG-07 read paths.

## Trace 1: key to terminal use

| key | written at | validation on write | read via | terminal use and line | escaping on the chain | runtime guard |
|---|---|---|---|---|---|---|
| `queryItems` (container) | `S/setting.tsx:103` via `:228` (update/add), `:180` (remove), `:232` (reorder), `S/ds-conflict-guard.tsx:212`, `S/rebind-tool.tsx:259` | `isSpatialResultDefault` exclusivity `S/setting.tsx:214-226`; none on the array itself | `props.config` (`RT/widget.tsx:1543,1560,1593,1646`); singleton `WCM:403-408`; deep copy `RT/widget.tsx:669-670,927-928` | prop to `QueryTaskList`; `Map` in `RT/result-feature-layer-popup.ts:137` | n/a (container) | `!config.queryItems?.length` placeholder `RT/widget.tsx:1543`; `WCM:406` returns `[]` |
| `configId` | generated `S/query-item-main-mode.tsx:59,62`; preserved `:178`, `S/ds-conflict-guard.tsx:206`, `S/rebind-utils.ts:333-334` | none (generated `Math.random()` string) | singleton `WCM:413-414` from `RT/query-task-form.tsx:117`; queryItem prop elsewhere | record attribute stamp `RT/tabs/QueryTabContent.tsx:300`, `RT/query-execution-handler.ts:529,779`; `===` lookups `:875`, `RT/query-result.tsx:402`, `RT/results-management-utils.ts:149`, `RT/result-feature-layer-popup.ts:218`; event detail `RT/managers/event-manager.ts:168` | does not reach a sink | `getQueryItemByConfigId` returns `undefined` on no match (`WCM:414`), merged into defaults `RT/query-task-form.tsx:125`; `\|\| ''` fallback `RT/result-feature-layer-popup.ts:214` |
| `name` (layer label on this path) | `S/query-item-main-mode.tsx:63` (create), `:156,158` (same-main), `:179` (changed) from `getLabel()` | none found in `:146-188` (pattern and control above) | queryItem prop / `queryConfig` param | UI text `RT/query-task.tsx:1511`; JSAPI popup title via fallback `RT/popup-render-utils.ts:185`: `mapView.openPopup({ title })` `RT/query-result.tsx:985-988` and `PopupTemplate.title` `RT/result-feature-layer-popup.ts:274,295-296` (outside-repo terminals); output JSON `label` `S/setting.tsx:290`. Does not reach an in-repo sink: the `queryConfig` at `RT/query-result-item.tsx:1031-1036` carries no `name` | fallback branch: no `substituteTokens`, so it does not ride the escapeHtml default (`token-renderer.ts:156`); not entity-encoded in this repo before the JSAPI boundary | `searchAlias \|\| name \|\| 'Query Result'` (`:185`); branch taken only when `resultTitleExpression` and the source popup title are falsy (`:167-168,175-177`) |
| `useDataSource` | `S/query-item-main-mode.tsx:64,152,156,158,180`; `S/rebind-utils.ts:283-288` | `areDerivedFromSameMain` branch select `:151`; rebind `fields` mapped and `filter(Boolean)` `S/rebind-utils.ts:285-287` | queryItem prop | `dsManager.getDataSource(useDataSource.dataSourceId)` `RT/query-execution-handler.ts:878`; `DataSourceComponent` via `DataSourceTip` `data-source-tip.tsx:105-110` from `RT/tabs/QueryTabContent.tsx:411`; `originDS.id` in messages `RT/selection-utils.ts:464` | does not reach a sink | `if (!matchingQueryItem?.useDataSource) continue` `:876`; `useDataSourceExists` gate `data-source-tip.tsx:37,105`; `.fields` has no runtime reader (pattern and control above) |
| `outputDataSourceId` | `S/query-item-main-mode.tsx:65` (generated), `:181` (preserved); `S/ds-conflict-guard.tsx:208`; preserved on rebind | `!==` compare only (`S/ds-conflict-guard.tsx:207`); detection regex `:54` is read-side | queryItem prop | `DataSourceComponent useDataSource={useOutputDs}` `RT/query-task.tsx:540-547,1430-1435`; `RT/query-result.tsx:863-868,1154`; `widgetQueries[\`setFilter-${outputId}\`]` `RT/query-task.tsx:569-574`; `outputDS.id` in messages `RT/query-task.tsx:582-584`, `RT/selection-utils.ts:393-395,468,475`, `RT/query-utils.ts:743-750` | does not reach a sink | no null guard before `Immutable({ dataSourceId })` at `RT/query-task.tsx:543` and `RT/query-result.tsx:865`; `if (!outputDS) return` `RT/query-task.tsx:581` |
| `spatialRelationUseDataSources` (reset `[]` here) | `S/query-item-main-mode.tsx:67,182` | literal `[]` | queryItem prop | `showSpatialFilter` leg `RT/query-task.tsx:1319`; `DataSourceComponent` per entry `RT/geometry-from-ds.tsx:226-230`; Redux `dataSourcesInfo[item.mainDataSourceId]` `:72-83` | does not reach a sink | `?.length > 0` `RT/query-task.tsx:1319` |
| widget JSON `useDataSources` | `S/setting.tsx:109` from `getAllDataSources` `:243-280` | `fields` union de-duplicated `:267-275`; title tokens schema-gated `:261` | Redux `appConfig.widgets[widgetId].useDataSources` `use-ds-exists.tsx:21` | `some(useDs => useDs.dataSourceId === useDataSourceId)` gates `DataSourceTip` (`data-source-tip.tsx:37,105`) and the settings item panel (`S/query-item-main-mode.tsx:83,231`) | does not reach a sink | `?? []` `use-ds-exists.tsx:21` |
| app-level output data source JSONs | `S/setting.tsx:111` from `:288-301` | `if (originDs)` `:286`; subtype remap `:291`; scene layer swapped to associated FL `S/setting-utils.ts:8-12` | framework (`DataSourceManager`), not in the repo | `outputDS.getLabel()` in message payload `RT/query-utils.ts:748` | does not reach a sink in this repo on the lines read | none in this repo |

## Trace 2: validation in versus out

| key | validation in | validation out | gap | trust statement in the panel code |
|---|---|---|---|---|
| `configId` | none; generated `\`${Math.random()}\`.slice(2)` (`S/query-item-main-mode.tsx:59`) | `===` compare only; no format check (pattern and control in the B51 walk) | a hand-edited or pasted config carries any string through both ends unchanged | none found (config-writes P_TRUST hit list carries no line in these files) |
| `name` (layer label) | none in `handleUseDsChanged` (`:146-188`) | none on the `:185` fallback branch; `escapeHtml` exists in the same file (`RT/popup-render-utils.ts:391`) and is applied at `:301` only | copied raw from `getLabel()`, read raw into the JSAPI popup title (`RT/query-result.tsx:987-988`, `RT/result-feature-layer-popup.ts:295-296`) when both title sources are empty; the in-repo card sink at `RT/query-result-item.tsx:1015` never sees it | none |
| `useDataSource` | branch select by `areDerivedFromSameMain` (`:151`); rebind `filter(Boolean)` on `fields` (`S/rebind-utils.ts:287`) | `?.` and `continue` guards; the id is handed to the framework `DataSourceManager` | no in-repo check that `dataSourceId` names a data source in `appConfig.dataSources` at either end; `useDataSourceExists` checks the widget's own `useDataSources` list, not the app registry | comment at `S/rebind-tool.tsx:19-21` and `:130-131`: cleanup of the old reference "is automatic" through `getAllDataSources()` |
| `outputDataSourceId` | generated from `widgetId` and `configId` (`:65`); conflict fix regenerates (`S/ds-conflict-guard.tsx:206`) | none; passed as a data source id | prefix convention `${widgetId}_output_` is enforced only by the settings-side banner and only when the builder clicks Fix | banner copy `S/ds-conflict-guard.tsx:243-244`: "This causes crashes when both widgets are active. This typically happens when a widget config is copy-pasted without regenerating IDs." |
| `spatialRelationUseDataSources` | reset to `[]` on this path | `?.length > 0` | none on this path (values written by B76 belong to CFG-05) | none |
| `useDataSources` (widget JSON) | derived; `fields` union (`S/setting.tsx:267-275`) | `?? []` then `some(...)` | `useDataSource` and each `spatialRelationUseDataSources` entry are spread without a null check at `:243-245`; the runtime does not read `fields` | none |
| output data source JSON | `if (originDs)` (`:286`) | framework | an item whose origin data source does not resolve at settings time gets no output JSON, while its `outputDataSourceId` stays in config and is still mounted at `RT/query-task.tsx:1430-1435` | none |

## Config that travels

| # | what | from | to |
|---|---|---|---|
| X4 | widget JSON `useDataSources` and one output data source JSON per item (`url`, `itemId`, `portalUrl`, `layerId`, `label` from `name`) | `S/setting.tsx:243-246,267-280,288-301` | `this.props.onSettingChange({ config, useDataSources }, outputDataSources)` `S/setting.tsx:105-112,94` |
| R3 | `configId` as `queryItemConfigId` | `RT/managers/event-manager.ts:162-175` | `window.dispatchEvent` `:175`; HelperSimple listener `HSR:505-532` (detail field not read there) |
| R4 | `configId` as record attribute `__queryConfigId` / `QUERY_CONFIG_ID` | `RT/tabs/QueryTabContent.tsx:300`, `RT/query-execution-handler.ts:529,779` | `DataRecordSetChangeMessage` records `RT/query-utils.ts:743-750`; Path 3 read-back `RT/result-feature-layer-popup.ts:214,259` |
| R5 | `outputDataSourceId` as `outputDS.id`; `useDataSource.dataSourceId` as `originDS.id` | `RT/query-task.tsx:582-584`; `RT/selection-utils.ts:393-395,463-476`; `RT/results-management-utils.ts:523-525`; `RT/query-utils.ts:743-750` | `MessageManager.getInstance().publishMessage(...)` |
| R10 | `queryItems` deep copy | `RT/widget.tsx:669-670,927-928` | module `Map` `RT/result-feature-layer-popup.ts:130-137` |

Settings-time cross-widget reads on this path (reads, not writes): `S/ds-conflict-guard.tsx:59` (foreign widget `label`) and `:68-83` (other QuerySimple widgets' `uri`, `label`, `config.queryItems[].outputDataSourceId`); `S/query-item-main-mode.tsx:86-94` (HelperSimple `managedWidgetId`, display only).

## Disagreements with the inventories

- Plan section 7 lists `S/setting-utils.ts` as unmapped. It is on this path: imported at `S/setting.tsx:40` and `S/query-item-main-mode.tsx:26`, called at `S/setting.tsx:287` and `S/query-item-main-mode.tsx:167`.
- Config-reads section 5 entry 3 says the HelperSimple consumer at `HSR:505-532` reads `widgetId`, `recordIds`, `dataSourceId`. Confirmed; the `queryItemConfigId` field placed in the detail at `RT/managers/event-manager.ts:168` is not read by that handler.
- Plan section 2a (`name` row) places the title fallback on the chain to `RT/query-result-item.tsx:1051,1015`. The `queryConfig` built at `RT/query-result-item.tsx:1031-1036` has no `name` or `searchAlias` key, so that chain ends at the JSAPI popup title terminals instead (`RT/query-result.tsx:985-988`, `RT/result-feature-layer-popup.ts:274,295-296`). A review note cited the fallback as `popup-render-utils.ts:179`; in the file as read, `resolvePopupTitle` begins at `:161` and the fallback `return` is at `:185`.
- No other disagreement found between the lines cited by the plan, config-writes, or config-reads and the source read here.

## Files on this path

- `widgets/query-simple/src/setting/setting.tsx`
- `widgets/query-simple/src/setting/setting-utils.ts`
- `widgets/query-simple/src/setting/setting-config.ts`
- `widgets/query-simple/src/setting/query-item-main-mode.tsx`
- `widgets/query-simple/src/setting/query-item-setting.tsx`
- `widgets/query-simple/src/setting/ds-conflict-guard.tsx`
- `widgets/query-simple/src/setting/rebind-tool.tsx`
- `widgets/query-simple/src/setting/rebind-utils.ts`
- `widgets/query-simple/src/setting/translations/default.ts`
- `widgets/query-simple/src/config.ts`
- `widgets/query-simple/src/runtime/widget.tsx`
- `widgets/query-simple/src/runtime/query-task-list.tsx`
- `widgets/query-simple/src/runtime/query-task.tsx`
- `widgets/query-simple/src/runtime/query-task-form.tsx`
- `widgets/query-simple/src/runtime/query-result.tsx`
- `widgets/query-simple/src/runtime/query-result-item.tsx`
- `widgets/query-simple/src/runtime/query-execution-handler.ts`
- `widgets/query-simple/src/runtime/query-utils.ts`
- `widgets/query-simple/src/runtime/popup-render-utils.ts`
- `widgets/query-simple/src/runtime/result-feature-layer-popup.ts`
- `widgets/query-simple/src/runtime/results-management-utils.ts`
- `widgets/query-simple/src/runtime/selection-utils.ts`
- `widgets/query-simple/src/runtime/geometry-from-ds.tsx`
- `widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx`
- `widgets/query-simple/src/runtime/managers/event-manager.ts`
- `widgets/shared-code/mapsimple-common/widget-config-manager.ts`
- `widgets/shared-code/mapsimple-common/use-ds-exists.tsx`
- `widgets/shared-code/mapsimple-common/data-source-tip.tsx`
- `widgets/shared-code/mapsimple-common/token-renderer.ts`
- `widgets/shared-code/mapsimple-common/debug-logger.ts`
- `widgets/helper-simple/src/runtime/widget.tsx`

## Debug tags on this path

- `REBIND` (`S/rebind-tool.tsx:155` `ds-resolve-error`, `:247` `apply`, `:261` `cleanup-complete`), registered at `widgets/shared-code/mapsimple-common/debug-logger.ts:190`.
- `SETTINGS` (`RT/query-task-form.tsx:118` `singletonConfigRead`), registered at `debug-logger.ts:196`.
- `FEATURE-LAYER` (`RT/widget.tsx:930` `initResultFeatureLayers` with `queryConfigCount`), `WIDGET-STATE` (`RT/widget.tsx:495`), `EVENTS` (`RT/managers/event-manager.ts:177`), `POPUP` (`RT/result-feature-layer-popup.ts:224`), `HASH-FIRST-LOAD` (`RT/query-task-list.tsx:188`), `RESULTS-MODE` (`RT/results-management-utils.ts:527`), all registered at `debug-logger.ts:188-190`.
- HelperSimple `SELECTION` (`HSR:521` `selection-tracked-from-querysimple`).
- Events and messages: `QUERYSIMPLE_SELECTION_EVENT` (`RT/managers/event-manager.ts:162`), `DataRecordSetChangeMessage` and `DataRecordsSelectionChangeMessage` (`RT/query-task.tsx:582-584`, `RT/selection-utils.ts:393-395,463-476`, `RT/query-utils.ts:743-750`).

## Related flows

- CFG-02 (item lifecycle): duplicate regenerates `configId` and `outputDataSourceId` (`S/query-item-list.tsx:90-95`, not read here); remove routes through `tryRemoveQueryItem` and the framework removal popup (`S/setting.tsx:141-189`).
- CFG-03: the typed-text write to `name` (B52) and its runtime fallbacks; this doc covers only the layer-label copy.
- CFG-04: rebind rewrites `sqlExprObj` at `S/rebind-utils.ts:291`; the SQL consumer chain lives there.
- CFG-05: `spatialRelationUseDataSources` values (B76) and the `geometry-from-ds.tsx` read path.
- CFG-06: rebind rewrites `resultDisplayFields`, `resultFieldAliases`, `sortOptions`, `resultTitleFields` at `S/rebind-utils.ts:304-331`; `getAllDataSources` field folding at `S/setting.tsx:248-280`.
- CFG-07: rebind rewrites both templates at `S/rebind-utils.ts:294-301`; the three template HTML sinks live there.
- CFG-11: copy-to-widget and page-copy remap of `outputDataSourceId` and `useDataSource` (`S/query-copy-utils.ts`, `T/app-config-operations.ts`).
- CFG-12: HelperSimple's cross-widget `queryItems` read (`HSR:173-196`) and the selection event consumer (`HSR:505-532`).
- FLOW-07 (settings flow drift) for the settings panel as a whole; FLOW-08 (data sources) and FLOW-12 (data source rebinding) for the runtime side of the same bindings; FLOW-17 for the `searchAlias`/`name` export filename path.
