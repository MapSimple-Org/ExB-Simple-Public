# FLOW-06: URL Hash & Deep Linking

## Overview

HelperSimple monitors URL hash parameters and automatically opens managed
QuerySimple widgets when matching shortIds are detected. This enables deep
linking: a URL like `#pin=2223059013` opens the widget and executes the query.

**Key files:**
- `helper-simple/src/runtime/widget.tsx` -- hash monitoring, widget opening, event coordination
- `query-simple/src/runtime/widget.tsx` -- OPEN_WIDGET_EVENT handler, URL consumption
- `query-simple/src/runtime/managers/url-consumption-manager.ts` -- UrlConsumptionManager
- `query-simple/src/runtime/hash-utils.ts` -- hash URL read/write utilities

---

## Hash Format

| Format | Example | Description |
|--------|---------|-------------|
| ShortId query | `#pin=2223059013` | Trigger query with shortId "pin" and value |
| Force open | `#qsopen=true` | Open widget without query parameter match |
| Query string | `?pin=2223059013` | Same as hash format, via query string |
| Selection hash | `#data_s=id:widget_12_output_*:451204` | ExB selection tracking (auto-generated) |

---

## Flow Diagram: Hash Detection & Widget Opening

```
 Hash changes (hashchange listener :93 -> handleHashChange :487),
 mount (:95), or managedWidgetId changes in componentDidUpdate (:120-122)
      |
      v
 checkUrlParameters()                <- :385
      |
      +-- Guard: no managedWidgetId -> exit           :388
      +-- Guard: no hash && no query -> exit          :406
      |
      +-- Check: qsopen=true?                        :414
      |   +-- YES -> revealManagedWidget(managedWidgetId)  :420
      |   +-- return  :421  (before the shortId loop, so lastExecutedHash never gates qsopen)
      |
      +-- getWidgetShortIds(managedWidgetId)
      |   +-- Read appConfig.widgets[id].config.queryItems
      |   +-- Return array of non-empty shortIds
      |
      +-- Guard: zero shortIds -> exit                    :427
      |
      +-- For each shortId (forEach, no break: a URL carrying two configured
      |   shortIds calls revealManagedWidget twice)       :436
      |   +-- r028.169: URL keys match the shortId IGNORING CASE, via
      |   |   findShortIdParamKeys (shared-code short-id-utils.ts). First matching
      |   |   key in URL order; hash value preferred, else query value   :437-441
      |   +-- Match found? (empty value such as `#pin=` is skipped)   :443
      |       +-- currentHash = "${shortId}=${hashValue}"
      |       +-- Already executed (== lastExecutedHash)?
      |       |   +-- YES -> skip (prevent re-execution)
      |       |   +-- NO  -> revealManagedWidget(managedWidgetId)  :468
      |
      v
 revealManagedWidget(widgetId)        <- :243   (r028.140: replaces the old openWidget)
      |
      +-- resolveWidgetSectionView(widgetId, appConfig)   widget-placement.ts
      |   (walks layouts -> views -> sections to find the widget's section + view)
      |
      +-- Section/view resolved? (logged as helpersimple-reveal-strategy)
      |   +-- YES -> revealInSection: clickSectionViewNavItem(sectionId, viewId)   :293
      |   |          clicks the Navigator tab [aria-controls="${sectionId}_${viewId}"]
      |   |          (visible responsive instance; polls ~1.8s; not-found -> BUG warn
      |   |           + controller fallback). ExB runs its own switch incl. opening a
      |   |           wrapping sidebar - what the user's click does.
      |   +-- NO  -> openInController: getAppStore().dispatch(openWidget action)   :330
      |              (the original controller path; controllers fall through here)
      |   +-- THROW (placement resolution or the branch above) -> logged as
      |              helpersimple-reveal-error, then openInController anyway   :250, :269-278
      |
      +-- notifyManagedWidget(widgetId)   :343   (ALWAYS, regardless of branch, :281)
      |   +-- loadWidgetClass(widgetId)
      |   +-- setTimeout(500ms) -> dispatch OPEN_WIDGET_EVENT { detail: { widgetId } }   :346-357
      |   |   (no check that the target widget has mounted before the dispatch)
      |   +-- loadWidgetClass rejects -> logged as helpersimple-notify-error, no dispatch   :365-372
      |
      v
 [QuerySimple receives OPEN_WIDGET_EVENT]
      |                               <- query-simple/widget.tsx:171
      v
 handleOpenWidgetEvent()
      |
      +-- Guard: event.detail.widgetId !== this.props.id -> exit  :193
      |
      +-- setState({ shouldUseInitialQueryValueForSelection: true })  :215
      |
      +-- urlConsumptionManager.checkUrlParameters()   :237
      |   +-- Guards: no queryItems / already processing / no shortIds -> exit
      |   |          (url-consumption-manager.ts:38, :48, :61)
      |   +-- First configured shortId present in the hash wins; the query string
      |   |   is consulted only when no hash key matched   (UCM:89-112)
      |   +-- "shortId=value" equals UCM's own lastProcessedHash -> exit
      |   |   (per-instance gate, separate from HelperSimple's lastExecutedHash)   (UCM:119-130)
      |   +-- resultsMode !== NewSelection -> onModeResetNeeded()   (UCM:145-153 -> widget.tsx:320-346)
      |   +-- onInitialValueFound({ shortId, value })   (UCM:155):
      |       +-- shortId and value unchanged from state -> no setState   (widget.tsx:244, :257)
      |       +-- else setState({ initialQueryValue: { shortId, value } })   (:276-277)
      |       +-- Reset results mode to NewSelection if needed, a second time on the
      |           same detection, via accumulatedRecordsManager.resetModeOnHashDetection   (:294-305)
      |   +-- No match -> onInitialValueFound(undefined) -> clears initialQueryValue if set
      |              (UCM:163; widget.tsx:315-317)
      |
      v
 QueryTaskList receives initialQueryValue via props
      |   (honored only while shouldUseInitialQueryValueForSelection is true,
      |    query-task-list.tsx:157. The Inline arrangement path receives
      |    initialQueryValue without that flag and matches by shortId alone,
      |    widget.tsx:1598, query-task-list-inline.tsx:141)
      |
      +-- Match shortId to queryItem index, over the order-sorted list   (query-task-list.tsx:186)
      +-- initialInputValue reaches QueryTask only when the currently selected
      |   item's shortId equals the hash shortId   (query-task-list.tsx:548-549, :570)
      +-- QueryTask switches to the Query tab once per unique initialInputValue   (query-task.tsx:236-252)
      +-- Pre-fill search field
      +-- Auto-execute query (if shouldUseInitialQueryValueForSelection)
          (both steps: see "URL value path into query.where" below)
```

---

## URL value path into query.where

What happens to the hash value between `initialInputValue` arriving at the form and
the request leaving the browser. Paths are under `query-simple/src/runtime/`.

1. `query-task-form.tsx:471` writes `initialInputValue` into
   `sqlExprObj.parts[0].valueOptions.value`, only when `parts[0]` is a SINGLE clause
   (:469). On first load this additionally requires `outputDS` to exist (:392-400).
2. The form also writes the value into the DOM input (`inputField.value = String(initialInputValue)`,
   :1268) so the framework's SqlExpressionRuntime sees it.
3. When SqlExpressionRuntime converts the clause value from string to array form,
   `handleSqlExprObjChange` checks `value[0].value === initialInputValue` (:923-924),
   dispatches `querysimple-hash-value-converted` on `document` (:945-954), and, when the
   form's hash-triggered flag, `datasourceReady`, and `outputDS` are all set, calls
   `applyQuery` after `setTimeout(0)` (:983-1009).
4. `applyQuery` clears the data source selection (:625), may raise the output DS
   `query.maximum` (:633-636), forces zoom-to-selected for hash-triggered runs (:642),
   runs `sanitizeSqlExpression` (:659; `sanitizeQueryInput`, `query-utils.ts:297-317`,
   trims and no longer doubles single quotes as of r028.170), then calls `onFormSubmit` (:682, :694, or :703 depending on spatial geometry).
5. `query-submit-handler.ts:303-337`: if the clause value is still a string equal to
   `initialInputValue`, the submit is parked as a pending query; the converted event
   (`query-task.tsx:1006-1045`) or a 2000 ms fallback (:320-334) runs it.
6. `query-execution-handler.ts:160-171`: null `outputDS` parks the query again and returns.
   Otherwise `query-utils.ts:593` builds `where` from
   `dataSourceUtils.getArcGISSQL(sqlExpr, outputDS).sql` when `useAttributeFilter` is on,
   else `'1=1'`; :599-648 then applies the query's text case mode (r028.170). A URL value
   takes the same path as a typed one, so the query's `textCaseMode` decides what is sent:
   `mixed` keeps ExB's `LOWER(field) = 'v'` clause, `upper` and `lower` send the bare field
   with the whole value cased, and a query with no saved mode runs as `upper` (see FLOW-02).
   A value with an apostrophe is escaped once, by ExB's builder; before r028.170 it was
   escaped twice and never matched.
7. `query-execution-handler.ts:275` calls `featureDS.updateQueryParams`; :293-297 forks on
   `USE_DIRECT_QUERY`, passing `queryParams.where || '1=1'` to `executeDirectQuery`, where
   `direct-query.ts:130` sets `query.where` and :152 calls `queryFeatures`.
8. After zoom, `query-execution-handler.ts:1024-1042` calls `onHashParameterUsed(shortId)`,
   then :1055-1066 dispatches `querysimple-hash-query-executed` with
   `hashParam = "${shortId}=${initialInputValue}"`. That is the value HelperSimple stores
   as `lastExecutedHash`.

Cleanup of the hash state, two distinct paths:

- After execution, `widget.tsx:1467` `handleHashParameterUsed` clears both
  `shouldUseInitialQueryValueForSelection` and `initialQueryValue` in one setState
  (:1501-1503). The hash stays in the URL.
- Switching results mode to Add or Remove while `initialQueryValue.shortId` is set
  (`widget.tsx:1217-1227` -> `accumulated-records-manager.ts:114-123` -> `widget.tsx:1255-1265`)
  calls `removeShortIdHashParam(shortId)` (`hash-utils.ts:73-93`, r028.169), which removes
  every key that matches the shortId ignoring case (`#PIN=` for shortId `pin`), rewrites the
  URL with `history.replaceState` (:29-31), and clears `initialQueryValue`.
  `removeHashParam` (`hash-utils.ts:43-61`) stays exact-case for non-shortId keys. UCM's own
  `removeHashParameter` was removed in r028.169 (it had no caller).

**Case (r028.169).** A URL key matches a configured shortId ignoring letter case, in the hash
and the query string, in both widgets. One function decides: `doesShortIdMatch` in
`shared-code/mapsimple-common/short-id-utils.ts` (lowercase both sides, compare). The value is
never altered. After a match, everything downstream carries the CONFIGURED spelling
(`url-consumption-manager.ts:89-112`), so query selection and the `shortId=value` strings
HelperSimple and QuerySimple compare are the same as for an exact-case URL. When two keys
match one shortId (`#pin=1&PIN=2`), the first in URL order supplies the value.

**Two shortIds in one URL: undefined by design (TODO #47, ruled 2026-11-14).** A shortId is one
search type and each query clears the last, so `#addr=A&pin=P` has no defined meaning.
Today QuerySimple runs only the first match in config order, while HelperSimple checks every
configured shortId with no break. The one QuerySimple did not run never equals
`lastExecutedHash`, so HelperSimple treats it as unhandled and calls `revealManagedWidget` on
every URL check (mount and each `hashchange`, including `data_s` rewrites). On screen
(UNVERIFIED in a browser, read from code): nothing visible while the panel is open, and a
closed panel reopens on the next URL check; the query is not expected to re-run, because
QuerySimple skips a shortId and value it already processed. It stays unverified because the
scenario cannot be reached through the UI: the selection cannot be changed while the panel
is closed, so a repeated reveal on a closed panel would need a hand-built URL with two
shortIds, which is undefined by design. Not pursued further. Multi-input queries are future
design work, not something to get by doubling up shortIds.

---

## Re-execution Prevention

HelperSimple tracks `lastExecutedHash` to prevent the same hash from triggering
multiple widget opens:

```
 handleHashQueryExecuted event       <- helper-simple/widget.tsx:550
      |
      +-- Guard: widgetId !== managedWidgetId -> ignore
      |
      +-- lastExecutedHash = hashParam    :577
      |   (format: "shortId=value"; taken as received from the event detail that
      |    query-execution-handler.ts:1055 built, not re-read from the current URL)
      |
      v
 Next hashchange:
      +-- currentHash === lastExecutedHash?
          +-- YES -> skip
          +-- NO  -> open widget
```

---

## Identify Popup Interaction

When an identify popup opens (map click), it can clear QuerySimple's selection.
HelperSimple detects popup state via MutationObserver and dispatches a restore
event when the popup closes.

```
 MutationObserver fires              <- helper-simple/widget.tsx:732
      |
      +-- isIdentifyPopupOpen()       <- :36-63
      |   +-- Check: .esri-popup[role="dialog"] exists?
      |   +-- Check: aria-hidden !== "true"?
      |   +-- Check: computed style visible?
      |   +-- Check: .esri-features child exists?
      |
      +-- Popup just closed?
          +-- Dispatch 'querysimple-restore-on-identify-close' event  :773
          +-- QuerySimple handles restoration via SelectionRestorationManager
```

---

## data_s Hash Parsing

`parseHashForWidgetSelection()` extracts widget selection state from ExB's
auto-generated `data_s` hash parameter:

```
 Input:  #data_s=id:widget_12_output_28628683957324497:451204%2B451205
 Output: { outputDsId: "widget_12_output_28628683957324497",
           recordIds: ["451204", "451205"] }
```

Supports two formats:
- **Direct:** `id:widget_XX_output_*:recordIds`
- **Compound:** `id:dataSource_*~widget_XX_output_*:recordIds`

The value is decoded twice: `URLSearchParams.get('data_s')` (helper-simple/widget.tsx:609)
and then `decodeURIComponent` on that result (:615). There is no `try` inside the method
(`sed -n '593,706p' widget.tsx | grep -c 'try {'` printed `0`; control: the same pattern
matched :250 in the same file).

---

## Event Constants

| Constant | Value | Direction |
|----------|-------|-----------|
| `OPEN_WIDGET_EVENT` | `helpersimple-open-widget` | HelperSimple -> QuerySimple |
| `QUERYSIMPLE_SELECTION_EVENT` | `querysimple-selection-changed` | QuerySimple -> HelperSimple |
| `QUERYSIMPLE_WIDGET_STATE_EVENT` * | `querysimple-widget-state-changed` | QuerySimple -> HelperSimple |
| `QUERYSIMPLE_HASH_QUERY_EXECUTED_EVENT` | `querysimple-hash-query-executed` | QuerySimple -> HelperSimple |
| `RESTORE_ON_IDENTIFY_CLOSE_EVENT` | `querysimple-restore-on-identify-close` | HelperSimple -> QuerySimple |

\* QuerySimple still emits `querysimple-widget-state-changed` (widget-visibility-manager.ts),
but HelperSimple no longer listens for it — the `handleQuerySimpleWidgetStateChange`
handler was removed in r024.112 (see helper-simple/widget.tsx:543-544). Retained here
for reference since the event remains part of the codebase. **Re-evaluation pending —
see TODO #32** (the removal was made without sign-off; HelperSimple consuming QS
open/close state may be brought back).

---

## Test Coverage

`helper-simple/tests/widget.test.tsx` -- 20 tests covering:
- `isIdentifyPopupOpen`: DOM detection (4 tests)
- `parseHashForWidgetSelection`: format parsing (7 tests)
- `getWidgetShortIds`: config extraction (4 tests)
- `handleHashQueryExecuted`: re-execution prevention (2 tests)
- Widget lifecycle: event listener setup/cleanup (3 tests)

---

*Last updated: r028.170 (2026-12-07) -- step 6 of the hash walk: the text case mode applies to URL values and an apostrophe is escaped once. Prior: r028.140 (2026-06-24) -- open mechanism rewritten: openWidget -> placement-aware revealManagedWidget (section nav-tab click via widget-placement.ts vs the original controller open). Refs in the reveal block corrected (243/293/330/343/420/459); upstream refs (checkUrlParameters/qsopen/getWidgetShortIds/shortId loop) drifted ~+89 lines from the reveal-method insertion and still need a full ref re-audit. Drift corrections 2026-09-12 (review), no code change.*

*Line numbers refreshed 2026-11-14 against QuerySimple r028.169 (parent commit 3e25138): every line reference in the flow body above was re-checked against the code. The dated sections below (the 2026-09-12 corrections log and the file-length table) keep their original anchors as history.*

## Corrections applied 2026-09-12 (flow drift verification)

Source: `.review/2026-09-12/flow-drift/FLOW-06.md`, sections 1 and 2. Anchors re-read from
the working tree at c8a281d (widget sources unchanged since the report's c9ab15d; `HS` =
`widgets/helper-simple/src/runtime/widget.tsx`, `QSW` = `widgets/query-simple/src/runtime/widget.tsx`,
`UCM` = `.../managers/url-consumption-manager.ts`, `QTF` = `.../query-task-form.tsx`,
`QEH` = `.../query-execution-handler.ts`).

- Entry points: the doc named only "hash changes (or page load)". `checkUrlParameters` also
  runs from `componentDidMount` (HS:95) and from `componentDidUpdate` when `managedWidgetId`
  changes (HS:120-122). Report 2a #2.
- qsopen: the doc showed the return but not that it precedes the shortId loop, so
  `lastExecutedHash` never gates a `qsopen` open. HS:414-422. Report 2a #7.
- Zero-shortId guard omitted. HS:427-429. Report 2a #4.
- ShortId loop is `forEach` with no break; two configured shortIds in one URL reveal twice.
  HS:432, HS:459. Report 2a #5.
- Empty value (`#pin=`) is skipped by `if (hashValue)`. HS:435. Report 2a #6.
- `revealManagedWidget` try/catch: a throw logs `helpersimple-reveal-error` and falls to
  `openInController`, then still notifies. HS:250-278, HS:281. Report 2a #8.
- `notifyManagedWidget`: rejected `loadWidgetClass` logs `helpersimple-notify-error` with no
  dispatch; the dispatch does not check that the target has mounted. HS:346, HS:365-372.
  Report 2a #11.
- UCM branches omitted: three early exits (UCM:39, :49, :62), hash-before-query priority
  (UCM:83-103), per-instance `lastProcessedHash` gate (UCM:111-121), and the
  `onInitialValueFound(undefined)` clear path (UCM:153, QSW:314-316). Report 1 row for doc
  line 23 (note) and 2b #23, #24.
- `onInitialValueFound` skips setState when shortId and value are unchanged. QSW:243, :256.
  Report 2b #21.
- Mode reset runs twice on one detection: `onModeResetNeeded` (UCM:142 -> QSW:319-345) and
  again inside `onInitialValueFound` (QSW:293-304). Report 2b #22.
- QueryTaskList step: flag gate at query-task-list.tsx:157; Inline path receives
  `initialQueryValue` without the flag (QSW:1596, query-task-list-inline.tsx:140); match is
  over the order-sorted list (:186); `initialInputValue` passes only when the selected item's
  shortId equals the hash shortId (:548-549, :570); Query tab switch once per unique value
  (query-task.tsx:235-251). Report 2b #31, 2c #32-35.
- New section "URL value path into query.where": the doc ended at "pre-fill" and
  "auto-execute" with no mechanism. Steps anchored at QTF:392-400, :469-471, :625-659,
  :682-703, :923-954, :983-1009, :1268; query-submit-handler.ts:303-337;
  query-task.tsx:1006-1045; QEH:160-169, :274, :292-296, :1023-1065; query-utils.ts:295-307,
  :583, :593-606; direct-query.ts:129, :151. Report 2c #39-42, #44-49 and 2d.
- Hash state cleanup: `handleHashParameterUsed` clears both flags and leaves the hash in the
  URL (QSW:1465, :1499-1501); switching to Add/Remove removes the hash via `replaceState`
  and resets UCM's gate (QSW:1216-1226, accumulated-records-manager.ts:114-123,
  QSW:1254-1263, hash-utils.ts:29-31, :43-61, UCM:163-170). Report 2b #26, #27.
- `lastExecutedHash` is stored as received from the event detail built at QEH:1054, not
  re-read from the URL. HS:542, HS:568. Report 2a #14. The `:479` ref in that edited line
  was corrected to `:568` (report 1, doc line 113).
- `data_s` is decoded twice, with no `try` in `parseHashForWidgetSelection` (command and
  control recorded in that section). HS:600, HS:606. Report 2a #15.
- Not taken up from section 2: items the report lists that do not change what a reader
  would expect on this path (builder/runtime appConfig pick, popup-open logging snapshot,
  observer attribute filter, render placeholder, `dataActionFilter` auto-apply, and the
  logging-only reads at HS:479-489 and QSW:183).

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-06.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/helper-simple/src/config.ts` | 9 |
| `widgets/helper-simple/src/runtime/widget-placement.ts` | 122 |
| `widgets/helper-simple/src/runtime/widget.tsx` | 838 |
| `widgets/helper-simple/src/version-manager.ts` | 15 |
| `widgets/helper-simple/tests/widget.test.tsx` | 405 |
| `widgets/query-simple/src/runtime/direct-query.ts` | 220 |
| `widgets/query-simple/src/runtime/hash-utils.ts` | 221 |
| `widgets/query-simple/src/runtime/managers/accumulated-records-manager.ts` | 216 |
| `widgets/query-simple/src/runtime/managers/event-manager.ts` | 222 |
| `widgets/query-simple/src/runtime/managers/selection-restoration-manager.ts` | 608 |
| `widgets/query-simple/src/runtime/managers/url-consumption-manager.ts` | 174 |
| `widgets/query-simple/src/runtime/managers/widget-visibility-manager.ts` | 224 |
| `widgets/query-simple/src/runtime/query-execution-handler.ts` | 1102 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-submit-handler.ts` | 351 |
| `widgets/query-simple/src/runtime/query-task-form.tsx` | 1510 |
| `widgets/query-simple/src/runtime/query-task-list-inline.tsx` | 164 |
| `widgets/query-simple/src/runtime/query-task-list-popper-wrapper.tsx` | 233 |
| `widgets/query-simple/src/runtime/query-task-list.tsx` | 610 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/query-utils.ts` | 764 |
| `widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx` | 504 |
| `widgets/query-simple/src/runtime/widget.tsx` | 1716 |
| `widgets/shared-code/mapsimple-common/debug-logger.ts` | 245 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |
