# CFG-11: Copy to widget and framework extension points under tools/

Configuration flow document for the 2026-09 AI code review (assessment mode). Repo pinned at c9ab15d; `widgets/` in the working tree equals that commit. Facts with anchors only; no verdicts.

## Purpose

This document walks the four builder operations where QuerySimple config leaves the widget whose settings panel is open, or arrives in a widget from somewhere other than its own settings panel:

- B4 and B5: the "Copy to widget" list command and its target picker, which write a query item, a `useDataSources` entry, and an app-level output data source JSON into ANOTHER QuerySimple widget through the builder's `editWidget` action.
- B99: the `APP_CONFIG_OPERATIONS` extension, invoked by the builder during a page or batch copy, which remaps ids inside the COPIED widget's `queryItems`.
- B100: the `BUILDER_OPERATIONS` extension, invoked by the builder's multiple-language panel, which exposes seven per-query text keys for translation and writes nothing.

Every walk ends at the runtime consumer on the receiving widget. Because the receiving widget is another instance of QuerySimple, the arrived `queryItems` are read by the same runtime paths as locally authored ones; the per-key ends are pointed to CFG-01, CFG-03, CFG-04, and CFG-07 rather than repeated here.

## Path prefixes

| Prefix | Expands to |
|---|---|
| `S/` | `widgets/query-simple/src/setting/` |
| `RT/` | `widgets/query-simple/src/runtime/` |
| `T/` | `widgets/query-simple/src/tools/` |
| `C` | `widgets/query-simple/src/config.ts` |
| `M` | `widgets/query-simple/manifest.json` |
| `X/` | `/Users/adamcabrera/Dev/arcgis-experience-builder-1.20/client/` (type declarations only, not audited) |

## Entry points

| Id | Control or framework hook | Entry (file:line) |
|---|---|---|
| B4 | List command labelled `copyToWidget` on each query item row | `S/query-item-list.tsx:244-251` (`setCopyMenuIndex(+currentItemJson.itemKey)` at `:249`); label string `S/translations/default.ts:7` |
| B5 | One `Button` per target widget inside the picker `SidePopper` | `S/query-item-list.tsx:341-370`, button `:362` calls `handleCopyToWidget(copyMenuIndex, t.id)` |
| B99 | Manifest registration of `tools/app-config-operations` at extension point `APP_CONFIG_OPERATIONS`; the framework calls `afterWidgetCopied` | `M:49-54` (point `:52`, uri `:53`); class `T/app-config-operations.ts:4-59`; framework contract `X/jimu-core/lib/extension-spec/extension-spec.d.ts:209-227` |
| B100 | Manifest registration of `tools/builder-operations` at extension point `BUILDER_OPERATIONS`; the framework calls `getTranslationKey` | `M:55-59` (point `:57`, uri `:58`); class `T/builder-operations.ts:6-96`; framework contract `X/jimu-core/lib/extension-spec/extension-spec.d.ts:332-352` |

Both pickers (query item side panel and copy picker) are gated on `!urlUtils.getAppIdPageIdFromUrl().pageId` (`S/query-item-list.tsx:321,342`).

## Walk

### B4: open the copy-to-widget picker

1. Entry: the `copyToWidget` command on a list row sets `copyMenuIndex` to the row's `itemKey` (`S/query-item-list.tsx:245-250`).
2. The picker `SidePopper` opens when `copyMenuIndex >= 0` (`:342`). Its body calls `getCopyTargets()` (`:351`).
3. `getCopyTargets` (`:105-118`) reads `getAppConfigAction().appConfig?.widgets` (`:108`), skips the current widget id (`:111`), keeps entries whose `uri === 'widgets/query-simple/'` (`:112`), and collects `{ id: wid, label: wdata.label || wid }` (`:113`). A thrown error is swallowed and an empty list returned (`:116-117`).
4. Rendering: with no targets, the `copyNoTargets` string (`:352-353`, text at `S/translations/default.ts:9`). Otherwise the `copyPickTarget` string with the source query `name` interpolated as `{query}` (`:355,358-360`, template at `S/translations/default.ts:8`) and one `Button` per target whose child text is the other widget's `label` (`:361-365`). Both values render as React text children through `getI18nMessage` and JSX, not through `dangerouslySetInnerHTML` (pattern `dangerouslySetInnerHTML` over `S/query-item-list.tsx` returned no lines; positive control: the same pattern matches `S/results.tsx:668` per config-writes T18).
5. Config written: none. Cross-widget READS on this step: other widgets' `uri` and `label` (`:112-113`).

