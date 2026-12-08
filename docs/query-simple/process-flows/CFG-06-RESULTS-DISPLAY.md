# CFG-06: Results display: label, modes, display fields, aliases, sort

Configuration flow for the Results section of a query item, apart from the two templates (those are CFG-07). Written for the 2026-09 AI code review, assessment mode, from a fresh read of the source. Pinned head is c9ab15d; the working tree HEAD is a3bc131, and `git diff --stat c9ab15d -- widgets/` prints nothing, so `widgets/` is identical to the pinned commit.

Path prefixes used below: `S/` = `widgets/query-simple/src/setting/`, `RT/` = `widgets/query-simple/src/runtime/`, `C` = `widgets/query-simple/src/config.ts`, `D` = `widgets/query-simple/src/default-query-item.ts`, `shared/` = `widgets/shared-code/mapsimple-common/`. Framework files under the 1.20 install are given in full.

## Purpose

Walk each builder operation in the Results collapse (`S/results.tsx:220-681`) and its field sub-panel (`S/results-field.tsx`) from the control to the runtime effect. Ten operations, ten keys. Three keys reach a query parameter or an HTML sink at runtime (`resultDisplayFields`, `resultFieldAliases`, `sortOptions`); the rest are UI text or boolean gates. Where a value reaches one of the ten HTML sinks, the hop that entity-encodes it is named by line.

## Entry points

| Op | Key | Control | file:line |
|---|---|---|---|
| B81 | `resultsLabel` | TextInput, `onChange` per keystroke | `S/results.tsx:230-236` |
| B82 | `resultSelectMode` | Select, two options | `S/results.tsx:239-250` |
| B83 | `resultFieldsType` | Select, three options | `S/results.tsx:253-265` |
| B84 | `resultExpandByDefault` | Checkbox | `S/results.tsx:269-273` |
| B85 | `zoomToSelected` | Checkbox | `S/results.tsx:279-283` |
| B86 | `isSpatialResultDefault` | Checkbox | `S/results.tsx:289-293` |
| B89 | `resultDisplayFields` | jimu `FieldSelector`, multi-select dropdown | `S/results-field.tsx:130-138` (mounted from `S/results.tsx:360-371`, SelectAttributes only) |
| B90 | `resultDisplayFields` | jimu `List`, drag reorder | `S/results-field.tsx:142-162` (shown when more than one field, `:140`) |
| B91 | `resultFieldAliases[field]` | TextInput per selected field, `onChange` per keystroke | `S/results-field.tsx:179-185` |
| B97 | `sortOptions` (+ `useDataSource` rebuild) | jimu `Sort` | `S/results.tsx:675-679` |

Shared write plumbing, described once here and referenced below. `ResultsSetting` is mounted at `S/query-item-main-mode.tsx:415` with `onPropertyChanged={updateProperty}` and `onQueryItemChanged={updateItem}`. `updateProperty` (`S/query-item-main-mode.tsx:190-198`) calls `queryItem.without(prop)` when the value is `null` or `undefined` (`:192-193`), else `queryItem.set(prop, value)` (`:195`), then `onQueryItemChanged(index, newItem, dsUpdateRequired)` (`:197`). That lands in `Setting.updateQueryItem` (`S/setting.tsx:210-229`, wired at `:336`), which replaces the item at `index` (`:212`), applies the `isSpatialResultDefault` exclusivity (`:214-226`), and calls `updateConfigForOptions(['queryItems', queryItems, { dsUpdateRequired }])` (`:228`). `updateConfigForOptions` (`:97-116`) sets the key on `this.props.config` (`:103`); when `dsUpdateRequired` is set it also runs `getAllDataSources` (`:101`, body `:235-308`) and passes the rebuilt `useDataSources` and output data source JSONs to `updateWidgetJson` (`:105-112`, `:91-95`), which calls `this.props.onSettingChange` (`:94`). See CFG-01 for the data source half of that call.

## Walk

### B81 resultsLabel

