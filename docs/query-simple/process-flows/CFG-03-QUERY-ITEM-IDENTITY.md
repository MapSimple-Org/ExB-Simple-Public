# CFG-03: Query item identity: label, icon, short id, group, search alias, order

Configuration flow for the Stage 0 identity fields of a query item: the text and toggle
controls in the query item side panel that name a query, give it an icon, bind it to a URL
hash key, place it in a dropdown group, and order it. Each walk runs from the builder control
through the write plumbing to the runtime consumer and its effect. Anchors are from a direct
read of the working tree at pinned head `c9ab15d` (`git diff --stat c9ab15d -- widgets/`
printed nothing). Path prefixes follow the config-flow plan: `S/` is
`widgets/query-simple/src/setting/`, `RT/` is `widgets/query-simple/src/runtime/`, `HSR` is
`widgets/helper-simple/src/runtime/widget.tsx`.

**Line numbers refreshed 2026-11-14** against QuerySimple r028.169 (parent commit `3e25138`). The anchors now match that code, not the `c9ab15d` pin above, which stays as the record of the original read. Three citations quoted from other documents (two from `config-reads.md`, one from the plan) keep the numbers those documents used.

## Purpose

Record where each of the eight identity keys is written, what transformation the panel applies
on the way in, and where the runtime reads it and to what effect. Two keys (`name`,
`searchAlias`) are listed by `config-reads.md` as terminating in an HTML string sink and one
(`shortId`) is listed as reaching a URL matcher; this doc traces each hop and states where the
inventory and the source disagree.

## Entry points

All eight controls live in `QueryItemSettingMain` (`S/query-item-main-mode.tsx:71`). Every
write goes through `updateProperty` (`:200-208`), which calls `queryItem.without(prop)` when
the value is `null` or `undefined` (`:202-203`) and `queryItem.set(prop, value)` otherwise
(`:205`), then `onQueryItemChanged(index, newItem, dsUpdateRequired)` (`:207`). That reaches
`Setting.updateQueryItem` (`S/setting.tsx:210-229`) and `updateConfigForOptions`
(`S/setting.tsx:97-116`), described in CFG-01.

| Op | Control | Where | Key |
|---|---|---|---|
| B52 | Label TextInput, `onAcceptValue={handleLabelAccept}` | `S/query-item-main-mode.tsx:245-252`, handler `:216-222` | `name` |
| B53 | Display label Switch (rendered only when `total < 2 && arrangeType !== Inline`, `:254`) | `:256-259` | `displayLabel` |
| B54 | IconPicker, `configurableOption='none'` | `:265-270` | `icon` |
| B55 | Spatial only Switch | `:275-278` | `spatialOnly` |
| B56 | Short ID TextInput (hidden when `spatialOnly`, `:292`) | `:296-307` | `shortId` |
| B57 | Group ID TextInput | `:341-356` | `groupId`, and `order` removed when emptied |
| B58 | Search by TextInput | `:369-380` | `searchAlias` |
| B59 | Display order TextInput, `inputMode='numeric'` (rendered only when `groupIdValue` is truthy, `:383`) | `:386-404` | `order` |

Each text control keeps a local `useState` mirror (`:74-78`) that is re-seeded from the
query item on `configId` change (`:106-143`); only `onAcceptValue` writes config.

## Walk

### B52 `name` (label)

1. Control: TextInput `:245-252`; `onChange` updates local state only (`:214`).
2. Handler `handleLabelAccept` `:216-222`: `if (value.trim().length > 0) updateProperty('name', value, true)`, else the local label is reset to `queryItem.name` (`:220`). The untrimmed `value` is stored (`:218`). `dsUpdateRequired` is `true`, so `getAllDataSources` reruns and the output data source JSON `label` is recomputed as `getI18nMessage('outputDsLabel', { values: { label: queryItem.name } })` (`S/setting.tsx:290`; template `'{label} result'`, `S/translations/default.ts:3`).
3. Other write sites for the same key: data source label on create (`:60,63`) and on data source change (`:164-168`, `:189`) (CFG-01); duplicate appends `" (Copy)"` (`S/query-item-list.tsx:96`) (CFG-02); copy-to-widget carries it verbatim (`S/query-copy-utils.ts:41-42`) (CFG-11).
4. Runtime reads (queryItem prop, no singleton getter):
   - `RT/query-task.tsx:355-356` merges `DEFAULT_QUERY_ITEM` then destructures `name`; `:1512` `<QueryTaskLabel icon={icon} name={displayLabel ? name : ''} />`; `RT/query-task-label.tsx:21-23` renders it as a React text child and a `title` attribute.
   - `RT/query-task.tsx:142-143` third priority in `getQueryDisplayName`; `:214` `const label = item.name || ds?.layer?.title || ...` into `<option>` text; `:1604,1617` dropdown option `displayName`, rendered at `:1728-1730` as `<option>` text.
   - `RT/query-task-list.tsx:96` group display name fallback; `:131-132` third priority in that file's `getQueryDisplayName`.
   - `RT/query-task-list-inline.tsx:124-125` `label` and `popperTitle` to `TaskListPopperWrapper`, which passes `popperTitle` to `MobilePanel title` (`RT/query-task-list-popper-wrapper.tsx:100`) and `headerTitle` (`:164`).
   - `RT/query-result.tsx:406` `(dataSet as any).queryName = originalQueryItem?.name` (travel, R6 and R8 below).
   - `RT/popup-render-utils.ts:186` `return queryConfig?.searchAlias || queryConfig?.name || 'Query Result'`, the last branch of `resolvePopupTitle` (`:162-187`).
5. Terminal for the `:186` fallback. `resolvePopupTitle` is called from `renderPopupContent` (`:115,128,137,148`) and directly from `RT/result-feature-layer-popup.ts:274`. The three `renderPopupContent` callers are:
   - `RT/query-result-item.tsx:1038`. The `queryConfig` argument is a local object built at `:1032-1037` with exactly four keys: `resultFieldsType`, `resultDisplayFields`, `resultTitleExpression`, `resultFieldAliases`. It has no `searchAlias` and no `name`, so on this call `queryConfig?.searchAlias || queryConfig?.name` is `undefined || undefined` and `:186` returns the literal `'Query Result'`. That string, or a substituted `resultTitleExpression`, is what reaches the `:1052` wrap and the `:1016` `dangerouslySetInnerHTML` sink. The CustomTemplate branch (`:1043-1049`) takes its title from `popupTemplate.title`, which `RT/query-utils.ts:412,432,479` set to `resultTitleExpression` (CFG-07); no `name` read there (`grep -n "\.name\b\|searchAlias" RT/query-utils.ts` returned only `fields.map(f => f.name)` lines `:124,169,193,572`).
   - `RT/result-feature-layer-popup.ts:222` with the full query item from `_queryConfigsByWidget` (`:217-218`). Only `result.contentHtml` is used (`:234` `createPopupContentDiv(result.contentHtml)`); `result.title` is dropped on this path.
   - `RT/query-result.tsx:985` with the full query item (`recordConfig`, `:978`). `result.title` goes to `mapView.openPopup({ title: result.title, ... })` (`:987-988`).
   The direct caller `RT/result-feature-layer-popup.ts:274` returns the resolved string from `titleFn`, which is installed as the JSAPI `PopupTemplate.title` function (`:295-296`).
6. Effect: `name` is rendered as React text in the header, dropdowns, and popper titles, and, when neither `resultTitleExpression` nor a source popup title is present, becomes the JSAPI popup title via `openPopup` or `PopupTemplate.title`. On my reading it does not reach any of the ten in-repo HTML sinks: the only `renderPopupContent` caller that feeds `:1016` supplies a `queryConfig` without `name`. This disagrees with `config-reads.md` section 2 ("same downstream as ... `query-result-item.tsx:1051,1015` when reached from `renderPopupContent` at `:1037-1038`") and with plan Trace 1 rows for `name` and `searchAlias`. The JSAPI popup's handling of the title string is outside the repo. Escaping on the in-repo hops: none applied to `name` at `:186`, `:987`, or `:274`.

