# CFG-04: Attribute filter and SQL expression

Configuration flow for the Attribute Filter section of a query item in the QuerySimple settings
panel: the section switch, the label and description, the jimu SQL expression builder, the
render-time re-sync of the stored expression, and the typeahead suggest limits. Each walk runs
from the builder's control to the runtime consumer, ending at the line where the value becomes a
`where` string, a `LIKE` pattern, or a query parameter. Written 2026-09-12 against pinned head
c9ab15d for the AI code review (assessment mode). Facts and anchors only.
Updated for r028.170 (2026-12-07): the text case step and B67 `textCaseMode` are current to that release;
other line anchors are as of the pinned head. r028.171 added B67 step 6 (the text case check under the dropdown); its
file references carry no line numbers.

Path prefixes: `S/` = `widgets/query-simple/src/setting/`, `RT/` = `widgets/query-simple/src/runtime/`,
`C` = `widgets/query-simple/src/config.ts`, `D` = `widgets/query-simple/src/default-query-item.ts`,
`WCM` = `widgets/shared-code/mapsimple-common/widget-config-manager.ts`.

## Purpose

Answer, from the config side, what a builder-chosen field name, operator, or static value in
`sqlExprObj` passes through before it reaches `dataSourceUtils.getArcGISSQL(...).sql`, the
text case step (r028.170, `textCaseMode`), `query.where`, and the suggest `LIKE` clause. Also record which parts
of the expression object are chosen in the builder and which are filled by the end user at runtime,
and where the four suggest keys land.

## Entry points

| Op | Control | file:line |
|---|---|---|
| B60 | Switch in the section title (`TitleComponent`), toggles `useAttributeFilter` | `S/attribute-filter.tsx:81-83`, Switch at `S/titleComponent.tsx:20` |
| B61 | TextInput "Label", `onAcceptValue` | `S/attribute-filter.tsx:88-96` |
| B62 | Button "SQL expression builder" opens `SqlExpressionBuilderPopup`; popup `onChange` | button `S/attribute-filter.tsx:99-107`, popup `:174-180` |
| B62a | Render-time re-sync inside the `DataSourceComponent` render prop (no user action) | `S/attribute-filter.tsx:164-172` |
| B63 | TextArea "Description", `onAcceptValue` | `S/attribute-filter.tsx:122-129` |
| B64 | Switch "Enable suggest" | `S/attribute-filter.tsx:132-135` |
| B65 | NumericInput `suggestMinChars`, `onAcceptValue` | `S/attribute-filter.tsx:139-148` |
| B66 | NumericInput `suggestLimit`, `onAcceptValue` | `S/attribute-filter.tsx:151-160` |
| B67 | Select "Text case of the data" (`textCaseMode`), r028.170. Row `:137-152`, help text `:153-161` | `S/attribute-filter.tsx:137-161` |

The section is mounted from `S/query-item-main-mode.tsx:401-406` with `onPropertyChanged={updateProperty}`
and `onQueryItemChanged={updateItem}`, and is skipped when `currentItem.spatialOnly` is true (`:399`).

## Shared write plumbing (referenced, owned by CFG-01)

- `updateProperty` (`S/query-item-main-mode.tsx:190-198`): `value == null` removes the key with
  `queryItem.without(prop)`, otherwise `queryItem.set(prop, value)`, then `onQueryItemChanged(index, newItem, dsUpdateRequired)`.
- `updateItem` (`S/query-item-main-mode.tsx:200-202`): passes a whole replacement item.
- Both land in `setting.tsx` `updateQueryItem` (`S/setting.tsx:210-229`), which sets the item at
  `index` (`:212`) and calls `updateConfigForOptions(['queryItems', queryItems, { dsUpdateRequired }])`
  (`:228`). `updateConfigForOptions` (`S/setting.tsx:97-116`) does `config.set(key, value)` (`:103`)
  and, when `dsUpdateRequired`, rebuilds `useDataSources` and the output data source JSONs (`:100-112`).
- Rebind (B11a) rewrites `sqlExprObj` for every item on the old data source at `S/rebind-utils.ts:291`
  through `remapSqlExpression` (`:222-236`), which deep-clones with `JSON.parse(JSON.stringify(...))`
  (`:228`) and clears `cloned.sql = ''` and `cloned.displaySQL = ''` (`:232-233`). See CFG-01 for the
  rebind write site (`S/rebind-utils.ts:283-331`).

## Walk

### B60: toggle `useAttributeFilter`

1. Control: `<Switch checked={enabled} onChange={onChange} />` at `S/titleComponent.tsx:20`,
   with `onChange={(e) => { onPropertyChanged('useAttributeFilter', e.target.checked) }}` at `S/attribute-filter.tsx:82`.
2. Validation on write: I did not find a transformation between the event and the write; the value is
   `e.target.checked` (boolean). Pattern check below under Trace 2.