- Control: `S/results.tsx:230-236`, value `currentItem.resultsLabel ?? getI18nMessage('results')` (`:234`).
- Handler: `handleLabelChanged('resultsLabel', e.target.value, getI18nMessage('results'))` (`:235`, body `:149-155`). When the typed value equals the i18n default the handler writes `null` (`:150-151`), which `updateProperty` turns into `.without('resultsLabel')` (`S/query-item-main-mode.tsx:192-193`). Any other string is written as received (`:153`).
- Validation on write: I did not find trim, length, or character checks. Pattern `trim\(|sanitize|escape|encode|RegExp|\.test\(|\.match\(|replace\(` over `S/results.tsx` and `S/results-field.tsx` matches only `S/results-field.tsx:66` (alias trim) and `S/results.tsx:100,102,112` (legacy-token regex, CFG-07). Control: the alias trim at `:66` is a known instance.
- Config write: `resultsLabel` (`C:138`), `dsUpdateRequired` omitted (defaults `false`, `S/query-item-main-mode.tsx:190`).
- Runtime read: queryItem prop, `RT/query-result.tsx:182` merge with `DEFAULT_QUERY_ITEM` (no default for this key in `D:12-72`), then `{currentItem.resultsLabel ?? getI18nMessage('results')}` at `:1170`.
- Effect: React text child in the results header (`RT/query-result.tsx:1170`). `??` substitutes only for `null`/`undefined`, so an empty string stored by clearing the input renders as an empty header. Does not reach a sink.

### B82 resultSelectMode

- Control: `S/results.tsx:239-250`; options `ResultSelectMode.Single` and `.Multiple` (`:248-249`).
- Handler: inline `onPropertyChanged('resultSelectMode', e.target.value, false)` (`:245`).
- Config write: `resultSelectMode` (`C:170`).
- Runtime read: I did not find one. `grep -rn -w resultSelectMode widgets/query-simple/src/runtime/ widgets/shared-code/mapsimple-common/` returns only the comment at `RT/query-result.tsx:646`, which states the effect that used to consume it was removed in r023.28 (`:645-648`). Positive control: the same pattern matches `S/results.tsx:243,245`.
- Effect: none at runtime. Written, never read. Does not reach a sink.

### B83 resultFieldsType

- Control: `S/results.tsx:253-265`; three options `FieldsType.PopupSetting`, `.SelectAttributes`, `.CustomTemplate` (`:262-264`).
- Handler: inline `onPropertyChanged('resultFieldsType', e.target.value, true)` (`:259`).
- Transformation on write: none on the value. Because `dsUpdateRequired` is `true`, `getAllDataSources` folds `resultDisplayFields` into `useDataSources[].fields` only when the mode is `SelectAttributes` (`S/setting.tsx:272`) and sets `useFieldsInPopupInfo = true` on the data source entry for any other mode (`:278-280`).
- Panel effect: gates which editors render, `showTitleEditor` (`S/results.tsx:215-216`), `showContentEditor` (`:217`), the field sub-panel (`:360`).
- Config write: `resultFieldsType` (`C:155`), default `FieldsType.PopupSetting` (`D:38`).
- Runtime reads (three-way string compare, queryItem prop or `queryConfig` parameter): `RT/query-utils.ts:376` and `:441` (`getPopupTemplate`), `:558,562` (`generateQueryParams` outFields branch); `RT/direct-query.ts:59,64` (`resolveOutFields`); `RT/execute-spatial-query.ts:135,138`; `RT/popup-render-utils.ts:110,122`; `RT/query-result.tsx:413,416` (`dataSet.fields`) and `:979-980` (card-click popup gate).
- Effect: selects the outFields strategy and the render mode. A value outside the three literals falls to the popup or fallback branches at each site. Does not itself reach a sink.

### B84 resultExpandByDefault

- Control and handler: `S/results.tsx:269-273`, inline `onPropertyChanged('resultExpandByDefault', checked)` (`:272`). Boolean from the Checkbox.
- Config write: `resultExpandByDefault` (`C:169`); no entry in `D`.
- Runtime read: `RT/query-result.tsx:183` (`useState(currentItem.resultExpandByDefault ?? false)`), reset effect `:651-652` (`queryItem.resultExpandByDefault ?? false`), dependency at `:643`.
- Effect: initial `expandAll` state for the results list. `RT/simple-list.tsx:352` defaults its own `expandByDefault` prop with `?? true` and passes it to each card at `:372`; `RT/query-result-item.tsx:420,425` seeds `isExpanded`, which gates the content half of the card at `:1052`. The source of the `simple-list` prop was not followed further in this walk. Does not reach a sink.

### B85 zoomToSelected