### B5: copy a query item to another widget

1. Entry: target `Button` click (`S/query-item-list.tsx:362`) calls `handleCopyToWidget(sourceIndex, targetWidgetId)` (`:126-152`).
2. Reads from the SOURCE widget (the one whose panel is open): `queryItems[sourceIndex]` via props (`:127`); returns early when absent (`:128`).
3. Reads from the app config through `getAppConfigAction().appConfig` (`:129-130`): `widgets[targetWidgetId]` (`:131`, early return if missing `:132`), `dataSources[sourceQuery.outputDataSourceId]` (`:136`), `targetWidget.config?.queryItems` (`:141`), `targetWidget.useDataSources` (`:142`).
4. Transformation, `buildQueryCopyPayload` (`S/query-copy-utils.ts:32-65`), called with a deep `asMutable` copy of the source item, a shallow `asMutable` of the target's `queryItems` and `useDataSources`, a deep `asMutable` of the source output DS JSON or `null`, and `newConfigId = \`${Math.random()}\`.slice(2)` (`S/query-item-list.tsx:137-145`):
   - `newOutputDsId = \`${targetWidgetId}_output_${newConfigId}\`` (`S/query-copy-utils.ts:38`).
   - `copiedQuery = { ...sourceQuery, configId: newConfigId, outputDataSourceId: newOutputDsId, searchAlias: <src>_copy | undefined, shortId: <src>_copy | undefined }` (`:41-47`). Every other key of the source item is spread through unchanged, including `useDataSource`, `sqlExprObj`, `spatialMapWidgetIds`, `spatialRelationUseDataSources`, `resultTitleExpression`, `resultContentExpression`, `resultFieldAliases`, `tabHelp*` and the rest of `QueryItemType` (`C:125-197`). That includes `textCaseMode` (r028.170): the copy carries the source's value, including none, so a source with no saved mode produces a copy that runs as `upper`. No mode is written and nothing is logged on this path. `buildQueryCopyPayload` is unchanged for this.
   - `newQueryItems`: the target's array with `copiedQuery` spliced in at `Math.min(sourceIndex, targetLength)` (`:50-52`).
   - `newUseDataSources`: the target's array plus `sourceQuery.useDataSource` when no existing entry has the same `dataSourceId` (`:55-59`). The pushed object is the source item's `useDataSource` as-is, including its `fields` array if present.
   - `clonedOutputDs`: `{ ...sourceOutputDs, id: newOutputDsId }` or `null` when the source output DS JSON was not found in `appConfig.dataSources` (`:62`).
5. Writes, all in one builder action (`S/query-item-list.tsx:147-150`):
   - X1: `newConfig = (targetWidget.config ?? Immutable({})).set('queryItems', Immutable(payload.newQueryItems))` (`:147`).
   - X2: `partialWidget = { id: targetWidgetId, config: newConfig, useDataSources: Immutable(payload.newUseDataSources) }` (`:148`).
   - X3: `outputDataSourceJsons = payload.clonedOutputDs ? [Immutable(payload.clonedOutputDs)] : []` (`:149`).
   - `action.editWidget(partialWidget, outputDataSourceJsons).exec()` (`:150`); declaration `editWidget(partialWidgetJson: Partial<WidgetJson>, outputDataSourcesJsons?: DataSourceJson[]): this` at `X/jimu-for-builder/lib/app-config-actions.d.ts:48`. What `editWidget` does with the second argument is inside `jimu-for-builder` and was not read.
   - Picker closes: `setCopyMenuIndex(-1)` (`:151`).