### B53 `displayLabel`

Switch `:256-259` writes the boolean via `updateProperty('displayLabel', e.target.checked)`. Default `true` (`widgets/query-simple/src/default-query-item.ts:12`), merged at `RT/query-task.tsx:355`, `RT/query-task-list-inline.tsx:118`. Read as a gate: `RT/query-task.tsx:1512` `name={displayLabel ? name : ''}`; `RT/query-task-list-inline.tsx:124` `label={currentItem.displayLabel ? currentItem.name : undefined}`. Boolean, no string terminal. Does not reach a sink.

### B54 `icon`

IconPicker `:265-270`, `onChange={(icon) => { updateProperty('icon', icon) }}` (`:267`). I did not find a transformation between the picker callback and the write (control: the handler body at `:267` is the one-line arrow shown). Default `null` (`default-query-item.ts:11`). Runtime reads: `RT/query-task.tsx:356` then `:1512` to `QueryTaskLabel`, which renders `{icon && <Icon ... icon={icon.svg} />}` (`RT/query-task-label.tsx:20`); `RT/query-task-list-inline.tsx:122` to `TaskListPopperWrapper`, which renders `<Icon icon={icon.svg} color={icon.properties.color} />` for object icons and `icon={icon}` for strings (`RT/query-task-list-popper-wrapper.tsx:82-84`); `RT/query-task-list.tsx:97` copies the first grouped item's icon onto the group record. Terminal: `IconResult.svg` string handed to jimu-ui `Icon`. The `Icon` component's treatment of the `svg` string is inside `jimu-ui` and outside this repo. None of the ten sinks is on this path.

### B55 `spatialOnly`

Switch `:275-278` writes `e.target.checked` (`:277`). Default `false` (`default-query-item.ts:37`). Settings effect: hides the Short ID, Group ID, Search by, and Display order sections (`:292`) and the attribute and spatial filter sections (`:419`). Runtime read: one site, `RT/query-task.tsx:1597` `if (item.spatialOnly) return`, which skips the item when building the first dropdown's options (`grep -rn "spatialOnly" RT --include='*.ts' --include='*.tsx'` returned only that line). Boolean gate; does not reach a sink.

### B56 `shortId`

1. Control `:296-307`; `onAcceptValue`: `const trimmedValue = value.trim(); updateProperty('shortId', trimmedValue || null)` (`:303-304`). An empty string removes the key. No character class check on the write (control: the two-line handler is quoted in full). The description string shown under the field reads "The hash parameter used to execute a query using #shortid=value in the URL." (`S/translations/default.ts:66`) and a second note appears when no HelperSimple manages this widget (`:67`, gated by `isManagedByHelper` `:86-94`, a read of `appConfig.widgets`).
2. Other write sites: duplicate suffix `_copy` (`S/query-item-list.tsx:98`), copy-to-widget suffix `_copy` (`S/query-copy-utils.ts:46`).
3. Runtime read, QuerySimple: `RT/managers/url-consumption-manager.ts:57-59` `config.queryItems.map(item => item.shortId).filter(sid => sid != null && sid.trim() !== '')`; `:75-76` `new URLSearchParams(hash)` and `new URLSearchParams(query)`; `:89-96` `findShortIdParamKeys(hashParams, sid)` then `hashParams.get(urlKeys[0])`; `:102-109` the same against `queryParams`. As of r028.169 the config value is matched against the `URLSearchParams` keys ignoring letter case (`shared-code/mapsimple-common/short-id-utils.ts`), and the configured spelling is what is passed on. The match result is passed to `onInitialValueFound({ shortId, value })` (`:155`) and later compared with `doesShortIdMatch` (r028.169; was string equality): `RT/query-task-list.tsx:186`, `:548`; `RT/query-task-list-inline.tsx:141`; `RT/tabs/QueryTabContent.tsx:401` (forwarded as the `queryItemShortId` prop).
4. Consumption after execution: `RT/query-execution-handler.ts:1024` `if (initialInputValue && queryItem.shortId && onHashParameterUsed)`; `:1042` `onHashParameterUsed(queryItem.shortId)`; `:1055` `` const hashParam = `${queryItem.shortId}=${initialInputValue}` ``; `:1056-1066` `CustomEvent(QUERYSIMPLE_HASH_QUERY_EXECUTED_EVENT, { detail: { widgetId, shortId, value, hashParam } })` dispatched on `window`.
5. URL rewrite: `RT/widget.tsx:1255-1265` `removeHashParameter(shortId)` via `RT/hash-utils.ts:73-93` `removeShortIdHashParam(shortId)` (r028.169): `findShortIdParamKeys(urlParams, shortId)` finds every key matching ignoring case, each is deleted, then `commitHash` (`:27-32`): `urlParams.toString()` and `window.history.replaceState(null, '', pathname + search + '#' + newHash)`. It is reached from `RT/managers/accumulated-records-manager.ts:122` on a mode switch to Add or Remove (`:114-116`). `UrlConsumptionManager.removeHashParameter` was removed in r028.169 (no caller). Record removal also rewrites these keys: `RT/hash-utils.ts:111` `removeRecordIdFromHashParams(dataId, shortIds)`, called from `RT/record-removal-handler.ts` with the widget's configured shortIds.
6. On the RegExp question. The plan names "hash-utils.ts, non-literal RegExp at :132". That line is `` const widgetPattern = new RegExp(`widget_${widgetNumber}_output_\\d+`) `` inside `removeRecordIdFromDataS` (`:164-241`); `widgetNumber` comes from `widgetId.match(/widget_(\d+)/)` (`:173-176`), not from config. As of r028.169 the configured `shortId` does reach that file: `removeShortIdHashParam` (`:73`) and `removeRecordIdFromHashParams` (`:111`) take configured shortIds and find the URL keys through `findShortIdParamKeys`, ignoring case. The earlier hard-coded `idParamKeys` list is gone. Neither function builds a `RegExp` from the value. Sweep: `grep -rn "new RegExp" widgets/query-simple/src widgets/helper-simple/src widgets/shared-code/mapsimple-common --include='*.ts' --include='*.tsx' | grep -v "/tests/"` returned five lines: `RT/hash-utils.ts:177` and `HSR:627` (both interpolate `widgetNumber`), `RT/markdown-template-utils.ts:52`, `S/rebind-utils.ts:115`, `S/rebind-utils.ts:121` (all three rebuild a module constant from `.source` and `.flags`). None interpolates `shortId`. I did not find a code path where the `shortId` config value enters a `RegExp` constructor or a regex literal; the config value's URL-side terminal is a `URLSearchParams` key (`has`, `get`, `delete`), and `URLSearchParams.toString()` performs the serialization when the hash is rewritten. Regex metacharacter escaping is therefore not a question this path raises; no character check of any kind was found on the value between the panel and `URLSearchParams` (pattern `shortId` over `RT/hash-utils.ts` and `RT/managers/url-consumption-manager.ts`, hits listed above).
7. Runtime read, HelperSimple (cross-widget, R12): `HSR:172-196` `getWidgetShortIds` reads `appConfig.widgets[widgetId].config.queryItems` from the Redux store (`state.appStateInBuilder?.appConfig` in the builder, `:174-176`), keeps items with `item.shortId && item.shortId.trim() !== ''` (`:190`). `HSR:410-411` `new URLSearchParams(hash)` and `(query)`; `:437-441` finds the URL key with `findShortIdParamKeys` (ignoring case, r028.169) and reads the hash value, else the query value; `:444` `` `${shortId}=${hashValue}` `` compared to `this.lastExecutedHash` (`:459`), which the CustomEvent from step 4 sets at `HSR:577`. A match opens the managed widget (`:468`).
8. UI text: `RT/query-task.tsx:1525-1527` filters same-layer items with a non-blank `shortId`; `:1534-1538` builds the tooltip lines `` `${queryName}: #${item.shortId}=value or ?${item.shortId}=value` `` and the `tooltipTitle` string passed to a jimu-ui `Tooltip` `title` prop (React text).
9. Effect: `shortId` selects which query item a deep link targets, is deleted from the hash and re-serialized by `URLSearchParams` on consumption, travels in a `CustomEvent` detail, and is read by HelperSimple from another widget's config. Does not reach any of the ten HTML sinks.