- Control and handler: `S/results.tsx:279-283`, inline `onPropertyChanged('zoomToSelected', checked)` (`:282`).
- Config write: `zoomToSelected` (`C:181`), default `true` (`D:60`).
- Runtime read: `RT/query-task-form.tsx:129-131` seeds `runtimeZoomToSelected` with `queryItem?.zoomToSelected ?? true`, re-synced at `:134-136`; `RT/query-execution-handler.ts:992-994` `shouldZoom = runtimeZoomToSelected !== undefined ? runtimeZoomToSelected : (queryItem.zoomToSelected !== false)`.
- Effect: gates the zoom-to-records call at `RT/query-execution-handler.ts:1000`. Does not reach a sink.

### B86 isSpatialResultDefault

- Control and handler: `S/results.tsx:289-293`, inline `onPropertyChanged('isSpatialResultDefault', checked)` (`:292`).
- Validation or invariant on write: `Setting.updateQueryItem` clears the flag on every other item with the same `useDataSource.dataSourceId` when the incoming item has it set (`S/setting.tsx:214-226`). Related writes owned by CFG-02: auto-set on add when no sibling has it (`:196-205`), reassigned to the first remaining sibling on remove (`:171-178`).
- Config write: `isSpatialResultDefault` (`C:185`); no entry in `D`.
- Runtime read: `RT/query-task.tsx:1116-1123`, truthy check at `:1117`, builds `layerDefaultConfigs[dsId] = item` and `layerDefaultConfigIds[dsId] = item.configId`.
- Effect: `RT/execute-spatial-query.ts:132-142` reads `params.layerDefaultConfigs?.[layerId]` and uses that item's `resultFieldsType`, `resultDisplayFields`, `resultTitleExpression`, `resultContentExpression` to build `outFields` for the spatial tab query (`:137,139`, sink `:165`). So this flag decides which item's CFG-06 and CFG-07 values feed the spatial query. Does not itself reach a sink.

### B89 and B90 resultDisplayFields (select, reorder)

- Controls: `FieldSelector` at `S/results-field.tsx:130-138` with `selectedFields={Immutable(currentFields)}` (`:133`); drag `List` at `:142-162`.
- Handlers: `handleFieldsChange` (`:113-123`) maps the selector's schema objects to `item.jimuName` (`:115`), keeps the existing order for fields still selected (`:117`), appends new ones (`:119-121`). Reorder `onUpdateItem` (`:153-160`) maps the reordered `itemStateDetailContent` schema objects back to `jimuName` (`:159`). Both call `onFieldsChanged`, which is `onPropertyChanged('resultDisplayFields', fields, true)` at `S/results.tsx:365`.
- Transformation on write: values are `jimuName` strings taken from the data source schema (`S/results-field.tsx:76-83` builds `allFields` from `getSchema().fields`). When `selectedFields` is `null` the panel shows the popup fields (`:85-102`, `:125`) but nothing is written until the builder changes the selection.
- Config write: `resultDisplayFields` (`C:159`), `string[]`. `dsUpdateRequired = true` folds the list into `useDataSources[].fields` at `S/setting.tsx:272` (SelectAttributes only). Rebind rewrites entries through `fieldMap` at `S/rebind-utils.ts:304-307` (CFG-01).
- Runtime read, query parameter: `RT/query-utils.ts:551` destructure; `:562-563` `combineFields(resultDisplayFields, resultTitleExpression || '', idField)`; `combineFields` (`:25-59`) adds each entry verbatim, `resultDisplayFields?.forEach(item => fields.add(item))` (`:27`); result becomes `outFields` at `:586` and the `'*'` override at `:629-631`. `generateQueryParams` is called from `RT/query-execution-handler.ts:248`. Parallel path: `RT/direct-query.ts:57,64-65` (`resolveOutFields`) to `:114` to `query.outFields = outFields` (`:130`), executed at `:151`; spatial tab `RT/execute-spatial-query.ts:134,138-139` to `:165`. I did not find a per-entry identifier check in `combineFields` (`:25-59` read in full; the only regexes there operate on the title and content expressions, `:31-53`).
- Runtime read, popup template: `RT/query-utils.ts:368,376-390`; `:389` `resultDisplayFields.asMutable({ deep: true })`; each name becomes a `fieldInfo` with `label: field` when absent from the layer popup (`:399-402`, `:424-427`), title `resultTitleExpression` (`:411,431`), and the alias map is attached at `:419,434`.
- Runtime read, HTML label: `RT/popup-render-utils.ts:122-125` `fieldsToShow` (string, or `f.jimuName || f.name` for objects, `filter(Boolean)`), to `renderFieldTableHtml` (`:128`, body `:236-256`). Rows keep only fields present on the record (`:242`); label is `meta?.alias || field` (`:246`), so the config field name is the label whenever no alias exists. `buildFieldTableMarkdown` (`:355-361`) writes `| ${escapeMarkdownCell(label)} | ${escapeMarkdownCell(value)} |` (`:358`). `escapeMarkdownCell` (`:384-388`) replaces `& < > " | * _ \` [ ]` with the entities in `MD_CELL_ENTITIES` (`:380-383`) and collapses newlines. `convertTemplateToHtml` (`:255`; `shared/markdown-template-utils.ts:121`) buffers `| ... |` lines (`:181-185`), `parseTableBlock` (`:334`) takes the headerless branch (`:359`), `splitCells` (`:340-343`), and each cell goes through `applyInlineFormatting` (`:382`, body `:271-309`), which emits `<img>`/`<a>` for `![..](url)`/`[..](url)` after `isDangerousUrl` (`:274-284`) and bold/italic tags (`:298-303`). No entity decoding or encoding in that function; the entities written at `:358` reach the output as written.
- Sinks: `RT/popup-render-utils.ts:205` `div.innerHTML += html` (reached from `RT/result-feature-layer-popup.ts:222,234` for the Path 3 map popup, and `RT/query-result.tsx:985-989` for the card-click popup), and `RT/query-result-item.tsx:1015` `dangerouslySetInnerHTML` via `:1020-1039` (the card rebuilds `resultDisplayFields` from `popupTemplate.fieldInfos[].fieldName`, `:1028-1030`, then `renderPopupContent` at `:1037`, wrapped at `:1052-1053`). On both: entity-encoded by escapeMarkdownCell (popup-render-utils.ts:384-388). The escapeHtml default at `shared/token-renderer.ts:156` is not on this chain, since a field label is not a `{{token}}` substitution.
- Also travels: `RT/query-result.tsx:416-417` `dataSet.fields = combineFields(resultDisplayFields, resultTitleExpression)` to the Table widget's visible-field list at `widgets/query-simple/src/data-actions/view-in-table-action.tsx:314-323`.
- Runtime guards: `RT/popup-render-utils.ts:122` truthy; `:124-125` type coercion and `filter(Boolean)`; `RT/query-utils.ts:378` `== null` derives fields from popup info or schema; `:389` requires an Immutable array (`asMutable`); `RT/direct-query.ts:64` and `RT/execute-spatial-query.ts:138` truthy; `RT/query-result.tsx:416` `!= null`.

### B91 resultFieldAliases

- Control: one TextInput per entry of `currentFields` (`S/results-field.tsx:171-186`), `value={fieldAliases?.[fieldName] ?? ''}` (`:182`), `onChange` per keystroke (`:184`). Rendered only when the caller wires `onFieldAliasesChanged` and there is at least one field (`:168`).
- Handler: `handleAliasChange(fieldName, value)` (`:63-73`): `const trimmed = value.trim(); if (trimmed) { next[fieldName] = value } else { delete next[fieldName] }` (`:66-71`). The gate uses the trimmed string; the stored value is the untrimmed `value` (`:68`). The whole map is re-emitted (`:72`) to `onPropertyChanged('resultFieldAliases', aliases, true)` at `S/results.tsx:369`.
- Keys: `currentFields` is `selectedFields` when non-null, else the popup fields' `jimuName`s (`:125`). Config-writes row 79 says the keys are "selected field names (`:171`)"; the popup-field fallback at `:125` means a key can also be a popup field name when no explicit selection has been written yet.
- Validation on write: the trim gate above. I did not find any other check (same pattern and control as B81).
- Config write: `resultFieldAliases` (`C:165`), typed `{ [fieldName: string]: string }`. Rebind remaps keys and copies values unchanged at `S/rebind-utils.ts:311-317`.
- Runtime read: `RT/popup-render-utils.ts:92-107`, inside `renderPopupContent` and before the mode switch. `aliasOverrides[key]?.trim()` (`:101`); a truthy result is merged as `fieldMeta[key].alias` (`:102-103`). Because the merge precedes the switch, it also applies to the `PopupSetting` and `AllAttributesFallback` branches (`:137`, `:148`), where `renderFieldInfosTableHtml` uses it when the web-map `fieldInfo.label` is absent (`:328`) and `renderFieldTableHtml` uses it at `:246`.
- Card path: `RT/query-utils.ts:419,434` return the raw map on the popup template object; `RT/simple-list.tsx:221-229` caches it (`:228`), reads it back at `:312`, passes it as a prop at `:371`; `RT/query-result-item.tsx:420` destructures, `:1035` places it on the reconstructed `queryConfig`, `:1037` `renderPopupContent`.
- Other two callers: card-click popup `RT/query-result.tsx:977-985` (`recordConfig` is the query item itself), Path 3 popup `RT/result-feature-layer-popup.ts:217-222` (query item from the module-level map).
- HTML hops and sinks: identical to B89 from `:246` onward: `:358` `escapeMarkdownCell(label)`, `:255` or `:337` `convertTemplateToHtml`, then `RT/popup-render-utils.ts:205` and `RT/query-result-item.tsx:1015`. Entity-encoded by escapeMarkdownCell (popup-render-utils.ts:384-388). Not the escapeHtml default; not builder-authored template text carried unchanged.
- Runtime guards: `:93` requires a non-empty object; `:101-102` trims and skips blank entries. No other check found in `:92-107`.