3. Config write: `useAttributeFilter` via `updateProperty` (`S/query-item-main-mode.tsx:190-198`).
4. Runtime read: queryItem prop. `RT/query-task-form.tsx:117` reads the item through
   `widgetConfigManager.getQueryItemByConfigId(widgetId, configId)` (`WCM:413-415`, a `.find` on
   `config.queryItems`), merged with defaults at `:125` (`D:16` default `true`), destructured at `:140`.
   `RT/query-utils.ts:551` destructures it from the `queryItem` argument of `generateQueryParams` (`:531-538`).
5. Consumer and effect: `RT/query-utils.ts:583`
   `where: (useAttributeFilter && sqlExpr?.sql) ? dataSourceUtils.getArcGISSQL(sqlExpr, outputDS).sql : '1=1'`
   and `:584` `sqlExpression: (useAttributeFilter && sqlExpr?.sql) ? sqlExpr : null`. A falsy value
   yields the literal `'1=1'`. UI gate: `showAttributeFilter = useAttributeFilter && sqlExprObj != null`
   at `RT/query-task-form.tsx:1056` and `RT/query-task.tsx:1318`.

### B61, B63: `attributeFilterLabel`, `attributeFilterDesc`

1. Controls: TextInput `onAcceptValue` at `S/attribute-filter.tsx:94`; TextArea `onAcceptValue` at `:128`.
2. Validation on write: `handleLabelChanged` (`:56-62`) writes `null` when `value === defaultValue`
   (the i18n string `attributeFilter`), otherwise the value as received. The description write at `:128`
   is `onPropertyChanged('attributeFilterDesc', value)` with no intermediate step.
3. Config write: `attributeFilterLabel` (removed by `updateProperty` when `null`), `attributeFilterDesc`.
4. Runtime read: `RT/query-task-form.tsx:155,157` (label defaults to `getI18nMessage('attributeFilter')`).
5. Consumer: UI text in the form. These two keys do not reach a where-string on this path; their sink
   half is UI text and the framework translation export (`T/builder-operations.ts:43-46` per config-writes
   T22, not re-read here).

### B62 and B62a: `sqlExprObj` (the SQL walk)

**Entry (B62).** `SqlExpressionBuilderPopup` (`S/attribute-filter.tsx:174-180`, imported from
`jimu-ui/advanced/sql-expression-builder` at `:15`) receives `dataSource={ds}` and
`expression={currentItem.sqlExprObj}`, and calls `onChange={(expr) => { handleSqlExpressionChanged(expr) }}` (`:179`).
The popup body is framework code and is not read here. The panel shows the derived SQL text in a
`readOnly` TextArea at `:109-119` whose value is `dataSourceUtils.getArcGISSQL(currentItem.sqlExprObj, dataSource).displaySQL ?? ''` (`:114`);
the builder does not type SQL text into this panel.

**Entry (B62a).** Inside the `DataSourceComponent` render prop (`:164-172`): when `currentItem.sqlExprObj`
is set (`:167`), `getArcGISSQL(currentItem.sqlExprObj, ds)` is recomputed (`:168`) and, if its `displaySQL`
differs from the stored `sqlExprObj.displaySQL` (`:169`), `handleSqlExpressionChanged(Object.assign({}, currentItem.sqlExprObj, sqlResult) as any)`
fires during render (`:170`). The comment at `:166` reads `// check if timezone is changed`. This is a
config write with no click.

**Handler.** `handleSqlExpressionChanged` (`:76-92`), reworked in r028.170:
- `:77` `const nextSqlExprObj = sqlExprObj?.parts?.length > 0 ? sqlExprObj : null`. This is the only
  condition applied to the object; part contents (`jimuFieldName`, `operator`, `valueOptions.value`)
  are not read by this function.
- `:78-79` the field names in the old and new expressions are read with `readExpressionFields`
  (`:66-74`, a wrapper over `getJimuFieldNamesBySqlExpression` from `jimu-ui/basic/sql-expression-runtime`
  that returns `[]` instead of throwing).
- `:87` the item is built by `buildItemForSqlExpressionChange` (`S/query-item-builders.ts:130`): it sets
  `sqlExprObj`, rebuilds `useDataSource` with the four id keys from the existing `useDataSource` and the
  new `fields`, and, when `haveQueryFieldsChanged(prevFields, nextFields)` is true, sets
  `textCaseMode: 'mixed'`.
- `:88-90` when the field sets differ, logs `text-case-mode-set` with reason `fields-changed`.
- `:91` `onQueryItemChanged(newItem, true)`, so `dsUpdateRequired` is true and `useDataSources` is rebuilt
  (`S/setting.tsx:100-112`).
- The render-time re-sync (B62a) calls the same handler. The fields do not change then, so no mode is
  written and an item with no saved mode stays without one.

**Config write.** `sqlExprObj` (type `SqlExpression`, `C:139`) and `useDataSource` (`C:130`) through
`updateItem` and `updateQueryItem` (`S/setting.tsx:210-229`).

**What is builder-chosen versus end-user-filled.** From the reads on the runtime side:
- Builder-chosen, stored in config: `parts[i].jimuFieldName` / `fieldName` (read at `RT/suggest-utils.ts:166,214`,
  `RT/query-task.tsx:135` via `getClauseFieldName`), `parts[i].operator` (`RT/suggest-utils.ts:167,219`),
  `parts[i].displayType` (`:162`; `'USE_ASK_FOR_VALUE'` marks a clause the end user fills), `valueOptions.source`
  / `sourceType` and `dataSource.source` (`:157-159`; a value source other than `USER_INPUT` marks a
  dropdown clause), `logicalOperator` (`:185`), static `valueOptions.value` on clauses whose `displayType`
  is not `USE_ASK_FOR_VALUE` (`:169-172`), and the cached strings `sql` and `displaySQL` (`S/rebind-utils.ts:232-233`).
- End-user-filled at runtime: `valueOptions.value` on the ask-for-value clauses. `RT/query-task-form.tsx:1418-1424`
  renders jimu `SqlExpressionRuntime` with `expression={attributeFilterSqlExprObj}` and
  `onChange={handleSqlExprObjChange}`; the handler (`:825`) stores the new object with
  `setAttributeFilterSqlExprObj(sqlObj)` (`:885`) and an effect copies state into
  `attributeFilterSqlExprObjRef` (`:595-596`). A URL hash value is written into
  `parts[0].valueOptions.value` at `:471` (`sqlExprObj.setIn(['parts', '0', 'valueOptions', 'value'], initialInputValue)`);
  that value originates from the URL (FLOW-02), not config.

**Runtime read.** `RT/query-task-form.tsx:117` (singleton `getQueryItemByConfigId`, `WCM:413-415`; the
config is registered from `RT/widget.tsx:120,443,583` and unregistered at `:493`), merged with
`DEFAULT_QUERY_ITEM` at `:125` (`sqlExprObj: null` at `D:15`), destructured at `:143`, seeded into state
and ref at `:160,163`. `RT/query-task.tsx:313,1317` reads the same key from its own `currentItem`.

**Chain A, main query `where`.**
1. `RT/query-task-form.tsx:646` reads `attributeFilterSqlExprObjRef.current`; `:659`
   `sanitizeSqlExpression(currentSqlExprObj)`.
2. `sanitizeSqlExpression` (`RT/query-utils.ts:315-361`): returns the input unchanged when
   `!sqlExpr || !sqlExpr.parts` (`:316-318`). For each part where `isSqlClause(part)` (`RT/sql-clause-utils.ts:23-27`,
   `part.type === ClauseType.Single`) and `valueOptions.value !== undefined` (`:322`): a string value goes
   through `sanitizeQueryInput` (`:327`); an array or Immutable list has each `{ value: string }` entry's
   `value` passed through `sanitizeQueryInput` (`:339-348`). `sanitizeQueryInput` (`:297`) trims and
   returns `null` for empty, whitespace-only and non-string input. As of r028.170 it no longer doubles
   apostrophes; the value is escaped once, by ExB's builder in step 4. Field names, operators,
   non-string values, and clause-set parts are not touched by this function (no code path reads
   `jimuFieldName` or `operator` in `:315-361`).
3. `:682`, `:694`, or `:703` `onFormSubmit(sanitizedSqlExprObj, ...)`; `RT/tabs/QueryTabContent.tsx:398`
   wires `onFormSubmit={handleFormSubmit}` (prop typed at `:96`), which reaches
   `RT/query-execution-handler.ts` `executeQueryInternal(ctx, sqlExpr, spatialFilter, ...)` (`:130-135`)
   and `generateQueryParams(featureDS, sqlExpr, spatialFilter, currentItem as any, 1, pageSize)` (`:248`).
4. `RT/query-utils.ts:592-596` `outputDS.mergeQueryParams(currentOriginDs.getCurrentQueryParams() ?? {}, { where: ..., sqlExpression: ..., outFields: outputFields })`.
   The `where` at `:593` is `dataSourceUtils.getArcGISSQL(sqlExpr, outputDS).sql` when
   `useAttributeFilter && sqlExpr?.sql` is truthy, else `'1=1'`. `getArcGISSQL` is jimu-core; what
   enters it is the sanitized expression object and the output data source, what comes out is read as
   the `.sql` string. Its body is not audited here.
5. `:599-648` text case step (r028.170, replaces the unconditional `LOWER` regex of r017.39).
   `resolveTextCaseMode(queryItem.textCaseMode)` (`RT/text-case.ts:32`) returns the mode and its source
   (`saved`, `default`, `invalid`); `applyTextCaseMode(where, mode)` returns the clause to send. `mixed`
   returns ExB's clause untouched. `upper` and `lower` rewrite `LOWER(F) = '...'` and `LOWER(F) LIKE '...'`
   to the bare field with the whole literal cased, skipping quoted text; `IN`, `NOT IN`, `<>`, `NOT LIKE`
   and `N'...'` stay wrapped. A query with no saved `textCaseMode` runs as `upper`. Logs
   `text-case-applied` on every attribute search, and `sql-optimized` when the clause changed, then
   `mergedQueryParams.where = sent` (`:647`). An invalid saved value runs as `upper` and logs
   `BUG-TEXT-CASE-INVALID-MODE` at BUG level. See FLOW-02 for the full step.
6. `:660-668` spreads `mergedQueryParams` into `queryParams`; the function returns it after the pageSize cap (`:665`).
7. `RT/query-execution-handler.ts:296` passes `queryParams.where || '1=1'` as `whereClause` to `executeDirectQuery`.
8. Terminal: `RT/direct-query.ts:129` `query.where = whereClause`, sent by `featureLayer.queryFeatures(query)`
   at `:151`; and, when the service flags truncation, `:185` `countQuery.where = whereClause` for
   `featureLayer.queryFeatureCount(countQuery)` at `:187`.

**Chain B, suggest `LIKE` (field name and fixed clauses from config, typed value from the end user).**
1. `RT/query-task-form.tsx:188-191` `detectFreeFormInput(sqlExprObj)` on the config object (not the
   runtime state).
2. `detectFreeFormInput` (`RT/suggest-utils.ts:137-201`): returns `isFreeForm: false` when parts are
   missing or empty (`:143-145`); for the first `SINGLE` part that is free-form and either has no
   `displayType` or `displayType === 'USE_ASK_FOR_VALUE'` (`:161-164`), takes
   `fieldName = part.jimuFieldName || part.fieldName || null` (`:166`) and `operator` (`:167`); every other
   part with a `displayType` goes through `partToWhereClause` (`:171`), and the returned clauses are joined
   with `sqlExprObj.logicalOperator || 'AND'` (`:185-188`) into `additionalWhere`.
3. `partToWhereClause` (`:213-265`): `fieldName = part.jimuFieldName || part.fieldName` (`:214`); returns
   `null` when field or value is missing (`:216`), when `!isValidFieldName(fieldName)` (`:217`,
   `RE_VALID_FIELD_NAME = /^[A-Za-z_][\w.]*$/` at `:25`, tested at `:28-30`), or when `operator` is missing
   (`:220`). Array values reduce to `rawValue[0]?.value ?? rawValue[0]` (`:227-229`), objects to
   `value.value ?? value.label ?? String(value)` (`:230-232`). String operators: `String(value).replace(/'/g, "''")`
   (`:237`), then one of the six templates at `:239-244` (for example `` `${fieldName} LIKE '%${escapedValue}%'` `` at `:241`);
   unknown string operators return `null` (`:245`). Number operators: `Number(value)` with `isNaN` reject
   (`:251-252`), then the six templates at `:254-259`; unknown return `null` (`:260`). Any other operator
   prefix returns `null` (`:264`). The `fieldName` is interpolated as captured after the regex test.
4. `RT/query-task-form.tsx:193-207` builds `suggestConfig` and passes `fieldName`, `operator`,
   `additionalWhere` into `useSuggest`. `RT/useSuggest.ts:195` `isActive = config.enabled && isFreeFormInput && !!originDS && !!fieldName`.
   The typed value is captured from a capture-phase `input` listener on the `SqlExpressionRuntime` container
   (`:241-268`), dropped when `typedValue.length < config.minChars` (`:258-261`), and after the debounce
   (`:293`, `:360`) and a cache check (`:295-308`, `filterCachedSuggestions` at `RT/suggest-utils.ts:88-116`)
   goes to `fetchSuggestions({ originDS, fieldName, operator, query: state.query, limit: config.fetchLimit, signal, additionalWhere })` (`:317-325`).
5. `fetchSuggestions` (`RT/suggest-utils.ts:284-385`): `:288` `if (!isValidFieldName(fieldName))` logs
   `fetch-rejected` and returns `[]`. `:327` `escapedQuery = query.replace(/'/g, "''").toUpperCase()` on the
   end user's typed string. `:329-340` chooses the pattern by operator: `'%V%'` for CONTAINS and
   DOES_NOT_CONTAIN, `'%V'` for ENDS_WITH, `'V%'` otherwise. `:341` `` where = `UPPER(${fieldName}) LIKE ${likePattern}` ``.
   `:344-346` `` where = `(${where}) AND (${additionalWhere})` `` when fixed clauses exist.
6. Terminal: `:357` `queryObj.where = where`; `:358` `queryObj.outFields = [fieldName]`; `:361` `queryObj.num = limit`;
   `:362` `` queryObj.orderByFields = [`${fieldName} ASC`] ``; `:364` `featureLayer.queryFeatures(queryObj)`.
   Results are read back by `feature.attributes[fieldName]` (`:373`).

