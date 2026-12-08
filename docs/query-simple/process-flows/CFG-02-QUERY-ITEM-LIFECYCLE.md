# CFG-02: Query item lifecycle: new, duplicate, remove, reorder, open

Configuration flow, written for the 2026-09 AI code review (assessment mode, pinned head c9ab15d).
Path prefixes: `S/` = `widgets/query-simple/src/setting/`, `RT/` = `widgets/query-simple/src/runtime/`,
`HSR` = `widgets/helper-simple/src/runtime/widget.tsx`, `WCM` = `widgets/shared-code/mapsimple-common/widget-config-manager.ts`.
Every line number below is from my own reading of the working tree.
Updated for r028.170 (2026-12-07): the item-building code moved to `S/query-item-builders.ts` and queries now carry
`textCaseMode`; the B2, B3 and data source pick text and line numbers below are current to that release.

## Purpose

The builder manages the `queryItems` array from the settings panel list: starts a new item, duplicates an
existing one, removes one, drags to reorder, and opens one in the side panel. The keys written are the
`queryItems` container itself (`config.ts:205`) and, on duplicate, five per-item fields: `configId`,
`outputDataSourceId`, `name`, `searchAlias`, `shortId` (`S/query-item-builders.ts:105-118` since r028.170, was `S/query-item-list.tsx:92-99`), plus the
`isSpatialResultDefault` invariant that add and remove maintain (`S/setting.tsx:171-178,196-205,214-226`).
At runtime the array gates rendering (`RT/widget.tsx:1543`), is threaded as a prop into the task list
(`RT/widget.tsx:1560,1593,1646`), is copied into a module-level map for popup titles
(`RT/widget.tsx:669-670,927-928`), and the suffixed identity fields reach a popup-title fallback handed to
the JSAPI popup, the URL hash matcher, and the query dropdown label.

## Entry points

| Op | Control | Where |
|---|---|---|
| B2 | Button "New query" (`newQuery`, `S/translations/default.ts:5`) | `S/query-item-list.tsx:200-211`, handler `:72-74` |
| B3 | List command "Duplicate" (`duplicate`, `default.ts:6`) | `S/query-item-list.tsx:236-243`, handler `:88-98` |
| B6 | List command "Remove" | `S/query-item-list.tsx:252-259` -> `onQueryItemRemoved` -> `Setting.tryRemoveQueryItem` `S/setting.tsx:141-159` |
| B7 | Drag handle on the `List` (`dndEnabled`, `:262`) | `S/query-item-list.tsx:276-280` `onUpdateItem` -> `Setting.reOrderQueryItems` `S/setting.tsx:231-233` |
| B8 | Click on a list row body | `S/query-item-list.tsx:281-284` `onClickItemBody` -> `toggleQueryItemPanel` `:76-82` |

The list receives its four callbacks from `Setting.render` at `S/setting.tsx:329-337`
(`onNewQueryItemAdded={this.addQueryItem}`, `onQueryItemRemoved={this.tryRemoveQueryItem}`,
`onQueryItemChanged={this.updateQueryItem}`, `onOrderChanged={this.reOrderQueryItems}`).

## Shared write plumbing

Every operation here that writes ends in `updateConfigForOptions(['queryItems', value, options])`
(`S/setting.tsx:97-116`). That method does `config.set(key, value)` at `:103`; when the key is `queryItems`
and `options.dsUpdateRequired` is set it also calls `getAllDataSources(value)` at `:101` and sends
`useDataSources` plus the output data source JSONs through `updateWidgetJson` at `:106-112`, otherwise
`updateWidgetJson({ config })` at `:114`. `updateWidgetJson` calls `this.props.onSettingChange` at `:94`.
Described once in CFG-01; referenced here.

## Walk

### B2: New query (writes nothing)

`handleNewQueryClicked` sets `selectedIndex = queryItems.length` (`S/query-item-list.tsx:72-74`). That
renders a placeholder row named `'......'` (`:288-306`) and opens the `SidePopper` (`:320-327`, open when
`selectedIndex >= 0`). `QueryItemSetting` is mounted with `index={selectedIndex}` and
`queryItem={queryItems[selectedIndex]}`, which is `undefined` for the new index (`:329-337`). No config
write happens on this path. The first write for a new item is the data source pick (B51, CFG-01), which
routes back through `onQueryItemAdded={onNewQueryItemAdded}` (`:335`) to `Setting.addQueryItem`.