### B97 sortOptions

- Control: jimu `Sort` at `S/results.tsx:675-679`, `value={Immutable(currentItem.sortOptions)}`, `useDataSource={currentItem.useDataSource}`.
- Handler: `onChange={(sortData) => { onQueryParamChange(sortData) }}` (`:676`), body `:157-170`: `queryItem.set('sortOptions', sortData)` (`:167`), then `set('useDataSource', nextUseDataSource)` where `nextUseDataSource` copies the four ids and the existing `fields` (`:160-166`), then `onQueryItemChanged(newItem, true)` (`:169`) into `updateItem` (`S/query-item-main-mode.tsx:200`).
- Validation on write: none found in this repo's settings code (pattern and control as B81; `grep -rn sortOptions widgets/query-simple/src/setting/` outside `results.tsx` returns only the rebind sites and `S/setting.tsx:248-249`). The `Sort` component body is not in this repo. Its declaration at `/Users/adamcabrera/Dev/arcgis-experience-builder-1.20/client/jimu-ui/advanced/lib/sql-expression-builder/components/sort/index.d.ts:7` types `onChange: (sortData: OrderByOption[], index?: number) => void`, and `OrderByOption` is `{ jimuFieldName: string; order: OrderRule }` at `/Users/adamcabrera/Dev/arcgis-experience-builder-1.20/client/jimu-core/lib/types/sql-expression.d.ts:377-380`. Whether the component constrains `jimuFieldName` to the schema is not established by the declaration; the compiled body was not read.
- Setting-side folding: `S/setting.tsx:248-249` filters entries with a truthy `jimuFieldName` and adds those names to `useDataSources[].fields` (`:273`). That filter shapes the widget JSON, not the stored `sortOptions`.
- Config write: `sortOptions` (`C:172`), default `[]` (`D:58`). Rebind remaps `jimuFieldName` at `S/rebind-utils.ts:320-325`.
- Runtime read: `RT/query-utils.ts:551` destructure (direct `queryItem` read, no `DEFAULT_QUERY_ITEM` merge at this site); `:657-661` `if (sortOptions?.length > 0) Object.assign(queryParams, { orderByFields: sortOptions.map(item => \`${item.jimuFieldName} ${item.order}\`) })`.
- Query parameter line: `RT/query-execution-handler.ts:304` `orderByFields: queryParams.orderByFields as string[]` into `executeDirectQuery`; `RT/direct-query.ts:143-144` `if (options.orderByFields?.length > 0) { query.orderByFields = options.orderByFields }`; sent by `featureLayer.queryFeatures(query)` at `:151`.
- Other consumers: `grep -rn orderByFields widgets/query-simple/src/runtime/` returns the lines above plus `RT/suggest-utils.ts:362`, whose field name comes from `sqlExprObj` (CFG-04), not from `sortOptions`. No match in `RT/execute-spatial-query.ts`, so the spatial tab query carries no order.
- Escaping or identifier check on the chain: none found between `:659` and `:144`; the string is `jimuFieldName`, a space, and `order`, concatenated. `DIRECT-QUERY` `executing` log (`RT/direct-query.ts:116-125`) records `where` and `outFields` but not `orderByFields`. Does not reach an HTML sink; terminal is the JSAPI query parameter.
- Runtime guards: `:657` length check; `:143` length check; entries read as `item.jimuFieldName` and `item.order` without a type or membership check (`:659`).