### B67: `textCaseMode`

What it is: how the query's text search is cased before it is sent (FLOW-02, Text Case Step). Type
`TextCaseMode = 'upper' | 'lower' | 'mixed'` (`C:131`), optional on the query item (`C:140`). Never in
`DEFAULT_QUERY_ITEM`, because defaults are spread over every query at runtime and a default would reach
queries that never saved one.

| Value | Meaning |
|---|---|
| `mixed` | ExB's `LOWER(F) = 'value'` clause is sent untouched. Always correct. Slower on large non-hosted layers |
| `upper` | Bare field, value uppercased. Correct only when stored values are uppercase |
| `lower` | Bare field, value lowercased. Correct only when stored values are lowercase |
| absent | Runs as `upper`, exactly as before r028.170. Every query saved before r028.170 has none |
| anything else | Runs as `upper`, and logs `BUG-TEXT-CASE-INVALID-MODE` on every search |

1. Control: `Select` labelled "Text case of the data" with options "Mixed case (always correct)",
   "All uppercase (faster)", "All lowercase (faster)" (`S/attribute-filter.tsx:137-152`), and a help text
   row (`:153-161`). It is inside the section's collapse, so it shows whenever the Attribute filter section
   is open; it does not depend on the layer. It has no effect on layers that are not case sensitive
   (ArcGIS Online hosted layers), because ExB sends the bare field for those. The shown value is
   `resolveTextCaseMode(currentItem.textCaseMode).mode` (`:95`), so a query with no saved mode shows
   "All uppercase (faster)" without saving anything.
2. Validation on write: none beyond the three options.
3. Config write, when a mode is written (author actions only; opening a query writes nothing):

| When | Value | `text-case-mode-set` reason | Where |
|---|---|---|---|
| The author picks a value in the dropdown | the picked mode | `author` | `S/attribute-filter.tsx:143-146` |
| The set of field names in the filter changes (every field counts) | `mixed` | `fields-changed` | `S/query-item-builders.ts:130` via `S/attribute-filter.tsx:87-90` |
| New query | `mixed` | `new-query` | `S/query-item-builders.ts:47` (FLOW-07, CFG-02) |
| Different data source picked | `mixed` | `data-source-changed` | `S/query-item-builders.ts:70` (CFG-02) |
| Rebind | `mixed` | `rebind` | `S/rebind-utils.ts:285` (FLOW-12) |
| Duplicate, copy to widget | the source's value, including none | none logged | CFG-11 |

4. Runtime read: `generateQueryParams` reads `queryItem.textCaseMode` (`RT/query-utils.ts:610`) through
   the `queryItem` argument, as it does `sqlExprObj`.
5. Consumer: `applyTextCaseMode` (`RT/text-case.ts`), FLOW-02.
6. r028.171: under the dropdown, `TextCaseAdvice` (`S/text-case-advice.tsx`) checks the query's data when the
   filter is opened and shows nothing, a warning, a suggestion, "Could not check" or "Nothing to check". It
   writes no config. Its switch button calls the same `onPropertyChanged('textCaseMode', mode)` as the
   dropdown, logging reason `advice`. Detect forgets the layer's remembered counts and checks again. The
   count clauses are `F <> UPPER(F)`, `F <> LOWER(F)` and `F IS NOT NULL`, built in `RT/text-case-detect.ts`
   with a field name validated by `isValidFieldName` (`RT/field-name.ts`) and no user value, sent against the
   whole layer by `S/text-case-count.ts`. Full description: FLOW-07, Text case check.

### B64, B65, B66 and the defaults-only key: `enableSuggest`, `suggestMinChars`, `suggestLimit`, `suggestFetchLimit`

1. Controls: Switch `:134` `onPropertyChanged('enableSuggest', e.target.checked)`; NumericInput `:146`
   `onPropertyChanged('suggestMinChars', value)` with props `min={1} max={10} step={1}` (`:142-144`);
   NumericInput `:158` `onPropertyChanged('suggestLimit', value)` with `min={1} max={50} step={1}` (`:154-156`).
   The `min`/`max` props are passed to the jimu `NumericInput`; whether the component clamps before
   `onAcceptValue` is framework behavior not read here.
2. Validation on write: I did not find any step between the control event and `onPropertyChanged` for the
   three keys (the three calls are single-expression arrow functions at `:134`, `:146`, `:158`).
3. Config write: the three keys via `updateProperty`. `suggestFetchLimit` has no write site:
   `grep -rnw "suggestFetchLimit" widgets/query-simple/src/setting widgets/query-simple/src/tools widgets/helper-simple/src/setting`
   returned exit 1 with no lines; positive control `grep -rnw "suggestLimit"` over the same three
   directories returned 5 lines. Outside those directories the key appears at `C:196`, `D:65`, and
   `RT/query-task-form.tsx:197,199` only (`grep -rnw "suggestFetchLimit" widgets/`, test files excluded by path).
4. Runtime read: `RT/query-task-form.tsx:193-199` `suggestConfig = { enabled: currentItem.enableSuggest ?? false, minChars: currentItem.suggestMinChars ?? 2, limit: currentItem.suggestLimit ?? 10, fetchLimit: currentItem.suggestFetchLimit ?? 50, debounceMs: 300 }`
   (typed by `UseSuggestConfig` at `RT/useSuggest.ts:25-36`).
5. Consumers: `enabled` gates `isActive` (`RT/useSuggest.ts:195`); `minChars` compared with `<` at `:258`;
   `limit` bounds the client-side slice at `:296` (cache path) and `:348` (`results.slice(0, config.limit)`);
   `fetchLimit` is passed as `limit` at `:322`, compared at `:334,344` for `isComplete`, and becomes the
   query parameter `queryObj.num = limit` at `RT/suggest-utils.ts:361`. I did not find a bound applied to
   `fetchLimit` between `:197` and `:361` (pattern `fetchLimit` in `RT/useSuggest.ts` matches `:33,322,334,344`, all reads).

## Trace 1: config to sink or query

| key | written at | validation on write | read via | terminal use and line | quoting or escaping on the chain | runtime guard |
|---|---|---|---|---|---|---|
| `sqlExprObj` | `S/attribute-filter.tsx:67` (B62 popup `onChange` `:179`); `:170` render-time re-sync (B62a); rebind `S/rebind-utils.ts:291` | `sqlExprObj?.parts?.length > 0 ? sqlExprObj : null` (`:66`); part contents not read by the handler; rebind clears `sql`/`displaySQL` (`S/rebind-utils.ts:232-233`) | queryItem via singleton `getQueryItemByConfigId` (`RT/query-task-form.tsx:117`, `WCM:413-415`); destructured `:143`; `RT/query-task.tsx:1317` | Chain A: `RT/direct-query.ts:129` `query.where = whereClause`, `:185` `countQuery.where`. Chain B: `RT/suggest-utils.ts:357` `queryObj.where`, `:358` `outFields = [fieldName]`, `:362` `` orderByFields = [`${fieldName} ASC`] ``, `:364` `queryFeatures` | Chain A: `sanitizeQueryInput` (`RT/query-utils.ts:297`, trim only since r028.170) on string values of `SINGLE` clauses only; `getArcGISSQL(...).sql` (`:593`, framework), which escapes each value once; `textCaseMode` rewrite (`:599-648`, r028.170; casing only, no quoting added or removed). Chain B: `RE_VALID_FIELD_NAME` (`RT/suggest-utils.ts:25`) at `:217,288`; `'` doubled at `:237` (fixed values) and `:327` (typed value, also upper-cased); `Number()`/`isNaN` at `:251-252`; unknown operators `null` | default `null` (`D:15`); `useAttributeFilter && sqlExprObj != null` (`RT/query-task-form.tsx:1056`, `RT/query-task.tsx:1318`); `sqlExpr?.sql` falsy yields `'1=1'` (`RT/query-utils.ts:583`); `detectFreeFormInput` returns `isFreeForm: false` on missing parts (`RT/suggest-utils.ts:143-145`) |
| `textCaseMode` | `S/attribute-filter.tsx:146` (author picks); `S/query-item-builders.ts` (`:59` new query, `:80` different data source, `:149` fields changed); `S/rebind-utils.ts:285` (rebind); duplicate and copy carry the source value | one of three options in the Select; none otherwise | queryItem passed to `generateQueryParams` (`RT/query-utils.ts:610`) | `RT/query-utils.ts:647` `mergedQueryParams.where = sent` | whole literal cased, quoted text skipped (`RT/text-case.ts`); no quoting change | absent runs as `upper`; invalid runs as `upper` with a BUG log; not in `DEFAULT_QUERY_ITEM` |
| `useDataSource.fields` (derived) | `S/attribute-filter.tsx:77` from `getJimuFieldNamesBySqlExpression` (`:68`) | none in this file; the list is framework-derived from `sqlExprObj` | `useDataSources` rebuilt by `S/setting.tsx:100-112` | widget JSON `useDataSources[].fields` (CFG-01 owns the sink) | n/a | n/a |
| `useAttributeFilter` | `S/attribute-filter.tsx:82` | none found (boolean from Switch) | `RT/query-task-form.tsx:140`; `RT/query-utils.ts:551` | SQL gate `RT/query-utils.ts:583-584`; UI gate `RT/query-task-form.tsx:1056`, `RT/query-task.tsx:1318` | n/a | default `true` (`D:16`); truthy |
| `attributeFilterLabel` | `S/attribute-filter.tsx:94` via `handleLabelChanged` `:56-62` | `null` when equal to the i18n default, else as received | `RT/query-task-form.tsx:155` | UI text | n/a on this path | i18n fallback `:155` |
| `attributeFilterDesc` | `S/attribute-filter.tsx:128` | none found | `RT/query-task-form.tsx:157` | UI text | n/a on this path | none found on this path |
| `enableSuggest` | `S/attribute-filter.tsx:134` | none found (boolean) | `RT/query-task-form.tsx:194` | gate `RT/useSuggest.ts:195` | n/a | `?? false` (`:194`, `D:62`) |
| `suggestMinChars` | `S/attribute-filter.tsx:146` | `min={1} max={10}` props (`:142-144`); clamping not read | `RT/query-task-form.tsx:195` | `typedValue.length < config.minChars` (`RT/useSuggest.ts:258`) | n/a | `?? 2` (`:195`, `D:63`) |
| `suggestLimit` | `S/attribute-filter.tsx:158` | `min={1} max={50}` props (`:154-156`); clamping not read | `RT/query-task-form.tsx:196` | `results.slice(0, config.limit)` (`RT/useSuggest.ts:348`; cache path `:296`) | n/a | `?? 10` (`:196`, `D:64`) |
| `suggestFetchLimit` | no write site (grep above) | n/a | `RT/query-task-form.tsx:197` | query parameter `queryObj.num = limit` (`RT/suggest-utils.ts:361`) via `RT/useSuggest.ts:322` | n/a | `?? 50` (`:197`, `D:65`); no bound found (pattern `fetchLimit`) |

## Trace 2: validation in versus validation out

| key | validation in (settings) | validation out (runtime) | gap in one factual clause | trust statement in the panel code |
|---|---|---|---|---|
| `sqlExprObj` | `parts.length > 0` else `null` (`S/attribute-filter.tsx:66`). Grep `-nE "validat\|sanitiz\|escape\|trim\(\|replace\(\|test\("` on `S/attribute-filter.tsx` returned exit 1 with no lines; positive control over `S/*.ts*` matched `S/setting.tsx:260` and `S/rebind-tool.tsx:392`. | Chain A: string values trimmed (`RT/query-utils.ts:297`; no longer quote-doubled as of r028.170, ExB's builder escapes once); field names and operators pass to `getArcGISSQL` unchanged (`:593`). Chain B: field names regex-gated (`RT/suggest-utils.ts:217,288`), values quote-doubled or `Number()`-coerced (`:237,251`). | Field names and operators in `sqlExprObj` are checked by the `/^[A-Za-z_][\w.]*$/` gate on the suggest path only; on the main query path they enter `getArcGISSQL` without a check in this repo. | None in `S/attribute-filter.tsx` (`grep -niE 'builder\|admin\|trusted\|config-time\|author'` matched only `:15,105,174`, all the `SqlExpressionBuilder` identifier or its label). The runtime carries the statement: `RT/suggest-utils.ts:207-211` "fieldName is interpolated into the WHERE clause unescaped. This is safe because it comes from SqlExpression.jimuFieldName (admin config, not user input)" and `:311-320` "Three layers protect it: 1. jimuFieldName is set by Esri's SqlExpressionBuilder from the feature service field schema ... 2. The value is stored in config.json, which requires server write access to modify. 3. ArcGIS Server validates WHERE clauses against the service schema". `S/rebind-utils.ts:231` "the framework recalculates them from parts". |
| `useAttributeFilter` | none (boolean) | truthy test (`RT/query-utils.ts:583`) | none: a non-boolean value is only tested for truthiness | none |
| `attributeFilterLabel`, `attributeFilterDesc` | label: default-equality check only (`:57`); desc: none | none on this path | strings reach the form as UI text without a length or content check in the files read | none |
| `enableSuggest` | none (boolean) | truthy (`RT/useSuggest.ts:195`) | none | none |
| `suggestMinChars` | `NumericInput` `min`/`max` props (`:142-144`) | `<` comparison (`RT/useSuggest.ts:258`) | no runtime lower bound found (pattern `minChars` in `RT/useSuggest.ts` matches `:29,258,273`, all reads) | none |
| `suggestLimit` | `NumericInput` `min`/`max` props (`:154-156`) | `slice(0, config.limit)` (`:348`) | no runtime bound found (pattern `config.limit` matches `:296,345,348`) | none |
| `suggestFetchLimit` | no write site | none; passed to `queryObj.num` (`RT/suggest-utils.ts:361`) | the only value on this path is the default `50` unless the JSON is edited outside the panel | none |

## Config that travels

None recorded for this doc. Plan section 4 lists no travel row for `sqlExprObj` or the suggest keys.
The value written into `parts[0].valueOptions.value` at `RT/query-task-form.tsx:471` comes from the URL
hash (FLOW-02), not from config, and is out of scope here.

## Files on this path

- `widgets/query-simple/src/setting/attribute-filter.tsx`
- `widgets/query-simple/src/setting/titleComponent.tsx`
- `widgets/query-simple/src/setting/query-item-main-mode.tsx`
- `widgets/query-simple/src/setting/query-item-setting.tsx`
- `widgets/query-simple/src/setting/setting.tsx`
- `widgets/query-simple/src/setting/rebind-utils.ts`
- `widgets/query-simple/src/config.ts`
- `widgets/query-simple/src/default-query-item.ts`
- `widgets/shared-code/mapsimple-common/widget-config-manager.ts`
- `widgets/query-simple/src/runtime/widget.tsx` (singleton register and unregister lines only)
- `widgets/query-simple/src/runtime/query-task-form.tsx`
- `widgets/query-simple/src/runtime/query-task.tsx`
- `widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx`
- `widgets/query-simple/src/runtime/query-execution-handler.ts`
- `widgets/query-simple/src/runtime/query-utils.ts`
- `widgets/query-simple/src/runtime/sql-clause-utils.ts`
- `widgets/query-simple/src/runtime/direct-query.ts`
- `widgets/query-simple/src/runtime/suggest-utils.ts`
- `widgets/query-simple/src/runtime/useSuggest.ts`
- `widgets/shared-code/mapsimple-common/debug-logger.ts`

Framework bodies on the path and not read: jimu-core `dataSourceUtils.getArcGISSQL`
(`S/attribute-filter.tsx:114,168`, `RT/query-utils.ts:583`), jimu-ui `SqlExpressionBuilderPopup`
(`S/attribute-filter.tsx:174`), `getJimuFieldNamesBySqlExpression` (`:68`), `SqlExpressionRuntime`
(`RT/query-task-form.tsx:1418`), `NumericInput` clamping.

## Debug tags on this path

All registered in the QuerySimple factory at `widgets/shared-code/mapsimple-common/debug-logger.ts:188-196`.

| Tag | Where on this path |
|---|---|
| `SETTINGS` | `RT/query-task-form.tsx:118` `singletonConfigRead` |
| `FORM` | `RT/query-task-form.tsx:473,649,708,838,874` (hash value set, apply, `handleSqlExprObjChange`) |
| `HASH-FIRST-LOAD` | `RT/query-task-form.tsx:459,665,677,684,698,855` |
| `TASK` | `RT/query-utils.ts:631` `text-case-applied` (`configId`, `mode`, `source`, `original`, `sent`, `changed`), `:643` `sql-optimized` (kept; only when the clause changed; original and optimized `where`), `:676` `requesting-data`; `S/query-item-builders.ts:37` `text-case-mode-set` (`configId`, `mode`, `reason`; settings side); `RT/query-execution-handler.ts:251,264` (`where` logged) |
| `BUG` | `RT/query-utils.ts:617` `BUG-TEXT-CASE-INVALID-MODE`, on every search with an invalid saved mode (always on) |
| `QUERY-PATH` | `RT/query-execution-handler.ts:281` `query-fork` (`where` logged) |
| `DIRECT-QUERY` | `RT/direct-query.ts:116` `executing` (`where`, `outFields`), `:191` `truncation-count-error` |
| `SUGGEST` | `RT/suggest-utils.ts:177,190` `detect-free-form`, `:289` `fetch-rejected`, `:348` `fetch-start` (full `where`), `:378` `fetch-success`; `RT/useSuggest.ts:210,299,339,352` |
| `REBIND` | `S/rebind-tool.tsx` (per config-writes B11a; not re-read here) |

## Related flows

- FLOW-02 (URL hash consumption): the runtime write into `parts[0].valueOptions.value` at `RT/query-task-form.tsx:471`.
- FLOW-14 (typeahead suggest): the runtime half of Chain B.
- FLOW-06 (query execution): `executeQueryInternal`, `generateQueryParams`, `executeDirectQuery`.
- CFG-01: shared write plumbing and the rebind rewrite of `sqlExprObj` (`S/rebind-utils.ts:283-331`).
- CFG-06: `sortOptions` reaches `orderByFields` on the same `generateQueryParams` call (`RT/query-utils.ts:657-661`).
- Plan cross-doc note: rebind (B11a) rewrites keys owned by this doc; the write site is documented in CFG-01.

## Disagreements with the inventories

- config-writes row B62a and the plan give the re-sync range as `:164-172` / `:166-171` / `:167-172`.
  Source read here: `DataSourceComponent` opens at `:164`, the comment is `:166`, the `if` block is
  `:167-172`, and the write call is `:170`. All three ranges contain the write.
- config-reads step 4 of Chain A names `RT/tabs/QueryTabContent.tsx handleFormSubmit`; the file passes
  `handleFormSubmit` through as a prop (`:96,153,398`) and the function body lives in
  `RT/query-execution-handler.ts` (`executeQueryInternal`, `:130-135`; `generateQueryParams` call `:248`).
- config-reads cites `RT/query-utils.ts:314-360` for `sanitizeSqlExpression`; the function is `:315-361`.