### B57 `groupId` and B59 `order`

`groupId` write: `:347-354` `const trimmedValue = value.trim(); updateProperty('groupId', trimmedValue || null)`; when empty, `updateProperty('order', null)` and the local order field is cleared (`:350-353`). `order` write: `:393-402` `parseInt(trimmedValue, 10)`; `if (numValue !== null && !isNaN(numValue)) updateProperty('order', numValue) else updateProperty('order', null)`. Stored `order` is an integer or the key is removed. Neither key has a default in `default-query-item.ts` (`grep -n "groupId\|order" widgets/query-simple/src/default-query-item.ts` matched nothing; positive control `grep -n "displayLabel"` matched `:12`).

Runtime, `groupId`: `RT/query-task-list.tsx:91-102` `groupQueries` uses `item.groupId` as an object key in `groups` and `groupItemsMap` and pushes it to `groupOrder`; display name falls back to `` `Group ${item.groupId}` `` (`:96`), rendered as `<option>` text at `RT/query-task.tsx:1728-1730` (via `:1602-1605`). `:235-247` and `:392-404` select the group from the hash match. `RT/query-task.tsx:489-524` compares the hash-matched item's `groupId` to the dropdown state and logs mismatches on `GROUP`; `:1598-1609,1626-1632,1685-1688,1725,1758` drive the two-dropdown selection. Terminal: object key and React text. Does not reach a sink.

Runtime, `order`: `RT/query-task-list.tsx:69-72` `a.item.order ?? Infinity` in a numeric comparator; `:292-294` chooses the default selection between the first ungrouped item and the first grouped item (`grep -rn "\.order\b" RT --include='*.ts' --include='*.tsx' | grep -v "sortOptions\|orderBy"` returned exactly these four lines). Terminal: sort key. Does not reach a sink.

### B58 `searchAlias`

Write `:375-378`: `value.trim()` then `updateProperty('searchAlias', trimmedValue || null)`. Duplicate and copy append `_copy` (`S/query-item-list.tsx:97`, `S/query-copy-utils.ts:45`). Runtime reads: `RT/query-task-list.tsx:120-121` and `RT/query-task.tsx:131-132` first priority in `getQueryDisplayName` (falls through to the SQL clause field name, then `name`), rendered as `<option>` text and inside the tooltip string at `RT/query-task.tsx:1534`; `RT/query-result.tsx:405` `(dataSet as any).searchAlias` (travel); `RT/popup-render-utils.ts:186` first operand of the title fallback. The `:186` analysis is the same as `name` step 5 and 6 above: the only `renderPopupContent` call that reaches `RT/query-result-item.tsx:1016` supplies a `queryConfig` without `searchAlias` (`:1032-1037`), so on my reading the key's popup terminal is the JSAPI title at `RT/query-result.tsx:987` and `RT/result-feature-layer-popup.ts:274,296`, not an in-repo sink. This disagrees with `config-reads.md` section 2 and plan Trace 1 as noted for `name`.

## Trace 1: config to sink or query