## Trace 1: config to sink or query

| key | written at | validation on write | read via | terminal use and line | escaping on the chain | runtime guard |
|---|---|---|---|---|---|---|
| resultDisplayFields | `S/results.tsx:365` from `S/results-field.tsx:115,159` | values are schema `jimuName`s; no per-entry check found | queryItem prop / `queryConfig` param: `RT/query-utils.ts:551,562-563`, `:368,389`; `RT/direct-query.ts:57,64-65`; `RT/execute-spatial-query.ts:134,138-139`; `RT/popup-render-utils.ts:122-125` | query parameter `outFields`: `RT/query-utils.ts:586,630`, `RT/direct-query.ts:130`, `RT/execute-spatial-query.ts:165`. HTML label: `RT/popup-render-utils.ts:246` to sinks `:205` and `RT/query-result-item.tsx:1015` | HTML path: `escapeMarkdownCell` at `RT/popup-render-utils.ts:358` (`:384-388`). outFields path: none | `:122` truthy, `:124-125` coercion; `RT/query-utils.ts:378` `== null` fallback, `:389` Immutable required; `RT/direct-query.ts:64` truthy; `RT/query-result.tsx:416` `!= null` |
| resultFieldAliases (values) | `S/results.tsx:369` from `S/results-field.tsx:63-73` | trim gate `:66-67`; untrimmed value stored `:68` | queryItem prop / `queryConfig` param: `RT/popup-render-utils.ts:92-107`; card copy via `RT/query-utils.ts:419,434`, `RT/simple-list.tsx:228,312,371`, `RT/query-result-item.tsx:420,1035` | HTML label `RT/popup-render-utils.ts:246` (and `:328`) to sinks `:205` and `RT/query-result-item.tsx:1015` | `?.trim()` `:101`; `escapeMarkdownCell` `:358` (`:384-388`); `convertTemplateToHtml` passes entities through (`shared/markdown-template-utils.ts:271-309,340-390`) | `:93` non-empty object; `:101-102` blank skipped |
| resultFieldAliases (keys) | same | keys are `currentFields` entries (`S/results-field.tsx:125,171`) | `RT/popup-render-utils.ts:100` `Object.keys(aliasOverrides)` | used as `fieldMeta` map keys (`:103`); a key with no matching record attribute produces no row (`:242`) | n/a | none beyond the object check at `:93` |
| sortOptions | `S/results.tsx:167` | none found in repo settings code; `Sort` body not read | queryItem prop: `RT/query-utils.ts:551,657-659` | query parameter `orderByFields`: `RT/query-execution-handler.ts:304`, `RT/direct-query.ts:143-144`, sent at `:151` | none: template string `${item.jimuFieldName} ${item.order}` (`:659`) | `:657` and `RT/direct-query.ts:143` length checks; default `[]` (`D:58`) |
| resultFieldsType | `S/results.tsx:259` | three fixed options `:262-264` | queryItem prop / `queryConfig` param (sites in the B83 walk) | mode switch on the outFields and render paths; not a sink | n/a | default `PopupSetting` (`D:38`); unmatched values fall through to popup or fallback branches |
| isSpatialResultDefault | `S/results.tsx:292` | one-per-layer exclusivity `S/setting.tsx:214-226` | queryItem prop `RT/query-task.tsx:1117` | selects which item's fields feed `RT/execute-spatial-query.ts:132-142` and sink `:165` | n/a | truthy |
| resultsLabel | `S/results.tsx:235` via `:149-155` | equals-default writes `null` | queryItem prop `RT/query-result.tsx:1170` | React text child | n/a (React child) | `?? getI18nMessage('results')`; `''` renders empty |
| resultSelectMode | `S/results.tsx:245` | two fixed options `:248-249` | no runtime read found (comment only, `RT/query-result.tsx:646`) | none | n/a | n/a |
| resultExpandByDefault | `S/results.tsx:272` | boolean | `RT/query-result.tsx:183,652` | expand state; `RT/query-result-item.tsx:1052` gate | n/a | `?? false` |
| zoomToSelected | `S/results.tsx:282` | boolean | `RT/query-task-form.tsx:130,135`; `RT/query-execution-handler.ts:994` | zoom gate `:1000` | n/a | `?? true`; `!== false` |

## Trace 2: validation in versus out