**r028.170: the new item is written with `textCaseMode: 'mixed'`.** `handleUseDsChanged`
(`S/query-item-main-mode.tsx:140-175`) calls `createNewQueryItem(widgetId, useDataSource, outputJsonOriginDs)`
(`S/query-item-builders.ts:47`, moved there from `query-item-main-mode.tsx`), which returns the item with
`configId`, `name`, `useDataSource`, `outputDataSourceId`, `textCaseMode: 'mixed'` (`:59`) and an empty
`spatialRelationUseDataSources`. Mixed is always correct on any data. `textCaseMode` is written into the new
item itself and is not in `DEFAULT_QUERY_ITEM`, because defaults are spread over every query at runtime. The
write logs `text-case-mode-set` on the `TASK` tag with reason `new-query`
(`S/query-item-main-mode.tsx:164`). The author can pick another mode later in the Attribute filter section
(FLOW-07, CFG-04 B67). Since r028.171 settings checks the new query's data when its filter is opened and
advises whether another mode fits; it saves nothing without a click.

### Data source picked for an existing query (B51, as it touches the item)

`handleUseDsChanged` (`S/query-item-main-mode.tsx:140-175`) has two cases for an item that already exists.
Both end in `onQueryItemChanged(index, newItem, true)`.

- **Different data source** (`rebuildQueryItemForNewDataSource`, `S/query-item-builders.ts:70`). A fresh item
  is built that keeps only `configId` and `outputDataSourceId`, with the new `useDataSource` and the new data
  source's label as `name`, an empty `spatialRelationUseDataSources`, and `textCaseMode: 'mixed'` (`:80`),
  because the new layer's text may be stored in any case. Everything else on the old item is dropped, as
  before r028.170. Logs `text-case-mode-set`, reason `data-source-changed` (`:170`).
- **Another view of the same layer** (same main data source, `dataSourceUtils.areDerivedFromSameMain`;
  `retargetQueryItemToSameMainDataSource`, `S/query-item-builders.ts:90`). The item is kept, including
  `textCaseMode` as it was (including none), because the stored values are the same. Exactly: only
  `useDataSource.dataSourceId` is set to the picked one; `mainDataSourceId`, `rootDataSourceId` and `fields`
  are not touched. If the picked source has a `dataViewId`, it is set on `useDataSource` and `name` becomes the
  data source's label. Otherwise, if the query had a `dataViewId`, it is removed and `name` becomes the label.
  Otherwise `name` is left as it was. Nothing else on the item changes. No `text-case-mode-set` is logged.

### B3: Duplicate

Handler `handleDuplicateQuery(index)` at `S/query-item-list.tsx:88-98`. Since r028.170 it generates the new
id (`:90`) and calls `buildDuplicateQueryItem(queryToDuplicate, props.widgetId, newConfigId)` (`:94`), which
lives in `S/query-item-builders.ts:105-118`:

```
const duplicatedQuery = Immutable({
  ...source,                                                                      // builders:109
  configId: newConfigId,
  outputDataSourceId: `${widgetId}_output_${newConfigId}`,
  name: `${source.name} (Copy)`,
  searchAlias: source.searchAlias ? `${source.searchAlias}_copy` : undefined,
  shortId: source.shortId ? `${source.shortId}_copy` : undefined
})
onNewQueryItemAdded(duplicatedQuery)                                              // list:96
```

The duplicate carries the source's `textCaseMode` through the spread, including none (a source with no saved
mode produces a duplicate with no saved mode; no mode is written and nothing is logged).