| key | written at | validation on write | read via | terminal use and line | escaping on the chain | runtime guard |
|---|---|---|---|---|---|---|
| name | `S/query-item-main-mode.tsx:218` | `value.trim().length > 0` gate, untrimmed value stored (`:217-218`) | queryItem prop | React text: `RT/query-task-label.tsx:22`, `RT/query-task.tsx:214,1729`; JSAPI popup title via `RT/popup-render-utils.ts:186` to `RT/query-result.tsx:987` and `RT/result-feature-layer-popup.ts:274,296`; output DS JSON `label` `S/setting.tsx:290` | none on `:186` and its callers; `RT/query-result-item.tsx:1016` is not reached with `name` (local `queryConfig` `:1032-1037` omits it) | `displayLabel ? name : ''` (`RT/query-task.tsx:1512`); `\|\|` fallbacks `RT/query-task.tsx:142,214,1604,1617`, `RT/query-task-list.tsx:96,131` |
| searchAlias | `:377` | `trim()`, empty removes key (`:376-377`) | queryItem prop | React text `RT/query-task.tsx:132,1534`, `RT/query-task-list.tsx:121`; JSAPI popup title via `RT/popup-render-utils.ts:186` (same callers as `name`) | none on `:186`; `:1016` not reached with `searchAlias` | falsy falls to clause field name then `name` (`RT/query-task-list.tsx:120-132`, `RT/query-task.tsx:131-143`) |
| shortId | `:304` | `trim()`, empty removes key (`:303-304`) | `props.config` at `RT/managers/url-consumption-manager.ts:57-59`; queryItem prop; Redux app config at `HSR:186-191` | URL key found by `findShortIdParamKeys` ignoring case, then `URLSearchParams.get(urlKey)` (`url-consumption-manager.ts:90,94,103,107`; `HSR:437-441`); `urlParams.delete(key)` then `history.replaceState` (`RT/hash-utils.ts:50,29`); CustomEvent detail (`RT/query-execution-handler.ts:1055-1066`); Tooltip text (`RT/query-task.tsx:1535,1538`) | `URLSearchParams.toString()` serialization on rewrite (`RT/hash-utils.ts:28`); no RegExp on the value (sweep in B56 step 6) | `sid != null && sid.trim() !== ''` (`url-consumption-manager.ts:59`, `HSR:190`, `RT/query-task.tsx:1525-1526`); `if (!key) return false` (`RT/hash-utils.ts:44`) |
| groupId | `:349` | `trim()`, empty removes key and `order` (`:348-353`) | queryItem prop | object key and `<option>` text (`RT/query-task-list.tsx:91-102`, `RT/query-task.tsx:1605,1729`) | React text child | falsy skips grouping (`RT/query-task-list.tsx:91`, `RT/query-task.tsx:1598`) |
| order | `:397` or `:399` | `parseInt(..., 10)`, `NaN` removes key (`:395-400`) | queryItem prop | numeric comparator `RT/query-task-list.tsx:69-72,292-294` | n/a | `?? Infinity` |
| icon | `:267` | none found (handler quoted) | queryItem prop | `Icon icon={icon.svg}` (`RT/query-task-label.tsx:20`, `RT/query-task-list-popper-wrapper.tsx:84`) | inside `jimu-ui` `Icon`, outside the repo | `icon &&` (`query-task-label.tsx:20`, `popper-wrapper.tsx:82`); `typeof icon === 'string'` branch (`:84`) |
| displayLabel | `:258` | boolean from Switch | queryItem prop | gate `RT/query-task.tsx:1512`, `RT/query-task-list-inline.tsx:124` | n/a | default `true` (`default-query-item.ts:12`) |
| spatialOnly | `:277` | boolean from Switch | queryItem prop | gate `RT/query-task.tsx:1597` | n/a | default `false` (`default-query-item.ts:37`) |

Sink count for this doc: 0 of 8 keys reach one of the ten in-repo HTML sinks on my reading. `name` and `searchAlias` reach the JSAPI popup title (outside the repo) without entity encoding.

## Trace 2: validation in versus validation out