| key | validation in | validation out | gap | trust statement quoted, if any |
|---|---|---|---|---|
| resultDisplayFields | schema-sourced `jimuName` values (`S/results-field.tsx:115,159`) | HTML label entity-encoded (`RT/popup-render-utils.ts:358,384-388`); `outFields` entries added verbatim (`RT/query-utils.ts:27`) | schema-constrained by the control on write; on read, encoded for HTML and unchecked for `outFields` | none in `S/results.tsx` or `S/results-field.tsx` |
| resultFieldAliases | trim gate, untrimmed value stored (`S/results-field.tsx:66-68`) | trimmed (`:101`), blank skipped (`:102`), entity-encoded (`:358`, `:384-388`) | write stores the raw string; read trims and encodes before the two sinks | `C:160-164`: "An admin-set alias here wins over the layer schema alias in the result card + popup field table ... Empty/whitespace = no override." `RT/popup-render-utils.ts:87`: "apply admin-configured per-field alias overrides". `:232-234`: "Field values are treated as inert data" and "escapeMarkdownCell neutralizes HTML, pipes, and Markdown emphasis". `:350-353`: "Labels get the same treatment for safety." |
| sortOptions | none found in repo code; `Sort` component body outside the repo | `?.length > 0`; `jimuFieldName` and `order` concatenated into `orderByFields` (`RT/query-utils.ts:659`) with no identifier or enum check found | no repo-side check at either end; the string reaches the JSAPI query as built | none |
| resultFieldsType | enum-constrained control (`S/results.tsx:262-264`) | string compares only (B83 sites) | any string accepted on read; non-matching values take the popup or fallback branch | none |
| resultsLabel | default-collapse to `null` (`S/results.tsx:149-155`) | `??` i18n fallback (`RT/query-result.tsx:1170`) | raw string on write, rendered as a React child on read | none |
| resultSelectMode | enum-constrained control (`:248-249`) | no read | n/a | none |
| resultExpandByDefault, zoomToSelected, isSpatialResultDefault | boolean from Checkbox | truthy or `!== false` | none | none |

Trust words in the panel code: `grep -n -i -E "trusted|config-time|author|builder|admin" S/results.tsx S/results-field.tsx` matches only identifiers containing "Builder" (`ExpressionBuilder`, `TableBuilder`, and their state variables). Positive control: the same `admin` term matches `C:161` once. The shared engine's header comment at `shared/token-renderer.ts:56-57` labels the Markdown input "(admin-authored)" and annotates the `dangerouslySetInnerHTML` step with "because values are escaped"; that statement is about the template path (CFG-07), not the field-table path, but it is the closest trust statement on a shared file this doc walks into.

Disagreements with the inventories, noted: config-reads cites `fieldsToShow` at `RT/popup-render-utils.ts:122-124`; the expression runs `:122-125` and includes a `filter(Boolean)`. Config-writes row 79 cites the alias keys as `:171` selected fields; `:125` shows the fallback to popup-field names when `selectedFields` is `null`. Config-writes row 86 says the `Sort` internals were not read; this walk read the declaration file only, and the body is still unread.

## Config that travels