Transformation on write: string suffixing only. The `name` line interpolates unconditionally, so an item
whose `name` is `undefined` produces the string `"undefined (Copy)"`. The `searchAlias` and `shortId` lines suffix only when the
source value is truthy. I did not find validation on this handler: `grep -n "\.trim()\|\.test(\|\.replace(\|\.match(\|\.length" S/query-item-list.tsx`
returned only `.length` reads at `:73,74,196,201,288,310,332,352`; positive control: the same `.trim()`
pattern hits `S/query-item-main-mode.tsx:207,293,328`.

Every other key of the source item rides along through the spread, including
`isSpatialResultDefault`, `useDataSource`, `sqlExprObj`, and both templates.

Config write: `onNewQueryItemAdded` is `Setting.addQueryItem` (`S/setting.tsx:191-208`). It checks whether
any existing item on the same `useDataSource.dataSourceId` already has `isSpatialResultDefault` (`:196-199`)
and sets it on the new item only when none does (`:200-204`). It then calls
`updateQueryItem(existingItems.length, queryItem, true)` (`:207`), which places the item at the end with
`Immutable.set` (`:212`) and, when the incoming item has `isSpatialResultDefault`, clears that flag on every
other item sharing the `dataSourceId` (`:215-226`). Write at `:228` with `dsUpdateRequired: true`, so
`getAllDataSources` rebuilds `useDataSources` and emits an output data source JSON for the new
`outputDataSourceId` with `label` built from `name` (`S/setting.tsx:288-290`, `outputDsLabel: '{label} result'`
at `S/translations/default.ts:3`).

Sequence fact for a source item that carries `isSpatialResultDefault: true`: the spread copies the flag,
`addQueryItem` finds an existing default (the source) and leaves the flag as copied, then `updateQueryItem`
clears the flag on the source (`:220-221`). The duplicate ends as the layer's spatial default.

Runtime consumers of the five written keys:

**configId** (`config.ts:126`). Read via queryItem prop and the singleton. `WCM:403-408` `getQueryItems`
and `:413-415` `getQueryItemByConfigId` (`===` compare); consumed at `RT/query-task-form.tsx:117` to load the
item for the form (`Object.assign({}, DEFAULT_QUERY_ITEM, queryItem)` at `:125`, `undefined` merges to
defaults). Stamped onto records as `__queryConfigId` (`RT/tabs/QueryTabContent.tsx:299-301`), then used as
the composite-key prefix for map features (`RT/widget.tsx:1403-1405`) and to find the item again for popup
rendering (`RT/query-result.tsx:402,978`, `RT/result-feature-layer-popup.ts:272`). React key at
`RT/query-task-list-inline.tsx:120` and in the SqlExpressionRuntime key at `RT/query-task-form.tsx:1134`.
Does not reach a sink. Travels: CFG-01 owns the key; R3 and R4 in the plan.

**outputDataSourceId** (`config.ts:131`). Read via queryItem prop at `RT/query-task.tsx:541-546`
(`Immutable({ dataSourceId, mainDataSourceId })`) and `RT/query-result.tsx:863-868`; both are memo
dependencies with no null guard before the `Immutable({...})` call (my reading of `:542-544` and
`:864-866`). Effect: names the output data source the results are written to. Does not reach a sink.
Travels: R5 (CFG-01).

**name** (`config.ts:128`). Read via queryItem prop. `RT/query-task.tsx:355` destructures it and `:1511`
passes it to `QueryTaskLabel`, which renders `{name}` as JSX text and as the `title` attribute
(`RT/query-task-label.tsx:21-22`). `RT/query-task-list-inline.tsx:123-124` uses it as popper label and
title (JSX props). `RT/query-task-list.tsx:96` uses it as a group display-name fallback, `:131` as the
third dropdown-label fallback. Title path: `RT/query-result.tsx:406` attaches it to the dataSet as
`queryName`; `RT/popup-render-utils.ts:185` returns `queryConfig?.searchAlias || queryConfig?.name || 'Query Result'`
as the popup title when no title expression and no source template title exist (`:167-183`). That string
is returned by `renderPopupContent` (`:114,127,136,147`). Where it lands depends on what `queryConfig` is:

