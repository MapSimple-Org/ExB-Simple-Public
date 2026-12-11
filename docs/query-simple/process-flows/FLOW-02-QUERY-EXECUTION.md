# FLOW-02: Query Execution

## Overview

Executes feature queries against ArcGIS Feature Services. Supports two code paths:
a direct JS API path (default, via `executeDirectQuery`) and the ExB DataSource
path (via `outputDS.load`). Results are processed, merged (in accumulation mode),
and optionally trigger auto-zoom.

**Key files:**
- `query-simple/src/runtime/query-task.tsx` — orchestration (form submit → thin wrapper)
- `query-simple/src/runtime/query-submit-handler.ts` — form submit orchestration: DS destroy/recreate, hash wait (r024.130, extracted from query-task.tsx)
- `query-simple/src/runtime/query-execution-handler.ts` — core query pipeline (r024.128, extracted from query-task.tsx)
- `query-simple/src/runtime/query-utils.ts`: query parameter generation, text case step
- `query-simple/src/runtime/direct-query.ts` — direct JS API query bypass
- `query-simple/src/config.ts` — FieldsType enum, QueryItemType interface

---

## Entry Points

| Trigger | Location | Description |
|---------|----------|-------------|
| User clicks Search | `query-task.tsx:1071` | `handleFormSubmit` callback, passed to `QueryTabContent` at `query-task.tsx:1802`, which forwards it to `QueryTaskForm` as `onFormSubmit` (`tabs/QueryTabContent.tsx:398`). r028.143: the click first passes `handleSearchClick` (query-task-form.tsx), the user-activation wrapper - if blocked (`getQueryFormBlockReason`: datasource-loading / input-invalid) it announces the reason through the live region, logs FORM `search-refused` and never reaches `applyQuery`. r028.175: there is no refusal popover on this tab any more. A line of text above the boxes (`data-testid='query-blocked-line'`) says why Search will not run: "Enter a value to search" for one typed box, "Enter at least one value to search" for several (`getQueryRequiredHint` and `getQueryFormLineKey` in `block-reason-utils.ts`), shown whenever the form is blocked for empty input; the loading sentence shows there after a press while the data source is not ready. On a blocked press the line switches from `data-state='notice'` to `'alert'` (bold, outlined, no icon as of r028.176, one shake per press inside a `prefers-reduced-motion: no-preference` query) until a box has a value. The boxes' group carries `aria-describedby` pointing at the line. The CSS "Required" tag on the first clause is gone. Design: `docs/specs/QUERY_REQUIRED_MARKER_BRIEF.md`. Enter routes through the same wrapper (the old silent Enter swallow is gone). Search/Reset are aria-disabled (focusable, WCAG-contrast blocked look), never natively disabled. |
| URL hash auto-execute | `query-task.tsx:1006-1065` | The hash-value-converted listener calls `handleFormSubmitInternal` only when `pendingHashQueryRef.current` holds a query parked by the conversion wait in `executeFormSubmit` (`query-task.tsx:1029-1044`). Otherwise the form itself calls `applyQuery()` after the conversion event (`query-task-form.tsx:983-1009`), which reaches `handleFormSubmit` through `onFormSubmit`, not `handleFormSubmitInternal`. r028.143: deliberately UNGUARDED - calls `applyQuery` directly, never refused (brief P1.9; validity state can lag on this path). |
| Data action | `query-task-form.tsx:789-813` | The `dataActionFilter` effect calls `applyQuery()` whenever `dataActionFilter.where` changes (`query-task-form.tsx:811`); it reaches `handleFormSubmit` through `onFormSubmit`. r028.143: also unguarded by design, same as the hash path. |

---

## Flow Diagram

```
 User clicks Search / Hash auto-execute
      │
      ▼
 handleFormSubmit(sqlExpr, spatialFilter, runtimeZoomToSelected?)
      │   (thin wrapper → delegates to executeFormSubmit)
      │                          ← query-submit-handler.ts (r024.130)
      │
      ├── New mode + existing records + not a retry?     ← query-submit-handler.ts:146-147
      │   └── Memory workflow: purge handles, clear selection,
      │       graphics and popup, destroyDataSource(outputDS),
      │       INCREMENT_DS_RECREATION_KEY, then RETURN
      │       without executing                          ← :149-281
      │       (re-entered from handleOutputDataSourceCreated,
      │        which calls handleFormSubmit again after a
      │        300ms setTimeout)                         ← query-task.tsx:711-727
      │
      ├── Check conversion status: is
      │   sqlExpr.parts[0].valueOptions.value still a
      │   string (unconverted hash value)?               ← query-submit-handler.ts:284-287
      │   └── If so: park the query in pendingHashQueryRef,
      │       return, and wait for the converted event;
      │       a 2000ms fallback timer runs it anyway      ← :303-337
      │
      ▼
 handleFormSubmitInternal(sqlExpr, spatialFilter)     ← query-task.tsx:989
      │   (thin wrapper → delegates to executeQueryInternal)
      │                          ← query-execution-handler.ts
      │
      ├── Guard: no outputDS → store the query in
      │   pendingQueryAfterClearRef, dispatch(SET_STAGE, 0),
      │   exit                                          ← query-execution-handler.ts:160-170
      │
      ├── Capture existing records (for Add mode)    ← query-execution-handler.ts:182-228
      │   └── Snapshot accumulatedRecords before query
      │
      ├── New mode? → clearResult()                  ← query-execution-handler.ts:232-239
      │
      ├── dispatch(SET_STAGE, 2) → show "Retrieving..."  ← query-execution-handler.ts:242
      │   (r024.126: useState→useReducer)
      │
      ├── generateQueryParams(...)                   ← query-execution-handler.ts:248
      │   │                          ← query-utils.ts:541
      │   ├── Determine outFields by FieldsType:
      │   │   ├── CustomTemplate → combineFields(null, title, id, content)
      │   │   ├── SelectAttributes → combineFields(displayFields, title, id)
      │   │   └── PopupSetting → popup fieldInfos with visible !== false, + id
      │   │       (no {FIELD} token fallback here)      ← query-utils.ts:570-579
      │   │   Note: on the direct path these outFields are not used;
      │   │   executeDirectQuery computes its own via resolveOutFields
      │   │   (see below) and the handler does not pass
      │   │   queryParams.outFields to it              ← query-execution-handler.ts:293-306
      │   │
      │   ├── Build WHERE clause                     ← query-utils.ts:592-596
      │   │   └── Text case step: resolve the query's textCaseMode, apply it
      │   │       (mixed keeps ExB's LOWER() clause; upper/lower send the bare field)
      │   │                                          ← query-utils.ts:599-648
      │   │
      │   └── Cap pageSize at 1000                   ← query-utils.ts:665
      │       (caller passes featureDS.getMaxRecordCount() ?? 10000,
      │        replaced by 1000 whenever it is 1000 or more)  ← query-execution-handler.ts:246-247
      │
      ├── Query Fork (USE_DIRECT_QUERY toggle)
      │   │                          ← query-execution-handler.ts
      │   │
      │   ├── TRUE (default) ─────────────────────────┐
      │   │   executeDirectQuery(...)                  │ ← direct-query.ts:85
      │   │   ├── Get FeatureLayer from DS             │ :106-108
      │   │   ├── resolveOutFields(queryItem, layer)   │ :52-75
      │   │   ├── featureLayer.createQuery()           │ :125
      │   │   ├── Set query.outSpatialReference        │ :137-140 (r024.111)
      │   │   ├── featureLayer.queryFeatures(query)    │ :142
      │   │   ├── Set graphic.layer on each graphic    │ :150-152
      │   │   └── outputDS.buildRecord(graphic)        │ :158
      │   │       → FeatureDataRecord with domains     │
      │   │                                            │
      │   ├── FALSE (ExB path) ───────────────────────┐│
      │   │   executeQuery(widgetId, item, ds, params) ││ ← query-utils.ts:674
      │   │   └── outputDS.load(params)                ││ ← query-utils.ts:709
      │   │       ⚠ No outSpatialReference fix         ││
      │   │       ⚠ ~115 MB/query memory leak          ││
      │   │                                            ││
      │   └── .catch → service/network error handling  ← query-execution-handler.ts:314-353
      │
      ▼
 queryPromise.then(result)                           ← query-execution-handler.ts:355-356
      │
      ├── Zero results? → show alert                 ← query-execution-handler.ts:373-391
      │
      ├── exceededTransferLimit? → truncation alert  ← query-execution-handler.ts:397-413 (r028.114)
      │   (forwarded out of executeDirectQuery's .then as _directExceededTransferLimit;
      │    New-mode clearResult ran before query exec here, so the dispatch survives)
      │   r028.122: when the service flags truncation, direct-query.ts verifies with a
      │   count-only query (queryFeatureCount). The flag is suppressed if the true total
      │   equals what was returned (spurious); otherwise the EXACT true total is forwarded
      │   as _directTrueCount and the alert shows "matched {total} ... {shown} shown".
      │
      ├── Results Mode Processing                    ← query-execution-handler.ts:415-784
      │   │
      │   ├── NewSelection → recordsToDisplay = result.records
      │   │
      │   ├── AddToSelection                         ← query-execution-handler.ts:419
      │   │   └── mergeResultsIntoAccumulated(...)    ← query-execution-handler.ts:437
      │   │       → { mergedRecords, addedRecordIds, duplicateRecordIds }
      │   │       └── All duplicates? → show alert   ← query-execution-handler.ts:474-475
      │   │
      │   └── RemoveFromSelection                    (similar pattern)
      │       └── removeResultsFromAccumulated(...)
      │
      ├── (No popup-template step on this path. The direct branch sets
      │    _directDefaultPopupTemplate on the result at query-execution-handler.ts:310;
      │    no reader of that field was found in query-simple/src, see the
      │    corrections section below. _directPopupTemplate was removed in r028.163.)
      │
      ├── dispatch(SET_RESULT_COUNT) → update widget state
      │   (r024.126: useState→useReducer)             ← query-execution-handler.ts:960
      │
      ├── dispatch(SET_STAGE, 1) → show results list ← query-execution-handler.ts:966
      │   (Spinner Bypass: UI updates before zoom)
      │
      └── Auto-zoom                                  ← query-execution-handler.ts:991-1001
          ├── shouldZoom = runtimeZoomToSelected !== undefined
          │       ? runtimeZoomToSelected
          │       : (queryItem.zoomToSelected !== false)  ← query-execution-handler.ts:991-993
          │   (a runtime false wins over a config true; the form
          │    forces the runtime value to true on hash-triggered
          │    runs, query-task-form.tsx:642)
          └── zoomToRecords(recordsForZoom)           ← query-execution-handler.ts:1001
              → See FLOW-04-ZOOM.md
```

---

## Field Selection Strategy ("Field Shredder")

Only the minimum required fields are requested from the service. This avoids
fetching entire rows (which can include 50+ columns) for display of 3-5 fields.

| FieldsType | Fields Requested | Source |
|------------|-----------------|--------|
| `SelectAttributes` | displayFields + titleExpression tokens + objectId | `combineFields(displayFields, title, id)` |
| `CustomTemplate` | titleExpression tokens + contentExpression tokens + objectId | `combineFields(null, title, id, content)` |
| `PopupSetting` | Direct path: `resolvePopupOutFields` (fieldInfos with `visible === true`, then text content `{FIELD}` tokens, then all fields) + objectId. ExB path: fieldInfos with `visible !== false` + objectId, no token step | Origin DS popup info (direct-query.ts:69-70 -> query-utils.ts:92-177; ExB path query-utils.ts:570-579) |

The `CustomTemplate` and `SelectAttributes` branches use `combineFields()`
(query-utils.ts:25, called at query-utils.ts:561, :563 and direct-query.ts:61, :65),
which deduplicates and always includes the objectId field. The `PopupSetting`
branches do not call it: the ExB path filters fieldInfos and appends the id field
inline (query-utils.ts:570-579), and the direct path goes through
`resolvePopupOutFields` (query-utils.ts:92-177).

**r028.037 PopupSetting optimization:** When the popup uses text content (not a fields
table), `fieldInfos` visible filtering yields nothing (all fields marked non-visible).
`resolvePopupOutFields()` now parses the popup's title, description, and
`popupElements` text entries for `{FIELD}` tokens as a middle step before falling back
to all fields. This drops queries like Parcels from 70+ fields to ~5.

---

## Text Case Step

Experience Builder writes a case-insensitive text clause with the field wrapped:
`LOWER(FIELDNAME) = 'value'`. The function on the field stops the database from
using the field's index. r028.170 (BUG-TEXT-CASE-001) replaced the old
unconditional rewrite (the "Universal SQL Optimizer", r017.39) with a step that
depends on the query's `textCaseMode`. It runs in `generateQueryParams`
(query-utils.ts:599-648) after ExB builds the where clause. The logic itself is in
`runtime/text-case.ts`.

1. `resolveTextCaseMode(queryItem.textCaseMode)` (text-case.ts:32) returns the mode
   and where it came from: `saved`, `default` or `invalid`.
2. `applyTextCaseMode(where, mode)` (text-case.ts) returns the clause to send.
3. If the clause changed, it replaces `mergedQueryParams.where`.

| Mode | What is sent | Correct when |
|------|--------------|--------------|
| `mixed` | ExB's clause untouched: `LOWER(F) = 'value'` | Always. Slower on large non-hosted layers (about 80 ms measured on a 637,000-row layer, a lower bound) |
| `upper` | Bare field, whole value uppercased: `F = 'VALUE'` | Stored values are uppercase |
| `lower` | Bare field, whole value lowercased: `F = 'value'` | Stored values are lowercase |

**No saved mode runs as `upper`.** Every query saved before r028.170 has none, so
nothing changes for an existing app on upgrade. A new query is saved as `mixed`
(see CFG-02). An invalid saved value (hand-edited, for example `"Upper"`) also runs
as `upper`, with source `invalid`, and logs a BUG line on every search (see Log
events).

**What is rewritten.** Only `LOWER(F) = '...'` and `LOWER(F) LIKE '...'`, in `upper`
and `lower`. `IN`, `NOT IN`, `<>`, `NOT LIKE` and `N'...'` literals stay wrapped in
every mode, so "is any of", "is not" and "does not contain" get no speed-up from
`upper` or `lower`. ExB wraps "is any of" too (`LOWER(F) IN ('churchill')`); it
works in every mode because the rewrite does not match `IN`.

**What is left alone.** `applyTextCaseMode` walks the clause once and copies quoted
text through untouched, so a typed value shaped like a `lower(...)` clause is never
read as a clause. It returns the input unchanged for `mixed`, for non-string or
empty input, and for a clause with an unterminated quote. It never throws. The
whole literal is cased, escaped apostrophes included: `'o''brien'` becomes
`'O''BRIEN'`. Casing is done by JavaScript, so a few characters differ from a
database (German sharp s, Turkish dotless i). `mixed` is not affected.

**Apostrophes.** `sanitizeQueryInput` (query-utils.ts:297) trims and returns null
for empty, whitespace-only and non-string input. It no longer doubles
apostrophes (r028.170). The value is escaped once, by ExB's SQL builder
(`dataSourceUtils.getArcGISSQL`, query-utils.ts:593). Before, the widget doubled it
and ExB doubled it again, so `o'brien` reached the service as four quotes and
never matched. The typeahead builds its own clauses and escapes them itself (see
FLOW-14); that is unchanged.

**Where the injection protection lives.** `sanitizeQueryInput` and
`sanitizeSqlExpression` trim values and do nothing else. On these paths the
protection is ExB's SQL builder, which escapes each value once and keeps it inside
one quoted literal. Any new path that builds a where clause without that builder
must escape quotes for itself, as the typeahead lookups do. Tests TC-64 and TC-64a
(`tests/query-value-escaping.test.ts`) prove it against the real builder; run them
first after an ExB upgrade.

**When it does not apply.** On a data source that is not case sensitive (ArcGIS
Online hosted layers), ExB sends the bare field and there is nothing to rewrite, so
the mode has no effect.

**Log events** (all on the `TASK` tag unless noted; type `text-case` in the browser
console Filter box):

| Event | When | Fields |
|-------|------|--------|
| `text-case-applied` | Each search that builds an attribute where | `configId`, `mode`, `source`, `original`, `sent`, `changed` |
| `sql-optimized` | Only when the clause changed | `original`, `optimized` |
| `BUG-TEXT-CASE-INVALID-MODE` (`BUG` level, always on) | Every search where the saved mode is invalid | `configId`, `value` |

The settings-side event `text-case-mode-set` is in FLOW-07.

---

## Direct Query vs ExB Path

| Aspect | Direct (default) | ExB DataSource |
|--------|------------------|----------------|
| Toggle | `USE_DIRECT_QUERY = true` | Set to `false` |
| API | `FeatureLayer.queryFeatures()` | `outputDS.load()` |
| Memory | +1-14 MB/query | +115 MB/query (leak) |
| SR fix | `outSpatialReference` set (r024.111) | Not set (BUG-EXTENT-CACHE-001) |
| Records | `outputDS.buildRecord(graphic)` | Native DataSource records |
| Domains | Full coded domain formatting | Full coded domain formatting |

**WARNING:** Disabling direct query removes the outSpatialReference fix. See
the `USE_DIRECT_QUERY` toggle at query-execution-handler.ts:50.

---

## Error Handling

Service/network errors (query-execution-handler.ts:319-357) are detected by substring
matching on the error message. The substrings checked (query-execution-handler.ts:325-337)
are `Unable to complete operation`, `Failed to fetch`, `NetworkError`, `featureResult`,
`PBF`, `timeout`, `ETIMEDOUT`, `ECONNREFUSED`, `503`, `502`, `500`, and `404`. There is no
generic 4xx/5xx match; a `400` or `403`, for example, is not classified as a service error.
Matches show a user-facing alert (`SET_QUERY_ERROR_ALERT` with the raw message). The
error is then re-thrown (:357), and processing errors propagate up the chain to the
chain's `.catch`, which logs and dispatches `SET_STAGE 0`.

### Steps on this path the diagram does not show

- `applyQuery` (query-task-form.tsx:611-713) runs before `onFormSubmit`: it forces
  zoom on for hash-triggered runs (:642), runs `sanitizeSqlExpression` (:659), defaults
  the spatial relation to `Intersect` when a geometry is present and none is set
  (:661-664), and unions a multi-geometry spatial filter through a lazily loaded
  `unionOperator` before submitting (:675-696).
- `featureDS.updateQueryParams(queryParamRef.current, widgetId)` runs on both paths
  (query-execution-handler.ts:274), including the direct path that never calls `load`.
- The `queryPromise` chain (query-execution-handler.ts:360) is neither awaited nor
  returned; `executeQueryInternal` resolves before the query completes.
- After a hash-driven query, when `initialInputValue && queryItem.shortId && onHashParameterUsed`,
  the handler calls `onHashParameterUsed(shortId)` and dispatches a
  `querysimple-hash-query-executed` `CustomEvent` on `window` with
  `{ widgetId, shortId, value, hashParam }` (query-execution-handler.ts:1055-1066).
- Only the ExB path publishes a `DataRecordSetChangeMessage` (query-utils.ts:743-750);
  the direct path publishes no such message in the files on this flow.

---

## Test Coverage

- `tests/direct-query.test.ts` — 14 tests: query execution, empty results, outSpatialReference, exceededTransferLimit, buildRecord wrapping, options passing, popup templates, logging, and the r028.122 truncation guard + true-count (spurious suppressed, genuine surfaced with exact count, count-error fallback, no-count-when-clean)
- `tests/text-case.test.ts`, `tests/text-case-query-params.test.ts`, `tests/query-value-escaping.test.ts`: r028.170: the text case step, `generateQueryParams` with each mode, and single escaping against ExB's real SQL builder
- `tests/text-case-detect.test.ts` (TD-01 to TD-44): r028.171: the pure text case check in settings (count clauses, verdicts, which fields are checked, the run, advice, count cache, bulk helpers)
- `tests/text-case-count.test.ts` (TD-50 to TD-53): r028.171: the whole-layer count function
- `tests/field-name.test.ts` (TD-60, TD-61): r028.171: the shared field-name predicate
- `tests/text-case-settings.test.tsx` (TS-01 to TS-17): r028.171: the advice under the dropdown and Check all, rendered with a faked data source
- `tests/query-utils.test.ts`: 38 tests: combineFields (8 including CustomTemplate), sanitizeQueryInput (3), isQueryInputValid (7), sanitizeSqlExpression (2), SQL optimizer (5; the three that asserted the doubled apostrophe were removed in r028.170), Field Shredder (2), PopupSetting mode (2), CustomTemplate mode (1), resolvePopupOutFields (8)

---

*Last updated: r028.175 (2026-12-10): blocked Search on the Query tab is explained by a line above the boxes; the refusal popover and the Required tag are gone from this tab. Prior: r028.170 (2026-12-07): text case step replaces the SQL optimizer section, apostrophe escaped once. Prior: drift corrections 2026-09-12 (review), no code change. Prior: r028.143 (2026-08-14) — user-activation refusal wrapper documented in Entry Points (blocked click/Enter show a refusal, hash/dataAction paths deliberately unguarded). Prior: r028.118 (2026-06-02) — line-ref accuracy audit: resynced query-execution-handler.ts / query-utils.ts / direct-query.ts / query-task.tsx line numbers, entry points, and test counts to current code*

## Corrections applied 2026-09-12 (flow drift verification)

Anchors are path:line at c8a281d, read from the working tree (no source or doc change between c8a281d and HEAD ecdb907: `git diff --stat c8a281d HEAD -- widgets/ docs/query-simple/process-flows/FLOW-02-QUERY-EXECUTION.md` printed nothing). Source: `.review/2026-09-12/flow-drift/FLOW-02.md`, sections 1 and 2. The report was written at c9ab15d; r028.163 removed one line from query-execution-handler.ts at :310, so handler anchors after that point are one lower than the report's.

- Entry, Search click: doc said `handleFormSubmit` is passed to `QueryTaskForm` at `query-task.tsx:1721`. It is passed to `QueryTabContent` (`widgets/query-simple/src/runtime/query-task.tsx:1802`), which forwards it to `QueryTaskForm` as `onFormSubmit` (`widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx:398`); defined at `query-task.tsx:1071`. Report row L24.
- Entry, hash: doc said the hash-value-converted listener calls `handleFormSubmitInternal`. It does so only when `pendingHashQueryRef.current` is set (`query-task.tsx:1029-1044`); otherwise the form calls `applyQuery()` after the event (`widgets/query-simple/src/runtime/query-task-form.tsx:983-1009`), which goes through `handleFormSubmit`. Report row L25.
- Entry, data action: doc placed the trigger at `query-task.tsx:1050`. It is the `dataActionFilter` effect at `query-task-form.tsx:789-813`, calling `applyQuery()` at :811. Report row L26.
- Diagram, conversion check: doc said "DOM workaround" and "wait up to 500ms". The check reads `sqlExpr.parts[0].valueOptions.value` type (`widgets/query-simple/src/runtime/query-submit-handler.ts:284-287`); the wait parks the query and returns, with a 2000ms fallback timer (:303-337). `grep -n 500 query-submit-handler.ts query-task.tsx` matched no timing code (positive control `300` matched query-task.tsx:727). Report row L40-41.
- Diagram, memory workflow: doc omitted the branch. New mode with existing records and not a retry (`query-submit-handler.ts:146-147`) destroys the output DS and returns without executing (:149-281); `handleOutputDataSourceCreated` re-enters `handleFormSubmit` after 300ms (`query-task.tsx:711-727`). Report section 2, `executeFormSubmit`.
- Diagram, no-outputDS guard: doc said "exit". The guard also stores `pendingQueryAfterClearRef` and dispatches `SET_STAGE 0` (`widgets/query-simple/src/runtime/query-execution-handler.ts:160-170`). Report row L48 and section 2.
- Diagram, PopupSetting outFields: doc said `generateQueryParams` falls back to `{FIELD}` tokens. It filters fieldInfos with `visible !== false` and appends the id field, no token step (`widgets/query-simple/src/runtime/query-utils.ts:570-579`); the token step lives in `resolvePopupOutFields` (query-utils.ts:92-177, `visible === true` at :126), used by the direct path (`widgets/query-simple/src/runtime/direct-query.ts:69-70`). The handler does not pass `queryParams.outFields` to `executeDirectQuery` (query-execution-handler.ts:293-306). Report rows L60-63, L63, L142.
- Diagram, pageSize: doc said "default 1000". The expression is a cap, `(pageSize && pageSize < 1000) ? pageSize : 1000` (query-utils.ts:624), applied to the caller's `getMaxRecordCount() ?? 10000` (query-execution-handler.ts:246-247). Report row L68.
- Diagram, "Update popup templates": no such step exists on this path. The direct branch sets `_directDefaultPopupTemplate` (query-execution-handler.ts:310). `grep -rn "_directDefaultPopupTemplate" widgets/query-simple/src/runtime` returned only that setter line; `grep -rn "_directPopupTemplate\b" widgets/query-simple/src --include='*.ts' --include='*.tsx' | grep -v version.ts` returned nothing (exit 1), consistent with its removal in r028.163 (positive control: `_directExceededTransferLimit` matched query-execution-handler.ts:313 and :402). Report row L117, moot per the removal.
- Diagram, auto-zoom: doc said `shouldZoom = runtime || config`. It is a ternary on `runtimeZoomToSelected !== undefined`, falling back to `queryItem.zoomToSelected !== false` (query-execution-handler.ts:991-993); `zoomToRecords` at :1001. Report row L125-127.
- Field Shredder: doc said all field extraction uses `combineFields()`. Only the CustomTemplate and SelectAttributes branches do (query-utils.ts:561, :563; direct-query.ts:61, :65); the PopupSetting branches do not (query-utils.ts:570-579; :92-177). Report row L144-145.
- Error Handling: doc said "fetch failures, timeouts, HTTP 4xx/5xx". The classifier is a fixed substring list with no generic 4xx/5xx match (query-execution-handler.ts:325-337); the `.catch` spans :319-357 and re-throws at :357. Report row L184-186.
- Added "Steps on this path the diagram does not show" from report section 2: `applyQuery` pre-submit steps (query-task-form.tsx:642, :659, :661-664, :675-696), `updateQueryParams` on both paths (query-execution-handler.ts:274), un-awaited chain (:360), `querysimple-hash-query-executed` event (:1055-1066), `DataRecordSetChangeMessage` on the ExB path only (query-utils.ts:743-750).

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-02.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/runtime/block-reason-utils.ts` | 63 |
| `widgets/query-simple/src/runtime/direct-query.ts` | 220 |
| `widgets/query-simple/src/runtime/graphics-layer-utils.ts` | 572 |
| `widgets/query-simple/src/runtime/managers/event-manager.ts` | 222 |
| `widgets/query-simple/src/runtime/managers/use-zoom-to-records.ts` | 77 |
| `widgets/query-simple/src/runtime/markdown-template-utils.ts` | 83 |
| `widgets/query-simple/src/runtime/query-execution-handler.ts` | 1102 |
| `widgets/query-simple/src/runtime/query-submit-handler.ts` | 351 |
| `widgets/query-simple/src/runtime/query-task-form.tsx` | 1510 |
| `widgets/query-simple/src/runtime/query-task-reducer.ts` | 225 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/query-utils.ts` | 764 |
| `widgets/query-simple/src/runtime/results-management-utils.ts` | 570 |
| `widgets/query-simple/src/runtime/selection-utils.ts` | 521 |
| `widgets/query-simple/src/runtime/sql-clause-utils.ts` | 61 |
| `widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx` | 504 |
| `widgets/query-simple/tests/direct-query.test.ts` | 276 |
| `widgets/query-simple/tests/query-utils.test.ts` | 605 |