- R7 (config-reads section 5 #7): `resultDisplayFields` entries enter `dataSet.fields` at `RT/query-result.tsx:416-417` and become the Table widget's `tableFields[*].visible` at `widgets/query-simple/src/data-actions/view-in-table-action.tsx:314-323`.
- X4 (settings time, CFG-01): `resultDisplayFields` (SelectAttributes only) and `sortOptions[].jimuFieldName` are folded into the widget JSON's `useDataSources[].fields` at `S/setting.tsx:267-276` and handed to the framework at `:105-112`.
- `resultFieldAliases` travels inside the widget only: from `RT/query-utils.ts:419,434` through the `simple-list` popup-template cache to the card (`RT/simple-list.tsx:228,312,371`). No cross-widget carrier found; config-reads section 5 records no entry for it.

## Files on this path

- `widgets/query-simple/src/setting/results.tsx`
- `widgets/query-simple/src/setting/results-field.tsx`
- `widgets/query-simple/src/setting/query-item-main-mode.tsx` (`:190-200`, `:415`)
- `widgets/query-simple/src/setting/setting.tsx` (`:91-116`, `:171-178`, `:196-229`, `:235-308`, `:336`)
- `widgets/query-simple/src/setting/rebind-utils.ts` (`:267-338`)
- `widgets/query-simple/src/setting/translations/default.ts` (`:29-31,61,65,117`, labels only)
- `widgets/query-simple/src/config.ts` (`:138,155,159-172,181,185`)
- `widgets/query-simple/src/default-query-item.ts`
- `widgets/query-simple/src/runtime/popup-render-utils.ts`
- `widgets/query-simple/src/runtime/query-utils.ts` (`:25-59`, `:363-484`, `:544-664`)
- `widgets/query-simple/src/runtime/direct-query.ts` (`:52-151`)
- `widgets/query-simple/src/runtime/execute-spatial-query.ts` (`:128-172`)
- `widgets/query-simple/src/runtime/query-execution-handler.ts` (`:248`, `:292-306`, `:990-1000`)
- `widgets/query-simple/src/runtime/query-result-item.tsx` (`:270-278`, `:419-425`, `:1015-1054`)
- `widgets/query-simple/src/runtime/query-result.tsx` (`:182-183`, `:398-420`, `:643-660`, `:975-992`, `:1170`)
- `widgets/query-simple/src/runtime/simple-list.tsx` (`:190-232`, `:305-315`, `:352-375`)
- `widgets/query-simple/src/runtime/result-feature-layer-popup.ts` (`:212-240`, `:268-290`)
- `widgets/query-simple/src/runtime/query-task-form.tsx` (`:125-136`)
- `widgets/query-simple/src/runtime/query-task.tsx` (`:354`, `:1113-1124`)
- `widgets/query-simple/src/data-actions/view-in-table-action.tsx` (`:311-323`)
- `widgets/shared-code/mapsimple-common/markdown-template-utils.ts` (`:49-73`, `:121-200`, `:271-309`, `:334-445`)
- `widgets/shared-code/mapsimple-common/token-renderer.ts` (`:55-71`, `:141-169`)
- `widgets/shared-code/mapsimple-common/debug-logger.ts` (`:188-196`)
- Outside the repo, declarations only: `/Users/adamcabrera/Dev/arcgis-experience-builder-1.20/client/jimu-ui/advanced/lib/sql-expression-builder/components/sort/index.d.ts`, `/Users/adamcabrera/Dev/arcgis-experience-builder-1.20/client/jimu-core/lib/types/sql-expression.d.ts:377-380`

## Debug tags on this path

Settings side: none. `grep -c debugLogger` returns 0 for `S/results.tsx`, `S/results-field.tsx`, and `S/setting.tsx`. Rebind logs under `REBIND` in `S/rebind-tool.tsx` (3 calls), covered by CFG-01.

Runtime side, all registered in the QuerySimple factory at `shared/debug-logger.ts:188-196`:
- `TASK`: `RT/query-utils.ts:634-642` `requesting-data` (logs `fields` and `fieldsCount`, the resolved `outFields`); `:601-605` `sql-optimized`; `RT/query-execution-handler.ts:251-256`.
- `DIRECT-QUERY`: `RT/direct-query.ts:116-125` `executing` (`where`, `outFields`, `idField`; `orderByFields` is not in the object).
- `SPATIAL`: `RT/execute-spatial-query.ts` (per-layer query logs around the outFields branch).
- `RESULTS-MODE`: `RT/simple-list.tsx:211-219` `fetching-popup-template-for-config`, `:314` `record-template-lookup`; `RT/query-result.tsx:189` `expandAll-state-changed`, `:653-660` `expandAll-reset-by-queryItem-change` (logs `resultExpandByDefault`).
- `POPUP`: `RT/result-feature-layer-popup.ts:224-232` `popup-content-rendered` (logs `mode`), `:276-282` `popup-title-rendered`.
- `QUERY`: `RT/query-utils.ts:470` `custom-template-popup-error` (CFG-07 branch of the same function).
- No log names the alias map or the sort options by value at any hop.

## Related flows

- FLOW-02 (query execution, `generateQueryParams` and `executeDirectQuery`)
- FLOW-13 (results rendering and the popup renderer)
- FLOW-16 (Path 3 results feature layer popup)
- CFG-01 for the rebind write site (`S/rebind-utils.ts:283-331`) and the `useDataSources` rebuild (`S/setting.tsx:235-308`)
- CFG-02 for the add and remove sides of the `isSpatialResultDefault` invariant
- CFG-07 for `resultTitleExpression` and `resultContentExpression`, which share `getPopupTemplate`, `combineFields`, and the two sinks with this doc