- Result card, `RT/query-result-item.tsx:1015` `dangerouslySetInnerHTML`: the `queryConfig` built at
  `:1031-1036` holds only `resultFieldsType`, `resultDisplayFields`,
  `resultTitleExpression: popupTemplate?.title || ''`, and `resultFieldAliases`. It has no `name` and no
  `searchAlias`, so on this path `:185` returns either the substituted title expression (`:167-172`) or
  the literal `'Query Result'`. `popupTemplate.title` is `resultTitleExpression`
  (`RT/query-utils.ts:411,431,478`), not the item name. `name` does not reach the `:1051` heading wrap or
  the `:1015` sink through the fallback.
- JSAPI popup title, where the full item is the `queryConfig`: `RT/query-result.tsx:978-987`
  (`recordConfig` found by `configId`, then `mapView.openPopup({ title: result.title })`) and
  `RT/result-feature-layer-popup.ts:272-274,284` (`queryConfig` from the `setQueryConfigs` copy, title
  returned from `titleFn`, installed as `PopupTemplate.title` at `:296`). Terminal: JSAPI popup title,
  outside-repo terminal; the value is not entity-encoded in this repo (no `substituteTokens` and no
  `convertTemplateToHtml` on the fallback branch). The walk stops at the framework boundary.

Travels: Table tab name `Query-${nameLabel}` (`view-in-table-action.tsx:328-343`, R6) and CSV filename via
`sanitizeFilename` (`export-utils.ts:58-63`, R8).

**searchAlias** (`config.ts`, CFG-03 owns the key). Runtime consumers found with
`grep -rn "searchAlias" RT/ src/utils src/data-actions`: `RT/query-task-list.tsx:120-121` and
`RT/query-task.tsx:130-131` return it as the first-priority query dropdown label (`getQueryDisplayName`,
rendered as text; `RT/query-task.tsx:1524-1537` also interpolates it into a tooltip string);
`RT/query-result.tsx:405` (`dataSet.searchAlias`); `RT/popup-render-utils.ts:185` (same title fallback
as `name`, first in the `||` chain, same two outcomes: absent from the card `queryConfig` at
`RT/query-result-item.tsx:1031-1036`, so it does not reach the `:1015` sink; present on the JSAPI popup
title path `RT/query-result.tsx:987` and `RT/result-feature-layer-popup.ts:274,296`, outside-repo terminal,
not entity-encoded in this repo); `export-utils.ts:59-63`; `view-in-table-action.tsx:328-331,485-488`.
The task brief says `searchAlias` reaches the typeahead. I did not find that:
`grep -rn "searchAlias" RT/suggest-utils.ts RT/useSuggest.ts RT/query-task-form.tsx` returned nothing
(exit 1); positive control `grep -rn "suggestLimit"` over the same three files hits
`RT/query-task-form.tsx:196,199`. What I found is the dropdown label, not the typeahead. Recording the
disagreement rather than resolving it.

**shortId** (CFG-03 owns the key). After duplicate it is `<source>_copy`. Runtime consumers:

- `RT/managers/url-consumption-manager.ts:58-60` collects every item's `shortId`, filtered by
  `sid != null && sid.trim() !== ''`; `:74-75` builds `URLSearchParams` from `location.hash` and
  `location.search`; `:84-98` calls `hashParams.has(sid)` / `hashParams.get(sid)` then the query-string
  pair. The `shortId` string is used verbatim as the parameter key. Terminal use: URL parameter match.
- `RT/query-task-list.tsx:186` `sortedQueryItems.findIndex(item => item.shortId === shortId)` selects
  the query that consumes the URL value; `RT/query-task-list-inline.tsx:140-142` compares
  `currentItem.shortId === props.initialQueryValue?.shortId` and passes `queryItemShortId`.
- `RT/query-execution-handler.ts:1024` gates on `initialInputValue && queryItem.shortId && onHashParameterUsed`;
  `:1042` `onHashParameterUsed(queryItem.shortId)`; `:1055-1066` dispatches
  `CustomEvent('querysimple-hash-query-executed')` (constant at `:54`) with
  `` hashParam = `${queryItem.shortId}=${initialInputValue}` ``. Consumed by HelperSimple
  `HSR:541-568`, stored in `this.lastExecutedHash` at `:568`.
- `RT/widget.tsx:1218-1224` and `:1254-1262` `removeHashParameter(shortId)` -> `RT/hash-utils.ts:43-51`
  `removeHashParam(key)`: `if (!key) return false` (`:44`), `urlParams.delete(key)` (`:50`), then
  `commitHash` writes `history.replaceState` (`:27-32`). Terminal use: URL rewrite.
- `HSR:172-196` `getWidgetShortIds` reads the managed widget's `config.queryItems[].shortId` from the app
  store (filtered by `item.shortId.trim() !== ''` at `:190`); `HSR:425-471` matches each against
  `hashParams.get(shortId) || queryParams.get(shortId)` (`:433`) and opens the widget on a new match.

I did not find a character check on `shortId` at the read side: pattern `shortId` over
`url-consumption-manager.ts` shows only the trim filter at `:60` (config-reads 3b records the same).
Does not reach an HTML sink. Travels: R1, R2, plan section 5 #12.

### B6: Remove

`tryRemoveQueryItem(index)` (`S/setting.tsx:141-159`) reads the item's `outputDataSourceId` and calls
`dataComponentsUtils.getWidgetsUsingDsOrItsDescendantDss(outputDataSourceId, appConfig.widgets)` over
`getAppConfigAction().appConfig` (`:144-148`). Two branches:

- No related widgets: `doRemoveQueryItem(index, true)` (`:151`).
- Related widgets exist: state `showRemoveQueryItemWarning`, `indexOfQueryItemToRemove`, `dsToRemove`
  (`:153-157`) opens `DataSourceRemoveWarningPopup` (`S/setting.tsx:924-931`, imported from `jimu-ui` at
  `:18`) with `dataSourceId={this.state.dsToRemove}` and
  `reason={DataSourceRemoveWaringReason.DataSourceRemoved}`. Its `beforeRemove` is
  `beforeRemovingDataSource` (`:161-163`), which calls `doRemoveQueryItem(index)` with the default
  `dsUpdateRequired = false`; `afterRemove` resets the state (`:183-189`). What the popup changes in
  other widgets is inside `jimu-ui` (X6).

`doRemoveQueryItem` (`:165-181`): deep `asMutable` copy (`:167`), `splice(index, 1)` (`:169`), and if the
removed item had `isSpatialResultDefault` and a `dataSourceId`, sets the flag on the first remaining item
with the same `dataSourceId` (`:172-178`). Write at `:180`. I did not find validation on this path beyond
the `relatedWidgets.length === 0` branch; the input is a list index from `itemKey` (`S/query-item-list.tsx:257`).

Runtime effect: the shorter `queryItems` reaches `RT/widget.tsx:1543`, which renders `WidgetPlaceholder`
when the array is empty, and the prop sites at `:1560,1593,1646`. `isSpatialResultDefault` is read at
`RT/query-task.tsx:1117-1122`: for each item with the flag whose layer is a spatial target, the item
becomes `layerDefaultConfigs[dsId]` (passed to `executeSpatialQuery` at `:1136`) and its `configId`
becomes `layerDefaultConfigIds[dsId]` (used to stamp spatial result records at `:1170`). Boolean gate;
does not reach a sink.

### B7: Reorder

`List onUpdateItem` (`S/query-item-list.tsx:276-280`) maps the dropped tree to
`parentItemJson.map(i => i.itemStateDetailContent)` and calls `onOrderChanged`, which is
`reOrderQueryItems` (`S/setting.tsx:231-233`): `updateConfigForOptions(['queryItems', queryItems])` with no
options, so no `useDataSources` rebuild. The items themselves are the objects the list was given
(`itemStateDetailContent: item`, `S/query-item-list.tsx:230`); only array order changes. No validation
found on this path (same grep as B3).

Runtime effect: `RT/query-task-list.tsx:143-149` sorts the incoming array with `sortQueryItemsByOrder`
(`:55-78`), which orders by the per-item `order` key (`order ?? Infinity`, `:68-69`) and falls back to
array position only for equal `order` values (`:74`). So drag order is the runtime order among items that
share an `order` value or have none; an item with `order` set is placed by that number regardless of drag
position (`order` is written by B59, CFG-03). Does not reach a sink.

### B8: Open

`toggleQueryItemPanel(index)` (`S/query-item-list.tsx:76-82`) flips `selectedIndex` between `index` and
`-1`. The `SidePopper` at `:320-339` opens when `selectedIndex >= 0 && !urlUtils.getAppIdPageIdFromUrl().pageId`
and mounts `QueryItemSetting` (`S/query-item-setting.tsx:18-38`), which resets `viewStage` to 0 when the
item has no `useDataSource` (`:22-26`). No config write. The per-key writes that follow belong to
CFG-03 through CFG-07.

## Trace 1: key to sink or query

| key | written at | validation on write | read via | terminal use and line | escaping on the chain | runtime guard |
|---|---|---|---|---|---|---|
| queryItems | `S/setting.tsx:180` (remove), `:228` (add), `:232` (reorder) | container: `isSpatialResultDefault` exclusivity `:214-226`; none on order | `props.config` `RT/widget.tsx:1543,1560,1593,1646`; deep copy `:669-670,927-928` to `RT/result-feature-layer-popup.ts:136-138`; `WCM:403-408` | render gate and prop; module-level map for popup config lookup | n/a (array) | `!config.queryItems?.length` placeholder `RT/widget.tsx:1543`; `url-consumption-manager.ts:39` return; `WCM:406` `[]`; `RT/query-task-list.tsx:57-58,63-65` |
| configId (duplicate) | `S/query-item-list.tsx:90`, `S/query-item-builders.ts:111` | none (generated) | `WCM:413-415`; queryItem prop | lookup key `RT/query-task-form.tsx:117`; record stamp `QueryTabContent.tsx:300`; composite key `RT/widget.tsx:1403-1405` | does not reach a sink | `WCM:414` returns `undefined` on no match; `query-task-form.tsx:125` merges defaults |
| outputDataSourceId (duplicate) | `S/query-item-builders.ts:112` | none (generated) | queryItem prop | `Immutable({ dataSourceId, mainDataSourceId })` `RT/query-task.tsx:542-546`, `RT/query-result.tsx:864-868` | does not reach a sink | none found before the `Immutable({...})` calls (pattern `outputDataSourceId`, control `:865`) |
| name (duplicate) | `S/query-item-builders.ts:113` | none; unconditional interpolation | queryItem prop / `queryConfig` param | JSAPI popup title: `RT/popup-render-utils.ts:185` -> `RT/query-result.tsx:987` `openPopup({ title })` and `RT/result-feature-layer-popup.ts:274,296` `PopupTemplate.title` (outside-repo terminal); text `RT/query-task-label.tsx:21-22`. Does not reach the `RT/query-result-item.tsx:1015` sink (card `queryConfig` at `:1031-1036` carries no `name`) | value not entity-encoded in this repo on the `:185` fallback (no `substituteTokens`, no `convertTemplateToHtml`); framework handling not read | fallbacks `RT/query-task-list.tsx:96,131`; `'Query Result'` at `:185` |
| searchAlias (duplicate) | `S/query-item-builders.ts:114` | truthy check only | queryItem prop / `queryConfig` param | JSAPI popup title: same `:185` fallback, first in the `\|\|`, to `RT/query-result.tsx:987` and `RT/result-feature-layer-popup.ts:274,296` (outside-repo terminal); text `RT/query-task-list.tsx:120-121`; filename `export-utils.ts:63`; Table name `view-in-table-action.tsx:331-343`. Does not reach the `:1015` sink (same reason as `name`) | value not entity-encoded in this repo on the title fallback; `sanitizeFilename` on the export path only | falsy falls through to `jimuFieldName` then `name` (`RT/query-task-list.tsx:120-132`) |
| shortId (duplicate) | `S/query-item-builders.ts:115` | truthy check only | `props.config` `url-consumption-manager.ts:58`; queryItem prop; app store `HSR:186-191` | URL: `URLSearchParams.has/get` key `url-consumption-manager.ts:85-98`, `HSR:433`; `urlParams.delete(key)` + `history.replaceState` `hash-utils.ts:50,27-32`; CustomEvent detail `query-execution-handler.ts:1055-1066` | does not reach an HTML sink; tooltip text `RT/query-task.tsx:1534-1537` | `trim() !== ''` filters `url-consumption-manager.ts:60`, `HSR:190`, `RT/query-task.tsx:1524-1525`; `hash-utils.ts:44` |
| isSpatialResultDefault | `S/setting.tsx:176` (remove), `:201-203` (add), `:221` (clear siblings) | exclusivity per `dataSourceId` `:214-226` | queryItem prop | boolean gate `RT/query-task.tsx:1117`; selects `layerDefaultConfigs` and `layerDefaultConfigIds` (`:1118-1122`) | does not reach a sink | truthy check |

## Trace 2: validation in versus out

| key | validation in | validation out | gap | trust statement in panel code |
|---|---|---|---|---|
| queryItems (order) | none (`S/setting.tsx:231-233` hands the array through) | runtime re-sorts by `order` (`RT/query-task-list.tsx:55-78`) | drag order is overridden wherever `order` is set | none found in the B2/B3/B6/B7/B8 handlers: `grep -n "trust\|builder" S/query-item-list.tsx` hits only `:3` (the `jimu-for-builder` import) and `:125,:135` (comments on the copy-to-widget handler, CFG-11); the same grep over `S/setting.tsx:141-233` exits 1; control: `grep -n "r028"` finds comments at `S/query-item-list.tsx:48,104,120` |
| name (duplicate) | none; `"undefined (Copy)"` possible when source `name` is unset (`S/query-item-builders.ts:113`) | `'Query Result'` fallback at `RT/popup-render-utils.ts:185` when both alias and name are falsy | a duplicated item's name is a builder string handed to the JSAPI popup title (`RT/query-result.tsx:987`, `RT/result-feature-layer-popup.ts:296`) without encoding in this repo | none found |
| searchAlias (duplicate) | truthy check then `_copy` suffix (`S/query-item-builders.ts:114`) | falsy fallthrough at `RT/query-task-list.tsx:120` | same as `name` on the JSAPI title path | none found |
| shortId (duplicate) | truthy check then `_copy` suffix (`S/query-item-builders.ts:115`) | `trim() !== ''` filters at three read sites | duplicate always yields a distinct key from the source; the pair `x` and `x_copy` are both matched by `URLSearchParams.has` independently, so the loop at `url-consumption-manager.ts:84-90` picks the first in array order that the URL carries | none found |
| configId, outputDataSourceId | generated from `Math.random()` (`S/query-item-list.tsx:90`, `S/query-item-builders.ts:112`); no uniqueness check against existing items (I did not find one: pattern `configId ===` in `S/query-item-list.tsx` has no hits; control `WCM:414`) | `===` compares only | none recorded beyond the absence of a uniqueness check | none found |
| isSpatialResultDefault | exclusivity enforced in `updateQueryItem` (`:214-226`) and reassignment on remove (`:172-178`) | truthy gate | duplicate of a default item transfers the default to the copy (sequence at `:196-204` then `:215-226`) | none found |

## Config that travels

| # | what | from | to |
|---|---|---|---|
| X6 | this widget's `outputDataSourceId` handed to the framework removal popup | `S/setting.tsx:156` state, `:924-931` `dataSourceId={this.state.dsToRemove}` | `jimu-ui` `DataSourceRemoveWarningPopup` (outside the repo) |

The duplicate's suffixed `shortId` also travels at runtime by R1 and R2 and the `name`/`searchAlias` pair by
R6 and R8; those rows are owned by CFG-03 and are cited above at their lines.

## Files on this path