6. Not written on this path: the SOURCE widget's config is untouched (the only `.set` and the only `editWidget` in the handler target `targetWidgetId`, `:147-150`). The target's `outputDataSources` derivation that `S/setting.tsx:235-308` performs for locally authored items (X4, CFG-01) is not run here; the output DS JSON arrives as a clone of the source's registered JSON (`S/query-copy-utils.ts:62`) rather than being rebuilt from the target's `useDataSource`.
7. Runtime on the TARGET widget: the arrived item sits in `props.config.queryItems` and is read by the same paths as a locally authored item: length gate and prop threading at `RT/widget.tsx:1543,1560,1593,1646`; `asMutable` copy into the popup module map at `RT/widget.tsx:669-670,927-928`; sort and grouping at `RT/query-task-list.tsx:55-78,81-113`; singleton registration `widgetConfigManager.registerConfig(props.id, props.config)` at `RT/widget.tsx:120,443,583`. Per-key ends:
   - `configId`: React keys, record attribute stamp, event payload (CFG-01; `RT/tabs/QueryTabContent.tsx:300`, `RT/query-execution-handler.ts:529,779`).
   - `outputDataSourceId`: `Immutable({ dataSourceId, mainDataSourceId })` fed to `DataSourceComponent` at `RT/query-result.tsx:864-868,1154` and `RT/query-task.tsx:540-546`; `setFilter-${outputId}` key at `RT/query-task.tsx:569-577` (CFG-01).
   - `useDataSource.dataSourceId`: `dsManager.getDataSource(...)` at `RT/query-execution-handler.ts:876-878` (CFG-01).
   - `searchAlias`, `shortId` with the `_copy` suffix: title fallback chain and URL hash key (CFG-03; `RT/query-task-list.tsx:120-132`, `RT/managers/url-consumption-manager.ts:58-98`, `RT/hash-utils.ts:43-51`).
   - `sqlExprObj` and attribute filter keys: CFG-04. `resultTitleExpression`, `resultContentExpression`, `resultFieldAliases`: CFG-07.
   - `spatialMapWidgetIds`: carried verbatim by B5 (no remap in `S/query-copy-utils.ts:41-47`); consumed at `RT/query-task-form.tsx:144,1439` and `RT/query-task-spatial-form.tsx:43-46` (`state.appConfig.widgets[mapWidgetIds[0]] != null`). Contrast with B99 below, which does remap this key.
   - Widget-level `useDataSources` (X2): I did not find a read of `props.useDataSources` or `this.props.useDataSources` under `RT/` (pattern `props.useDataSources|this.props.useDataSources` with `--include='*.ts' --include='*.tsx'` over `widgets/query-simple/src/runtime` printed no lines; positive control: `props.config` matches `RT/widget.tsx:120`). The `useDataSources` props seen at `RT/geometry-from-ds.tsx:28` and `RT/query-task-spatial-form.tsx:25` are fed from the item's `spatialRelationUseDataSources` (`RT/query-task-form.tsx:1451`), not from the widget JSON. The widget-level array's consumer is therefore the framework's widget loader, outside this repo.

### B99: page copy remaps ids on the copied widget (`afterWidgetCopied`)