| key | validation in | validation out | gap | trust statement in panel code |
|---|---|---|---|---|
| name | non-blank gate only (`:217`) | none; `\|\|` fallbacks | any non-blank string, untrimmed, is stored and rendered as text and as a JSAPI popup title | none found: `grep -n "trust\|admin\|builder" S/query-item-main-mode.tsx` returned one line, `:23` `import { getAppConfigAction } from 'jimu-for-builder'`, an import and not a statement about the value; positive control `grep -n "spatialOnly"` matched `:273,274,276` and more |
| searchAlias | trim (`:376`) | none | same as `name` on the popup title path | none found (same command) |
| shortId | trim (`:303`) | `trim() !== ''` filters (`url-consumption-manager.ts:59`, `HSR:190`) | no character check anywhere between the panel and `URLSearchParams`; a value containing `=`, `&`, or `#` is stored as typed | description text only: "The hash parameter used to execute a query using #shortid=value in the URL." (`S/translations/default.ts:66`) |
| groupId | trim (`:348`) | falsy check | any non-blank string becomes an object key and `<option>` text | none found |
| order | `parseInt` and `isNaN` (`:395-396`) | `?? Infinity` | `parseInt('3abc', 10)` stores `3`; the input is free text with `inputMode='numeric'` (`:390`) | none found |
| icon | none found | `icon &&`, string-or-object branch | `IconResult` shape is not checked at runtime beyond the truthy gate | none found |
| displayLabel, spatialOnly | Switch boolean | truthy | none | none found |

## Config that travels

| # | key | from | to |
|---|---|---|---|
| R1 | `shortId` plus the URL value as `` `${queryItem.shortId}=${initialInputValue}` `` | `RT/query-execution-handler.ts:1055-1066` `CustomEvent(QUERYSIMPLE_HASH_QUERY_EXECUTED_EVENT)` | HelperSimple `HSR:550-577`, stored in `lastExecutedHash` (`:577`) |
| R2 | `shortId` as a URL hash key (matched ignoring case, r028.169) | `RT/hash-utils.ts:73-93` `removeShortIdHashParam`, `:111` `removeRecordIdFromHashParams`; callers `RT/widget.tsx:1259`, `RT/record-removal-handler.ts`, via `RT/managers/accumulated-records-manager.ts:122` | `history.replaceState` (`RT/hash-utils.ts:29`) |
| R6 | `searchAlias`, `name` | `RT/query-result.tsx:405-406` (`dataSet.searchAlias`, `dataSet.queryName`) | Table widget `LayersConfig.name = \`Query-${nameLabel}\`` (`widgets/query-simple/src/data-actions/view-in-table-action.tsx:328-332,343`; equality check `:485-489`) |
| R8 | `searchAlias`, `name` | `widgets/query-simple/src/utils/export-utils.ts:59-64` `getQueryExportName` | CSV filename `` `Query-${sanitizeFilename(nameLabel)}` ``; `sanitizeFilename` strips `[^a-zA-Z0-9\s\-_]`, collapses whitespace to `_`, cuts at 50 (`:52-57`) |
| R12 | `queryItems[*].shortId` read cross-widget | `HSR:173-196` from the Redux app config | matched against `window.location.hash` and `.search` (`HSR:410-411,437-441`) |
| (CFG-01, X4) | `name` | `S/setting.tsx:290` | app-level output data source JSON `label` via `onSettingChange` (`S/setting.tsx:105-112`) |
| (CFG-11, B100) | `name` | `widgets/query-simple/src/tools/builder-operations.ts:16-25` | framework translation key `widgets.<id>.<configId>.name` |

## Files on this path

- `widgets/query-simple/src/setting/query-item-main-mode.tsx`
- `widgets/query-simple/src/setting/setting.tsx`
- `widgets/query-simple/src/setting/query-item-list.tsx`
- `widgets/query-simple/src/setting/query-copy-utils.ts`
- `widgets/query-simple/src/setting/translations/default.ts`
- `widgets/query-simple/src/config.ts`
- `widgets/query-simple/src/default-query-item.ts`
- `widgets/query-simple/src/tools/builder-operations.ts`
- `widgets/query-simple/src/runtime/query-task.tsx`
- `widgets/query-simple/src/runtime/query-task-label.tsx`
- `widgets/query-simple/src/runtime/query-task-list.tsx`
- `widgets/query-simple/src/runtime/query-task-list-inline.tsx`
- `widgets/query-simple/src/runtime/query-task-list-popper-wrapper.tsx`
- `widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx`
- `widgets/query-simple/src/runtime/query-execution-handler.ts`
- `widgets/query-simple/src/runtime/widget.tsx`
- `widgets/query-simple/src/runtime/hash-utils.ts`
- `widgets/query-simple/src/runtime/managers/url-consumption-manager.ts`
- `widgets/query-simple/src/runtime/managers/accumulated-records-manager.ts`
- `widgets/query-simple/src/runtime/popup-render-utils.ts`
- `widgets/query-simple/src/runtime/query-result-item.tsx`
- `widgets/query-simple/src/runtime/query-result.tsx`
- `widgets/query-simple/src/runtime/result-feature-layer-popup.ts`
- `widgets/query-simple/src/runtime/query-utils.ts` (title source check only)
- `widgets/query-simple/src/data-actions/view-in-table-action.tsx`
- `widgets/query-simple/src/utils/export-utils.ts`
- `widgets/helper-simple/src/runtime/widget.tsx`
- `widgets/shared-code/mapsimple-common/token-renderer.ts` (`escapeHtml` `:70-72`, `substituteTokens` `:157`, `substituteLegacyTokens` `:450`; on this doc's paths these run only on `resultTitleExpression`, not on any CFG-03 key)
- `widgets/shared-code/mapsimple-common/debug-logger.ts`

## Debug tags on this path

QuerySimple factory (`widgets/shared-code/mapsimple-common/debug-logger.ts:188-189`): `HASH`
(`RT/hash-utils.ts:53`, `url-consumption-manager.ts:134,146`, `accumulated-records-manager.ts:116`),
`HASH-EXEC` (`url-consumption-manager.ts:39,49,62,121,157`, `query-execution-handler.ts:1025,1044,1068`),
`HASH-FIRST-LOAD` (`RT/query-task-list.tsx:176,188,207,216,228,253,273,347`), `GROUP`
(`RT/query-task-list.tsx:245,266,311,322,333,375,398,407`, `RT/query-task.tsx:498,512,521,1707,1720,1756`),
`TASK` (`query-execution-handler.ts:1034`), `POPUP` (`result-feature-layer-popup.ts:224,236,252,276,286`).
HelperSimple factory (`:210`): `HASH-EXEC` (`HSR:396,415,446,460,470,556,565,579`).

## Related flows

- CFG-01: shared write plumbing (`S/setting.tsx:97-116`, `S/query-item-main-mode.tsx:200-208`) and the `name` writes from the data source label (`:60,63,164-168,189`); X4 output data source `label` (`S/setting.tsx:290`).
- CFG-02: duplicate suffixes `" (Copy)"`, `_copy`, `_copy` on `name`, `searchAlias`, `shortId` (`S/query-item-list.tsx:96-98`).
- CFG-11: copy-to-widget suffixes (`S/query-copy-utils.ts:45-46`); B100 translation key for `name`.
- CFG-12: HelperSimple `managedWidgetId` and the `shortId` scan that populates its Select (`HSS:39-72`); runtime reader of R1 and R12.
- CFG-07: `resultTitleExpression`, the branch of `resolvePopupTitle` that runs before the `name`/`searchAlias` fallback and the only title input that reaches `RT/query-result-item.tsx:1016`.
- FLOW-17: export filename from `searchAlias`/`name` (R8).
- Process flows on hash consumption and HelperSimple open (see `docs/query-simple/process-flows/README.md` index for the HASH entries).