- widgets/query-simple/src/setting/query-item-list.tsx
- widgets/query-simple/src/setting/query-item-builders.ts
- widgets/query-simple/src/setting/query-item-main-mode.tsx
- widgets/query-simple/src/setting/setting.tsx
- widgets/query-simple/src/setting/query-item-setting.tsx
- widgets/query-simple/src/setting/translations/default.ts
- widgets/query-simple/src/config.ts
- widgets/query-simple/config.json
- widgets/query-simple/src/runtime/widget.tsx
- widgets/query-simple/src/runtime/query-task-list.tsx
- widgets/query-simple/src/runtime/query-task-list-inline.tsx
- widgets/query-simple/src/runtime/query-task.tsx
- widgets/query-simple/src/runtime/query-task-label.tsx
- widgets/query-simple/src/runtime/query-task-form.tsx
- widgets/query-simple/src/runtime/query-result.tsx
- widgets/query-simple/src/runtime/query-result-item.tsx
- widgets/query-simple/src/runtime/popup-render-utils.ts
- widgets/query-simple/src/runtime/result-feature-layer-popup.ts
- widgets/query-simple/src/runtime/query-utils.ts
- widgets/query-simple/src/runtime/query-execution-handler.ts
- widgets/query-simple/src/runtime/hash-utils.ts
- widgets/query-simple/src/runtime/managers/url-consumption-manager.ts
- widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx
- widgets/query-simple/src/utils/export-utils.ts
- widgets/query-simple/src/data-actions/view-in-table-action.tsx
- widgets/helper-simple/src/runtime/widget.tsx
- widgets/shared-code/mapsimple-common/widget-config-manager.ts
- widgets/shared-code/mapsimple-common/token-renderer.ts

## Debug tags on this path

No `debugLogger` call exists in the two setting files: `grep -n "debugLogger" S/setting.tsx S/query-item-list.tsx`
exit 1; control: `grep -c "debugLogger" RT/hash-utils.ts` = 6. Runtime tags seen on the consumer half:

- `HASH-EXEC`: `urlconsumption-exit-no-query-items`, `urlconsumption-exit-no-shortids`
  (`url-consumption-manager.ts:41,64`); `querytask-calling-onhashparameterused`,
  `querytask-onhashparameterused-called`, `querytask-hash-query-executed-event-dispatched`
  (`query-execution-handler.ts:1026,1045,1069`); `helpersimple-checkurl-shortid-match-detected`,
  `helpersimple-hash-query-executed-received` (`HSR:439,557`).
- `HASH`: `removeHashParam` (`hash-utils.ts:54`).
- `HASH-FIRST-LOAD`: `matchingQueryIndex-calculation-complete`, `getQuerySelection-matched-item`
  (`query-task-list.tsx:189,229`).
- `TASK`: `hash-query-executed-notifying-parent` (`query-execution-handler.ts:1035`).
- `SETTINGS`: `singletonConfigRead` from `query-task-form` (`query-task-form.tsx:119`).
- `POPUP`: `popup-title-rendered` (`result-feature-layer-popup.ts:277`).
- `SPATIAL`: `spatial-query-results-summary` (`query-task.tsx:1139`).
- Event name: `querysimple-hash-query-executed` (`query-execution-handler.ts:54`).

## Related flows

- CFG-01: shared write plumbing (`S/setting.tsx:97-116`), `getAllDataSources`, and B51, the data source
  pick that performs the first write for an item started by B2.
- CFG-03: owns `name`, `searchAlias`, `shortId`, `order`; this doc covers only the duplicate suffixing of
  the first three and the runtime `order` sort that reorders B7's result.
- CFG-06: `isSpatialResultDefault` checkbox (B86) and the same exclusivity block at `S/setting.tsx:214-226`.
- CFG-11: copy-to-widget (B5) applies the same suffix scheme through `S/query-copy-utils.ts:45-46`.
- CFG-12: HelperSimple's `managedWidgetId` and its read of the managed widget's `shortId`s.
- FLOW-06-URL-HASH: runtime hash consumption that the duplicated `shortId` participates in.
- FLOW-07-SETTINGS: the settings panel as a whole.
- FLOW-10-SPATIAL-QUERY-EXECUTION: consumer of `isSpatialResultDefault` at `RT/query-task.tsx:1117`.
- FLOW-13-POPUP-RENDERING: the `resolvePopupTitle` fallback chain.
- FLOW-16-VIEW-IN-TABLE and FLOW-17-EXPORT: the `searchAlias`/`name` travel rows.