1. Entry: the builder locates the extension by widget id (`findWidgetAppConfigOperationExtension(widgetId)` at `X/jimu-for-builder/lib/app-config-service/util.d.ts:10`; `afterBatchCopied` comment "Invoke the afterWidgetCopied when a size mode layouts is duplicate" at `X/jimu-for-builder/lib/app-config-service/widget-service.d.ts:64-68`) and calls `afterWidgetCopied(sourceWidgetId, sourceAppConfig, destWidgetId, destAppConfig, contentMap?)` per `extension-spec.d.ts:221`. The declaration comment states `contentMap` is "Provided when something (page, widget, section, etc.) is duplicated" and maps original content ids to new ones (`extension-spec.d.ts:217-218`); `DuplicateContext` is `{ [key: string]: string }` (`X/jimu-core/lib/types/common.d.ts:227-229`).
2. Guard: without `contentMap` the function returns `destAppConfig` unchanged (`T/app-config-operations.ts:14-16`).
3. Read from the SOURCE widget: `sourceAppConfig.widgets[sourceWidgetId].config` typed as `IMConfig` (`:18-19`), then `config.queryItems?.forEach` (`:22`). Note `config` is dereferenced at `:22` with optional chaining on `queryItems` only; `widgetJson?.config` at `:19` may be `undefined` when the source widget json is absent.
4. Transformation and writes, per item index on the DEST widget (X5), each through `newAppConfig.setIn(['widgets', destWidgetId, 'config', 'queryItems', \`${index}\`, <key>], value)`:
   - `spatialMapWidgetIds` (first write): `spatialMapWidgetIds.map(wId => contentMap[wId])` (`:23-26`). An id with no `contentMap` entry maps to `undefined` in this write.
   - `outputDataSourceId`: replaced with `contentMap[queryItem.outputDataSourceId]` only when that entry exists (`:27-29`).
   - `useDataSource`: `dataSourceUtils.mapUseDataSource(contentMap, queryItem.useDataSource)` (`:30-34`; declaration returns `{ isChanged, useDataSource }` at `X/jimu-core/lib/utils/data-source-utils/index.d.ts:134-137`); written only when `isChanged`.
   - `spatialMapWidgetIds` (second write): rebuilt keeping `contentMap[mapId]` when present, else the original `mapId` (`:36-46`). This second `setIn` at `:45` overwrites the first at `:25` for the same index, so the value that persists is the second list.
5. `widgetWillRemove(appConfig)` returns `appConfig` unchanged (`:56-58`); no config is written on removal by this widget.
6. `textCaseMode` is not touched by B99 either; the page copy arrives with whatever the framework copied from the source item. Runtime on the DEST widget: the remapped `outputDataSourceId`, `useDataSource`, and `spatialMapWidgetIds` are read at the same runtime anchors listed under B5 step 7. Keys not touched by B99 (`configId`, `shortId`, `searchAlias`, everything else) arrive on the dest widget as whatever the framework's own copy produced; this file does not write them (the only `setIn` targets are the three keys at `:25,28,33,45`).

### B100: translation key export (`getTranslationKey`)

1. Entry: the framework calls `getTranslationKey(appConfig)` "when opening the multiple language setting panel" (`extension-spec.d.ts:348-352`). `this.widgetId` is set by the framework (`BaseExtension.widgetId?` at `extension-spec.d.ts:115,126`; assigned outside this repo).
2. Read: `appConfig.widgets[this.widgetId].config` (`T/builder-operations.ts:11`), `config?.queryItems || []` (`:13`).
3. For each item, a `TranslationKey` object with `key = \`widgets.${widgetId}.${configId}.<field>\`` is pushed when the field is truthy: `name` (`:16-26`, `valueType: "text"`), `attributeFilterLabel` (`:27-37`, text), `attributeFilterDesc` (`:38-48`, textarea), `spatialFilterLabel` (`:49-59`, text), `spatialFilterDesc` (`:60-70`, textarea), `resultsLabel` (`:71-81`, text), `resultTitleExpression` (`:82-92`, textarea). The `label` for each key comes from `jimu-ui` `defaultMessages` or this widget's settings translations (`:2,4,22,33,44,55,66,77,88`).
4. Writes: none in this file (no `setIn`, `set`, or `editWidget` call; pattern `setIn|\.set\(|editWidget` over `T/builder-operations.ts` printed no lines, positive control `setIn` matches `T/app-config-operations.ts:25`). Where the framework stores the translated values and how the runtime reads them back is inside `jimu-core` and was not read. I did not find a `.d.ts` outside `extension-spec.d.ts` that names `getTranslationKey`, `TranslationKey`, or `BuilderOperationsExtension` (pattern `TranslationKey|BuilderOperationsExtension|BUILDER_OPERATIONS` with `--include='*.d.ts'` over `X/jimu-for-builder/lib`, `X/jimu-ui/lib`, `X/jimu-core/lib`, excluding the `extension-spec.d.ts` path; positive control: the same pattern matches `extension-spec.d.ts:298,332,352`).
5. Runtime relevance: the seven exposed fields are the ones whose runtime ends are documented in CFG-03 (`name`, labels, `resultsLabel`), CFG-04 (`attributeFilterDesc`), CFG-05 (`spatialFilterDesc`), and CFG-07 (`resultTitleExpression`).

## Trace 1: key by key, source read to terminal use

| Key | Source widget read at | Transformation | Written at (target) | Runtime read on target | Terminal use |
|---|---|---|---|---|---|
| `queryItems[i]` (whole item) | `S/query-item-list.tsx:127,138` | spread with four overrides `S/query-copy-utils.ts:41-47` (`textCaseMode` rides along in the spread, r028.170); splice `:50-52` | `S/query-item-list.tsx:147,150` | `RT/widget.tsx:1543,1560,1593,1646,669,927` | same as locally authored (CFG-01 through CFG-09) |
| `configId` | `S/query-copy-utils.ts:42` (spread) | replaced by `newConfigId` `S/query-item-list.tsx:144`, `S/query-copy-utils.ts:43` | `:147,150` | `RT/tabs/QueryTabContent.tsx:300`; `RT/query-task-form.tsx:117` | record stamp, React key, event detail (CFG-01) |
| `outputDataSourceId` | `S/query-item-list.tsx:136` (DS JSON lookup) | `${targetWidgetId}_output_${newConfigId}` `S/query-copy-utils.ts:38,44`; B99 `contentMap[...]` `T/app-config-operations.ts:28` | `:147,150`; B99 `:28` | `RT/query-result.tsx:864-868`; `RT/query-task.tsx:540-546,569` | output data source binding, filter key (CFG-01) |
| `useDataSource` | `S/query-copy-utils.ts:56` | unchanged in B5; B99 `mapUseDataSource` `T/app-config-operations.ts:31-33` | item `:147,150`; widget-level `useDataSources` `:148`; B99 `:33` | `RT/query-execution-handler.ts:876-878`; `RT/tabs/QueryTabContent.tsx:411` | `dsManager.getDataSource(dataSourceId)` (CFG-01) |
| output DS JSON (`url`, `itemId`, `portalUrl`, `layerId`, others) | `S/query-item-list.tsx:136,143` | `{ ...sourceOutputDs, id: newOutputDsId }` `S/query-copy-utils.ts:62` | second argument of `editWidget` `S/query-item-list.tsx:149-150` | framework data source manager (outside repo) | the output DS the target's `DataSourceComponent` resolves by id |
| `searchAlias` | `S/query-copy-utils.ts:45` | `_copy` suffix when truthy | `:147,150` | `RT/query-task-list.tsx:120-121`; `export-utils.ts:59-63` | title fallback, CSV filename (CFG-03) |
| `shortId` | `S/query-copy-utils.ts:46` | `_copy` suffix when truthy | `:147,150` | `RT/managers/url-consumption-manager.ts:58-98`; `RT/hash-utils.ts:43-51` | `URLSearchParams` key, hash rewrite (CFG-03) |
| `spatialMapWidgetIds` | `S/query-copy-utils.ts:42` (spread); B99 `T/app-config-operations.ts:23,36` | B5 none; B99 `contentMap[mapId]` else original `:38-44` | B5 `:147,150`; B99 `:25,45` | `RT/query-task-form.tsx:144,1439`; `RT/query-task-spatial-form.tsx:43-46` | `state.appConfig.widgets[mapWidgetId]` lookup (CFG-05) |
| `name`, `attributeFilterLabel`, `attributeFilterDesc`, `spatialFilterLabel`, `spatialFilterDesc`, `resultsLabel`, `resultTitleExpression` | `T/builder-operations.ts:16,27,38,49,60,71,82` | key string `widgets.<widgetId>.<configId>.<field>` `:15,19,...` | none (returned to the framework `:94`) | framework translation store (outside repo) | translation panel labels (B100) |

## Trace 2: validation on each side

| Key | Validation on the source side | Validation on arrival | Gap in one factual clause | Trust statement quoted if any |
|---|---|---|---|---|
| `queryItems[i]` (B5) | `sourceQuery` truthiness `S/query-item-list.tsx:128`; target widget existence `:132`; no check that the target's `uri` is `widgets/query-simple/` inside the handler (the filter is in `getCopyTargets` `:112`, applied to the button list only) | target runtime: length gate `RT/widget.tsx:1543`; array coercion `RT/query-task-list.tsx:63-65` | the handler accepts any `targetWidgetId` string; the `uri` filter lives in the picker, not in the write path | `S/query-item-list.tsx:125` "One builder editWidget() apply covers the config, the useDataSources, and the output DS." (config-writes T4) |
| `configId` | generated `Math.random()` slice `S/query-item-list.tsx:144`; no uniqueness check against `targetQueryItems` (pattern `configId ===` over `S/query-copy-utils.ts` printed no lines; positive control `WCM:414` per config-reads) | compared with `===` at runtime (config-reads 3b row `configId`) | no collision check on either side | none |
| `outputDataSourceId` | derived string `S/query-copy-utils.ts:38`; `clonedOutputDs` is `null` when the source DS JSON is absent `:62`, and then no DS JSON is registered (`S/query-item-list.tsx:149`) while the item still carries the new id (`:44`) | no null guard before `Immutable({ dataSourceId: queryItem.outputDataSourceId })` at `RT/query-result.tsx:864-866` (config-reads 3b) | an item can arrive with an `outputDataSourceId` for which no app-level DS JSON was written | none |
| `useDataSource` / target `useDataSources` | presence check `srcUseDs &&` and duplicate check by `dataSourceId` `S/query-copy-utils.ts:57`; no check that `dataSourceId` exists in `appConfig.dataSources` | `if (!matchingQueryItem?.useDataSource) continue` `RT/query-execution-handler.ts:876`; `DataSourceTip` status callback `RT/tabs/QueryTabContent.tsx:411` | existence of the referenced data source id is not checked on the copy path | none |
| output DS JSON (X3) | `sourceOutputDs ? {...} : null` `S/query-copy-utils.ts:62`; every other field copied verbatim | inside `editWidget` and the framework DS manager, not read | the clone carries whatever the source JSON held, including `url`, `itemId`, `portalUrl` per config-writes X4 (`S/setting.tsx:293-297`) | `S/query-item-list.tsx:123-124` "the DS JSON has no widget back-reference" |
| `searchAlias`, `shortId` | truthiness then `_copy` suffix `S/query-copy-utils.ts:45-46`; no trim, no character check, no uniqueness check across the target's other items or across widgets | `sid != null && sid.trim() !== ''` filter `RT/managers/url-consumption-manager.ts:60`; used as a `URLSearchParams` key with no character check (config-reads 3b) | a second copy of the same source item into the same target yields two items with identical `<shortId>_copy` values | none |
| `spatialMapWidgetIds` (B5) | carried verbatim `S/query-copy-utils.ts:42` | `mapWidgetIds?.length > 0` then `state.appConfig.widgets[mapWidgetIds[0]] != null` `RT/query-task-spatial-form.tsx:44-46` | the ids still point at the source's map widget; the target widget's own map binding is not consulted on this path | none |
| `spatialMapWidgetIds`, `outputDataSourceId`, `useDataSource` (B99) | `contentMap` presence `T/app-config-operations.ts:14`; `contentMap[key]` presence `:27,39`; the first write at `:24-25` maps missing ids to `undefined` before the second write at `:45` overwrites | same runtime guards as above | source `config` at `:19` is `widgetJson?.config`; `:22` reads `config.queryItems?.` so an absent source widget json throws at `:22` | none |
| seven translation keys (B100) | truthiness gates `T/builder-operations.ts:16,27,38,49,60,71,82` | none in this repo (framework panel) | `config` at `:11` is `appConfig.widgets[this.widgetId].config` with no optional chaining on `widgets[this.widgetId]` | none |

Trust vocabulary check: pattern `builder|admin|trusted|config-time|author` (case-insensitive, `grep -niE`) over the four source files on this path returned six lines: `S/query-item-list.tsx:3` (import from `jimu-for-builder`), `:125` and `:135` (comments on the builder `editWidget` API, config-writes T4, T5), `S/query-copy-utils.ts:4` (comment, config-writes T6), and `T/builder-operations.ts:6,7` (the class name and its `id` string). None of the six contains `trusted`, `config-time`, or `author`; positive control for the pattern is the `admin` hit at `C:161` recorded in config-writes T1.

## Config that travels

| # | What | From (source anchor) | To (target anchor) | Direction |
|---|---|---|---|---|
| X1 | copied item into another QuerySimple's `config.queryItems` (`configId`, `outputDataSourceId` regenerated; `searchAlias`, `shortId` suffixed; all other keys verbatim) | `S/query-item-list.tsx:127,138`; `S/query-copy-utils.ts:41-52` | `S/query-item-list.tsx:147,150` via `editWidget(partialWidget)`; lands in `props.config.queryItems` of the target, read at `RT/widget.tsx:1543,1560,1593,1646` | widget to widget |
| X2 | source item's `useDataSource` appended to the target's widget-level `useDataSources` | `S/query-copy-utils.ts:56-58` | `S/query-item-list.tsx:148,150`; consumer is the framework widget loader (no `props.useDataSources` read found under `RT/`, see B5 step 7) | widget to widget JSON |
| X3 | clone of the source's output data source JSON with `id = <target>_output_<newConfigId>` | `S/query-item-list.tsx:136,143`; `S/query-copy-utils.ts:62` | `S/query-item-list.tsx:149-150` second argument of `editWidget`; resolved at the target by `DataSourceComponent` with `dataSourceId = queryItem.outputDataSourceId` (`RT/query-result.tsx:864-868,1154`) | widget to app-level `dataSources` |
| X5 | `queryItems[i].spatialMapWidgetIds`, `outputDataSourceId`, `useDataSource` on the page-copy destination widget | source widget config `T/app-config-operations.ts:18-22` | `newAppConfig.setIn(['widgets', destWidgetId, 'config', 'queryItems', index, <key>], ...)` `:25,28,33,45`; read at `RT/query-task-spatial-form.tsx:43-46`, `RT/query-result.tsx:864-868`, `RT/query-execution-handler.ts:876-878` | copied widget to its copy |
| B100 | `name`, `attributeFilterLabel`, `attributeFilterDesc`, `spatialFilterLabel`, `spatialFilterDesc`, `resultsLabel`, `resultTitleExpression` as translation key descriptors (values not included, keys only) | `T/builder-operations.ts:11-13,16-92` | returned to the framework `:94`; storage outside repo | widget to framework translation panel |
| Reads (not writes), B4 and B5 | other widgets' `uri`, `label`, `config.queryItems`, `useDataSources`; `appConfig.dataSources[<id>]` | `S/query-item-list.tsx:108-116,130-143` | picker text `:355-365` and `buildQueryCopyPayload` inputs `:137-145` | app config into this widget's settings UI |

X4 and X6 are owned by CFG-01 and CFG-02 respectively and are not repeated here. R1 to R13 (runtime traveling values) are owned by their key docs per the plan's section 4.

Counts on this doc: 4 settings-time traveling writes (X1, X2, X3, X5), 1 framework export (B100, 7 key names), 1 cross-widget read group (B4/B5).

## Files on this path

Verify against the code during the walk; this is an index, not a proof.

| File | Lines | How |
|---|---|---|
| `widgets/query-simple/src/setting/query-item-list.tsx` | 373 | B4 picker (`:105-118,244-251,341-370`), B5 handler (`:126-152`) |
| `widgets/query-simple/src/setting/query-copy-utils.ts` | 65 | B5 payload transformation |
| `widgets/query-simple/src/tools/app-config-operations.ts` | 62 | B99 `afterWidgetCopied`, `widgetWillRemove` |
| `widgets/query-simple/src/tools/builder-operations.ts` | 99 | B100 `getTranslationKey` |
| `widgets/query-simple/manifest.json` | 105 | extension registration `:49-59` |
| `widgets/query-simple/src/setting/translations/default.ts` | 168 | picker strings `:7-9`; B100 labels |
| `widgets/query-simple/src/config.ts` | 290 | `QueryItemType` keys carried by the copy (`:125-197`) |
| `widgets/query-simple/tests/query-copy-utils.test.ts` | 100 | 11 `it(...)` cases over `buildQueryCopyPayload` (count from `grep -c "it(\|test("`) |
| `X/jimu-core/lib/extension-spec/extension-spec.d.ts` | declarations | `ExtensionPoints` `:78,82`; `AppConfigOperationsExtension` `:209-227`; `BuilderOperationsExtension` `:332-352` |
| `X/jimu-for-builder/lib/app-config-actions.d.ts` | declarations | `editWidget` `:48` |
| `X/jimu-for-builder/lib/app-config-service/util.d.ts`, `widget-service.d.ts` | declarations | extension lookup `:10,15`; `afterBatchCopied` `:64-68` |
| `X/jimu-core/lib/types/common.d.ts`, `utils/data-source-utils/index.d.ts` | declarations | `DuplicateContext` `:227-229`; `mapUseDataSource` `:134-137` |

Files on path in this repo: 8. Framework declaration files cited: 6.

## Debug tags on this path

None. Pattern `debugLogger` over the four source files (`S/query-item-list.tsx`, `S/query-copy-utils.ts`, `T/app-config-operations.ts`, `T/builder-operations.ts`) printed no lines (grep exit 1). Positive control: the same pattern matches 48 lines in `RT/widget.tsx` (`grep -c`). `S/setting.tsx` also has 0 matches, so the absence is consistent across the settings side, not specific to these files. B4 and B5 give no log line on open, on target selection, or on `editWidget` apply; B99 and B100 give no log line on invocation.

## Related flows

- FLOW-12 (`FLOW-12-DATA-SOURCE-REBINDING.md`): the repair tools that run on a widget after its `useDataSource` references break, including a copied item whose source layer is not registered at the target.
- CFG-01: the local write plumbing (`S/setting.tsx:97-116`) and the `useDataSources` and output DS derivation (X4, `S/setting.tsx:235-308`) that B5 bypasses; runtime ends of `configId`, `useDataSource`, `outputDataSourceId`.
- CFG-02: duplicate within the same widget (B3, `S/query-item-list.tsx:88-98`, building the item in `S/query-item-builders.ts:105-118` since r028.170), which applies the same `_copy` suffixes and `(Copy)` name change and also carries `textCaseMode`; B5 does not change `name` (`S/query-copy-utils.ts:41-47` has no `name` override).
- CFG-03: `name`, `searchAlias`, `shortId` runtime ends, including the `_copy` suffixed values.
- CFG-04, CFG-05, CFG-07: attribute filter, spatial filter (`spatialMapWidgetIds`), and result template keys that ride along verbatim in X1 and are exposed by B100.
- CFG-12: HelperSimple reads every QuerySimple widget's `queryItems[*].shortId` from the app store (`HSR:173-196`), so a `<shortId>_copy` written by B5 into another widget becomes visible to HelperSimple's URL matching.
