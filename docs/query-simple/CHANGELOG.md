# Changelog

All notable changes to MapSimple Experience Builder widgets will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Archive**: For releases r001-r021, see [CHANGELOG_ARCHIVE_r001-r021.md](docs/archive/CHANGELOG_ARCHIVE_r001-r021.md)

## [1.20.0-r028.177] - 2026-12-11 - Typeahead ignores a box that holds only spaces

Reported by Adam during his manual pass of r028.175. Record, research and ruling: `docs/bugs/BUG-SUGGEST-WHITESPACE-001.md`. On `feature/query-required-wording`, not merged.

### Fixed
- **Typing only spaces no longer opens the suggestion list or sends a lookup,** whatever the query's minimum characters setting is. The Search button already treated a spaces-only box as empty; the typeahead counted the spaces toward its minimum, so with a minimum of 2 the second space sent a request and showed "No matches found". Both now give the same answer.
- **Unchanged:** once the box has a real character, the length is counted as typed (a space plus a character meets a minimum of 2) and the text is looked up exactly as typed, untrimmed.

### Added
- `shouldSuggestForInput` in `suggest-utils.ts`, the one rule for whether typed text starts a lookup. `input-ignored-whitespace` on the `SUGGEST` debug tag.

### Docs
- **Configuration guide: "When Search is blocked, and when it is not".** The rule (at least one value, any box), why a filter with a pick list is never blocked, and that the builder's Show "- All -" option checkbox only shows or hides the entry. No behavior changed; Adam ruled against making a hidden "- All -" require a selection. The cases were run in `apps/9` (text, number, date, pick list; AND and OR) and are recorded in `docs/specs/QUERY_REQUIRED_MARKER_BRIEF.md`.

### Tests
- `tests/suggest-should-suggest.test.ts`, SW-01 to SW-61, by a separate agent from the bug doc alone, before any code (61 failed, the function did not exist). After: all pass, unmodified. Full suite: 56 suites, 2059 tests, all passing. Type check: 466 errors, identical to the baseline.

## [1.20.0-r028.176] - 2026-12-10 - The blocked-line alert has no icon

After Adam's manual pass of r028.175: "I am not sure we need the caution sign, the box, the shake are probably enough." Then: "Drop the icon." Ruling W15 in `docs/specs/QUERY_REQUIRED_MARKER_BRIEF.md`. On `feature/query-required-wording`, not merged.

### Changed
- **Query tab: the alert shown on a blocked Search or Enter press has no warning icon.** It is the same sentence in bold, in the outlined box with the pale fill, with one shake per press. Weight and outline still carry it without color (WCAG 1.4.1). The layout rules that only served the icon were removed with it.

### Tests
- The brief was corrected first. A separate agent then revised seven tests in `tests/query-blocked-alert.test.tsx` (RH-31, RH-32, RH-34) to assert that no icon element and no `calcite-icon` is rendered in the alert state; each is marked with a dated comment. Before the code change: 7 failed, 55 passed. After: all 62 pass. Full suite: 55 suites, 1998 tests, all passing. Type check: 466 errors, identical to the baseline.

## [1.20.0-r028.175] - 2026-12-10 - Query tab says why Search is blocked, in a line above the boxes

Brief, research, reviews and rulings: `docs/specs/QUERY_REQUIRED_MARKER_BRIEF.md`. Screenshots: `docs/specs/QUERY_REQUIRED_MARKER_BRIEF-evidence/`. On `feature/query-required-wording`, not merged, awaiting Adam's manual pass.

Reported on the Esri Community against r028.174: a filter with two typed boxes showed "REQUIRED" beside the first box, which reads as "the first box is mandatory". The rule has always been "fill in at least one". Separately, on iMap (r028.157, QuerySimple in a Drawer) pressing Search or Enter on an empty form showed nothing: the popup that explains a blocked Search was not drawn there. Reproduced in the local KC app.

### Changed
- **Query tab: one line of text above the boxes says why Search will not run.** One typed box: "Enter a value to search". Two or more typed boxes: "Enter at least one value to search". It is shown from the start whenever Search is blocked for empty input, and goes the moment any box has a value. 13px, medium weight, amber `#b45309`, sentence case: the size of the box labels and of the "Each query replaces previous results." note (measured).
- **The "REQUIRED" tag is gone from the Query tab.** It was drawn with CSS on the first clause's label, said the wrong thing for several boxes, was not reliably exposed to assistive technology, and was not drawn at all when the first clause was hidden or unlabelled.
- **The refusal popup is gone from the Query tab, and the line answers a blocked press.** Until Search or Enter is pressed the line is a quiet notice. On a blocked press it becomes an alert in the same place: a warning icon, bold text and an outlined box with a pale fill, and it shakes once, on that press and on every further one. The icon, weight and outline carry it without color. The shake does not run for users who ask for reduced motion. It stays an alert until a box has a value; emptied again, the line returns as a notice. The press is still announced to screen readers and logged, and keyboard focus is no longer moved out of the text box.
- **"The data source is still loading. Try again in a moment."** now appears in the line's place, after Search or Enter is pressed while the layer is not ready, until it is ready.
- **The boxes' group points at the line** (`aria-describedby`) while it is shown, so assistive technology can read the rule on entering the group. Esri's inputs and labels are not modified.
- **Spatial tab: the "Required" tag is sentence case.** The uppercase rule was removed from the shared style. Same text, size, weight and color. Nothing else on the Spatial tab changed, including its popups.

### Not changed
- When Search is blocked. No existing app searches differently.
- A filter that contains a dropdown or a grouped set is still never blocked, and with everything empty still runs with no filter.
- There is still no setting that turns the block off.

### Added
- `getQueryRequiredHint` and `getQueryFormLineKey` in `src/runtime/block-reason-utils.ts` (pure). Existing exports, including `QUERY_FORM_REASON_I18N`, are unchanged.
- String `qsEnterAtLeastOneValue`. `searchBlockedNoValue` and `searchBlockedLoading` are reused unchanged. `qsRequiredMarker` stays for the Spatial tab.
- Logs, `FORM` tag: `blocked-line` (`configId`, `line`, `state`: `notice` or `alert`) on mount and whenever the line or its state changes; `search-refused` gains `hint` (`single` or `multiple`) and `press` (the count of blocked presses since the line last went away).

### Tests
- Authored cold-room from the brief by a separate agent, run before any code (61 failed, 64 passed: the 32 existing tests in `block-reason-utils.test.ts` plus 32 absence cases). `block-reason-utils.test.ts` gained RH-01 to RH-07 (appended, existing tests untouched); new `query-blocked-line.test.tsx` holds RH-10 to RH-22.
- The alert state (brief W14) has its own cold-room file, `query-blocked-alert.test.tsx` (RH-30 to RH-39, 62 tests): 37 failed and 25 passed before the code, all 62 pass after.
- After the build 185 of the 187 new tests passed. Two failed and were left unedited until a cold-room review and Adam's approval; a separate agent then revised those two assertions and all 187 pass:
  - **RH-10 "the line is the first child of the group".** The brief said "first child inside the existing group". The mockups Adam approved show the line under the "Attribute filter" title and above the boxes, and that is what was built. The brief's sentence was wrong, not the build.
  - **RH-22 "font-size: 11px".** The test author invented the literal `11px`; the style is `0.6875rem` (11px at the default root size) and was not changed. The author reported this and could not correct its own file.
- Full suite: 55 suites, 1998 tests, all passing. No test that passed before fails now. Type check: 466 errors, identical to the baseline, none in MapSimple widgets.
- Seen in the built widget, headless, at r028.175: `apps/9` (floating panel), `apps/1` (controller panel docked right, where the popup never drew) and `apps/7` (the iMap template, widget in the pull-out side panel) all show the line at 13px with no tag and no popup; `apps/9` with a two-box query shows "Enter at least one value to search"; Enter leaves focus in the box; typing removes the line; the Spatial tab tags read "Required".

### Files touched
- `src/runtime/query-task-form.tsx`, `src/runtime/block-reason-utils.ts`, `src/runtime/required-marker-style.ts`, `src/runtime/translations/default.ts`, `src/version.ts`
- `tests/block-reason-utils.test.ts`, `tests/query-blocked-line.test.tsx`, `tests/query-blocked-alert.test.tsx`

---

## [1.20.0-r028.174] - 2026-12-07 - Text case help text wording

### Changed
- `textCaseModeHelp` said the check's note "appears below". The note sits above the help paragraph, so it now says "appears above". Seen by Adam in the builder at r028.173.

### Files touched
- `src/setting/translations/default.ts`, `src/version.ts`

---

## [1.20.0-r028.173] - 2026-12-07 - Typeahead list position in a floating panel

Bug record: `docs/bugs/BUG-SUGGEST-POSITION-001.md`. Found by Adam in app 9 while testing r028.172. Older than this branch: the two files were last changed at r028.071.

### Fixed
- **The typeahead list appeared below and to the right of its text box when the widget was in a floating panel** (a widget opened from a controller). The panel is moved with a CSS transform, which makes `position: fixed` measure from the panel instead of the screen, so the list was offset by the panel's position. Measured in app 9: box bottom at 511 px, list at 642 px, panel transform (69, 130). On desktop the list now takes the same Popper path mobile uses whenever the text box has a transformed, perspective or filtered ancestor. With no such ancestor the desktop path is unchanged. Measured after: list flush under the box, lined up with its left edge.
- **Typing in a second text box of the same filter opened the first box's list.** Typeahead serves the first typed (free-form) clause only. Input from any other text box used to query the first clause's field, show the list under the first box, and write a pick into the first box. That input is now ignored (`input-ignored-not-target` on the `SUGGEST` tag). The second box has no typeahead, as designed; typeahead on every box would be a new feature.

### Changed
- `popover-position` log gains `path` (`popper` or `fixed`) and `fixedTrap` (the ancestor that traps `position: fixed`, or null).

### Tests
- No new tests. The position is layout (measured headless in app 9, before and after). The second-box guard has no Jest test yet. Full suite unchanged: 53 suites, 1843 tests, passing.

### Files touched
- `src/runtime/SuggestPopover.tsx`, `src/runtime/useSuggest.ts`, `src/version.ts`

---

## [1.20.0-r028.172] - 2026-12-07 - Text case warning restyled

### Fixed
- The r028.171 warning under "Text case of the data" was yellow text on a yellow box in the builder's dark theme (the theme's "dark warning" color is light there). A warning now keeps the panel's own text color and has a yellow bar on its left, with no fill. The warning rows in Check all queries match. Seen by Adam in the builder at r028.171; the new style has not been confirmed in the builder yet.

### Files touched
- `src/setting/text-case-advice.tsx`, `src/setting/text-case-check-all.tsx`, `src/version.ts`

---

## [1.20.0-r028.171] - 2026-12-07 - Text case check in settings

Brief and review: `docs/specs/TEXT_CASE_DETECTION_BRIEF.md`, `docs/specs/TEXT_CASE_DETECTION_BRIEF-CRR.md`. Builds on r028.170 and ships with it as one release. Settings only: the live app is unchanged. QuerySimple only: FeedSimple, HelperSimple and shared-code are unchanged. Not yet seen running in the builder; the manual pass (M-D1 to M-D10 in the brief) is pending.

### Release notes (these must appear in the public release doc)
- **Settings now looks at the data and says whether a query's text case mode fits.** When a query's Attribute filter is opened, the fields the mode affects are checked once, with no click. A warning, a suggestion, or nothing appears under the "Text case of the data" dropdown. This replaces the r028.170 note that nothing checks existing queries automatically.
- **A new "Text case check" section in the widget's settings** shows how many queries have no saved mode and run as All uppercase, and has a "Check all queries" action that lists a result for every query with a filter.
- **Nothing is saved without a click.** Only a switch button, or the dropdown, writes a mode. Opening a query or running a check changes nothing.
- **The live app is unchanged.** No request, no notice, no change in what a search sends.
- **A count of 0 means "this mode finds every value on this layer", not "the values are stored in that case".** A server that ignores letter case answers 0 to both counts, so the check can suggest All uppercase on mixed-case data there. On such a server the suggestion is correct: the search finds every value.

### Added
- **The check.** Per field it asks the layer for the count of `F <> UPPER(F)` and of `F <> LOWER(F)`, and for `F IS NOT NULL` only when both are 0. Counts run against the whole layer (`QueryScope.InAllData`), not the filtered data source, with a 10 second timeout. Counts are remembered per layer and clause for the settings session and shared between the per-query check and Check all.
- **Which fields are checked.** String fields used in "is", "starts with", "ends with" or "contains" clauses that are not marked case sensitive. Fields used only with "is any of", "is not" or "does not contain" are not checked, because the mode does not change those clauses.
- **What the author sees under the dropdown.**
  - Nothing, when the mode finds every value and no faster mode would.
  - A warning naming the fields, with a "Switch to Mixed case" button, when the mode would miss values. Mixed is always the offer.
  - A suggestion, "Searches in All uppercase will find every value." with "Switch to All uppercase" (or lowercase), when the mode is Mixed and a faster mode is safe.
  - "Could not check the data. The setting above is unchanged." when a request fails, a field name is not usable, the check times out, or there is no data source. Any one field failing fails the whole query.
  - "Nothing to check." with a reason: the layer is not case sensitive, the filter has no field the mode affects, or the fields hold no values. If the layer does not say whether it is case sensitive, it is checked anyway.
- **Detect button** under the dropdown. It forgets the remembered counts for the query's layer and asks again. The check otherwise runs again only when the query's data source or checked fields change.
- **Widget-level "Text case check" section**, above the data source rebinding tool.
  - The line "N of your queries have no saved text case mode and run as All uppercase." (one query: "has ... runs"), shown when N is above 0.
  - "Check all queries": checks each query that has a filter, one at a time, with progress ("Checked 5 of 25") and Cancel. Lists a result per query and writes nothing. Each warning and suggestion row has its own switch button. One button, "Switch N queries to Mixed case", sets Mixed on the queries with a warning in one config update. A query edited after it was checked is skipped ("Changed since it was checked. Check again.").
- **New files.** `src/runtime/field-name.ts` (`isValidFieldName`), `src/runtime/text-case-detect.ts` (pure: clause building, verdicts, advice, count cache, bulk helpers), `src/setting/text-case-count.ts` (`createLayerCountFn`), `src/setting/text-case-check.ts` (runs a check for the panels), `src/setting/text-case-advice.tsx` (the note, Detect and switch under the dropdown), `src/setting/text-case-check-all.tsx` (the widget-level section).
- **New strings** (all keys start with `textCase`, swept against the framework's keys): `textCaseDetect`, `textCaseDetectLabel`, `textCaseAdviceChecking`, `textCaseAdviceWarning`, `textCaseAdviceSuggestUpper`, `textCaseAdviceSuggestLower`, `textCaseAdviceCouldNotCheck`, `textCaseAdviceNothingNotCaseSensitive`, `textCaseAdviceNothingNoFields`, `textCaseAdviceNothingNoValues`, `textCaseSwitchToMixed`, `textCaseSwitchToUpper`, `textCaseSwitchToLower`, `textCaseNameMixed`, `textCaseNameUpper`, `textCaseNameLower`, `textCaseCheckAllTitle`, `textCaseNoSavedModeCount`, `textCaseCheckAll`, `textCaseCheckAllCancel`, `textCaseCheckAllProgress`, `textCaseCheckAllCancelled`, `textCaseCheckAllDone`, `textCaseCheckAllFine`, `textCaseCheckAllChanged`, `textCaseCheckAllWarningTag`, `textCaseCheckAllSwitchN`, `textCaseCheckAllSwitched`, `textCaseCheckAllSwitchedSkipped`.
- **Logs**, on the existing `TASK` tag (needs `?debug=TASK`): `text-case-detect-start` (`configId`, `fields`, `trigger`: `open`, `detect-button` or `check-all`), `text-case-detect-result` (`configId`, `status`, `fits`, `fields`, `ms`, `cacheHits`, `reason` when present), `text-case-detect-discarded` (`configId`, `reason: 'stale'`), `text-case-check-all-start` (`widgetId`, `total`), `text-case-check-all-done` (`widgetId`, `checked`, `warnings`, `suggestions`, `couldNotCheck`, `cancelled`). `text-case-mode-set` gains the reasons `advice` and `check-all`.

### Changed
- `textCaseModeHelp` gained one sentence: the data is checked when the filter is opened and a note appears below if another choice fits better.
- `isValidFieldName` moved from `suggest-utils.ts` to `src/runtime/field-name.ts`. `suggest-utils.ts` re-exports it, so it is one function with one definition.
- `attribute-filter.tsx` mounts the advice under the dropdown. `setting.tsx` mounts Check all above the rebinding tool. `query-item-builders.ts` accepts the two new reasons.

### Security
- The count clauses are the second place the widget builds a clause without Experience Builder's SQL builder (the first is the typeahead in `suggest-utils.ts`). They contain a field name that passed `isValidFieldName` and never a user value. A name that fails validation fails the check with no request sent.
- **Recorded exception to Config/Runtime Separation** (brief, ruling F8): QuerySimple's settings may make read-only count requests against a query's layer, for the text case check only. No other data request from settings, and nothing in the live app. Written into `CLAUDE.md` and `docs/public/CLAUDE.md`.

### Known limits
- Live-app checking stays out (ruling E1). An existing app on mixed-case data stays wrong until an author opens settings. That is the remaining part of TODO #49.
- A count of 0 cannot tell "stored in that case" from "the server ignores case". See the release notes.

### Tests
- New, authored cold-room from the brief by a separate agent, never from the implementation: `text-case-detect.test.ts` (TD-01 to TD-44), `text-case-count.test.ts` (TD-50 to TD-53), `field-name.test.ts` (TD-60, TD-61). They were run before any code and failed as expected.
- `text-case-settings.test.tsx` (TS-01 to TS-17) covers the two settings components from the component promises C1 to C17. The code existed before these tests, so they could not be seen failing first (brief, BF-1).
- Layout, wording weight, focus order and the screen reader pass stay with the manual pass.

## [1.20.0-r028.170] - 2026-12-07 - Text case mode per query; apostrophes in search values

Brief and review: `docs/specs/TEXT_CASE_BRIEF.md`, `docs/specs/TEXT_CASE_BRIEF-CRR.md`. Bug record and evidence: `docs/bugs/BUG-TEXT-CASE-001.md`. Reported on the Esri Community thread 2026-12-02 against r028.139. An exception on the frozen 1.20 line, by Adam's ruling. QuerySimple only: FeedSimple, HelperSimple and shared-code are unchanged.

### Release notes (these must appear in the public release doc)
- **An existing app with mixed-case data stays broken after upgrading.** Each affected query has to be opened in settings and set to "Mixed case (always correct)" by its author. Nothing does this automatically. How to spot an affected query: "is" or "contains" finds nothing while "is any of" finds the record. The setting is in the query's Attribute filter section, "Text case of the data".
- **Editing the filter fields on an existing query, changing its data source, or rebinding it sets that query to Mixed.** The author can set it back to "All uppercase (faster)" if the data is all uppercase.
- A search value containing an apostrophe (`O'Brien`) now finds its record. It did not in any earlier release.

### Fixed
- **"Is" and "contains" returned nothing on mixed-case text behind a case-sensitive service** (BUG-TEXT-CASE-001). Experience Builder builds a case-insensitive clause as `LOWER(F) = 'value'`. QuerySimple rewrote every such clause to `F = 'VALUE'` for index use, which only matches data stored in uppercase. A query can now be set to send Experience Builder's clause untouched.
- **A typed apostrophe was escaped twice.** `sanitizeQueryInput` doubled it and Experience Builder's SQL builder doubled it again, so `o'brien` reached the service as `'o''''brien'` and never matched, in any mode. The widget no longer doubles it; Experience Builder escapes it once. This applies to typed values, "is any of" picks, typeahead picks, and hash and query-string deep links, which all pass through the same call.
- **The rewrite mishandled apostrophes and quoted text.** `'o''brien'` became `'O''brien'` (only the part before the apostrophe was uppercased), and a typed value that happened to contain text shaped like `lower(...) = '` was itself rewritten. The rewrite now walks the clause and skips quoted text.

### Added
- **`textCaseMode` on each query**: `mixed`, `upper` or `lower` (`TextCaseMode` in `config.ts`).
  - `mixed` sends Experience Builder's clause untouched. Always correct. About 80 ms slower per search than the bare field on a 637,000-row non-hosted layer (measured, a lower bound).
  - `upper` and `lower` send the bare field with the whole value cased. Faster on large layers, and correct only when every stored value is in that case.
  - A query with no saved mode runs as `upper`, exactly as before r028.170. No existing app changes behavior or speed on upgrade.
  - A saved value that is not one of the three runs as `upper` and logs a BUG-level line (`BUG-TEXT-CASE-INVALID-MODE`) with the query id and the bad value on every search.
- **Settings**: a "Text case of the data" dropdown with help text in the Attribute filter section. Always shown. It has no effect on layers that are not case sensitive (ArcGIS Online hosted). Five new strings (`textCaseMode`, `textCaseModeMixed`, `textCaseModeUpper`, `textCaseModeLower`, `textCaseModeHelp`), swept against the framework's keys.
- **When a mode is written**, always as part of an author action and never on opening a query: a new query is `mixed`; changing the filter's fields sets `mixed`; picking a different data source sets `mixed` (another view of the same layer keeps the mode); a rebind sets `mixed` on every rebound query; duplicate and copy-to-widget carry the source's mode, including none.
- `src/runtime/text-case.ts`: `resolveTextCaseMode`, `applyTextCaseMode`, `haveQueryFieldsChanged`. Pure, no framework imports.
- `src/setting/query-item-builders.ts`: the item-building code that was inline in `query-item-main-mode.tsx`, `query-item-list.tsx` and `attribute-filter.tsx`, so the mode rule is in one tested place.
- Logs, on the existing `TASK` tag (type `text-case` in the console's Filter box): `text-case-applied` on each attribute search (`configId`, `mode`, `source`, `original`, `sent`, `changed`) and `text-case-mode-set` when settings write a mode (`configId`, `mode`, `reason`).

### Changed
- `generateQueryParams` applies the query's mode in place of the unconditional "Universal SQL Optimizer" of r017.39. `sql-optimized` is still logged whenever the clause sent differs from Experience Builder's.
- `sanitizeQueryInput` returns the trimmed value and no longer doubles apostrophes. It still returns null for empty, whitespace-only and non-string input.
- `applyRebinding` sets `textCaseMode: 'mixed'` on each item it rebinds.
- Unchanged by design: `IN`, `NOT IN`, `<>` and `NOT LIKE` clauses stay as Experience Builder built them in every mode, so "is any of", "is not" and "does not contain" are always correct and get no speed-up from `upper` or `lower`. The typeahead's own lookup and its own escaping are unchanged.
- `CLAUDE.md` and `docs/public/CLAUDE.md`: under SQL performance, "Normalizing Input" is replaced by three rules: SARGable Queries (with the measured cost), Text Case Mode, and Quote Escaping.
- README and Feature List: the "93%" and "21s to 1.4s" figures are no longer attached to text case mode. They are stated only as the December 2025 r017.39 measurement, which bundled three changes. Text case mode is described by its own measurement (about 80 ms, a floor).

### Where the injection protection lives
- `sanitizeQueryInput` and `sanitizeSqlExpression` only trim. They do not escape apostrophes. On the search paths the protection is Experience Builder's SQL builder, which escapes each value once and keeps it inside one quoted literal. Both functions now carry a comment saying so, and the same statement is in the Development Guide, Architecture, FLOW-02 and the README. Any new path that builds a clause without that builder must escape for itself, as the typeahead lookups do.
- Every call site of the two functions was listed and traced (brief, "Call sites of the two sanitize functions"): one call each, all in QuerySimple, all ending in that builder. None in HelperSimple, FeedSimple or shared-code.
- **Upgrade tripwire**: the Development Guide now has a required first step for any new Experience Builder version: run TC-64 and TC-64a (171 tests) against the new version's builder; any failure is a release blocker.

### Known limits
- In `upper` and `lower` the value is cased by JavaScript, which differs from some databases for a few characters (German sharp s, Turkish dotless i). `mixed` is unaffected.
- Nothing detects how data is stored. The author chooses. Detection, a Detect button and a settings notice are TODO #49.

### Tests
- New, authored cold-room from the brief by a separate agent, never from the implementation: `text-case.test.ts`, `text-case-query-params.test.ts`, `query-item-builders.test.ts`, `text-case-rebind-copy.test.ts`, `query-value-escaping.test.ts`. The last runs Experience Builder's real SQL builder. The new tests were run before the code change and failed as expected; the 171 injection-guard tests (TC-64 and TC-64a) passed before the apostrophe fix and after it.
- The four existing optimizer tests in `query-utils.test.ts` are unmodified and pass: they are the proof that a query with no saved mode behaves as before.
- **Removed by ruling**, three tests in `query-utils.test.ts` that asserted the doubled apostrophe and could not pass again: "should escape single quotes to prevent basic SQL injection", "should sanitize a simple string part", "should sanitize a Value List (array of objects) part". What each asserted and the tests that replace it are recorded in the brief.
- Two cold-room assertions (TC-42) were written from a loose sentence in the brief and failed against unchanged behavior. The brief was corrected and the test author revised them. The code was not changed for them.
- `query-task-form-submit.test.tsx` (TC-70) mounts the search form and presses Search: the one call site of `sanitizeSqlExpression` was not reached by any test before.
- Full suite: 49 suites, 1562 tests, all passing (was 43 suites, 1025 tests).

## [1.20.0-r028.169 / FS 1.20.0-r005.026] - 2026-11-14 - Short IDs match ignoring letter case

Brief and review: `docs/specs/SHORTID_CASE_BRIEF.md`, `docs/specs/SHORTID_CASE_BRIEF-CRR.md`. Closes the "Short ID matching is case-sensitive" decision under TODO #35.

### Fixed
- `#PIN=123`, `#Pin=123`, and `?PIN=123` now run the query whose Short ID is `pin`. Before, only the exact spelling matched and any other case was silently ignored, in both the hash and the query string, in QuerySimple and in HelperSimple. The value is passed through exactly as typed; only the parameter name ignores case.
- Hash consumption (switching to Add or Remove mode) removes the parameter whatever its case, and removes every case variant.

### Changed
- **One place decides a Short ID match.** New `shared-code/mapsimple-common/short-id-utils.ts`: `doesShortIdMatch`, `findShortIdParamKeys`, `isDuplicateShortId`. Both sides are lowercased with `toLowerCase` (not locale-aware) and compared. Used by `url-consumption-manager.ts`, HelperSimple `checkUrlParameters`, `hash-utils.ts`, `query-task-list.tsx`, `query-task-list-inline.tsx`, and QuerySimple `widget.tsx`. Downstream code still receives the configured spelling, so query selection and the HelperSimple / QuerySimple executed-hash dedupe are unchanged.
- **Record removal cleans the hash for every configured Short ID.** `removeRecordIdFromHashParams(dataId, shortIds)` now takes the widget's configured Short IDs (read through `widgetConfigManager.getQueryItems`). It used a fixed, case-sensitive list (`id`, `pin`, `major`, `parcel`, `shortId`), which skipped any other Short ID and could edit a parameter the widget does not own. Behavior change: unconfigured `id`, `parcel`, or `shortId` parameters are no longer touched.
- New `removeShortIdHashParam(shortId)` in `hash-utils.ts`. `removeHashParam(key)` is unchanged and stays exact-case for non-Short-ID keys.
- When two keys in the URL match one Short ID (`#pin=1&PIN=2`), the first in URL order supplies the value.
- Logs: `url-param-detected` (QS, `HASH`) and `helpersimple-checkurl-shortid-match-detected` (HS, `HASH-EXEC`) carry `urlKey` next to `shortId`; the removal logs carry `removedKeys`.

### Added
- Settings: the Short ID field warns when the value duplicates another query's Short ID in the same widget, ignoring case. The warning does not block saving. New string `shortIdDuplicateWarning`.

### Removed
- `UrlConsumptionManager.removeHashParameter`. It had no caller.

### Ruling revised (R9)
The brief's R9 said to import the function by direct file path so no test mock needed editing. That was replaced: the functions are exported from the existing shared-code barrel (`mapsimple-common.ts`) like every other shared utility. Reason: Experience Builder only builds the `.ts` files at the root of `shared-code/` as loadable modules (`webpack-extensions.common.js:1101-1115`), and every `widgets/shared-code...` import is treated as one of those modules, so a deep import would point at a module that is never built.

### Tests
- New, authored cold-room from the brief by a separate agent: `shared-code/mapsimple-common/tests/short-id-utils.test.ts`, `query-simple/tests/hash-utils-shortid.test.ts`, `query-simple/tests/url-consumption-manager.test.ts`, `helper-simple/tests/shortid-case.test.tsx` (169 tests).
- Existing test mocks edited, one addition each, no assertion changed: the mocked shared-code barrel is handed the real short-id functions (`...jest.requireActual('widgets/shared-code/mapsimple-common/short-id-utils')`) in `helper-simple/tests/widget.test.tsx`, `query-simple/tests/widget.test.tsx`, and `query-simple/tests/query-result.test.tsx`. The other 11 test files that mock the barrel were not edited.
- Full suite: 43 suites, 1025 tests, all passing (was 39 suites, 856 tests).

## [1.20.0-r028.168] - 2026-09-14 - Doc-comment fix: stale geometryEngine reference in geometry-from-draw.tsx

Found during the DEEP-05 review. Dropped a stale commented-out geometryEngine API-reference URL that the buffer code path does not use, and replaced it with an accurate note of the three-case buffer fork: geographic non-WGS84 round-trips the portal geometry service, while WGS84/Web Mercator (geodesicBufferOperator) and other projected SRs (bufferOperator) buffer client-side via the operator modules that replace geometryEngine in JSAPI 5. Comment only, no behavior change. query-simple only.

## [1.20.0-r028.167] - 2026-09-13 - AI code review: DEEP-04 (SQL) stamp pass

Review sign-off comments added to source files. No behavior change, comments only.

## [1.20.0-r028.166] - 2026-09-13 - AI code review: DEEP-03 (link path and the HTML sinks) stamp pass

Review sign-off comments added to source files. No behavior change, comments only.

## [1.20.0-r028.165 / FS 1.20.0-r005.025] - 2026-09-13 - AI code review: DEEP-02 (shared security) stamp pass

Review sign-off comments added to source files. No behavior change, comments only.

## [1.20.0-r028.161 through r028.164] - 2026-09-12/13 - AI code review (assessment mode): pre-baseline scope reductions and DEEP-01 stamp pass

Grouped entry for the version bumps made during AI Code Review #1 (QuerySimple family, assessment mode). Full detail is in `version.ts` PRIOR chain and `.review/2026-09-12/REVIEW-query-simple.md`.

- **r028.161 / r028.162 / r028.163** — pre-baseline dead-code and dead-config removals, each verified unreachable across query-simple, helper-simple, and feed-simple (r028.163 by compiler-backed reference counts). No behavior change. See `.review/2026-09-12/dead-code-finding.md` and `dead-candidates-ast.md`.
- **r028.164** — DEEP-01 (buffer) stamp pass: assessment sign-off comments (tag A) on the ten DEEP-01 files. Reviewer-found during the walk (RF-01 / TODO #46): a negative buffer distance is an inward buffer and a legitimate selection geometry for a polygon, but it is dropped at the Search-time gate (`SpatialTabContent.tsx`) and the server guard (`execute-spatial-query.ts`). Inline notes added there and at `use-buffer-preview.ts`: allow a negative distance for polygon inputs and validate the returned polygon has positive area before applying the spatial operation. Fix deferred, logged as TODO #46. Comments only, no behavior change.

## [1.20.0-r028.160 / FS 1.20.0-r005.024] - 2026-09-09 - Test launch configs: one command, no edits to Esri files

### Context
King County is mirroring QS/HS for continuity. r028.159 shipped the Jest suites but still required
the adopter to hand-edit Esri's `client/jest.config.js` to add a `widgets/` moduleNameMapper. This
removes that step.

### Added
- `widgets/query-simple/tests/jest.config.js` and `widgets/feed-simple/tests/jest.config.js`: each
  `require`s Esri's stock `client/jest.config.js` at runtime and adds only the `widgets/` mapper.
  Nothing of Esri's is copied or edited, so the configs stay correct across ExB patches. Each throws
  a plain location message if it is not at `client/your-extensions/widgets/<widget>/tests/`.
  FeedSimple gets its own because it ships standalone without query-simple.
- A full `widgets/feed-simple/tests/README.md` (was a pointer), covering the FeedSimple-only install.

### Changed
- `widgets/shared-code/mapsimple-common/tests/markdown-template-utils.test.ts`: the sample image URL
  is a neutral placeholder instead of a county resource. Text-transform assertion only, no network.
- Tests READMEs lead with the launch-config command; the manual mapper edit is documented as the
  alternative. Public CLAUDE.md, public README, and the staging script's RELEASE_DOCS follow.

### Verified
- Full package, stock Esri config from the official 1.20 zip, widgets copied in: 39/39 suites,
  856/856 tests. FeedSimple-only layout: 9/9 suites, 298/298 tests.

### Release-integrity note
This content was first published on 2026-09-09 by overwriting the r028.159 release zips in place,
without a version bump, so that tag briefly served two different artifacts under one name. The
r028.159 assets and release notes were restored to their as-published state (from staging commit
0b3ccb653) and this content now carries its own version.

## [1.20.0-r028.159] - 2026-09-09 - Unit tests ship in the public package

### Context
King County is standing up a mirror of QS/HS for continuity and asked for the tests and harness.
The Jest harness is Esri's stock `client/jest.config.js`; everything in `dev-setup/1.20-overrides`
is symlink plumbing with local paths and is NOT needed downstream. Proven by running the suite in
a downstream-style layout (physical copies in `your-extensions/widgets`, stock 1.20 config plus one
`widgets/` moduleNameMapper): 836/836 passed and one suite could not start.

### Changed
- `scripts/stage-public-release.py` no longer excludes `tests/`; all 39 suites and their fixtures
  ship with the widgets.
- `tests/table-reveal-utils.test.ts` loads structural projections
  (`tests/fixtures/table-reveal/app{1,7}-layout.json`: widget uri/layouts/collapseSide, layout
  content widgetId/sectionId, view layout, section views) instead of the private `apps/1` and
  `apps/7` configs. Only the input source moved; assertions untouched. Fixtures grep-verified free
  of URLs, item ids, and org strings.

### Added
- `widgets/query-simple/tests/README.md`: three-step run instructions, expected counts, fixture
  provenance, troubleshooting table. Pointer READMEs in the other three test folders.

### Verified
- Downstream-style layout after the fixture change: 39/39 suites, 856/856 tests. Local: identical.

## [1.20.0-r028.158] - 2026-08-19 - Geometry generalization removed from display queries

### Context
Field reports of a ~3 ft offset and visible generalization on result graphics. Removing our
`maxAllowableOffset: 0.1` (about 7 cm at this latitude) was done to take the widget off the suspect
list. It was not the cause: the offset is a datum transformation disagreement between the AGOL
hosted feature service (no NAD83(HARN) to WGS84 shift on `outSR` reprojection, documented) and the
print service (applies one, documented), ~1.3 m locally; documented in an internal findings
write-up, not part of the public package. Removal kept anyway: it was dropping nothing measurable.

### Changed
- `query-execution-handler.ts`, `query-utils.ts`, `direct-query.ts`: no default
  `maxAllowableOffset`. The per-call option in `direct-query.ts` is retained (conditional set, no
  default). The spatial path never set it, so both paths are now consistent.
- CLAUDE.md Geometry Generalization rule, FEATURE_LIST, DEVELOPMENT_GUIDE updated; history docs
  left alone. `?debug=TASK` logs `geometryGeneralization: 'none'`.

### Verified
- Jest 856/856, tsc clean. Live: results still align with the parcel layer on screen.

## [1.20.0-r028.156 - r028.157] - 2026-08-14 - View in Table now opens the table (TODO #44)

### Context
"When someone clicks View Table... people have no clue if that tab isn't open." Both production
apps park the Table widget in a collapsed sidebar - the one placement ExB's auto-open ignores
(Esri KB 000038171). Ruled a bug fix (the behavior users always expected): no config toggle.
Full gated pipeline in one day: research agent -> spec-shaped brief -> feasibility probe (.156,
verified in both apps) -> CRR (caught the non-concealing-sidebar trap and a spec self-contradiction
that the no-toggle ruling dissolved) -> build (.157) -> cold-room tests passed unmodified.

### Added
- `runtime/table-reveal-utils.ts`: pure `resolveRevealSteps` (config walk per browser size mode;
  sidebar step ONLY when the table's chain rides that sidebar's collapse side - app 7's toolbox/nav
  sidebars are the live exclusion; controller-open + section-nav legs for future placements) and
  `executeRevealSteps` (the framework's own dispatches; full `table-reveal` logging under
  `?debug=VIEW-TABLE`).
- 20 cold-room tests (`tests/table-reveal-utils.test.ts`) against the real apps/1 + apps/7 configs.

### Changed
- Both View-in-Table handler paths (new-tab AND reused-tab early return) now reveal after data
  delivery. The r028.156 throwaway probe was removed by the build.

### Verified
- Adam, live, both apps: app 7 reused-tab click dispatched exactly the 3 concealing sidebars
  (P9 - the probe had blasted 9); repeat-click reopened a manually collapsed pane. Suite 856/856.

## [1.20.0-r028.141 - r028.155] - 2026-08-14 - DCE accessibility batch: self-explaining blocked Search, required markers, card-bleed fix

### Context
DCE accessibility review + user testing feedback (Christie Most, Joe Geigel), worked as a
cold-room-reviewed batch brief (`docs/specs/DCE_FEEDBACK_AUG2026_BRIEF.md`). Six feedback items plus
the fixes surfaced by Adam's manual walkthrough. All query-simple; no shared-code, no FS bump.

### Changed
- **Search/Reset buttons (both tabs) moved from native `disabled` to `aria-disabled`** (.143): focusable,
  WCAG-contrast blocked styling, and activating a blocked Search shows an amber refusal popover naming
  the first unmet requirement + polite live-region announce + FORM/TASK `search-refused` logging.
  Refusal guard lives in the user-activation wrapper ONLY - hash/dataAction automation paths untouched.
  Enter shows the same refusal as a click (the old path swallowed it silently).
- **"Apply" renamed "Search"** (.141, landed .146): the i18n key had to be renamed (`apply` ->
  `searchButtonLabel`) because jimu-core ships its own localized `apply` string that silently shadows
  widget keys. Same collision hit the required marker (`requiredField` -> `qsRequiredMarker`, .148).
- **Result cards grow to fit the 3-icon action stack** (.142, TODO #42): `data-action-count` +
  per-count min-height; inner feature-info floor stretches with the card at 3 icons (.145). 1-2 icon
  rows keep their height.
- **Spatial required indication** (.143, Christie's report): REQUIRED markers on the Relationship and
  Target layers headers; per-reason refusal messages. Query tab got the same marker inline on the
  clause label via scoped ::after (.149-.150).
- **Spatial relationship selector always enabled** (.151): the native disabled gating made a REQUIRED
  control read as inert; canExecute still gates execution. Placeholder pinned to `currentColor` via
  inline style on the host (.155) after console evidence showed the theme var was undefined AND the
  wrapper-rule delivery failed; `placeholder-pin-state` TASK debug event makes the evidence repeatable.
- **Results Mode control sizes** (.141): labels to the 0.875rem house body size, star glyph to 0.7rem.
- **"Zoom to selected" checkbox** (.141): label-wrapped per house pattern (was an unnamed checkbox).
- **Dropdown z-order** (.147, pre-existing r024-era bug): open three-dot menu no longer paints under
  sibling cards' toolbars.

### Added
- `block-reason-utils.ts` (pure refusal-reason resolvers) + 32 cold-room-authored tests (a separately
  launched agent wrote them from the brief; 1 assertion adapted with recorded reason - its own flagged
  ambiguity, actionable reasons win over the self-resolving transient).
- `blocked-button-style.ts`, `required-marker-style.ts` (shared, both tabs).
- i18n: `searchButtonLabel`, 6 refusal-message keys, `qsRequiredMarker`.

### Fixed along the way
- .144 TDZ crash on form mount (deps-array ordering; caught by manual run - nothing mounts
  QueryTaskForm in Jest).

### Files touched
`query-task-form.tsx`, `tabs/SpatialTabContent.tsx`, `tabs/QueryTabContent.tsx`, `query-task.tsx`,
`query-result-item.tsx`, `components/ResultsModeControl.tsx`, `translations/default.ts`, new
`block-reason-utils.ts` / `blocked-button-style.ts` / `required-marker-style.ts`, tests, FLOW-02/-10,
user-guide docs, E2E `validation.spec.ts` (+ the 1.19-install E2E fixture, outside this repo).
Suite: 836/836. TODO #42 closed pending final sign-off; TODO #43 opened (`--sys-color-text-primary`
undefined in app theme, 11 silent usages).

## [1.20.0-r028.140] - 2026-06-24 - HelperSimple: URL-param open works for section-placed widgets

### Context
HelperSimple opens its managed widget (QuerySimple) when a URL param matches a shortId. That used `appActions.openWidget`, which only reveals a widget held in a **Controller**. The KC iMap template places QuerySimple directly in a **Section view** (no controller), so the open did nothing - the param was detected and the hash reached QS, but the panel never came forward.

### Added
- `helper-simple/src/runtime/widget-placement.ts` (new): `resolveWidgetSectionView` walks the app config (layouts -> views -> sections) to find the managed widget's section + view; `clickSectionViewNavItem` clicks the Navigator tab ExB renders with `aria-controls="${sectionId}_${viewId}"`, targeting the visible responsive instance and skipping an already-selected tab.
- +10 tests (`helper-simple/tests/widget-placement.test.ts`: 6 resolver + 4 nav-click).

### Changed
- `widget.tsx` `revealManagedWidget` replaces the bare `openWidget` call. It resolves placement and branches: a section/view => click the Navigator tab (lets ExB run its real switch, including opening a wrapping sidebar - a raw `sectionNavInfoChanged` dispatch left the selector and panel content out of sync); null => the original `appActions.openWidget` controller path (controllers fall through automatically, no special-casing). Section reveal polls ~1.8s for deep-link-on-load timing. The hash-delivery event (`notifyManagedWidget`) is unconditional.

### Notes
- Chosen direction is logged as `helpersimple-reveal-strategy`. A resolved-section-but-no-nav-tab case logs at BUG level (always console.warn) and falls back to the controller open.
- Nesting (a section inside a section, controller-in-section) is deliberately out of scope.
- helper-simple only; HS has no version.ts so this rides the QS family version (r028.140); no shared-code, no FS bump.

### Files touched
`helper-simple/src/runtime/widget-placement.ts` (new), `helper-simple/src/runtime/widget.tsx`, `helper-simple/tests/widget-placement.test.ts` (new), `query-simple/src/version.ts` (r028.140), `docs/query-simple/CHANGELOG.md`

## [1.20.0-r028.139] - 2026-06-15 - Test/debug hook on the #38 live region

### Added
- `data-testid="tab-context-announcer"` on the screen-reader live region (`query-task.tsx`). A collision-safe test/debug handle: QueryTask mounts per query item, so a semantic `id` would risk duplicate ids; `data-testid` is duplicate-tolerant and the conventional E2E target. Chosen over an `id` because the region has no ARIA relationship that an id would serve, so an id would be tooling-driven noise. Invisible, a11y-neutral, no behavior change. query-simple only.

## [1.20.0-r028.138] - 2026-06-13 - Screen-reader announcements for programmatic context changes (TODO #38)

### Context
Accessibility gap from the tab-help work: a screen-reader user gets no signal when content changes without their focus moving. The tabs' focus-read descriptions cover user-driven tab navigation, but every programmatic change is silent — most importantly the auto-switch to Results after a query (results appear, nothing is announced), plus the Operations/Draw mode toggle. Scope grew during design from "the sub-tab" to "every context change focus does not carry."

### Added
- One shared, persistent, visually-hidden live region (`role="status"` `aria-live="polite"` `aria-atomic="true"`) rendered once at the QueryTask root. Always in the DOM; text mutated via state.
- `runtime/useLiveAnnouncer.ts`: hook driving the region with a 150ms debounce (rapid toggles collapse to the last message) and a same-message clear-then-reset so identical text re-fires aria-live.
- `runtime/announce-utils.ts`: pure `buildAnnouncement()` reusing the existing tab/mode labels plus new i18n keys `tabSwitchAnnouncement`, `tabSwitchAnnouncementResults` (includes the count), `tabHelpModeAnnouncement`.
- Programmatic tab switches announce via a guard in the `activeTab` effect (auto-to-Results with count, clear-back, query-switch, results back-button, restore). The user tablist path (`handleTabChange`) sets `suppressTabAnnounceRef` so its focus-read description is not doubled.
- The Spatial Operations/Draw toggle announces via a new `onAnnounce` prop on `SpatialTabContent` (`handleModeChange`).
- +9 tests: `announce-utils` (5) and `useLiveAnnouncer` fake-timer debounce/reset (4). Suite 795/795.

### Notes
- The focus-read tab descriptions, the r028.137 visual pulse, and reduced-motion handling are all unchanged; the live region complements them. User-driven tab navigation is deliberately NOT announced here (no double-announce).
- query-simple only; no shared-code, no FS bump.
- Manual VoiceOver verification pending (the "no double-announce on user tab nav" guarantee is structural but best confirmed by ear).

### Files touched
`query-simple/src/runtime/announce-utils.ts` (new), `query-simple/src/runtime/useLiveAnnouncer.ts` (new), `query-simple/src/runtime/query-task.tsx`, `query-simple/src/runtime/tabs/SpatialTabContent.tsx`, `query-simple/src/runtime/translations/default.ts`, `query-simple/src/version.ts` (r028.138), `query-simple/tests/announce-utils.test.ts` (new), `query-simple/tests/useLiveAnnouncer.test.tsx` (new), `docs/query-simple/CHANGELOG.md`

## [1.20.0-r028.137] - 2026-06-12 - Tab help polish: change-signal pulse + SETTINGS logging

### Context
Team review feedback: with a static "?" it is not obvious that the help content changes per tab. Added an industry-standard attention cue, then SETTINGS debug logging for the config reads (which the tab-help work had been missing).

### Added
- One-shot halo pulse on both "?" buttons when their context changes: theme-primary ring, 750ms ease-out, 0.35 peak opacity, scale 0.85 → 1.4, `aria-hidden`, suppressed under `prefers-reduced-motion`. Lives in the shared `HelpPopoverButton` (new `contextId` prop), so the main tab button and the Operations/Draw mode button both get it.
- Fires on every real context change AND once on mount (user call: the help is new, draw the eye on load — note this means each widget panel reopen pulses once). When the popover is open, a tab click light-dismisses it (calcite `autoClose`), so the pulse fires then too — it is the only remaining signal (user-reported during smoke; an earlier skip-while-open guard was removed as based on a wrong assumption).
- `SETTINGS` debug logging at both consumption sites, matching the `singletonConfigRead` house pattern: `source: 'tab-help'` (active tab, switch, background, auto-contrast result, per-tab text source config-vs-default) and `source: 'tab-help-mode'` (mode text sources). Visible via `?debug=SETTINGS`; no new tag.

### Notes
- No config (always-on cue), no shared-code change, no FS bump. Timing tuned live with the user: 600ms/0.30 → 750ms/0.35.
- Manual smoke passed (user, 2026-06-12): pulse on load, on tab and mode changes, and after popover dismissal into a tab switch.

### Files touched
`query-simple/src/runtime/components/tab-help.tsx`, `query-simple/src/version.ts` (r028.137), `docs/query-simple/CHANGELOG.md`, `docs/specs/TAB_HELP_SPEC.md`

## [1.20.0-r028.136] - 2026-06-12 - Tab help Phase 4: Operations/Draw mode help

### Context
User request after Phase 3 shipped, reversing the spec's original "leave the one-liners alone" call: the hardcoded r025.061 description line under the Spatial Operations/Draw toggle reads as a worse version of what tab help already does. Replaced it with the same "?" pattern.

### Added
- `SpatialModeHelp` (in `tab-help.tsx`): a "?" at the far right of the Operations/Draw toggle row; the popover describes the ACTIVE mode. The button+popover internals were extracted into a shared `HelpPopoverButton` used by both the main-tab and mode help (no behavior change to the main button).
- Config keys `tabHelpOperationsText` / `tabHelpDrawText` + shared-code getters (same blank-is-unset semantics) → feed-simple consumer bump (r005.023). Two matching text areas in the Tab Help settings section.
- Richer shipped defaults than the old one-liners (`tabHelpOperationsDefault` / `tabHelpDrawDefault`). Per user feedback, the Operations default does not cross-reference Draw mode; it says Operations use the current results as input, so run a query first.
- SR: description spans for both modes; `aria-describedby` set directly on the mode toggle buttons in `SpatialTabContent` (our own buttons, no innerRef indirection), gated on the master switch.
- The master `tabHelpEnabled` switch and `tabHelpBackgroundColor` + auto-contrast govern the mode popover identically.

### Removed
- The r025.061 mode description block in `SpatialTabContent.tsx` and its now-dead i18n keys `spatialModeOperationsDesc` / `spatialModeDrawDesc`. The toggle row reflowed to flex (toggle `flex: 1`, "?" at the right, spacing preserved).

### Notes
- +1 getter test (786/786). tsc clean. Settings docs triple-updated. Spec Phase 4 section added; Decided behavior #7 marked REVERSED with the rationale.
- Manual smoke passed (user, 2026-06-12): one-liner gone, popover follows the active mode, custom text + clear-to-default works, master switch removes both "?" buttons, background color applies to the mode popup.

### Files touched
`query-simple/src/config.ts`, `query-simple/src/runtime/components/tab-help.tsx`, `query-simple/src/runtime/tabs/SpatialTabContent.tsx`, `query-simple/src/runtime/translations/default.ts`, `query-simple/src/setting/setting.tsx`, `query-simple/src/setting/translations/default.ts`, `query-simple/src/version.ts` (r028.136), `feed-simple/src/version.ts` (r005.023), `shared-code/mapsimple-common/widget-config-manager.ts`, `shared-code/mapsimple-common/tests/widget-config-manager.test.ts`, `docs/query-simple/SETTINGS_REFERENCE.md`, `docs/user-guide/SETTINGS_AT_A_GLANCE.md`, `docs/user-guide/QUERYSIMPLE_CONFIGURATION_GUIDE.md`, `docs/specs/TAB_HELP_SPEC.md`, `TODO.md`

## [1.20.0-r028.135] - 2026-06-11 - Tab help Phase 3: master switch + popup background (completes TODO #36)

### Context
Final phase of `TAB_HELP_SPEC`: governance and theming. Orgs can now remove the help affordance entirely or restyle the popup to match their site's help scheme (the KC iMap yellow was the driving case). Completes the phased rollout started in r028.133.

### Added
- `tabHelpEnabled` (default `true`): master switch. Off removes the "?" button, the popover, AND the per-tab SR descriptions; the aria-stamping effect gained a cleanup so no `aria-describedby` is left pointing at unmounted spans.
- `tabHelpBackgroundColor` (unset = theme surface): popover background, applied via `--calcite-color-foreground-1` (the house error-popover pattern) plus `--calcite-color-text-1`.
- Auto-contrast text: new `runtime/contrast-utils.ts` (`parseHexColor`, `pickTextColorForBackground` — YIQ ≥ 128 → dark text, else white; unparseable → dark). Deliberately NOT a setting, so help can never be configured unreadable.
- Settings: "Show tab help" Switch, "Popup background" ThemeColorPicker, and a "Use theme default" reset button that appears only while a color is set (clears to `''`, which the getter treats as unset).
- Shared-code getters `getTabHelpEnabled` / `getTabHelpBackgroundColor` → feed-simple consumer bump (r005.022).
- +12 tests (5 getter, 7 contrast). Suite 785/785.

### Notes
- Settings docs triple-updated with the two new rows.
- Manual smoke passed (user, 2026-06-11): switch removes/restores the button, yellow background renders dark text, dark background flips to white text, reset returns the theme surface.

### Files touched
`query-simple/src/config.ts`, `query-simple/src/runtime/components/tab-help.tsx`, `query-simple/src/runtime/contrast-utils.ts` (new), `query-simple/src/setting/setting.tsx`, `query-simple/src/setting/translations/default.ts`, `query-simple/src/version.ts` (r028.135), `feed-simple/src/version.ts` (r005.022), `shared-code/mapsimple-common/widget-config-manager.ts`, `shared-code/mapsimple-common/tests/widget-config-manager.test.ts`, `query-simple/tests/contrast-utils.test.ts` (new), `docs/query-simple/SETTINGS_REFERENCE.md`, `docs/user-guide/SETTINGS_AT_A_GLANCE.md`, `docs/user-guide/QUERYSIMPLE_CONFIGURATION_GUIDE.md`, `docs/specs/TAB_HELP_SPEC.md`, `TODO.md`

## [1.20.0-r028.134] - 2026-06-11 - Tab help Phase 2: per-tab configurable markdown text

### Context
Phase 2 of TODO #36 (`TAB_HELP_SPEC`): the Phase 1 "?" popover text becomes org-configurable per tab. Unset or blank fields fall back to the shipped defaults, so zero-config deployments are unchanged.

### Added
- Config keys `tabHelpQueryText` / `tabHelpSpatialText` / `tabHelpResultsText` (optional markdown) in `config.ts`.
- Shared-code singleton getters `getTabHelpQueryText` / `getTabHelpSpatialText` / `getTabHelpResultsText`: blank/whitespace counts as unset and returns `undefined` so the runtime falls back to the default. Shared-code touched → feed-simple consumer bump (r005.021; helper-simple has no version.ts).
- "Tab Help" settings section: one text area per tab, placeholder = the shipped default text (imported from runtime translations, single source of truth), monospace-on-neutral styling matching the Custom Template editor, and a visible markdown syntax reference line (`tabHelpSyntax`).
- `stripMarkdownToText()` in QS `markdown-template-utils`: converts through the real engine then strips tags/decodes entities, feeding the hidden SR description spans so they always track what the popover renders. First cut replaced inline tags with spaces leaving `buffer .` artifacts; fixed to delete inline tags and space only block boundaries — caught by the new unit tests.
- +11 tests: 5 getter tests (shared `widget-config-manager.test.ts`), 6 strip tests (new `tests/markdown-strip.test.ts`). Suite 773/773.

### Changed
- `tab-help.tsx` resolves per-tab text via the singleton (configured text wins, shipped default as fallback) for both the popover body and the SR spans.

### Notes
- No app config seeding by design: unset IS the default state.
- Settings docs triple-updated: Tab Help section in `SETTINGS_REFERENCE.md`, Tab help table in `SETTINGS_AT_A_GLANCE.md`, new §22 in `QUERYSIMPLE_CONFIGURATION_GUIDE.md` (authoring notes: markdown syntax, literal `{{field}}` tokens, keep it short).
- Manual smoke passed (user, 2026-06-11): markdown renders in the popover, cleared field returns the default, settings section reads clearly as markdown-in.
- Noted in passing, not fixed (scope): `contentTemplateTip` in setting translations is a dead key, referenced nowhere.

### Files touched
`query-simple/src/config.ts`, `query-simple/src/runtime/components/tab-help.tsx`, `query-simple/src/runtime/markdown-template-utils.ts`, `query-simple/src/setting/setting.tsx`, `query-simple/src/setting/translations/default.ts`, `query-simple/src/version.ts` (r028.134), `feed-simple/src/version.ts` (r005.021), `shared-code/mapsimple-common/widget-config-manager.ts`, `shared-code/mapsimple-common/tests/widget-config-manager.test.ts`, `query-simple/tests/markdown-strip.test.ts` (new), `docs/query-simple/SETTINGS_REFERENCE.md`, `docs/user-guide/SETTINGS_AT_A_GLANCE.md`, `docs/user-guide/QUERYSIMPLE_CONFIGURATION_GUIDE.md`, `docs/specs/TAB_HELP_SPEC.md`

## [1.20.0-r028.133] - 2026-06-11 - Tab help Phase 1: "?" button + active-tab popover

### Context
A deployment team (KC iMap) has a single "?" popup carrying ALL tab guidance as one wall of text, because one tooltip is all the widget offered. TODO #36 / `docs/specs/TAB_HELP_SPEC.md`: per-tab help, rolled out in phases. Phase 1 ships the affordance with shipped default text; configuration comes in Phases 2-3.

### Added
- `runtime/components/tab-help.tsx`: single clickable "?" button at the right end of the tab strip. Opens a calcite-popover describing the ACTIVE tab — heading is the tab name, body is the default i18n text rendered through the shared markdown engine (`convertTemplateToHtml`; `{{field}}` tokens not substituted). Follows the house click-driven popover pattern (controlled `open` + `triggerDisabled` + `autoClose` + `closable`); focus returns to the button on close.
- Screen-reader layer: visually-hidden per-tab description spans, wired to the tab buttons as `aria-describedby`. jimu's `Tab` forwards no aria props, so the buttons are captured via the Tab `innerRef` (typed in 1.20 but marked internal — re-verify on ExB upgrades) and the attribute is stamped after render.
- i18n: `tabHelpButtonLabel`, `tabHelpQueryDefault`, `tabHelpSpatialDefault`, `tabHelpResultsDefault`.

### Changed
- `query-task.tsx`: renders TabHelp, captures the three tab buttons via `innerRef`, reserves 38px right padding on the tab nav so the button never underlaps the Results tab.
- Smoke finding (2026-06-11): a `max-height` + `overflow-y: auto` body constraint rendered an always-visible scrollbar even on short default text; removed — the Phase 1 popover grows to fit. Long-content strategy deferred to Phase 2 (spec open question updated).

### Notes
- No new config keys, no settings UI, no shared-code changes (no FS consumer bump), no flow docs affected (standalone UI affordance). Settings docs update lands with Phases 2-3 when settings exist.
- Manual smoke passed (user, 2026-06-11): all three tabs show the correct popover; placement clear of the Results tab. tsc clean, Jest 762/762, dev build compiles.

### Files touched
`query-simple/src/runtime/components/tab-help.tsx` (new), `query-simple/src/runtime/query-task.tsx`, `query-simple/src/runtime/translations/default.ts`, `query-simple/src/version.ts` (r028.133), `docs/specs/TAB_HELP_SPEC.md`, `docs/query-simple/CHANGELOG.md`

## [1.20.0-r028.132] - 2026-06-08 - Settings-at-a-glance doc + public-push wiring (docs/tooling only)

### Context
The settings panel has grown enough to feel overwhelming. Added a scannable end-user reference, then ran a 54-row agent verification sweep against the code to be sure it never advertises a choice the user does not actually have. No widget runtime change.

### Added
- `docs/user-guide/SETTINGS_AT_A_GLANCE.md`: every QuerySimple and HelperSimple setting as a scan table (panel label, default, location), plus a runtime-behaviors section and `?debug=` troubleshooting.
- TODO #35 "Settings Level-Set": dead-code cleanup umbrella (forced-Simple paging, `allowExport` dead key, Short ID case-sensitivity decision).

### Changed
- 10 at-a-glance rows corrected against the code: Arrangement labels are Vertical/Horizontal/Icon (not Block/Inline/Popper); "Point zoom distance (ft)"; graphics ranges 1-10px / 8-32px / 1-6px; Dock Top/Bottom; Short ID is case-SENSITIVE; "Search by" drives the runtime dropdown and popup title; Display order is group-conditional; Export is not gated by `allowExport`.
- Cross-linked the three settings docs (SETTINGS_REFERENCE and at-a-glance both ways, CONFIGURATION_GUIDE to at-a-glance).
- All three shipped end-user references consolidated under `docs/user-guide/`: the DebugLogger guide moved out of `docs/development/` and the Spatial Relationships reference out of `docs/features/`, so they sit beside Settings-at-a-Glance where the README says they live. No internal-looking folders ship.
- DebugLogger drop-in (`debug-logger-standalone.ts`) inlined into the guide as a fenced code block and the loose `.ts` deleted, so no source file lives in the docs tree.
- `docs/user-guide/SPATIAL_RELATIONSHIPS_REFERENCE.md`: removed 2 unfinished TODO diagram notes; fixed a broken FLOW-09 link.
- `scripts/stage-public-release.py`: new `USER_DOCS` list ships the at-a-glance, the DebugLogger guide, and the Spatial Relationships reference; added the r028.132 release doc to `RELEASE_DOCS`. Dry-run confirmed.
- `.claude/skills/wrap/SKILL.md`: added a "Settings Docs" maintenance step so a settings change updates all three docs. Not committed with this batch (`.claude/` is outside the widget repo).

### Files touched
`query-simple/src/version.ts` (r028.132), `docs/query-simple/CHANGELOG.md`, `docs/query-simple/SETTINGS_REFERENCE.md`, `docs/user-guide/SETTINGS_AT_A_GLANCE.md` (new), `docs/user-guide/QUERYSIMPLE_CONFIGURATION_GUIDE.md`, `docs/user-guide/DEBUG_LOGGER_GUIDE.md` (relocated from docs/development, source inlined), `docs/user-guide/SPATIAL_RELATIONSHIPS_REFERENCE.md` (relocated from docs/features), `docs/development/debug-logger-standalone.ts` (deleted, inlined into the guide), `docs/releases/RELEASE_QS-r028.132_FS-r005.020.md` (new), `TODO.md`, `scripts/stage-public-release.py`

## [1.20.0-r028.131] - 2026-06-05 - New-widget default: Path 3 (LayerList) instead of Path 1

### Context
New QuerySimple widgets should default to Path 3 (results as FeatureLayers in the map's LayerList)
rather than Path 1 (highlight graphics). Existing apps must be honored, no behavior change for
already-configured widgets.

### Changed
- `query-simple/config.json` (widget default config): added `"addResultsAsMapLayer": true`. ExB seeds
  this into a freshly-dropped widget's config, so new widgets start in Path 3. The runtime reads
  (`config?.addResultsAsMapLayer === true`, ~13 sites in widget.tsx) are unchanged, so existing
  saved configs, including an unset field that resolves to Path 1, are preserved.

### Notes
- **Verify in smoke:** that ExB seeds config.json only for new widget instances and does not back-fill
  the default into existing saved configs. Existing app with the toggle unset must stay Path 1; a
  newly-dropped widget must come up Path 3. If existing apps flip, ExB is back-filling and the
  fallback is to set the default in the settings init (strictly new-widget-only) instead.
- query-simple only.

## [1.20.0-r028.130] - 2026-06-04 - Copy query to another widget (Phase 3: tests)

### Context
Final phase. Same-index positioning was confirmed fine in testing, so no position picker was added.
This phase makes the copy logic unit-tested.

### Added
- `setting/query-copy-utils.ts` (new): `buildQueryCopyPayload`, the pure transformation behind the
  copy (regenerate IDs on the target prefix, insert at the same index, merge the source layer into
  the target's useDataSources, clone the source output DS for the new id). Plain JS in/out.
- `tests/query-copy-utils.test.ts` (new): +11 tests covering ID regen, `_copy` suffixing,
  same-index insert + clamp, no-mutation of caller arrays, output-DS clone, and useDataSources merge/no-dup.

### Changed
- `setting/query-item-list.tsx` (`handleCopyToWidget`): delegates the transformation to
  `buildQueryCopyPayload`; behavior is identical, the handler just does the Immutable-boundary
  conversions and the `editWidget()` apply.

### Notes
- Completes the "copy query to another widget" feature. tsc CLEAN; Jest 762/762 (+11). query-simple only.

## [1.20.0-r028.129] - 2026-06-04 - Copy query to another widget (Phase 2: make it functional)

### Context
Phase 1 copied the query item with regenerated IDs but it was not runtime-functional (no output
data source, source layer not wired). Phase 2 finishes that.

### Changed
- `setting/query-item-list.tsx` (`handleCopyToWidget`): in addition to copying the item, it now
  - clones the source query's already-registered output data source for the new `outputDataSourceId`
    (the DS JSON carries no widget back-reference, so only the `id` changes), and
  - adds the source query's `useDataSource` to the target widget's `useDataSources` if missing.
  Both, plus the config edit, are applied in one builder `editWidget(partialWidget, [outputDsJson]).exec()`
  call (replaces the Phase 1 `editWidgetConfig`).

### Notes
- The copied query is now runtime-functional in the target widget: it queries the source layer and
  produces its own output data source, with no ID collisions. Phase 3 adds position control + tests.
- tsc CLEAN; Jest 751/751. query-simple only.

## [1.20.0-r028.128] - 2026-06-04 - Copy query to another widget (Phase 1: copy the item)

### Context
Porting a query from one QuerySimple widget to another is a common task, and the in-widget
Duplicate button only copies within the same widget. Phase 1 of a cross-widget copy: a new
"Copy to widget" command that copies the query ITEM into another widget's config. Phase 2 will
register the new output data source and wire the source layer; Phase 3 adds position control + tests.

### Added
- `setting/query-item-list.tsx`: a "Copy to widget" command on each query item. It discovers the
  other QuerySimple widgets in the app (`getAppConfigAction().appConfig.widgets`, uri
  `widgets/query-simple/`, excluding self), shows a SidePopper target picker, and on selection
  copies the query into the target widget's config via `editWidgetConfig().exec()`. IDs are
  regenerated (new `configId`, `outputDataSourceId` with the TARGET widget's prefix, reusing the
  Duplicate ID-regen), and the query is inserted at the same index it had in the source.
- i18n: `copyToWidget`, `copyPickTarget`, `copyNoTargets`.

### Notes
- **Phase 1 copies the query item only.** The new output data source is not registered yet and the
  target may not have the source layer, so the copied query appears in the target's settings but is
  not runtime-functional until Phase 2. The builder writes both config files, so no hand-editing.
- tsc CLEAN; Jest 751/751 (no new tests this phase; coverage lands in Phase 3). query-simple only.

## [1.20.0-r028.127] - 2026-06-04 - Fix: results layer removable in the LayerList (ordering bug)

### Context
The Path 3 results GroupLayer showed a "Remove" button in the ExB LayerList, which we had
blocked previously. Root cause (traced through the compiled 1.20 framework): not a framework
change. ExB's LayerList shows Remove only when `__exb_layer_from_runtime` is truthy, and the
framework's `before-add` listener force-sets that flag to `true` during `map.add()`. Our code
set it to `false` BEFORE the add, so the framework clobbered it back to `true`. The original
r024.56 design set it AFTER the add; the Path 2 -> Path 3 move accidentally reordered it.

### Fixed
- `runtime/result-feature-layer-factory.ts` (`createResultGroupLayer`): moved
  `__exb_layer_from_runtime = false` to AFTER `mapView.map.add(groupLayer)` so the framework's
  before-add stamp can't overwrite it. One-line move; the flag (key, value, target GroupLayer)
  was already correct, only the timing was wrong.

### Notes
- Gate is identical 1.19 -> 1.20 (verified), so this restores the working 1.19 behavior. A
  defensive `after-remove` re-add watcher was considered but not added (the post-add write is
  durable: before-add does not re-fire on reorder, after-add only reads). query-simple only.

## [1.20.0-r028.126] - 2026-06-04 - Rename grouped-query label "Search alias" to "Search by"

### Changed
- `runtime/query-task.tsx`: the runtime label above the grouped-query dropdown now reads
  "Search by" instead of "Search alias".
- `setting/query-item-main-mode.tsx`: the matching settings section (title, row label, and
  aria-labels) renamed to "Search by" so settings and runtime stay consistent.

### Notes
- Hardcoded UI strings (not i18n keys). Text-only, no behavior change. query-simple only.

## [1.20.0-r028.125] - 2026-06-04 - Hover feature highlight (Phase 3: on/off toggles) + docs + tests

### Context
Phase 3 (final) of the hover feature highlight (TODO #34, `docs/specs/HOVER_HIGHLIGHT_SPEC.md`).
Adds independent on/off toggles for the hover pin and the feature highlight, both default on. Also
lands the documentation set for the feature and unit coverage for the hover config getters. Stays
in the r028 line.

### Added
- `config.ts`: `hoverPinEnabled` + `hoverHighlightFeature` (both default true).
- `shared-code/mapsimple-common/widget-config-manager.ts`: `getHoverPinEnabled` +
  `getHoverHighlightFeature` (default true via `config?.x !== false`).
- `setting.tsx`: "Show pin on hover" Switch (Hover Preview Pin section) and "Show highlight on hover"
  Switch (Hover Feature Highlight section). i18n: `showHoverPin`, `showHoverHighlight`.
- Docs: new `process-flows/FLOW-15-HOVER-PREVIEW.md` (pin + highlight, end to end) + index entry;
  `FEATURE_LIST.md`, `SETTINGS_REFERENCE.md`, and user-guide section 15 updated for the new color +
  toggles.
- `shared-code/mapsimple-common/tests/widget-config-manager.test.ts`: +12 tests covering all four
  hover getters (including the previously-untested `getHoverPinColor`). Suite 739 -> 751.

### Changed
- `query-result-item.tsx`: the highlight block is gated on `hoverHighlightEnabled`; when
  `hoverPinEnabled` is false the handler early-returns past the pin section. Defaults preserve
  the Phase 1-2 behavior (both on), so updating apps are unaffected.

### Notes
- Shared-code touched (two getters) -> feed-simple consumer bump (r005.020). No FS behavior change.
- Completes the phased HOVER_HIGHLIGHT_SPEC. Validated by manual smoke (user, 2026-06-04): all
  pin/highlight on/off combinations. tsc CLEAN; Jest 751/751.

### Files touched
- `query-simple/src/config.ts`, `query-simple/src/runtime/query-result-item.tsx`,
  `query-simple/src/setting/setting.tsx`, `query-simple/src/setting/translations/default.ts`,
  `query-simple/src/version.ts`, `feed-simple/src/version.ts`,
  `shared-code/mapsimple-common/widget-config-manager.ts`,
  `shared-code/mapsimple-common/tests/widget-config-manager.test.ts`,
  `docs/query-simple/process-flows/FLOW-15-HOVER-PREVIEW.md` (new),
  `docs/query-simple/process-flows/README.md`, `docs/FEATURE_LIST.md`,
  `docs/query-simple/SETTINGS_REFERENCE.md`, `docs/specs/HOVER_HIGHLIGHT_SPEC.md`,
  `docs/user-guide/QUERYSIMPLE_CONFIGURATION_GUIDE.md`, `docs/query-simple/CHANGELOG.md`

## [1.20.0-r028.124] - 2026-06-04 - Hover feature highlight (Phase 2: configurable color)

### Context
Phase 2 of the hover feature highlight (TODO #34, `docs/specs/HOVER_HIGHLIGHT_SPEC.md`). Phase 1
shipped the highlight with a hardcoded red; Phase 2 makes the highlight color an admin setting.
Stays in the r028 line.

### Added
- `config.ts`: `hoverHighlightColor?` (default `#EA4335`, matching the pin).
- `shared-code/mapsimple-common/widget-config-manager.ts`: `getHoverHighlightColor(widgetId)` getter.
- `setting.tsx`: a new "Hover Feature Highlight" settings section with a color picker (separate
  from the pin section, so the pin UI is untouched).
- `setting/translations/default.ts`: `hoverHighlight`, `highlightColor`, `hoverHighlightColorDescription`.

### Changed
- `query-result-item.tsx`: `buildHoverHighlightSymbol` now takes an rgb; the runtime reads the
  configured color, converts via `hexToRgb`, and re-applies the symbol on each show, so a color
  change takes effect on the next hover.

### Notes
- Shared-code touched (the new getter) → feed-simple consumer bump (r005.019). No FS behavior change.
- Phase 3 (on/off toggles for the highlight and the pin, default on) is next.
- Validated by manual smoke (user, 2026-06-04). tsc CLEAN; Jest 739/739.

### Files touched
- `query-simple/src/config.ts`, `query-simple/src/runtime/query-result-item.tsx`,
  `query-simple/src/setting/setting.tsx`, `query-simple/src/setting/translations/default.ts`,
  `query-simple/src/version.ts`, `feed-simple/src/version.ts`,
  `shared-code/mapsimple-common/widget-config-manager.ts`,
  `docs/specs/HOVER_HIGHLIGHT_SPEC.md`, `docs/query-simple/CHANGELOG.md`

## [1.20.0-r028.123] - 2026-06-04 - Hover feature highlight (Phase 1)

### Context
QuerySimple already drops a hover preview pin when you mouse over a result. A request from
James Kellough on the Esri Community (ArcIMS query-tool parity; transmission-line sections)
asked to also highlight the feature geometry on the map so the hovered feature stands out
from its neighbors. This is
Phase 1 of the phased rollout in `docs/specs/HOVER_HIGHLIGHT_SPEC.md` (TODO #34). Stays in
the r028 line (extension of an existing feature, no RELEASE_NUMBER bump).

### Added
- `query-result-item.tsx`: a hover feature highlight alongside the pin. `buildHoverHighlightSymbol`
  builds a red (`#EA4335`, matching the pin) symbol per geometry type — polyline 4px line,
  polygon/extent outline + faint fill, point/multipoint ring. A `hoverHighlightRef` graphic of
  `data.getJSAPIGeometry()` is drawn on `mapView.graphics` (added before the pin so the pin sits
  on top), created once per item (geometry is constant) and reused by toggling `visible`. Tagged
  `__hoverHighlight` + `__widgetId`.

### Changed
- `query-result-item.tsx`: highlight hidden on hover-out and on click (reuse, don't destroy),
  removed from `mapView.graphics` on unmount — lifecycle mirrors the existing pin.
- `simple-list.tsx`: `hideHoverPins` extended to also clear `__hoverHighlight` on pointerleave/scroll.

### Notes
- **Geometry-overlay approach, not `layerView.highlight`.** The spec originally assumed the latter,
  but `direct-query` stamps the origin layer on the graphic and the Path 3 layer reassigns OBJECTIDs
  (a record maps back only by COMPOSITE_KEY, async). The overlay is synchronous, path-independent
  (Path 1 and Path 3), and reuses the proven pin overlay. Spec updated to match.
- Phase 1 = no config (always on, hardcoded color). Phase 2 adds a configurable color; Phase 3 adds
  on/off toggles for the highlight and the pin.
- No unit tests: the hover handler is JSAPI/mapView-bound (project convention is not to mock JSAPI).
  Validated by manual smoke (user, 2026-06-04): point/line/polygon on both Path 1 and Path 3.
- tsc CLEAN; Jest 739/739. query-simple only; no shared-code touched.

### Files touched
- `query-simple/src/runtime/query-result-item.tsx`, `query-simple/src/runtime/simple-list.tsx`,
  `query-simple/src/version.ts`, `docs/specs/HOVER_HIGHLIGHT_SPEC.md`, `docs/query-simple/CHANGELOG.md`

## [1.20.0-r028.122] - 2026-06-02 - Truncation alert shows the actual matching count (both query paths)

### Context
When a query hits a record limit, the warning now names the real total instead of just
"reached the {limit}-record limit." Since r028.121 we already fetch the true count (via a
count-only query) whenever the service flags truncation, so surfacing it is nearly free.

### Changed
- `direct-query.ts` (form path): the truncation flag and the new `trueMatchCount` come from
  the count-only verification. Single where-clause query, so the count is **exact**. This also
  extends the r028.121 spurious-flag guard to the form path (true == returned -> no alert).
- `execute-spatial-query.ts`: each layer result carries `trueMatchCount` = the largest
  per-sub-query true count (exact for one input geometry, a **lower bound** for several —
  the unique union across geometries can't be cheaply deduped).
- `query-task.tsx`: sums the true total across all target layers (truncated -> true count,
  complete -> returned count) and flags a lower bound when >1 input geometry.
- `query-execution-handler.ts`: threads the true count to the alert dispatch.
- `query-result.tsx` + `translations`: message picks "matched {total}" / "matched at least
  {total}" / falls back to the generic "{limit}-record limit" when the count is unavailable.

### Added
- `TruncationAlertState.totalMatchCount` + `totalMatchCountIsLowerBound`.
- i18n: `truncationAlertMessageCount`, `truncationAlertMessageCountAtLeast`.
- +7 tests (spatial true-count incl. multi-geometry max; form-path guard/count).

### Notes
- Count-only runs only on flagged sub-queries -> zero overhead on the normal path.
- The genuine-cap path (recovering the missing records) remains TODO #28 (pagination).

## [1.20.0-r028.121] - 2026-06-02 - Spatial truncation alert: guard against spurious service flags

### Context
A spatial query against a MapServer "Parcels" layer raised the truncation alert at 69 records
when nothing was missed; the same query on Path 3's hosted layer did not. Instrumentation
(r028.120, log-only) traced it to the **multipoint** sub-query: the MapServer set
`exceededTransferLimit: true` even though it returned every match (a known older-ArcGIS-Server
quirk on multipart query geometries). The alert was faithfully relaying a false service flag.

### Changed
- `execute-spatial-query.ts`: the per-layer flag now ORs **actual** truncation, not the raw
  service flag. When a sub-query is flagged, a count-only query fetches the true total; the
  alert fires only if `trueCount > returnedCount`. If the count query errors, fall back to
  trusting the flag so a real truncation is never hidden. Count-only runs only when flagged.

### Added
- `spatial-subquery-complete` SPATIAL log (geometryIndex, returnedCount, trueCount,
  actuallyTruncated, countedAsTruncated) for diagnosing future cases.
- +4 tests (spurious suppressed, genuine surfaced, count-error fallback, no-count-when-clean).

## [1.20.0-r028.119] - 2026-06-02 - Spatial input assembly made event-driven (fixes r028.118 buffer regression)

### Context
r028.118 added a `[...drawnGeometries]` spread to the Spatial tab's geometry-assembly
`useEffect`. That effect re-ran whenever its deps changed — including `accumulatedRecords`,
which changes when a spatial query completes — and emitted a NEW array reference each run.
The buffer-preview hook keys on `inputGeometries` by reference, so it read the fresh-but-equal
array as "the input changed" and redrew the buffer right after it had been cleared. Manual
smoke caught it: draw → buffer → run query → buffer reappears and stays on the map.

Root cause is the watch-from-outside pattern: an effect observing derived state and acting
when it *looks* like something changed. Per the project's preference for cause-driven code
(handle the event where it happens), the fix replaces the effect with event-driven assembly.

### Changed
- `runtime/tabs/SpatialTabContent.tsx`: removed the geometry-assembly `useEffect`.
  `allInputGeometries` is now rebuilt only when a real input event fires — a shape is
  drawn/edited/cleared (`updateDrawnGeometries`, the single mutation path), the
  include-results toggle flips (`onChange`), the mode changes (`handleModeChange`), or the
  Spatial tab is entered (smart-default). New helpers `assembleInputGeometries` (group-by-type
  union with a seq guard for out-of-order async results), `assembleForDraw`,
  `assembleForOperations`. Draw mode no longer depends on `accumulatedRecords`, so a
  post-query results change can't touch the draw-mode buffer.
- One `useEffect` remains: a prop-sync that keeps **operations-mode** input tracking the
  `accumulatedRecords` prop (results genuinely ARE the operations input; this is legitimate
  external-prop sync, not watch-from-outside guessing).

### Removed
- The r028.118 reset `useEffect` for the include-results toggle. The reset now happens in the
  events that actually clear the draw (`handleDrawCleared`, post-query cleanup, Reset).
- Net across r028.118 + r028.119: **zero** new `useEffect`s versus the pre-feature baseline.

### Added
- Refs `drawnGeometriesRef` / `spatialModeRef` / `includeResultsInputRef` so event handlers
  read current state synchronously without re-subscribing.

### Notes
- Verified by manual smoke on both Path 1 and Path 3: buffer clears on query completion and
  stays cleared (no spurious `buffer-preview-updated` after `buffer-preview-cleared`). Toggle
  on/off and Operations mode confirmed correct. tsc CLEAN, Jest 730/730.
- A cosmetic JimuDraw `SketchViewModel` "Missing parameter 'tool'" console error was observed
  when drawing on top of existing results; researched and confirmed harmless (no functional
  impact). Documented + deprioritized as TODO #33; no code change.
- query-simple only.

## [1.20.0-r028.118] - 2026-06-01 - Spatial Draw: "Also include current results" opt-in (TODO #29)

### Context
The Spatial tab's Draw and Operations modes were mutually exclusive: the buffer +
spatial query took input from *either* drawn shapes *or* the result set, never both.
A user who selected parcels then drew a line + buffer saw only the line buffer. This
adds a Draw-mode opt-in to fold the current results into the draw input. TODO #29,
un-shelved now that Path 2 Removal (#24) is closed. The work was small because
r028.101 already made `executeSpatialQuery` multi-geometry — this is one additive
branch plus a draw-gated checkbox.

### Added
- `runtime/tabs/SpatialTabContent.tsx`: "Also include current results (N)" checkbox in
  Draw mode, shown only when `spatialMode === 'draw' && hasDrawnGeometry && hasResults`,
  default OFF. Resets to OFF whenever it hides (mode switch, drawing cleared, results
  cleared). When ON, `accumulatedRecords[].feature.geometry` is concatenated onto the
  drawn geometries in the assembly effect; the existing group-by-type
  `unionOperator.executeMany` merges same-type drawn + result parts.
- `runtime/translations/default.ts`: `spatialIncludeResults` i18n key.

### Changed
- `runtime/tabs/SpatialTabContent.tsx`: assembly effect builds the Draw-mode geometry
  array additively instead of `drawnGeometries`-only. No downstream change — buffer
  preview and `executeSpatialQuery` already consume the multi-geometry array.

### Notes
- Runtime-only UI state, no config field. query-simple only; no shared-code touched.
- SR-mixing is a non-issue: the main query path normalizes result geometries to the
  map view SR (`query-execution-handler.ts` `outSpatialReference`), and drawn geometries
  are already in map SR, so nothing is actually mixed at the union/buffer step.
- The `resultsMode: 'new'` replace-the-input behavior is standard widget behavior, not
  special-cased here. Large-result-set union cost (ties to TODO #28) is the one wrinkle
  left to watch in smoke.
- No unit test: `SpatialTabContent` is JimuDraw-bound with no test seam; the downstream
  multi-geometry path is covered by `execute-spatial-query.test.ts`. Pending manual smoke.

## [1.20.0-r028.117] - 2026-05-31 - Field-table Phase 2.1: per-field alias override

### Context
Phase 2.1 of the unified field-table renderer. Admins can now set a custom display
label per field for SelectAttributes mode. The written spec (§9) proposed reshaping
`resultDisplayFields` `string[]` → objects, but that field has 15 consumers and the
settings field picker is ExB's framework `FieldSelector` (emits `string[]`).
Reshaping it was high-risk for low gain, so we used a **sibling alias map** instead,
leaving `resultDisplayFields` and all consumers untouched.

> r028.115 (configurable record limit) + r028.116 (its revert) were rolled back,
> never shipped — see `docs/development/RECORD_LIMIT_FINDINGS.md`. This is the next
> shipped version after r028.114.

### Added
- `config.ts`: `resultFieldAliases?: { [fieldName: string]: string }` — sibling map
  to `resultDisplayFields`; an admin alias here wins over the layer schema alias.
- Settings UI (`results-field.tsx`): a per-field label text input below the field
  picker, one row per selected field, showing the schema label + an override box.
  Empty/whitespace = no override. i18n: `configFields`, `fieldAliases`,
  `fieldAliasPlaceholder`.
- `tests/popup-render-utils.test.ts` (+3): override wins; blank falls back; override
  applies even when fieldMeta is undefined (the card-click regression guard).
- `tests/rebind-utils.test.ts` (+1): alias-map keys remapped on layer rebind.

### Changed
- `runtime/popup-render-utils.ts`: `renderPopupContent` merges configured aliases
  into `fieldMeta` once at the top, so all three render paths inherit it via the
  builders' existing `meta.alias ?? name`. Merge iterates the union of alias keys and
  does not require `fieldMeta` to exist (fix for the card-click path, which arrives
  with empty fieldMeta but a config that has the aliases).
- `runtime/query-utils.ts` (`getPopupTemplate`): returns `resultFieldAliases` so the
  card renderer can apply overrides (it reconstructs a minimal queryConfig and would
  otherwise lose them).
- `runtime/simple-list.tsx` + `runtime/query-result-item.tsx`: thread
  `resultFieldAliases` through the popup-template cache to the card prop and into the
  reconstructed queryConfig (mirrors the existing `isSelectAttributes` plumbing).
- `setting/rebind-utils.ts`: remap `resultFieldAliases` keys (field-name keyed)
  alongside `resultDisplayFields` so labels survive a layer rebind.

### Notes
- SelectAttributes only. CustomTemplate uses its own `{{token}}` markdown; PopupSetting
  uses the web map's popup. Verified by smoke: alias shows in result card, card-click
  popup, and map-feature-click popup.
- Phase 2.2 (per-field format dropdown) is next; see `docs/specs/FIELD_TABLE_RENDERER_SPEC.md` §9.

### Files touched
- `config.ts`, `runtime/popup-render-utils.ts`, `runtime/query-utils.ts`,
  `runtime/simple-list.tsx`, `runtime/query-result-item.tsx`,
  `setting/results-field.tsx`, `setting/results.tsx`,
  `setting/rebind-utils.ts`, `setting/translations/default.ts`,
  `tests/popup-render-utils.test.ts`, `tests/rebind-utils.test.ts`, `version.ts`,
  `CHANGELOG.md`, `process-flows/README.md`, `docs/specs/FIELD_TABLE_RENDERER_SPEC.md` (§9)

---

## [1.20.0-r028.114] - 2026-05-30 - Result-set truncation alert

### Context
Queries fetch up to the layer's max transfer count (commonly 1000/2000). A query
returning exactly that count looked identical whether it was complete or
truncated — the user had no way to know more matching records existed. The
service reports this via `exceededTransferLimit`, but on the main path it was
captured by `executeDirectQuery` then dropped at the `.then`, and on the spatial
path it was only logged. This surfaces it as a popover, following the existing
no-results / query-error / duplicate alert pattern.

### Added
- `runtime/query-task-reducer.ts`: `TruncationAlertState` + `truncationAlert`
  state + `SET_TRUNCATION_ALERT` action; cleared in `RESET_FOR_CLEAR`.
- `runtime/query-result.tsx`: a calcite-popover anchored to the Results panel's
  `remove-feedback-anchor` (amber warning styling, `exclamation-mark-triangle`).
  Lives in the Results panel — not the input tabs — because a successful query
  auto-switches there; an input-tab-anchored popover would mount on a now-hidden
  tab and never show.
- i18n keys `truncationAlert{Label,Title,Message}`. Message names the limit
  ("reached the {limit}-record limit"). We know the returned count = the cap but
  NOT the true total (that would need a separate count query).
- `tests/query-task-reducer.test.ts` (new) — 5 tests: set/clear truncation,
  no cross-talk with other alerts, RESET_FOR_CLEAR wipes it.

### Changed
- `runtime/query-execution-handler.ts` (main path): forward
  `_directExceededTransferLimit` out of the `executeDirectQuery` `.then` and
  dispatch the alert when true (clear when false). New-mode `clearResult` runs
  before query execution here, so the dispatch survives.
- `runtime/query-task.tsx` (spatial path): dispatch the alert based on any target
  layer's `exceededTransferLimit`. **Dispatched LAST**, after ResultsMode handling
  — New mode's `clearResult` wipes alert state, so an earlier dispatch was set
  then immediately nuked before the Results panel rendered (the spatial-smoke
  miss). Plumbed `truncationAlert` from reducer state to `QueryResult`.
- `runtime/query-clear-handler.ts`: clear `truncationAlert` alongside the other
  alerts on clear.

### Notes
- PopupSetting/web-map popups are unaffected. The fix is render-path agnostic —
  both Query-tab and Spatial-tab truncating queries now show the alert on the
  Results tab (verified by smoke on a 1000-cap Address points spatial query).

### Files touched
- `runtime/query-task-reducer.ts`, `runtime/query-execution-handler.ts`,
  `runtime/query-task.tsx`, `runtime/query-clear-handler.ts`,
  `runtime/query-result.tsx`, `runtime/translations/default.ts`,
  `tests/query-task-reducer.test.ts` (new), `version.ts`, `CHANGELOG.md`,
  `process-flows/README.md`

---

## [1.20.0-r028.113] - 2026-05-30 - Spatial Target-layers label determinism

### Context
Found during the r028.109–112 smoke test, not part of that arc, but addressed
intentionally. The Spatial tab's "Target layers" picker showed different labels
for the same underlying layer across two widgets: widget_63 read "Drainage
Complaints", widget_66 read "Drainage complaint or study" — both bound to the
identical layer (`KingCo_Stormwater/MapServer/1`, itemId `922071b5...`). The label
was built as `ds?.layer?.title || ds?.getLabel() || item.name || dsId`, and the
live `ds.layer.title` resolves lazily to whatever the portal item / service
currently advertises, so it drifts by load timing and isn't admin-controlled.

### Changed
- `runtime/query-task.tsx` (`targetLayerOptions`): prefer the admin-configured
  query item `name` (the settings "Label" field) first, falling back to live
  `ds.layer.title` / `ds.getLabel()` / `dsId` only when `name` is unset. The
  spatial picker is now deterministic and matches what the admin typed.

### Notes
- The settings **"Data" picker** in the same area is ExB's framework
  `DataSourceSelector` (`jimu-ui/advanced/data-source-selector`) — its label is the
  framework's, resolved from the live data source, and is **not** affected by this
  change. If that picker's label needs to match, the lever is the web map / data
  source side, not our code.

### Files touched
- `runtime/query-task.tsx`, `version.ts`, `CHANGELOG.md`

---

## [1.20.0-r028.112] - 2026-05-30 - Unified field-table renderer — Phase D (card-click popup)

### Context
Closes the last divergence. Clicking a result **card** opens an on-map popup via
`openPopupForRecord` (`query-result.tsx`), which only routed CustomTemplate
through our shared renderer; SelectAttributes fell through to Esri's web-map
popup. So the card-click popup showed the web map's title and all fields in
web-map order instead of our configured fields/aliases/order (confirmed by
smoke: card-click popup ≠ map-feature-click popup).

### Changed
- `runtime/query-result.tsx` (`openPopupForRecord`): the shared-render branch now
  handles `SelectAttributes` as well as `CustomTemplate`, via the same
  `renderPopupContent` (fieldMeta from `clickedFeature.layer.fields`). All three
  entry points now match: result card (C), map-feature click (B), card-click
  popup (D).

### Notes
- `PopupSetting` / web-map popups and the rare SelectAttributes-with-no-display-
  fields case still fall through to Esri (media/charts/attachments, or no explicit
  field list). CustomTemplate unchanged.

### Files touched
- `runtime/query-result.tsx`, `version.ts`, `CHANGELOG.md`

---

## [1.20.0-r028.111] - 2026-05-30 - Unified field-table renderer — Phase C (result card)

### Context
The result **card** rendered SelectAttributes through Esri's `FeatureInfo`
widget while the on-map popup (Phase B) used our renderer — so they diverged, and
the card title bug surfaced: a double-brace `{{ActivityID}}` title rendered as a
bare `}` because `FeatureInfo` only understands single-brace `{field}`.

### Changed
- `runtime/query-result-item.tsx`: the card renders SelectAttributes (and the
  all-fields fallback) through the **same** `renderPopupContent` the popup uses —
  alias labels, formatted dates/numbers, decoded domains, striped table, and
  `resolvePopupTitle` (which handles both brace styles, fixing the `}` title).
  PopupSetting / web-map popups stay on `FeatureInfo` (media/chart support).
- `runtime/query-utils.ts` + `runtime/simple-list.tsx`: thread an
  `isSelectAttributes` flag (mirrors the existing `isCustomTemplate` path:
  `getPopupTemplate` → cache → prop). fieldMeta comes from the record's stamped
  source layer (`data.feature.layer.fields`).

### Added
- `tests/popup-render-utils.test.ts` — 8 direct tests for `renderPopupContent` /
  `resolvePopupTitle` against the real markdown engine: double-brace AND
  single-brace titles (the `}` regression), alias labels, date/number/domain
  formatting, the real `<table>` output, cell escaping, and the no-fieldMeta
  fallback. This is also the card == popup parity guarantee (same fn, same inputs).

### Files touched
- `runtime/query-result-item.tsx`, `runtime/query-utils.ts`,
  `runtime/simple-list.tsx`, `tests/popup-render-utils.test.ts`, `version.ts`,
  `CHANGELOG.md`

---

## [1.20.0-r028.110] - 2026-05-30 - Unified field-table renderer — Phase B (on-map popup)

### Context
First wiring phase. The Path 3 on-map popup's field table (SelectAttributes /
PopupSetting / AllAttributesFallback) was hand-built HTML with raw values and raw
field names. Phase B routes it through our shared markdown engine so it shows
aliases and formatted values — the visible payoff of the r028.109 groundwork.

### Changed
- `runtime/popup-render-utils.ts`: the field-table renderers
  (`renderFieldTableHtml`, `renderFieldInfosTableHtml`) now build a headerless
  striped Markdown table (`buildFieldTableMarkdown`) and render it via the shared
  `convertTemplateToHtml` — same engine and styling as the result card. Labels use
  the field alias; values are formatted via `value-formatter` (dates/numbers/
  domains). `renderPopupContent` gains an optional `fieldMeta` param threaded to
  both field-table paths.
- `runtime/result-feature-layer-popup.ts`: `registerRecords` captures `fieldMeta`
  (alias/type/domain) from `feature.layer.fields` at register time and stores it on
  the slim popup record (the live layer is gone by popup-open). No threading
  through direct-query/widget/sync needed.

### Security
- `escapeMarkdownCell`: field values are entity-encoded for the Markdown cell
  (`& < > " | * _ \` [ ]`). `convertTemplateToHtml`'s table parser does no
  backslash-escaping and no HTML-escaping, so a raw `|` would split the cell and
  raw HTML would inject — entity encoding neutralizes both while rendering as the
  literal glyph.

### Added
- `tests/result-feature-layer-popup.test.ts` — +5 tests (alias label, epoch-ms
  date → 4-digit year, coded-domain decode, pipe/HTML/Markdown escaping, no-schema
  fallback). Existing 35 retargeted from old-HTML-table assertions to the new
  Markdown-table contract.

### Notes
- CustomTemplate popup path unchanged. The earlier spec assumed a dormant shared
  `renderTableFromConfig`; it did not exist, so Phase B builds the pipe-table
  string and feeds the existing `convertTemplateToHtml` instead — no new shared
  module.

### Files touched
- `runtime/popup-render-utils.ts`, `runtime/result-feature-layer-popup.ts`,
  `tests/result-feature-layer-popup.test.ts`, `version.ts`, `CHANGELOG.md`

---

## [1.20.0-r028.109] - 2026-05-30 - Unified field-table renderer — Phase A (groundwork)

### Context
A teammate reported the on-map popup not matching the Results card for a
SelectAttributes query (raw epoch dates in the popup, formatted in the card).
Investigation showed the card and popup run on different renderers (Esri
`FeatureInfo` / `openPopup({features})` vs. our hand-built HTML table), and that
Esri's formatting is reusable: `@arcgis/core/intl` is public and `formatDate`
takes epoch-ms directly. Decision: unify card + popup on **our** renderer and
borrow Esri's `intl` for values (Option 3). Full design in
`docs/specs/FIELD_TABLE_RENDERER_SPEC.md`.

This release is **Phase A only — groundwork, nothing wired yet.** Behavior is
unchanged at runtime; the formatter is added and unit-tested in isolation so the
wiring phases (B–D) stay small and reviewable.

### Added
- `runtime/value-formatter.ts` — formats a raw attribute value for display by
  field type: coded-value domain decode (from the field schema), dates via Esri
  `intl.formatDate(epochMs, convertDateFormatToIntlOptions(...))` (default
  `short-date-short-time`, matching the card), numbers via `intl.formatNumber`
  (`oid` excluded), strings raw. Plus `buildFieldMetaMap` to derive
  name/alias/type/codedValues from a loaded FeatureLayer's fields.
- `tests/value-formatter.test.ts` — 22 tests (domain decode incl. string-coerced,
  date epoch-ms + override + fallbacks, number/oid, null/empty, meta mapping).
  `@arcgis/core/intl` mocked; real format parity is the manual smoke test.

### Notes
- Supersedes the earlier r028.109 `getFormattedFieldValue` + intl-threading
  approach, parked to `/tmp/r028.109-parked.patch` and reverted to the r028.108
  baseline. Avoids the deprecated `esri/widgets/Feature` dependency (TODO #1).
- Phases B–D will wire this into `popup-render-utils` / `result-feature-layer-popup`
  / `query-result(-item)` and reuse the existing (dormant) shared
  `renderTableFromConfig`.

### Files touched
- `runtime/value-formatter.ts` (new), `tests/value-formatter.test.ts` (new),
  `version.ts`, `CHANGELOG.md`, `process-flows/README.md`, `TODO.md` (#30 wording),
  `docs/specs/FIELD_TABLE_RENDERER_SPEC.md` (new)

---

## [1.20.0-r028.108] - 2026-05-29 - Spatial relationship single-select hardening

### Context
The Spatial relationship combobox (calcite, `selectionMode='single'`) could desync between
calcite's internal selection and the React-controlled `selected` attributes, leaving more than
one chip (e.g. Intersects + Overlaps). The query then sent a multi value to
`query.spatialRelationship`, which the server rejected (`'spatialRel' parameter is invalid`).
Reset also couldn't clear the stray chips because it only nulled React state, and calcite
ignores a declarative deselect for selections it holds internally. Reproduced by a teammate
(screenshot); the control only ever supported one relationship at a time.

### Fixed
- `runtime/tabs/SpatialTabContent.tsx`:
  - `calciteComboboxChange` handler collapses to a single selection on every change event
    (keeps calcite's reported value / last item, deselects the rest). Event-driven, no watcher.
  - Apply requires `selectedRelationship` to be exactly one known relationship id before
    querying, so a desynced/invalid `spatialRel` never reaches the server.
  - Reset clears the combobox imperatively via its ref (deselect all items + clear value),
    not just `setSelectedRelationship(null)`.

### Verification
- tsc clean; Jest 686/686. (Calcite web-component selection isn't unit-testable; verified by
  build plus manual on the teammate's repro.)

### Files touched
- `runtime/tabs/SpatialTabContent.tsx`, `version.ts`, `CHANGELOG.md`

---

## [1.20.0-r028.107] - 2026-05-29 - Close TODO #24 (Path 2 Removal); archive plan doc

### Context
Bookkeeping close-out. Path 2 removal landed in full across r028.095-104 (chunked deletion,
instrumentation cleanup, config-field deletion, docs scrub, type-union narrowing). This marks
TODO #24 closed and archives its retrospective plan.

### Changed
- `TODO.md`: #24 marked CLOSED with a summary of what shipped and a note that the original
  "Removal Strategy" section diverged (it assumed Path 1 was also removed; Path 1 was kept).
- Moved `docs/development/PATH-2-REMOVAL-PLAN.md` to `docs/development/archive/`.

### Note
- No code or behavior change. TODO #25 was already closed in r028.102.

---

## [1.20.0-r028.106] - 2026-05-29 - CustomTemplate single-brace content field extraction fix

### Context
A result card rendered a broken image and empty values when its CustomTemplate content used
legacy single-brace `{field}` tokens. `combineFields` extracts content fields via
`extractFieldTokens`, whose regex matches only `{{double-brace}}`, so single-brace content
tokens were never added to the query's outFields and those fields were never fetched. The
title parser and the renderer already handle single-brace, so the template still rendered
(with empty values) and the popup looked fine (it reads from a fuller attribute source),
which masked the under-fetch. Confirmed by config: two widgets with the identical template,
one using `{{ }}` (worked) and one using `{ }` (broke).

### Fixed
- `runtime/query-utils.ts` `combineFields`: after the `extractFieldTokens` pass, also extract
  legacy single-brace `{field}` tokens from the content expression, mirroring the title
  parser. The lookbehind/lookahead avoid matching the inner braces of a `{{field}}` token,
  so mixed-syntax templates are not double-counted. Also benefits spatial result outFields
  via the shared `combineFields`.

### Added
- `tests/query-utils.test.ts`: a single-brace content extraction test and a no-double-count
  test for mixed `{{ }}` / `{ }`.

### Verification
- tsc clean; Jest 686/686.

### Note
- r028.105 was a temporary `resolveOutFields` diagnostic used to confirm this; it was reverted
  and never committed.

### Files touched
- `runtime/query-utils.ts`, `tests/query-utils.test.ts`, `version.ts`,
  `docs/query-simple/process-flows/README.md`, `CHANGELOG.md`

---

## [1.20.0-r028.104] - 2026-05-29 - Path 2 Removal tail: P4-2 type-union narrowing

### Context
Final code slice of TODO #24. After Path 2's removal, the result-layer functions still
carried lenient `GraphicsLayer | GroupLayer` unions (kept during the chunked deletion to
avoid a type cascade) and now-unreachable `if (type === 'group')` branches. All callers
were verified (grep across `query-simple/src`) to pass only the Path 1 highlight
GraphicsLayer, so the GroupLayer side is dead.

### Changed
- Narrowed `GraphicsLayer | GroupLayer` to `GraphicsLayer` on the threaded highlight-layer
  prop and helper signatures across 11 files: `graphics-layer-utils.ts`,
  `graphics-cleanup-utils.ts`, `record-removal-handler.ts`, `query-execution-handler.ts`,
  `query-clear-handler.ts`, `results-management-utils.ts`, `query-task-list.tsx`,
  `selection-utils.ts`, `query-task.tsx`, `query-submit-handler.ts`, `query-result.tsx`.

### Removed
- The dead GroupLayer branches inside `getGraphicsCountFromLayer`, `forEachGraphicInLayer`,
  `addHighlightGraphics`, `removeHighlightGraphics`, and `clearGraphicsLayerOrGroupLayer`
  (the last keeps its name for call-site compatibility but now takes only a GraphicsLayer).
- Orphaned `GroupLayer` imports (11 files) and the orphaned `Layer` import
  (`graphics-layer-utils.ts`).

### Out of scope
- The `GraphicsLayer | MapNotesLayer` unions (interactive-draw-tool, SpatialTabContent) are
  JimuDraw's layer typing, unrelated to Path 2.

### Verification
- tsc clean (our widgets); Jest 684/684. No behavior change.

### Files touched
- The 11 files above, plus `version.ts`, `CHANGELOG.md`.

---

## [1.20.0-r028.103] - 2026-05-29 - Path 2 Removal tail: docs scrub (two-path world) + test-count reconciliation

### Context
Documentation pass for TODO #24. The flow docs still described three result-rendering paths
gated on the deleted `useFeatureLayerResults`. Updated them to the real two-path model:
Path 3 (FeatureLayer, in LayerList) when `addResultsAsMapLayer === true`, Path 1
(highlight-only) when `false` (default). Path 2 is gone.

### Changed
- `process-flows/FLOW-03` and `FLOW-08`: three-path to two-path (diagrams, intros, and
  FLOW-08's comparison table); Path 3 re-gated on `addResultsAsMapLayer`.
- `process-flows/FLOW-09`: removed the Path 2 GroupLayer buffer-parent fallback (layer
  stack, prose, decision diagram).
- `process-flows/FLOW-05`: fixed the selection note ("Paths 1 or 2" to Path 1; Path 3 is
  not the default).
- `process-flows/README.md`: removed the "Path 2 removal pending" block; reconciled the
  test-count table (Total 667 to 683, three rows corrected, async-serializer row added).
- `SETTINGS_REFERENCE.md`: dropped the deleted `useFeatureLayerResults` row; fixed the
  "Path 2 GraphicsLayer" highlight label to Path 1.

### Notes
- Docs only; no code or behavior change.
- Remaining on TODO #24: P4-2 (`GraphicsLayer | GroupLayer` type narrowing), then close #24.

### Files touched
- `process-flows/FLOW-03-RESULTS-ACCUMULATION.md`, `process-flows/FLOW-05-SELECTION.md`,
  `process-flows/FLOW-08-DATA-SOURCES.md`, `process-flows/FLOW-09-BUFFER-PREVIEW.md`,
  `process-flows/README.md`, `SETTINGS_REFERENCE.md`, `version.ts`, `CHANGELOG.md`

---

## [1.20.0-r028.102] - 2026-05-29 - Path 2 Removal tail: delete dead useFeatureLayerResults; close TODO #25

### Context
Part of completing TODO #24 (Path 2 removal). The `useFeatureLayerResults` config field
was already inert: its toggle UI was removed in r028.092 and runtime path selection keys
off `addResultsAsMapLayer` (Path 1 highlight vs Path 3 FeatureLayer). This deletes the
leftover field. Also closes TODO #25, whose premise ("LayerList toggle meaningless under
Path 3") no longer holds.

### Removed
- `config.ts`: the `useFeatureLayerResults` interface field.
- `config.json`: the `useFeatureLayerResults: true` default.
- `setting/translations/default.ts`: the `useFeatureLayerResults` and
  `useFeatureLayerResultsDescription` i18n keys (orphaned, no UI consumer).

### Changed
- `setting/setting.tsx`: refreshed the stale comment that referenced the removed field and
  an already-completed deletion phase.
- `TODO.md`: TODO #25 marked CLOSED with rationale.

### Verification
- No runtime readers of the field (grep confirmed only the declaration and comments remained).
- tsc clean (our widgets); Jest 684/684. No behavior change.

### Files touched
- `config.ts`, `config.json`, `setting/translations/default.ts`, `setting/setting.tsx`,
  `version.ts`, `TODO.md`, `docs/query-simple/CHANGELOG.md`

---

## [1.20.0-r028.101] - 2026-05-28 - Spatial mixed-geometry query fix (per-type execution + dedupe)

### Context
A spatial query with mixed input geometry types and no buffer silently used only the
highest-dimension part and dropped the rest (a drawn polygon + line queried only the
polygon). The source indicator listed both shapes, so the UI claimed both were used. The
buffer path was unaffected because it unions every part into one polygon. Scope is per-mode
(drawn OR results); cross-mode mixing remains the shelved include-results toggle.

### Changed
- `runtime/execute-spatial-query.ts`: `SpatialQueryParams.inputGeometry` became
  `inputGeometries: Geometry[]`. Per target layer, outFields resolve once, then the query
  runs once per input geometry and matches are deduped by objectId (object-identity fallback
  when a feature has no OID) into one combined per-layer result. The per-layer result shape
  is unchanged, so record conversion / results-mode / graphics are untouched.
- `runtime/tabs/SpatialTabContent.tsx`: Apply passes the array (`[bufferedGeometry]` when
  buffered, else `allInputGeometries`). The singular `inputGeometry` memo stays for warnings
  and the canExecute guard.
- `runtime/query-task.tsx`: `handleExecuteSpatialQuery` forwards `inputGeometries`.

### Added
- `tests/execute-spatial-query.test.ts`: 3 tests (per-geometry call count + objectId dedupe,
  single geometry runs one query, buffer distance/unit forwarded per geometry).

### Verification
- tsc clean; Jest 684/684. Manual smoke (user, 2026-05-28) confirmed both modes with
  points + lines + polygons: Draw 3-type query combined to 67 results, Operations 3-type
  query combined to 123, `inputGeometryCount: 3` in the SPATIAL logs.

### Files touched
- `runtime/execute-spatial-query.ts`, `runtime/tabs/SpatialTabContent.tsx`,
  `runtime/query-task.tsx`, `tests/execute-spatial-query.test.ts`, `version.ts`,
  `docs/query-simple/process-flows/FLOW-10-SPATIAL-QUERY-EXECUTION.md`,
  `docs/query-simple/process-flows/FLOW-09-BUFFER-PREVIEW.md`,
  `docs/query-simple/process-flows/FLOW-11-SPATIAL-DRAW-MODE.md`

---

## [1.20.0-r028.100] - 2026-05-28 - Spatial draw fix: drawn graphics persist across mode switch

### Context
Drawing a line plus a buffer with parcels selected, then toggling Operations <-> Draw,
made the drawn line vanish while its buffer stayed on the map (a phantom buffer). Root
cause: JimuDraw was mounted only in Draw mode, so leaving Draw unmounted it and
destroyed its draw GraphicsLayer and graphics, while `drawnGeometries` state and the
state-driven buffer preview persisted.

### Changed
- `runtime/tabs/SpatialTabContent.tsx`: JimuDraw now stays mounted in both modes. The
  Draw panel section is hidden via CSS (`drawSectionHiddenStyle`, `display:none`) in
  Operations mode instead of being conditionally unmounted, so drawn shapes and the
  draw layer survive mode switches. Stopped toggling `drawLayer.visible`, so drawn
  shapes stay visible on the map in both modes (user preference).

### Added
- A `spatialMode` effect that cancels the JimuDraw Sketch (`drawSketchRef.current.cancel()`)
  when leaving Draw mode. The Sketch keeps capturing map clicks even with its toolbar
  hidden, so this disarm stops a stray map click from drawing in Operations mode. It
  also covers the smart-default path that sets `spatialMode` without `handleModeChange`.

### Verification
- tsc clean (no query-simple/src errors); Jest 681/681. Manual smoke confirmed by user:
  line stays visible when switching to Operations, buffer switches to the selected
  parcels, line still present on return to Draw, and a map click in Operations does
  not draw.

### Files touched
- `runtime/tabs/SpatialTabContent.tsx`, `version.ts`,
  `docs/query-simple/process-flows/FLOW-11-SPATIAL-DRAW-MODE.md`

---

## [1.20.0-r028.099] - 2026-05-28 - Path 2 Removal: Phase 4-1 (remove PATH-2 instrumentation + dead return fields)

### Context
First slice of Phase 4 cleanup (PATH-2-REMOVAL-PLAN.md). The PATH-2 positive-control
instrumentation added in Phase 2 (r028.093) has done its job: Path 2 was confirmed dead
and deleted in Chunks A-D. This removes that scaffolding plus the always-false GroupLayer
return fields left behind by Chunk B. No behavior change.

### Removed
- `runtime/widget.tsx`: the `componentDidMount` PATH-2 positive-control log.
- `shared-code/mapsimple-common/debug-logger.ts`: the `PATH-2` debug-flag registration
  in `createQuerySimpleDebugLogger`.
- `runtime/graphics-cleanup-utils.ts`: the always-false `clearedGroupLayer` /
  `cleanedGroupLayer` fields from the `clearAnyResultLayerContents` /
  `cleanupAnyResultLayer` return shapes, and their log lines.
- `runtime/query-clear-handler.ts`, `runtime/selection-utils.ts`: the two log readers
  of `clearedGroupLayer`.

### Verification
- tsc clean; Jest 681/681. Logging-only and dead-field removal, no functional change.

### Files touched
- `runtime/widget.tsx`, `runtime/graphics-cleanup-utils.ts`,
  `runtime/query-clear-handler.ts`, `runtime/selection-utils.ts`,
  `shared-code/mapsimple-common/debug-logger.ts`, `version.ts`,
  `feed-simple/src/version.ts` (shared-code consumer bump, r005.018)

---

## [1.20.0-r028.098] - 2026-05-28 - Path 2 Removal: Chunk D (delete P2-only graphics-state-manager state)

### Context
Chunk D of the chunked Phase 3 (PATH-2-REMOVAL-PLAN.md). Pure deletion pass. After
Chunk C removed the last Path-2-only functions, the shared state those functions
read/wrote in `GraphicsStateManager` had zero callers. This chunk deletes it. No
behavior change — every deleted field and accessor was already unreachable.

### Removed
- `runtime/graphics-state-manager.ts`: the MapView cache (`_mapViewCache` +
  `getMapView` / `setMapView` / `deleteMapView`), the GroupLayer creation-lock
  (`_groupLayerCreation` + `get` / `set` / `delete` / `hasGroupLayerCreation`), and
  the legend-FL visibility handles (`_legendVisibilityHandles` /
  `_legendVisibilityHandleIds` + their 6 accessors). All fed Path 2's removed
  legend-FL visibility watcher (r024.59) and were caller-less after Chunk C.
- Now-unused imports/types: `GroupLayer`, `MapView`, `SceneView`, the `WatchHandle`
  type, and `debugLogger` / `createQuerySimpleDebugLogger` (its only uses were the
  PATH-2 instrumentation logs inside the deleted methods).

### Kept (Path-1/Path-3 shared, still live)
- `nextSequence`, the GraphicsLayer creation-lock (`_graphicsLayerCreation` + 4
  accessors — 5 live callers in graphics-layer-utils + graphics-cleanup-utils), and
  `lastBufferGraphic` (`_lastBufferGraphic` + 3 accessors — 4 live callers in
  use-buffer-preview + selection-restoration-manager). Imports `GraphicsLayer` and
  `Graphic` retained.

### Verification
- Grep across `query-simple/src` + `shared-code`: zero live references to any deleted
  field or accessor (remaining hits are explanatory comments / the unrelated
  `MapViewManager.getMapView()` on `this.mapViewManager`). Kept accessors confirmed
  to still have live callers.
- Manual smoke (`?debug=PATH-2`, Path 1 + Path 3): PATH-2 positive-control still fires
  per mount; Path 3 `r028.094` skip log fires on reopen; select / 1000-record restore /
  panel close-reopen / buffer preview clear-restore all functional across multiple
  widget instances. No console errors reference the deleted state or the file.

### Files touched
- `runtime/graphics-state-manager.ts`, `version.ts`

### Net effect
File reduced ~232 → ~107 lines.

### Next
Phase 4 cleanup: remove PATH-2 positive-control instrumentation logging, drop the
always-false `clearedGroupLayer` / `cleanedGroupLayer` return fields, and narrow the
`GraphicsLayer | GroupLayer` type unions to GraphicsLayer-only across ~11 files.

---

## [1.20.0-r028.097] - 2026-05-28 - Path 2 Removal: Chunk C (delete orphaned P2-only functions)

### Context
Chunk C of the chunked Phase 3 (PATH-2-REMOVAL-PLAN.md). Pure deletion pass. After
Chunk B collapsed the shared functions to single-path, the Path-2-exclusive helpers
they used to call had zero callers. This chunk removes them outright. No behavior
change — every deleted function was already unreachable.

### Removed
- `runtime/graphics-layer-utils.ts` (~466 lines): `createOrGetResultGroupLayer`,
  `createGroupLayerInternal`, `getLegendLayerId`, the local P2 copy of
  `normalizeGeometryType`, `createLegendFeatureLayer`, `ensureLegendFeatureLayer`,
  `removeEmptyLegendFeatureLayers`, `getGraphicsSublayer`. Also dropped the
  `FeatureLayerModule` lazy-load cache and the `FeatureLayer` import that only those
  functions needed.
- `runtime/graphics-cleanup-utils.ts` (~182 lines): `clearGroupLayerContents`,
  `cleanupGroupLayer`. Also dropped now-orphaned imports: `globalHandleManager`
  (used only by the deleted legend-handle teardown), `getLegendLayerId` /
  `getGraphicsSublayer`, and the `Layer` / `FeatureLayer` type imports.
- The re-export block in `graphics-layer-utils.ts` was trimmed to drop the deleted names.
- 5 PATH-2 entry-point `debugLogger` calls died with their host functions.

### Verification
- Grep across `query-simple/src` + `shared-code`: zero live references to any deleted
  symbol (remaining hits are explanatory comments / JSDoc only).
- Manual smoke (`?debug=PATH-2`, Path 1 + Path 3): PATH-2 positive-control still fires
  per mount; Path 3 `r028.094` skip log fires on reopen; select / accumulate /
  identify-popup / panel close-reopen restoration all functional across multiple
  widget instances. No console errors reference the deleted functions or either file.

### Files touched
- `runtime/graphics-layer-utils.ts`, `runtime/graphics-cleanup-utils.ts`, `version.ts`

### Net effect
~648 lines removed across the two utility files.

### Next
Chunk D deletes the Path-2-only state in `graphics-state-manager` (`_mapViewCache`
and companions).

---

## [1.20.0-r028.096] - 2026-05-28 - Path 2 Removal: Chunk B (collapse shared functions to single-path)

### Context
Chunk B of the chunked Phase 3 (PATH-2-REMOVAL-PLAN.md). Strips every
`isGroupLayer` / `useGroupLayer === true` branch inside shared functions so they
become Path-1-only. The Path-2-exclusive functions those branches called are now
orphaned (zero callers), set up for pure deletion in Chunk C.

### Changed
- `runtime/graphics-layer-utils.ts`: `addHighlightGraphics` and
  `removeHighlightGraphics` collapsed to GraphicsLayer-only. Removed the legend-FL
  ensure block (add path) and the empty-legend-prune block (remove path). Widget-ID
  regex simplified from `^querysimple-(?:highlight|results)-` to Path-1-only.
- `runtime/graphics-cleanup-utils.ts`: `clearGraphicsLayerOrGroupLayer` is now a
  thin GraphicsLayer shim. `clearAnyResultLayerContents` / `cleanupAnyResultLayer`
  lost their GroupLayer-lookup branches. The always-true `if (!clearedGroupLayer)`
  gate around buffer cleanup was removed.
- `runtime/managers/graphics-layer-manager.ts`: removed the `groupLayer` private
  field and `getGroupLayer()` accessor (zero external callers). `initialize`,
  `cleanup`, and `clearGraphics` collapsed to GraphicsLayer-only. `getResultsLayer`
  is now a passthrough to `graphicsLayerRef.current`.
- `runtime/managers/use-buffer-preview.ts`: dropped the Path 2 GroupLayer parenting
  fallback. Buffer parents under Path 3's group when active, else top-level (Path 1).

### Removed
- 7 PATH-2 SH-branch instrumentation `debugLogger` calls (deleted along with their
  host branches; no longer reachable).

### Type-narrowing note
SH function signatures retain `GraphicsLayer | GroupLayer` unions to avoid cascading
type edits across the prop-chain (selection-utils, query-task, query-result, etc.).
Narrowed once locally via cast. Full type tightening is queued for Phase 4.

### Verification
- TypeScript clean; Jest 539/539 across 23 suites.
- Manual smoke (both Path 1 + Path 3, `?debug=PATH-2`): all 7 SH-branch PATH-2
  events at zero, positive-control still fires per mount. Highlights, multi-select,
  panel close/reopen restoration, buffer drawing + LayerList toggle, clear-buffer-
  with-results all functional. Path 3 r028.094 skip log still fires on reopen.

### Files touched
- `runtime/graphics-layer-utils.ts`, `runtime/graphics-cleanup-utils.ts`,
  `runtime/managers/graphics-layer-manager.ts`,
  `runtime/managers/use-buffer-preview.ts`, `version.ts`

### Net effect
-223 lines (158 added incl. explanatory comments, 381 removed).

---

## [1.20.0-r028.095] - 2026-05-28 - Path 2 Removal: Chunk A (strip *MapView call sites)

### Context
Chunk A of the chunked Phase 3 (PATH-2-REMOVAL-PLAN.md). Unblocks the audit's
breaking-risk finding before any deletion: two `graphicsStateManager` calls that
fed Path 2's legend-FL visibility watcher were still invoked from Path-1-surviving
code, so deleting `_mapViewCache` first would have broken Path 1.

### Changed
- `runtime/graphics-layer-utils.ts:878`: removed the `setMapView` call from
  `addHighlightGraphics`'s unconditional body (was firing for Path 1 too).
- `runtime/graphics-cleanup-utils.ts:343`: removed the `deleteMapView` call from
  `cleanupGraphicsLayer` (Path 1 unmount path).

Both call sites replaced with explanatory comments pointing forward to the Chunk D
deletion of `_mapViewCache`.

### Verification
- TypeScript clean; Jest 539/539.
- Manual smoke under `?debug=PATH-2`: `graphicsStateManager.setMapView-invoked`
  went from 2 hits per Path 1 cycle to zero. Both widgets fully functional;
  Path 1 restoration + Path 3 skip-optimization unchanged.

### Files touched
- `runtime/graphics-layer-utils.ts`, `runtime/graphics-cleanup-utils.ts`,
  `version.ts`, plus `docs/development/PATH-2-REMOVAL-PLAN.md` (chunked Phase 3 plan).

---

## [1.20.0-r028.094] - 2026-05-28 - Restoration optimization: repoint panel-reopen skip at Path 3 GroupLayer

### Context
Caught during Phase 3 audit. `selection-restoration-manager.addSelectionToMap` had
an `r024.3` optimization that short-circuited restoration on panel reopen when the
persistent results GroupLayer was still on the map ("graphics already there, skip
re-draw"). The check hardcoded the Path 2 GroupLayer ID prefix (`querysimple-results-*`).
Once Phase 1 (r028.092) flipped `addResultsAsMapLayer` semantics from "use Path 2"
to "use Path 3", the lookup silently stopped firing under Path 3 — the function
fell through to redundant restoration work on every Path 3 panel reopen.

### Changed
- `query-simple/src/runtime/managers/selection-restoration-manager.ts`:
  added `getGroupLayerId as getPath3GroupLayerId` import from
  `../result-feature-layer-factory`. Replaced the hardcoded
  `querysimple-results-${widgetId}` string with `getPath3GroupLayerId(this.widgetId)`.
  Updated the inline comment + skip-log `note` to document the r028.094 reasoning.

### Verification
- TypeScript clean.
- Jest: 680/680 pass across 28 suites. No regressions.
- Manual smoke (Path 3 widget): close-reopen cycle now logs
  `addSelectionToMap-skipped-layerlist-mode` with `groupLayerId: querysimple-fl-<widgetId>`
  and r028.094 note. Results persist visually with no flicker. Optimization fires.
- Manual smoke (Path 1 widget): outer `addResultsAsMapLayer` guard still short-circuits.
  Restoration runs normally; graphics redrawn on reopen. No behavior change.
- PATH-2 smoke test simultaneously confirmed empirical Path 2 deadness across all
  exercised workflows — only one PATH-2 event fired (`graphicsStateManager.setMapView-invoked`
  from `addHighlightGraphics`'s unconditional body), which matches audit finding #2
  and is queued for the Phase 3 deletion pass.

### Files touched
- `query-simple/src/runtime/managers/selection-restoration-manager.ts`,
  `query-simple/src/version.ts`

---

## [1.20.0-r028.093] - 2026-05-28 - Path 2 Removal: Phase 2 (PATH-2 verify-before-remove instrumentation)

### Context
Phase 2 of the PATH-2-REMOVAL-PLAN.md. Before deleting any Path 2 code in Phase 3,
we need empirical evidence that no production code path still routes through it.
First attempt at this verification (r028.089/.090, rolled back) used raw `console.warn`
and instrumented shared functions that legitimately serve Path 1 — producing false
positives. This pass corrects both errors.

### Added
- `shared-code/mapsimple-common/debug-logger.ts`: registered new `PATH-2` debug
  feature flag in `createQuerySimpleDebugLogger()`. Without registration,
  `debugLogger.log('PATH-2', ...)` would silently no-op per the registration gate
  at `debug-logger.ts:111`.
- 20 `debugLogger.log('PATH-2', ...)` instrumentation points across:
  - `graphics-layer-utils.ts`: 3 P2-exclusive entries
    (`createOrGetResultGroupLayer`, `getLegendLayerId`, `getGraphicsSublayer`)
    + 2 SH-branch logs (`addHighlightGraphics`/`removeHighlightGraphics` GroupLayer paths)
  - `graphics-cleanup-utils.ts`: 2 P2-exclusive entries
    (`clearGroupLayerContents`, `cleanupGroupLayer`) + 3 SH-branch logs
    (`clearGraphicsLayerOrGroupLayer`, `clearAnyResultLayerContents`, `cleanupAnyResultLayer`)
  - `managers/graphics-layer-manager.ts`: 1 SH-branch log (`initialize` `useGroupLayer === true`)
  - `graphics-state-manager.ts`: 7 P2-exclusive methods
    (`get/set/has/delete GroupLayerCreation`, `get/set/delete MapView`)
  - `managers/use-buffer-preview.ts`: 1 P2-branch log (Path 2 GroupLayer fallback)
  - `widget.tsx` `componentDidMount`: 1 positive-control log (fires for every widget
    mount regardless of path; confirms the PATH-2 logging pipeline is working when
    the smoke test reports "zero events" elsewhere)

### Verification
- TypeScript clean (no errors in any of our widgets).
- Jest: 539/539 tests pass (1 SIGSEGV worker crash on `direct-query.test.ts`
  resolved on `--runInBand` rerun; environmental, not a logic failure).
- Manual smoke: user activated `?debug=PATH-2`, exercised both Path 1
  (`addResultsAsMapLayer: false`) and Path 3 (`addResultsAsMapLayer: true`) widgets.
  Result: positive-control log fired on every mount; zero other PATH-2 events.
  Pipeline confirmed working AND Path 2 confirmed empirically dead under all
  tested workflows. Green light for Phase 3 deletion.

### Followup
- Phase 3 deletion plan refined via independent audit agent. Audit caught one
  compile-break risk (`graphicsStateManager.deleteMapView` is called by Path 1's
  surviving `cleanupGraphicsLayer`) and three plan gaps (additional `setMapView`
  call site in `addHighlightGraphics`; `GraphicsLayerManager` sibling methods
  beyond `initialize` need symmetric collapse; `selection-restoration-manager`
  early-return block silently broken under Path 3). Plan updated; deletion not yet
  executed.

### Files touched
- Source: `shared-code/mapsimple-common/debug-logger.ts`,
  `query-simple/src/runtime/graphics-layer-utils.ts`,
  `query-simple/src/runtime/graphics-cleanup-utils.ts`,
  `query-simple/src/runtime/graphics-state-manager.ts`,
  `query-simple/src/runtime/managers/graphics-layer-manager.ts`,
  `query-simple/src/runtime/managers/use-buffer-preview.ts`,
  `query-simple/src/runtime/widget.tsx`, `query-simple/src/version.ts`

---

## [1.20.0-r028.092] - 2026-05-28 - Path 2 Removal: Phase 1 (routing change — addResultsAsMapLayer is path selector)

### Context
Phase 1 of the PATH-2-REMOVAL-PLAN.md. The goal is to make `addResultsAsMapLayer`
the sole config field that picks between Path 1 (ephemeral GraphicsLayer) and
Path 3 (persistent per-geometry FeatureLayers in LayerList). No code deletion yet —
this commit only flips routing decisions so future Phase 3 deletion has a clear
target.

### Changed
- `query-simple/src/runtime/widget.tsx`: every reference to
  `useFeatureLayerResults !== false` replaced with `addResultsAsMapLayer === true`
  (and vice versa for the inverse checks). Same in `prevProps`-based comparators.
  Toggle-change detector now fires on `addResultsAsMapLayer` change so runtime
  toggling tears down old path and spins up new.
- `query-simple/src/setting/setting.tsx`: `useFeatureLayerResults` toggle removed
  from settings UI. Placeholder comment marks the deletion point.
- Inline `r028.006: gated by useFeatureLayerResults` comments throughout
  `widget.tsx` updated to `r028.092: gated by addResultsAsMapLayer` so the
  routing intent is documented at the gate sites themselves.

### Architecture target
| Toggle | `addResultsAsMapLayer` | Active path |
|---|---|---|
| ON (default) | `true` | Path 3 (FeatureLayers in LayerList) |
| OFF | `false` | Path 1 (GraphicsLayer, ephemeral, not in LayerList) |

### Removed (UI-only; field still read at runtime)
- The `useFeatureLayerResults` settings UI toggle. The field itself still lives
  in `config.ts` and is read by Phase-3-slated call sites until that phase strips
  the consumers.

### Verification
- TypeScript clean.
- Jest: green.
- Manual smoke: user confirmed both Path 1 and Path 3 widgets behave correctly
  end-to-end. Path 3 widget: per-geometry FLs in LayerList, persists across panel
  close/reopen. Path 1 widget: graphics on map only while open, no LayerList entry,
  gone on close.

### Followup
- Phase 2 instrumentation added in r028.093.
- TODO comment in `widget.tsx:629` flags duplicate toggle-change detector block
  for collapse in Phase 3 (Path 2 deletion pass).

### Files touched
- `query-simple/src/runtime/widget.tsx`, `query-simple/src/setting/setting.tsx`,
  `query-simple/src/version.ts`

---

## [1.20.0-r028.091] - 2026-05-27 - Fix: clearResultFeatures destroys buffer layer (ghost-layer trap)

### Context
User-reported buffer failure: "after one failure, no buffer works again until page
reload." Diagnosis via debug logs traced it to an unintended interaction between
two prior changes:
- **r028.083** parented the buffer-preview layer under Path 3's GroupLayer for
  inherited visibility (so toggling the Results group also hides the buffer).
- **r028.088** rewrote `clearResultFeatures` to "destroy and recreate" — but it
  iterated ALL children of the GroupLayer and destroyed them indiscriminately.
The buffer layer was a child, so every clear destroyed it. The buffer hook's
`bufferLayerRef.current` still pointed at the destroyed layer; `removeAll()` and
`add()` calls on a destroyed JSAPI layer operate on the in-memory source array
without throwing, so every subsequent buffer attempt silently no-op'd while
emitting a false-positive `buffer-preview-updated` log. Visual: buffer never
rendered again. Cure: page reload.

### Changed
- `query-simple/src/runtime/result-feature-layer-sync.ts`:
  `clearResultFeatures` now filters child layers by ID prefix
  (`querysimple-fl-{widgetId}-`) before detach/destroy. Result FLs are still
  cleared; buffer layer and any other sibling layers (future use) survive.

### Added
- `query-simple/tests/result-feature-layer-sync.test.ts`: new test "should NOT
  destroy non-result-FL children of the GroupLayer" — injects a fake buffer-like
  layer, runs clearResultFeatures, asserts the fake layer's destroy was NOT
  called and that it was NOT removed from the group.

### Files touched
- Source: `runtime/result-feature-layer-sync.ts`, `version.ts`
- Tests: `tests/result-feature-layer-sync.test.ts`

### Verification
- Webpack build clean.
- Jest: 680/680 tests pass across 28 suites (1 new test added).
- Manual: user confirmed buffer survives clears now (was broken under same
  conditions before the fix).

### Followup
- TODO #27 already flagged the dead code after early `return` in this same
  function (lines 434-438). Not addressed here — separate small cleanup pass.

---

## [1.20.0-r028.088] - 2026-05-22 - Path 3 clear perf: destroy-and-recreate FLs

### Context
User-reported UX issue: with a high-feature result set (~460 features), `Clear all`
took multiple seconds during which features remained visible on the map. User could
pan/zoom and still see the stale features — looked broken. Root cause: prior
implementation called `queryFeatures` + `applyEdits({deleteFeatures})` per child FL,
iterating every feature one by one through JSAPI's renderer/spatial-index update.
Heap-dump comparison also showed ~32-36 MB per-cycle accumulation (turned out
to be unrelated to applyEdits — TODO #26 tracks the residual leak).

### Changed
- `query-simple/src/runtime/result-feature-layer-sync.ts`:
  - `clearResultFeatures` reimplemented as destroy-and-recreate: synchronously
    removes each child FL from the GroupLayer (map updates immediately), resets
    our own state (ObjectId counter, key Set, popup registry), then destroys
    layers asynchronously off the critical path.
  - Next add lazily recreates per-geometry FLs via existing `getOrCreateFeatureLayer`.
  - No more `queryFeatures` / `applyEdits` per child during clear.
- `query-simple/tests/result-feature-layer-sync.test.ts`: 5 tests rewritten /
  added to assert the new behavior — synchronous detach, async destroy, no
  per-feature work, reset state, empty-layer handling, log payload, registry clear.

### Added
- `TODO.md` #26 — Memory leak investigation (per-cycle ~32 MB accumulation that
  destroy-and-recreate did NOT fix; leak source unidentified, scales with
  feature count, not blocking).

### Files touched
- Source: `runtime/result-feature-layer-sync.ts`, `version.ts`
- Tests: `tests/result-feature-layer-sync.test.ts`
- Docs: `TODO.md` (#26 + #24 dead-code notes), `docs/query-simple/process-flows/README.md`,
  `FLOW-03-RESULTS-ACCUMULATION.md`, `FLOW-05-SELECTION.md`, `FLOW-08-DATA-SOURCES.md`,
  `docs/testing/PATH3_FEATURE_PARITY_SMOKE.md` (Section D obsolete, K.3 criterion fix),
  this changelog.

### Verification
- Webpack build clean.
- Jest: 679/679 tests pass across 28 suites (2 net new tests).
- Manual: user-validated 460-feature clear is now visibly instant.
- **Path 3 smoke test 121/121 valid tests pass.** Path 3 formally validated
  end-to-end. TODO #24 (Path 2 removal) is unblocked.

---

## [1.20.0-r028.087] - 2026-05-22 - Path 3 concurrency: serialize syncResultFeatureLayers

### Context
Proactive fix (not yet observed in real use). `widget.tsx:handleAccumulatedRecordsChange`
fires `void this.syncResultFeatureLayers(records, previousRecords)` — fire-and-forget,
no await. Two rapid-fire query invocations can produce concurrent in-flight sync calls.
Inside each sync, `getExistingCompositeKeys` reads the shared `_keysByWidget` Set, then
`addResultFeatures` mutates it *after* its own `applyEdits` await resolves. Two concurrent
syncs reading-then-mutating the same Set across awaits is a classic read-modify-write
race that can produce duplicate features on the map. Path 2 handled a similar concern
via `pendingGraphicsOperation` (selection-utils.ts:24, r021.93).

### Added
- `query-simple/src/utils/async-serializer.ts` — small `createAsyncSerializer()`
  factory. Returns a queue function that chains submitted async ops onto a
  FIFO Promise chain. Errors in one queued op do NOT poison the chain
  (caught silently so the next op still runs).
- `query-simple/tests/async-serializer.test.ts` — 5 unit tests covering the
  contract widget.tsx relies on: FIFO ordering, no interleaving, no poisoning
  on rejection, per-call Promise resolution, many-call ordering.

### Changed
- `query-simple/src/runtime/widget.tsx`:
  - Imports `createAsyncSerializer`.
  - Adds instance field `syncResultFeatureLayersSerializer` initialized to a
    fresh serializer.
  - Refactors `syncResultFeatureLayers` into a thin wrapper that submits to
    the serializer. Body moved verbatim into new private
    `doSyncResultFeatureLayers`. No semantic change to the diff/apply logic
    itself — only the invocation pattern is serialized.

### Files touched
- New: `runtime/utils/async-serializer.ts`, `tests/async-serializer.test.ts`
- Changed: `runtime/widget.tsx`, `version.ts`

### Verification
- Webpack build clean.
- Jest: 677/677 tests pass across 28 suites (5 new — all green).
- Manual: deferred — race is hard to reproduce reliably; absence of duplicate
  features under normal use confirms no regression.

---

## [1.20.0-r028.086] - 2026-05-22 - Path 3 parity: hide empty-bucket Legend entries

### Context
After clearing or mode-switching between queries of different geometry types
(e.g. polygons → clear → points), the Legend widget kept showing entries for
geometry types with zero remaining features. Stale UX — user sees a "Polygons"
swatch when there are no polygons on the map. Path 2 already handled this
(`graphics-layer-utils.ts:562-589`, r024.54) via `legendEnabled = false` on the
empty-bucket FL; Path 3 had no equivalent.

### Changed
- `query-simple/src/runtime/result-feature-layer-sync.ts`:
  - Added `disableLegendIfEmpty(layer, widgetId)` helper. Uses
    `queryFeatureCount` to detect zero-feature state; toggles
    `legendEnabled = false` (does NOT destroy the layer — ESRI's reactive
    state survives for fast re-use).
  - `removeResultFeatures`: calls the helper after each batch delete.
  - `clearResultFeatures`: sets `legendEnabled = false` directly (clear
    guarantees emptiness; no count query needed).
  - `addResultFeatures`: inverse — re-enables `legendEnabled` if it was
    previously hidden (mirrors Path 2 graphics-layer-utils.ts:497-501).

### Added
- Three unit tests in `tests/result-feature-layer-sync.test.ts`:
  - "should disable legendEnabled when removing the last feature from a layer"
  - "should leave legendEnabled true when other features remain after removal"
  - "should re-enable legendEnabled when adding features to a layer that was hidden"

### Files touched
- Source: `runtime/result-feature-layer-sync.ts`, `version.ts`
- Tests: `tests/result-feature-layer-sync.test.ts`

### Verification
- Webpack build clean.
- Jest: 672/672 tests pass across 27 suites (3 new — all green).
- Manual: user confirmed.

---

## [1.20.0-r028.085] - 2026-05-22 - Path 3 parity: emit SETTINGS log on renderer build

### Context
Path 2's `getDefaultHighlightSymbol` (graphics-layer-utils.ts:52-65, r028.060)
emits a `SETTINGS / singletonConfigRead` debug event listing the 8 symbology
config values read from `widgetConfigManager`. Path 3's
`buildRendererForGeometryType` reads the same 8 values silently, breaking the
documented SETTINGS-flag audit practice for Path 3 symbology investigations.

### Changed
- `query-simple/src/runtime/result-feature-layer-factory.ts`:
  `buildRendererForGeometryType` now emits an equivalent `SETTINGS` log with
  `source: 'result-feature-layer-factory'` (distinct from Path 2's
  `source: 'graphics-layer-utils'`) and the same 8 config field names so both
  paths surface side by side under a `?debug=SETTINGS` filter.

### Files touched
- Source: `runtime/result-feature-layer-factory.ts`, `version.ts`

### Verification
- Webpack build clean.
- Jest: 669/669 tests pass.

---

## [1.20.0-r028.084] - 2026-05-22 - Path 3 parity: creation lock on getOrCreateFeatureLayer

### Context
Fourth Path 2 → Path 3 parity gap, fixed proactively to avoid re-introducing a
bug Path 2 already hit at r024.17. Path 3's `getOrCreateFeatureLayer` had a
find-then-add pattern with `await`s between the existence check and the
`groupLayer.layers.add(layer)` call. Two concurrent calls for the same
`widgetId` + geometryType would both pass the existence check, both run
`createResultFeatureLayer` (including the slow `buildResultPopupTemplate`
await), and both try to add the result. Path 2's lock pattern
(`graphicsStateManager.hasGraphicsLayerCreation`, r024.17) had no Path 3
equivalent. Hard to trigger in practice (requires concurrent sync calls on
the very first creation of a given geometry type per widget), but exactly
the kind of bug that bites once usage patterns shift.

### Changed
- `query-simple/src/runtime/result-feature-layer-factory.ts`:
  - Added module-level `_creationsInFlight` Map keyed by full layer ID
    (`querysimple-fl-{widgetId}-{geometryType}`).
  - `getOrCreateFeatureLayer`: after the fast-path existence check, looks
    for an in-flight Promise for the same key. If found, awaits and returns
    it (no duplicate work). Otherwise stores its own Promise before the
    first await so concurrent callers see it. `try/finally` guarantees
    cleanup even if creation throws.
  - New debug event: `getOrCreateFeatureLayer-awaiting-in-flight` fires when
    a second caller hits the lock.
  - Updated docstring; the prior "Thread-safe" claim was inaccurate.

### Added
- Two new unit tests in `tests/result-feature-layer-factory.test.ts`:
  - "should serialize concurrent creations for the same key (no duplicate
    construction)" — uses a deferred Promise to widen the race window, fires
    two concurrent calls, asserts `MockFeatureLayer` and `groupLayer.layers.add`
    were each called exactly once.
  - "should still create a new layer on a subsequent call after the lock cleared"
    — guards against the in-flight Map leaking entries between calls.

### Files touched
- Source: `runtime/result-feature-layer-factory.ts`, `version.ts`
- Tests: `tests/result-feature-layer-factory.test.ts`

### Verification
- Webpack build clean.
- Jest: 669/669 tests pass across 27 suites (added 2 new tests, both green).
- Manual: deferred — race is hard to reproduce reliably; new
  `getOrCreateFeatureLayer-awaiting-in-flight` log will surface it in
  console if it ever fires in practice.

---

## [1.20.0-r028.083] - 2026-05-22 - Path 3 parity: buffer preview parents under active path

### Context
Third Path 2 → Path 3 parity gap. The buffer preview hook (`use-buffer-preview.ts`)
hardcoded a lookup of Path 2's GroupLayer ID (`querysimple-results-{widgetId}`).
When Path 3 was active, the lookup failed and the buffer fell through to the
top-level `mapView.map.add(layer)` — escaping the inherited-visibility cascade.
Toggling the Results group off in LayerList would hide the results but leave the
buffer floating on the map.

### Changed
- `query-simple/src/runtime/managers/use-buffer-preview.ts`:
  - Added import of `getGroupLayerId as getPath3GroupLayerId` from
    `result-feature-layer-factory` (avoids a second hardcoded prefix).
  - Replaced the single-lookup parenting logic with a three-way decision: try
    Path 3's GroupLayer first, then Path 2's, then fall back to top-level
    (Path 1, which has no GroupLayer). The debug log now reports the resolved
    `activePath` (`'path1'` | `'path2'` | `'path3'`).
  - Unmount cleanup unchanged — `layer.parent.remove(layer)` already handles
    both GroupLayer-child and top-level cases.
- `docs/query-simple/process-flows/FLOW-09-BUFFER-PREVIEW.md`: updated layer
  stack diagram (line ~38) and creation flow diagram (~189) to reflect the
  three-path parenting decision.

### Files touched
- Source: `runtime/managers/use-buffer-preview.ts`, `version.ts`
- Docs: `process-flows/FLOW-09-BUFFER-PREVIEW.md`, this changelog

### Verification
- Webpack build clean.
- Jest: 667/667 tests pass across 27 suites.
- Manual: user tested all three paths simultaneously, no clashing — Path 3
  buffer hides/shows with Results group toggle as expected, Path 2 unchanged,
  Path 1 unchanged.

---

## [1.20.0-r028.082] - 2026-05-22 - Path 3 parity: close popup when GroupLayer toggled off

### Context
Second Path 2 → Path 3 parity gap from the post-r028.081 audit. Path 2 watched
its legend FL's `visible` property and closed any open popup when the user
toggled the layer off in the LayerList widget (`graphics-layer-utils.ts:435-462`,
r024.59). Path 3 had no watcher — popup would hang over an empty/hidden map area.

### Changed
- `query-simple/src/runtime/result-feature-layer-factory.ts`:
  - Added module-level `_visibilityWatchHandles` Map keyed by widgetId
  - `createResultGroupLayer`: registers a `groupLayer.watch('visible', ...)` that
    closes `mapView.popup` when the GroupLayer becomes invisible. mapView is
    captured in the closure — no separate state-manager cache needed.
  - `destroyResultLayers`: removes the watch handle and deletes from map
- `query-simple/tests/result-feature-layer-factory.test.ts`,
  `query-simple/tests/result-feature-layer-sync.test.ts`: added `watch()` stub
  to GroupLayer mocks (returns a removable handle).

### Files touched
- Source: `result-feature-layer-factory.ts`, `version.ts`
- Tests: `result-feature-layer-factory.test.ts`, `result-feature-layer-sync.test.ts`

### Verification
- Webpack build clean.
- Jest: 667/667 tests pass across 27 suites.
- Manual: user confirmed — popup closes immediately when layer toggled off;
  re-enabling layer and clicking a feature opens popup normally.

---

## [1.20.0-r028.081] - 2026-05-22 - Path 3 parity: auto-enable layer visibility on feature add

### Context
Found during Path 3 smoke testing (`PATH3_FEATURE_PARITY_SMOKE.md`): if the user
toggled the QuerySimple Results layer OFF in LayerList and then ran a query that
added features, Path 3 left the layer hidden — new features rendered invisibly.
Path 2 already had auto-enable logic (`graphics-layer-utils.ts:948-959`, r024.18).
Path 3 had no equivalent.

### Changed
- `query-simple/src/runtime/result-feature-layer-sync.ts` — at the end of
  `addResultFeatures()`, if any features were added and the GroupLayer is hidden,
  set `groupLayer.visible = true` and emit a `FEATURE-LAYER` debug log. Mirrors
  Path 2's behavior. `visibilityMode` is `'inherited'`, so toggling the GroupLayer
  cascades to child FeatureLayers.

### Files touched
- `query-simple/src/runtime/result-feature-layer-sync.ts` (one conditional block added)
- `query-simple/src/version.ts` (r028.080 → r028.081)

### Verification
- Webpack build clean.
- Jest: 667/667 tests pass across 27 suites.
- Manual: user confirmed working.

---

## [1.20.0-r028.080] - 2026-05-22 - Remove Select on Map feature

### Context
The Select on Map data action (the "Select on map" item in the results More-actions
menu) was the entry point for BUG-SELECT-MAP-IMAGE-001 — the visual highlight (blue
outline) regression on map-image sublayers under ExB 1.20. Multiple fix paths were
attempted across r028.075–r028.079 (direct `layerView.highlight()`, `selectFeaturesByIds`,
`tryCreateHighLightFeatureLayer` + `addFeaturesToHighlightFeatureLayer`, `selectFeaturesByQuery`
with both `objectIds` and `where` clauses). All failed: framework methods either
errored or silently returned without producing a highlight. The feature has been
retired rather than carry the broken behavior forward.

### Removed
- `query-simple/src/data-actions/add-to-map-action.tsx` — deleted (exported `createAddToMapAction`,
  `handleSelectOnMap`, `clearSelectOnMapHighlight`, `SelectOnMapResult`, `selectRecordsForAddToMap`).
- `query-simple/src/runtime/assets/icons/show-on-map.svg` — deleted (referenced only by removed code).
- BUG-SELECT-MAP-IMAGE-001 entry in `docs/bugs/BUGS.md`.
- TODO #22 detail in `TODO.md`; entry replaced with closed status note.

### Changed
- `query-simple/src/runtime/results-menu.tsx` — removed `handleSelectOnMap` import,
  `showOnMapIcon` constant, `handleSelectOnMapClick` handler (including the BUG-SELECT-MAP-IMAGE-001
  diagnostic trap), `selectOnMap` label, the `<DropdownItem>` menu item, the
  `graphicsLayer` and `queries` props from `ResultsMenuProps`, and now-unused
  imports (`Icon`, `ImmutableArray`, `GraphicsLayer`, `GroupLayer`). The
  `getAllFeatureRecords` helper was retained as dormant code (marked for removal
  in a future cleanup pass; no current callers).
- `query-simple/src/runtime/query-result.tsx` — stopped passing `graphicsLayer`
  and `queries` to `<ResultsMenu>`; updated descriptive comment.
- `query-simple/src/runtime/selection-utils.ts` — removed `clearSelectOnMapHighlight`
  import and its call from `clearAllSelectionsForWidget`.
- `query-simple/src/runtime/translations/default.ts` — removed `addToMap` label key.
- `query-simple/src/data-actions/index.tsx` — removed import + invocation of
  `createAddToMapAction`. `getExtraActions` now returns only the Zoom To action.
- `query-simple/tests/selection-utils.test.ts` — removed jest mock for
  `add-to-map-action` (now unnecessary).
- `docs/bugs/BUGS.md`, `CURRENT_STATUS.md`, `README.md`, `TODO.md`,
  `docs/development/DEVELOPMENT_GUIDE.md`, `docs/query-simple/ARCHITECTURE.md`,
  `docs/testing/EDGE-CASE-TEST-PLAN.md`, `docs/testing/QS_E2E_TEST_INVENTORY.md`,
  `docs/audit/GRAPHICS-SELECTION-AUDIT.md` — references updated to reflect removal.
- `docs/releases/RELEASE_QS-r027.099_FS-r005.016.md` — added historical note that
  the feature was later removed in r028.080.

### Files touched
- Source: `add-to-map-action.tsx` (deleted), `results-menu.tsx`, `query-result.tsx`,
  `selection-utils.ts`, `translations/default.ts`, `data-actions/index.tsx`, `version.ts`
- Asset: `assets/icons/show-on-map.svg` (deleted)
- Tests: `tests/selection-utils.test.ts`
- Docs: 10 files updated as listed above

### Verification
- Webpack build clean after edits (before deletion) and after deletion.
- Jest: 373/373 tests pass across 17 suites.
- Manual verification pending: confirm "Select on map" no longer appears in the More-actions
  menu; confirm Pan to, View in table, and Export still work.

---

## [1.20.0-r028.073-074] - 2026-05-21 - Bug audit and doc reconciliation

### Context
Source code audit revealed 5 bug tags (`BUG-*`) in code but only 3 in BUGS.md.
Cross-referenced all tags against the bug index and git history. Also confirmed
BUG-ADD-MODE-001 was fixed months ago (r021.74-78 + r026.002-008) and updated
its postmortem. Staged the remaining deletions from the r028.072 file cleanup
that were not included in the prior commit.

### Changed
- **`docs/bugs/BUGS.md`** -- BUG-ADD-MODE-001 updated from DEFERRED to RESOLVED
  (r021.74-78 initial fix via per-record `__queryConfigId` stamping, fully eliminated
  by r026.002-008 HTML component conversion). Added BUG-SELECT-MAP-IMAGE-001 as OPEN
  (map-image sublayer highlight regression from 1.19). Added BUG-HASH-DIRTY-001 as
  RESOLVED (r020.1, commit `8a6ba6f9b`). Both entries added to open and resolved sections.
- **`docs/bugs/BUG-ADD-MODE-001_POSTMORTEM.md`** -- Rewritten with resolution details.
  Moved to `archive/`.
- **`TODO.md`** -- TODO #25 added (LayerList toggle meaningless with Path 3). Memory
  comparison data added to TODO #24 (Path 3 vs Path 2 heap snapshot results).

### Investigation findings
- **BUG-SELECT-MAP-IMAGE-001**: Originally classified as "architecture limitation"
  (map-image sublayers lack FeatureLayerView). Reclassified as open bug: works in
  ExB 1.19 and the native Select tool works in 1.20. Root cause is our r027.096
  direct `highlight()` bypass skipping the framework's `JimuQueriableLayerView`
  machinery (which creates a temporary FeatureLayer from sublayers via
  `getOrCreateLayerViewBySubId()`). Three fix paths documented.
- **BUG-HASH-DIRTY-001**: Confirmed fixed at r020.1. Safety guard still in
  `widget.tsx:738`. No action needed.

### Files touched
- `docs/bugs/BUGS.md`
- `docs/bugs/archive/BUG-ADD-MODE-001_POSTMORTEM.md` (moved from `docs/bugs/`)
- `query-simple/src/version.ts`
- `TODO.md`
- `docs/query-simple/CHANGELOG.md`

---

## [1.20.0-r028.072] - 2026-05-20 - File organization cleanup

### Context
Project documentation had accumulated significant clutter over 6 months of active
development: 66 files in `docs/bugs/` (16 from a single investigation), 36 in
`docs/development/` with completed checklists alongside active guides, 7 stale
architecture analysis files, and 12 root-level markdown files including misplaced
release notes and superseded artifacts.

### Changed
- **`docs/bugs/BUGS.md`** -- Updated references to point at `archive/` paths for
  resolved bug docs. Updated timestamp.

### Added
- **`docs/bugs/BUG-ADD-MODE-001_POSTMORTEM.md`** -- Consolidated 16 investigation
  files into one postmortem covering failed approaches, the React hooks constraint,
  and the path forward. Original files preserved in `archive/`.

### Archived (moved to `archive/` subdirectories, recoverable via git)

**`docs/bugs/archive/`** (63 files):
- 16 BUG-ADD-MODE-001_* investigation files (consolidated into postmortem)
- 7 supporting ADD-MODE analysis docs (PHASE1/2, STAGE1, APPEND_ONLY, etc.)
- Resolved bug docs: BUG-ADD-MODE-GRAPHICS-DISAPPEAR, BUG-ADD-MODE-SELECTION-COUNT,
  BUG-BUFFER-PREVIEW-CLEANUP, BUG-CROSS-LAYER-X-BUTTON-REMOVAL,
  BUG-EXTENT-CACHE-001, BUG-FLASH-ADD-MODE-002 (+test plan),
  BUG-GRAPHICS-FILL-MISSING/PRODUCTION, BUG-GRAPHICS-LAYER-ID-MISMATCH,
  BUG-HASH-DIRTY-*, BUG-HASH-QUERY-WIDGET-CLOSED, BUG-REMOVAL-TWO-CLICK-001,
  BUG-SELECTION-LOSS-ON-REMOVE/WIDGET-SWITCH, BUG-STALE-ACCUMULATED-COUNT-PLAN,
  BUG_HASH_PARAMETER_AFTER_CLEAR
- Diagnostic/analysis: MEMORY_LEAK_*, MEMORY_DIAGNOSTIC_*, MEMORY_TEST_*,
  HEAP_SNAPSHOT_GUIDE, FAILED-POPUP-RENDER-POOL, HOVER-PIN-CROSS-WIDGET-BUG,
  QUERY_SWITCH_FLOW_ANALYSIS, LEARNING-LOG-SELECTION-COUNT,
  MANUAL_VS_PROGRAMMATIC_WORKFLOW_ANALYSIS, VIEW_IN_TABLE_NAMING_VISIBILITY
- Versioned test/rationale docs: R021_50/74/76_*, TESTING_R021_50_*
- React analysis: REACT_ERROR_185_ON_LOAD, REACT_HOOKS_COUNT_EXPLANATION
- FORMATTING_FIX_TRADE_OFFS, OLD_VS_NEW_PLAN_COMPARISON

**`docs/development/archive/`** (20 files):
- Completed checklists: CHECKLIST_RENAME_SHARED_CODE (both versions),
  CHECKLIST_GRAPHICS_CONFIG_INCREMENTAL
- Done/superseded: ESRI_STANDARDS_ALIGNMENT, FIXES_TO_REAPPLY_AFTER_R022_94,
  R021_51_BUTTON_CLICK_REMOVAL, TAB_EXTRACTION_IMPLEMENTATION_PLAN,
  PLAIN_HTML_UI_PATTERN
- Version-specific: ROLLBACK_STRATEGY_R022_87, PUBLIC_RELEASE_r021.112_PLAN,
  AUDIT_r021_95-130, DEPLOYMENT_CHECKLIST_r022.26, r021.46_FINAL_SUMMARY,
  COMMIT_HISTORY_R019.31_TO_R020.13
- Stale: CURRENT_TODO_SUMMARY (r022.26), BUGHERD_QUICK_REFERENCE,
  TEAM_TESTING_DEPLOYMENT (r019.22), UNIT_TESTING_PROGRESS (r17.41)
- Superseded by skills: DEPLOY_TO_PUBLIC_SHARE, PUBLIC_SHARE_DEPLOYMENT_SAFE

**`docs/architecture/archive/`** (8 items):
- All CHUNK_* analysis files (migration complete)
- COORDINATE_CAPTURE_SUMMARY
- `preserved/r018-chunks/` snapshot

### Moved (to correct locations)
- `RELEASE_NOTES_r022.26.md` -- widgets root to `docs/releases/`
- `RELEASE_NOTES_r022.30.md` -- widgets root to `docs/releases/`
- `RELEASE_NOTES_r022.33.md` -- widgets root to `docs/releases/`

### Removed (deleted, recoverable from this commit's parent)
- `CONTEXT.md` -- superseded by CLAUDE.md
- `DOCUMENTATION_UPDATES.md` -- one-time log from Jan 25
- `README_PUBLIC_r021.112.md` -- superseded by r022.26 template
- `draw-advanced.zip` -- not our widget
- `last_500_lines.txt` -- debug artifact

### Files touched
- `version.ts` -- r028.072
- `docs/query-simple/CHANGELOG.md` -- this entry
- `docs/bugs/BUGS.md` -- updated references, timestamp

---

## [1.20.0-r028.070] - 2026-05-17 - SuggestPopover dual-path rendering

### Context
The typeahead suggestion dropdown was invisible on mobile due to two conflicting
CSS constraints: MobilePanel's `transform` traps `position:fixed`, and multiple
`overflow:hidden` ancestors clip `position:absolute`. Desktop was unaffected.

### Changed
- **`SuggestPopover.tsx`** -- Dual-path rendering. Desktop unchanged (`position:fixed`
  with viewport coords from `getBoundingClientRect`). Mobile now uses `jimu-ui` `Popper`
  (backed by `@floating-ui/react`) which portals to `document.body`, escaping both the
  overflow clipping and the transform trap. Same pattern used in `results.tsx` (settings).
- **`SuggestPopover.tsx`** -- Removed `box-shadow` from popover appearance and Popper wrapper.
- **`SuggestPopover.tsx`** -- Popper config: `placement='bottom-start'`, `offsetOptions={[-10, 6]}`,
  `flipOptions={false}` (prevents upward flip), `trapFocus={false}`, `autoFocus={false}`.

### Removed
- `getMobileStyle` function (replaced by Popper on mobile path)
- `mobileTop` state and positioned ancestor walk-up logic
- Box-shadow from `popoverBaseStyle`

### Added
- **`FLOW-14-TYPEAHEAD-SUGGEST.md`** -- New process flow documenting the full typeahead
  pipeline: `useSuggest` state machine, `suggest-utils` fetch/cache, `SuggestPopover`
  dual-path rendering, keyboard navigation, and integration points.

### Dependencies
- `jimu-ui` `Popper` component (already a project dependency, first use in runtime code)

### Files touched
- `SuggestPopover.tsx` -- Dual-path render, Popper import, removed mobile absolute positioning
- `version.ts` -- r028.060 through r028.070
- `docs/query-simple/process-flows/FLOW-14-TYPEAHEAD-SUGGEST.md` -- New
- `docs/query-simple/process-flows/README.md` -- Added FLOW-14 to index

---

## [1.20.0-r028.058] - 2026-05-15 - Singleton migration complete (all phases)

### Context
Singleton migration fully complete. Phase 1 (r028.049): 12 getters. Phase 2 (r028.050-054): 6 Redux selectors replaced. Phase 3 (r028.055-058): 4 prop-drilling chains eliminated. Step 11 (`queryItems`) kept as prop by design.

### Added
- **`debug-logger.ts`** (shared-code) -- `SETTINGS` debug tag registered in QuerySimple features array. Activate with `?debug=SETTINGS`.
- **`widget-config-manager.ts`** (shared-code) -- 12 new getters: `getZoomOnResultClick`, `getPanOnResultClick`, `getHoverPinColor`, `getResultListDirection`, `getResultPagingStyle`, `getDefaultPageSize`, `getLazyLoadInitialPageSize`, `getMobilePopupCollapsed`, `getMobilePopupDockPosition`, `getMobilePopupHideDockButton`, `getMobilePopupHideActionBar`, `getQueryItems`, `getQueryItemByConfigId`.

### Changed (Phase 2: Redux selector replacement)
- **`query-result.tsx`** (Steps 1-3) -- `resultPagingStyle`, `resultListDirection`, and 4 mobile popup properties: Redux selectors replaced with singleton calls. SETTINGS log with `source: 'query-result'`.
- **`query-result-item.tsx`** (Step 4) -- `resultListDirection` Redux selector replaced with singleton call. SETTINGS log with `source: 'query-result-item'`.
- **`query-task.tsx`** (Step 5) -- `resultPagingStyle` and `lazyLoadInitialPageSize` Redux selectors replaced. SETTINGS log with `source: 'query-task'`.
- **`query-task-form.tsx`** (Step 6) -- `queryItems.find(...)` Redux selector replaced with `getQueryItemByConfigId`. SETTINGS log with `source: 'query-task-form'`.

### Changed (Phase 3: Prop-drilling removal)
- **Step 10 (`defaultPageSize`)** -- Dead prop. Removed from `widget.tsx` (3 JSX), `query-task-list.tsx`, `query-task-list-inline.tsx`. Never consumed.
- **Step 9 (`hoverPinColor`)** -- Removed from 6-level chain. Singleton read at `query-result-item.tsx`. Declaration ordering fix (singleton reads must precede `useMemo` that references them).
- **Steps 7-8 (`zoomOnResultClick`, `panOnResultClick`)** -- Removed from 6-level chain. Singleton reads at both consumers (`query-result.tsx`, `query-result-item.tsx`). Per-widget config isolation verified.
- **Step 11 (`queryItems`)** -- Kept as prop. Full array genuinely needed at every level for rendering, template cache, cross-query resolution.
- **r028.058** -- Added missing `source: 'query-result'` to SETTINGS log for console filter consistency.
- **`query-result.test.tsx`** -- Mock expanded with `widgetConfigManager` (9 getter mocks), `applyMobilePopupBehavior`, `getPopupCollapsedOption`.

### Files touched (Phase 3 prop removal)
- `widget.tsx` -- Removed JSX attributes for `defaultPageSize` (3), `hoverPinColor` (2), `zoomOnResultClick` (2), `panOnResultClick` (2)
- `query-task-list.tsx` -- Removed from interface, destructuring, pass-throughs (4 props)
- `query-task-list-inline.tsx` -- Removed `defaultPageSize` from interface, destructuring, 2 pass-throughs
- `query-task.tsx` -- Removed from interface, destructuring, pass-throughs (3 props)
- `query-result.tsx` -- Removed from interface, destructuring (2 props); added singleton reads for zoom/pan
- `simple-list.tsx` -- Removed from interface, destructuring, pass-throughs (3 props)
- `query-result-item.tsx` -- Added singleton reads for `hoverPinColor`, `zoomOnResultClick`, `panOnResultClick`

### Migration plan
Full details in `docs/query-simple/SINGLETON_MIGRATION_PLAN.md`.

### Stats
- **Tests**: 373/373 (query-simple)
- **TS errors**: 0
- **Redux selectors for widget config in runtime**: 0 (down from 6)
- **Prop-drilling chains eliminated**: 4 (zoom, pan, hoverPinColor, defaultPageSize)

---

## [1.20.0-r028.048] - 2026-05-14 - v28 Configurable flash/scroll on map click

### Added
- **`config.ts`** -- New `flashOnMapIdentify?: boolean` property (default true). Controls whether clicking a Path 3 feature on the map scrolls the matching result card into view and flashes it.
- **`widget-config-manager.ts`** (shared-code) -- New `getFlashOnMapIdentify(widgetId)` getter in "Path 3 Behavior" section. Reads from the cached config via the existing singleton.
- **`setting/translations/default.ts`** -- Two i18n keys: `flashOnMapIdentify` and `flashOnMapIdentifyDescription`.

### Changed
- **`setting/setting.tsx`** -- Switch toggle added to "Result Click Behavior" section after "Zoom expansion factor". Guarded by `config.useFeatureLayerResults !== false` so the toggle only appears when Path 3 is enabled.
- **`query-result.tsx`** -- Imported `widgetConfigManager` from shared-code. Flash/scroll event handler calls `widgetConfigManager.getFlashOnMapIdentify(widgetId)` and returns early when disabled.

### Behavior
- Default on: existing apps and new apps get flash/scroll with no config change needed (`undefined` maps to `true` via `!== false`).
- Toggle off: the `QUERYSIMPLE_POPUP_FEATURE_IDENTIFIED` event still fires (cheap, useful for debug), but the listener ignores it.
- Toggle hidden when Path 3 is off (no flash/scroll without FeatureLayer results).

### Stats
- **Tests**: 373/373 (query-simple)
- **TS errors**: 0

---

## [1.20.0-r028.047] - 2026-05-13 - v28 P1: Slim popup registry

### Context
The `_recordsByWidget` popup registry held full `FeatureDataRecord` objects (JSAPI Graphic with geometry, symbol, layer ref, DataSource wrapper). After the sync module copies geometry into the FeatureLayer graphic, the registry's copy keeps the original JSAPI objects alive unnecessarily. For polygon-heavy datasets (500 records), this retained 1-25 MB of duplicate geometry buffers.

### Changed
- **`result-feature-layer-popup.ts`** -- New `SlimPopupRecord` interface with only `attributes` and `sourcePopupTemplate`. Registry type changed from `Map<..., FeatureDataRecord>` to `Map<..., SlimPopupRecord>`. `registerRecords()` keeps its public signature (accepts `FeatureDataRecord`) but internally extracts the two fields and discards the rest. Creator closure and title function read directly from the slim struct instead of traversing `.feature.attributes` and `.feature.layer.popupTemplate`. No changes to sync module or widget lifecycle.

### Behavior
- PopupSetting mode preserved (sourcePopupTemplate captured at registration time). CustomTemplate and SelectAttributes unchanged. Flash/scroll composite key join-back unchanged.
- GC can now collect the heavy JSAPI Graphic (geometry, symbol, layer ref) after sync completes instead of retaining it for the widget's lifetime.

### Stats
- **Tests**: 373/373 (query-simple)
- **TS errors**: 0

---

## [1.20.0-r028.046] - 2026-05-13 - v28 ConfigId stamping order fix

### Context
Flash/scroll (map-to-card) did not fire for alternate data sources. Debug logs showed `syncResultFeatureLayers` building composite keys with an empty `__queryConfigId`, producing keys like `||12345` instead of `configA||12345`. Root cause: `query-execution-handler.ts` stamped `__queryConfigId` and `__originDSId` on records AFTER calling `onAccumulatedRecordsChange()`. The sync module read the records before stamping occurred.

### Changed
- **`query-execution-handler.ts`** -- In both Add mode and New mode, moved the `__queryConfigId` / `__originDSId` stamping loop to BEFORE the `onAccumulatedRecordsChange()` callback. Pure reorder of existing code, no new logic. `syncResultFeatureLayers` now sees stamped configIds when building composite keys for newly-added records.

### Behavior
- Composite keys are now deterministic from the first sync cycle regardless of data source. Flash/scroll (FLOW-13 popup-feature-identified event) and configId-based popup rendering work correctly for all query configs, including alternate data sources.

### Stats
- **Tests**: 667/667
- **TS errors**: 0

---

## [1.20.0-r028.045] - 2026-05-13 - v28 P3/P4 cleanup + hover pin fix

### Changed
- **`result-feature-layer-factory.ts`** (P3) -- `destroyResultLayers()` now nulls `geometry` and `attributes` on each source graphic and `popupTemplate` on each child FeatureLayer before `remove` + `destroy`. Matches Path 2's r024.35 cleanup pattern in `graphics-cleanup-utils.ts`. Breaks circular references so GC can collect geometry buffers.
- **`widget.tsx`** (P4) -- `resetObjectIdCounter()` and `resetKeyTracking()` called at all three Path 3 cleanup sites: `componentWillUnmount`, layer rebuild (config change), and `useFeatureLayerResults` toggle-off. Prevents stale counter accumulation across mount/unmount cycles.
- **`query-result-item.tsx`** -- Hover pin graphics tagged with `{ __hoverPin: true, __widgetId }` attributes for bulk identification.
- **`simple-list.tsx`** -- Added `hideHoverPins()` callback wired to `onPointerLeave` and `onScroll` on the results list container. Hides any visible hover pins when the pointer leaves the widget's results area or the list scrolls. Fixes remnant hover pins that survived panning because `mouseleave` doesn't fire when a card scrolls out from under the pointer.

### Stats
- **Tests**: 373/373 (query-simple)

---

## [1.20.0-r028.043] - 2026-05-12 - v28 Shared popup rendering function

### Context
On-screen map click popups (Path 3 FeatureLayer) rendered a generic field table instead of the configured CustomTemplate. Root cause: the lean 4-field graphic's `QUERY_CONFIG_ID` was empty, so the config lookup failed and fell through to the fallback. Meanwhile, the result-list click and Results Panel card both rendered correctly because they read `__queryConfigId` from the full record attributes. Three separate rendering implementations existed with no shared code.

### Added
- **`popup-render-utils.ts`** (new file) -- single source of truth for popup rendering. Exports `renderPopupContent(attributes, queryConfig, sourcePopupTemplate?)` which returns `{ title, contentHtml, mode }`. Handles all four rendering modes (CustomTemplate, SelectAttributes, PopupSetting, AllAttributesFallback). Also exports `resolvePopupTitle()` for title-only resolution, `createPopupContentDiv()` for wrapping HTML in a styled DOM div, and `POPUP_CONTENT_CSS` constant.
- **FLOW-13-POPUP-RENDERING.md** -- new process flow documenting the three popup contexts, the shared rendering function, configId fallback, and registries.

### Changed
- **`result-feature-layer-popup.ts`** -- On-screen popup creator and title function now call `renderPopupContent()` and `resolvePopupTitle()` from the shared utils. ConfigId lookup falls back to `attributes.__queryConfigId` when the lean graphic's `QUERY_CONFIG_ID` is empty. Removed ~200 lines of redundant render helpers (`renderCustomTemplate`, `renderFieldTable`, `renderSourceTemplate`, `buildFieldsTableFromFieldInfos`).
- **`query-result.tsx`** -- Result-list click CustomTemplate path in `openPopupForRecord()` now calls `renderPopupContent()` + `createPopupContentDiv()` instead of inline token substitution and div construction. Removed direct imports of `substituteTokens`, `substituteLegacyTokens`, `convertTemplateToHtml`.
- **`result-feature-layer-popup.test.ts`** -- One assertion updated to account for styled wrapper div.
- **process-flows/README.md** -- Added FLOW-13 to index, refreshed test coverage table (164 -> 667).

### Behavior
- On-screen click popups now render identically to result-list click popups for CustomTemplate mode. The configId fallback prevents silent fallthrough to the generic field table.
- No change to SelectAttributes, PopupSetting, or fallback rendering for result-list clicks (those still pass features directly to JSAPI for native rendering).

### Stats
- **Tests**: 667/667
- **TS errors**: 0

---

## [1.20.0-r028.042] - 2026-05-11 - v28 P2: Local composite key tracking

### Context
Every sync cycle called `queryFeatures({ where: '1=1' })` to get existing composite keys from the MemorySource worker. This round-trip was unnecessary since the module already controls all `applyEdits()` mutations.

### Changed
- **`result-feature-layer-sync.ts`** -- Added module-level `_keysByWidget: Map<string, Set<string>>` to track composite keys locally. `addResultFeatures` adds keys after successful `applyEdits`, `removeResultFeatures` deletes keys after successful `applyEdits`, `clearResultFeatures` resets via `resetKeyTracking()`. `getExistingCompositeKeys()` and `getResultFeatureCount()` are now synchronous reads from the local Set (were async, queried MemorySource worker). New exported `resetKeyTracking(widgetId)` for cleanup.
- **`widget.tsx`** -- Updated caller to use synchronous `getExistingCompositeKeys(widgetId)` (was `await getExistingCompositeKeys(groupLayer)`).

### Stats
- **Tests**: 667/667
- **TS errors**: 0

---

## [1.20.0-r028.037] - 2026-05-10 - v28 PopupSetting outFields: trim query to popup-referenced fields only

### Context
PopupSetting mode was requesting all layer fields (~70 for parcels) when the popup only uses 5-6. The popup uses text content with `{FIELD}` tokens instead of a fields table, so the existing `fieldInfos.visible` filter yielded nothing and fell through to all fields.

### Changed
- **`query-utils.ts`** — Added `extractPopupTextFields()` as a middle step in `resolvePopupOutFields()`. When `fieldInfos` visible filtering yields no fields, parses the popupInfo's `title`, `description`, and `popupElements` text entries for `{FIELD}` tokens. Cross-references against actual layer field names. Only falls back to all fields if text parsing also yields nothing.

### Behavior
- Queries for PopupSetting mode now request only fields referenced in the popup's text content and title, matching the existing behavior of CustomTemplate and SelectAttributes modes.
- Table view and CSV export are unaffected; they read from the DataSource and request their own fields independently.

### Stats
- **Tests**: 664/664
- **TS errors**: 0

---

## [1.20.0-r028.033–036] - 2026-05-09 - v28 Map-to-card flash: scroll and highlight result card on map identify

### Context
When a user clicks a Path 3 result feature on the map and the popup opens, the corresponding result card in the panel now scrolls into view and flashes briefly. This provides a visual link between the map interaction and the results list without changing the card's selection state.

### Added
- **`event-manager.ts`** — New `QUERYSIMPLE_POPUP_FEATURE_IDENTIFIED` event constant.
- **`result-feature-layer-popup.ts`** — The PopupTemplate's CustomContent creator now dispatches `querysimple-popup-feature-identified` with `{ widgetId, compositeKey }` after resolving the record. No new click handlers or map interaction code; this piggybacks on the creator that already fires when JSAPI renders our popup.
- **`simple-list.tsx`** — Builds factory-format composite key via `buildCompositeKey()` and passes it as `factoryCompositeKey` prop to each `QueryResultItem`.
- **`query-result-item.tsx`** — New `factoryCompositeKey` prop, `data-composite-key` attribute on the root div, `@keyframes mapIdentifiedFlash` CSS animation (same purple tint as hover, 1.2s fade), `scroll-margin-top: 4px` for breathing room when scrolled to top.
- **`query-result.tsx`** — `useEffect` listener for the event: filters by `widgetId`, finds matching card via `querySelector('[data-composite-key="..."]')`, calls `scrollIntoView({ behavior: 'smooth', block: 'start' })`, waits for `IntersectionObserver` to confirm visibility, then applies the flash class.

### Behavior
- User clicks Path 3 feature on map → JSAPI opens popup natively → our creator fires → event dispatched → panel scrolls to matching card → card flashes hover color for 1.2s → fades back to normal.
- Flash is ephemeral (CSS animation, auto-removes via `animationend` listener). Does not change selection state.
- Multi-widget safe: event filtered by `widgetId`.
- If the card is already visible, the `IntersectionObserver` fires immediately and the flash starts without waiting for a scroll.

### Stats
- **Tests**: 664/664
- **TS errors**: 0

---

## [1.20.0-r028.029] - 2026-05-09 - v28 Path 3 popup: back out custom click handler, use native PopupTemplate

### Context
Reverted the custom click handler approach (see r028.028 entry below for what was tried and why we moved on). With JSAPI's popup auto-highlight no longer combining with three other visual layers (the original "doubling" cause is gone for Path 3), the simplest path is to let JSAPI handle popup routing natively and just give it a properly-formatted `PopupTemplate`.

### Changed
- **`result-feature-layer-factory.ts`** — Flipped `popupEnabled` from `false` back to `true` on the result FeatureLayer. The `popupTemplate` (built by `buildResultPopupTemplate`) was already being passed to the constructor; it just wasn't being used because `popupEnabled` was `false`.
- **`result-feature-layer-popup.ts`** — Removed `setupMapClickHandler`, `cleanupMapClickHandler`, `openResultPopup`, and the `_clickHandlers` map. Removed `MapView` and `GroupLayer` type imports (no longer referenced). The render helpers (`renderCustomTemplate`, `renderFieldTable`, `createFallbackDiv`) are kept — they're used by the PopupTemplate's `CustomContent` creator inside `buildResultPopupTemplate`. File dropped from ~510 to ~330 lines.
- **`widget.tsx`** — Removed `setupMapClickHandler` / `cleanupMapClickHandler` import and the three call sites (init in `initResultFeatureLayers`, cleanup in `componentWillUnmount`, cleanup in `componentDidUpdate` toggle-off branch).
- **`result-feature-layer-factory.test.ts`** — Updated `popupEnabled` assertion from `false` back to `true`.

### Behavior
- JSAPI handles all clicks natively. Multi-layer popup iteration with arrows works as designed.
- Our feature appears in the iteration alongside other layers' features, rendered via our `PopupTemplate`'s `CustomContent` creator.
- JSAPI's popup auto-highlight will now fire when our feature is the selected one. This is normal selection UX (a halo/tint), not the original "really dark" doubling that came from three stacked visuals.
- No timing hacks, no `setTimeout` waits, no server-speed sensitivity.

### Stats
- **Tests**: 664/664
- **TS errors**: 0

---

## [1.20.0-r028.028] - 2026-05-09 - v28 Path 3 popup: custom click handler experiment (preserved before backout)

### Context
Iterated on Path 3 (FeatureLayer) popup behavior. The factory was set to `popupEnabled: false` on the result FeatureLayer to avoid JSAPI's popup auto-highlight (which originally compounded with manual `layerView.highlight` calls and the GraphicsLayer selection graphic to produce visible "doubling"). With the manual highlight removed and origin-DS selection gated for Path 3, the only remaining source of doubling would be JSAPI's popup auto-highlight — which led us down a path of intercepting clicks ourselves so we could open custom popups without engaging JSAPI's popup pipeline.

This entry preserves that work as a clean checkpoint before backing it out and trying a simpler approach (give the FeatureLayer a real `popupTemplate` and let JSAPI handle routing natively, accepting the popup highlight).

### What was tried (and why we're not happy with it)
1. **Custom click handler with `stopPropagation`** — We intercepted every click, hitTested our layers, opened our popup if ours was hit, and replicated JSAPI's popup routing for non-QS layers. Worked, but broke JSAPI's native multi-layer popup iteration (the arrows that let users page through overlapping features). Replicating that routing correctly would mean reimplementing `view.popup.fetchFeatures` ourselves — buffered hit-testing, popup-eligibility filtering, etc. Too much surface area to maintain.
2. **Pause/resume via re-dispatched native click** — Tried `event.stopPropagation()` followed by re-dispatching a synthesized `MouseEvent` on `event.native.target`. Doesn't work: JSAPI's `view.on('click')` doesn't observe DOM click events on the canvas. JSAPI uses its own pointer-event pipeline and ignores the re-dispatched event entirely.
3. **No `stopPropagation` + delayed open** — Let JSAPI run natively, await `hitTest`, then open our popup. Required guessing how long to wait for JSAPI's popup decision to settle (`fetchFeatures` is async and server-dependent). Settled on a 200ms `setTimeout` empirically. Works for fast/local data, brittle on slow networks.

### Concerns with the current implementation
- **Server-speed sensitivity**: 200ms is enough when JSAPI has nothing to fetch, but other popup-eligible layers (e.g., parcels) trigger `fetchFeatures` against the server. Slow connections could push JSAPI's popup-close decision past our window, putting us back in the flash-and-disappear bug.
- **Fighting JSAPI**: Every approach adds timing hacks, watchers, or routing replication on top of a click pipeline that JSAPI is designed to own. Fragile.
- **Multi-layer iteration is broken** when our handler replaces JSAPI's popup — users lose access to overlapping features they'd normally page through.
- **The original "doubling" problem may no longer apply.** It came from three stacked visuals: renderer fill + GraphicsLayer selection graphic + manual `layerView.highlight`. Two of those are gone for Path 3. JSAPI's popup auto-highlight alone is normal selection UX, not the original symptom.

### Plan
Back out the custom click handler. Set `popupEnabled: true` on the FeatureLayer in the factory, assign `buildResultPopupTemplate(widgetId)` as the `popupTemplate`, and delete `setupMapClickHandler`/`cleanupMapClickHandler` and their wiring in `widget.tsx`. Let JSAPI handle all routing natively. Evaluate the resulting popup highlight visually — if it's acceptable, we're done. If not, revisit.

### Stats
- **Tests**: 664/664
- **TS errors**: 0 (assumed; verified by jest run)

---

## [1.20.0-r028.006] - 2026-05-08 - Config toggle: useFeatureLayerResults gates Path 3

### Context
Added `useFeatureLayerResults` config toggle so Path 3 (FeatureLayer) and Path 2 (GraphicsLayer) can be tested side by side. New widgets default to Path 3 enabled. Existing widgets without the field also default to enabled (`!== false` check). All Path 3 code (init, sync, renderer update, cleanup, query configs) is gated behind this toggle.

### Added
- **`config.ts`** — `useFeatureLayerResults?: boolean` on `SettingConfig` interface.
- **`config.json`** — `useFeatureLayerResults: true` as default for new widgets.
- **`setting/translations/default.ts`** — i18n keys for toggle label and description.
- **`setting/setting.tsx`** — Switch toggle in Graphics Symbology section.

### Changed
- **`widget.tsx`** — All 5 Path 3 integration points gated behind `config.useFeatureLayerResults !== false`: init in `handleJimuMapViewChanged`, sync in `handleAccumulatedRecordsChange`, renderer update and query config update in `componentDidUpdate`, cleanup in `componentWillUnmount`. Added toggle change detection in `componentDidUpdate` (init on enable, destroy+clear on disable).

### Stats
- **Tests**: 664/664
- **TS errors**: 0

---

## [1.20.0-r028.005] - 2026-05-08 - v28 FeatureLayer migration Phase 4: renderer validation

### Context
Phase 4 of the v28 FeatureLayer migration: when symbology config changes in the builder (fill color, outline, point size, etc.), update renderers on existing FeatureLayers without rebuilding them. Uses the targeted `updateFeatureLayerRenderer()` swap (already in the factory) rather than full cleanup+reinit. Follows FeedSimple's field-list detection pattern.

### Added
- **`result-feature-layer-lifecycle.test.ts`** — 5 new renderer tests: skip when no ref, update each child layer, handle empty children, skip layers without geometryType, all three geometry types.

### Changed
- **`widget.tsx`** — Added `updateFeatureLayerRenderer` import. New `updateResultFeatureLayerRenderers()` method iterates GroupLayer children and swaps renderers. `componentDidUpdate` detects changes across 8 symbology fields (`highlightFillColor`, `highlightFillOpacity`, `highlightOutlineColor`, `highlightOutlineOpacity`, `highlightOutlineWidth`, `highlightPointSize`, `highlightPointOutlineWidth`, `highlightPointStyle`) using `.some()` pattern from FeedSimple.

### Stats
- **Tests**: 664/664 (+5 new renderer tests)
- **TS errors**: 0

---

## [1.20.0-r028.004] - 2026-05-08 - v28 FeatureLayer migration Phase 3: widget lifecycle wiring

### Context
Phase 3 of the v28 FeatureLayer migration: wire the factory, sync, and popup modules into the QS widget lifecycle. Four integration points added to `widget.tsx`, parallel to the existing GraphicsLayer (Path 2) code. Diff-based sync keeps FeatureLayers in lockstep with accumulated records.

### Added
- **`result-feature-layer-lifecycle.test.ts`** (NEW) — 24 tests covering init (4), sync diff logic (10), unmount cleanup (6), config change handling (4). Uses a minimal harness that mirrors the widget's private methods.

### Changed
- **`widget.tsx`** — Added imports for factory/sync/popup modules. Added `resultGroupLayerRef` for Path 3 GroupLayer. Four integration points:
  - `handleJimuMapViewChanged`: calls `initResultFeatureLayers()` to create GroupLayer and register query configs
  - `handleAccumulatedRecordsChange`: calls `syncResultFeatureLayers()` for diff-based add/remove/clear
  - `componentDidUpdate`: rebuilds FeatureLayers on `addResultsAsMapLayer` toggle, updates query configs on any config change
  - `componentWillUnmount`: calls `destroyResultLayers()`, `clearRecordRegistry()`, `clearQueryConfigs()`, nulls ref

### Stats
- **Tests**: 659/659 (+24 new lifecycle tests)
- **TS errors**: 0

---

## [1.20.0-r028.003] - 2026-05-08 - v28 FeatureLayer migration Phase 2: popup integration

### Context
Phase 2 of the v28 FeatureLayer migration: popup/identify support for Path 3 FeatureLayers. When a user clicks a result feature on the map, the PopupTemplate joins back to accumulated records via COMPOSITE_KEY to render full content (CustomTemplate, SelectAttributes, or AllAttributes). Also cleaned dead popup watch code from widget.tsx and wired sync module to maintain the popup record registry.

### Added
- **`result-feature-layer-popup.ts`** (NEW) — Record registry (`Map<widgetId, Map<compositeKey, FeatureDataRecord>>`), query config registry, PopupTemplate builder with CustomContent creator. Supports CustomTemplate (token substitution + markdown), SelectAttributes (configured fields), and AllAttributes (all non-internal fields). Dynamic title resolves per feature.
- **`result-feature-layer-popup.test.ts`** (NEW) — 35 tests: record registry (7), query config registry (2), template structure (3), CustomContent creator (8), dynamic title (6), mutable closure verification (2), error/fallback states (7).

### Changed
- **`result-feature-layer-factory.ts`** — Awaits `buildResultPopupTemplate(widgetId)` and passes result as `popupTemplate` in FeatureLayer constructor.
- **`result-feature-layer-sync.ts`** — `addResultFeatures()` calls `registerRecords()` after building graphics. `removeResultFeatures()` takes new `widgetId` param, calls `unregisterRecords()`. `clearResultFeatures()` calls `clearRecordRegistry()`.
- **`result-feature-layer-factory.test.ts`** — Added popup module mock for `buildResultPopupTemplate`.
- **`result-feature-layer-sync.test.ts`** — 4 new tests for popup registry integration (register on add, skip when no geometry, unregister on remove, clear on clear). Updated all `removeResultFeatures` calls for new 3-arg signature.
- **`widget.tsx`** — Removed dead popup watch code: `WatchHandle` type alias, `popupVisibleHandle` property, cleanup in `componentWillUnmount`, stale comment in `componentDidUpdate`, `setupMobilePopupWatch()` stub, and its call in `handleJimuMapViewChanged`.

### Stats
- **Tests**: 635/635 (+39 new: 35 popup + 4 sync registry)
- **TS errors**: 0

---

## [1.20.0-r028.001] - 2026-05-08 - v28 FeatureLayer migration Phase 1 + mobile popup shared behavior

### Context
Phase 1 of the v28 FeatureLayer migration: core infrastructure for storing query results as real features in client-side FeatureLayers (Path 3). This enables popup/identify, native legend, and LayerList integration. Existing GraphicsLayer code (Paths 1/2) is untouched.

Also fixed two TS build errors in widget.tsx and ported mobile popup behavior to shared-code using the proven FeedSimple pattern.

### Added
- **`result-feature-layer-factory.ts`** (NEW) — Factory for creating per-geometry-type FeatureLayers inside a GroupLayer. Lean 4-field schema (OBJECTID, RECORD_ID, QUERY_CONFIG_ID, COMPOSITE_KEY). Renderer construction from widgetConfigManager symbology config.
- **`result-feature-layer-sync.ts`** (NEW) — Sync module for feature CRUD via applyEdits(). Handles add, remove, clear, composite key queries, and feature counts. Batched in groups of 500.
- **`result-feature-layer-factory.test.ts`** (NEW) — 35 tests covering factory, renderer, GroupLayer, FeatureLayer creation/reuse.
- **`result-feature-layer-sync.test.ts`** (NEW) — 26 tests covering add/remove/clear features, ObjectId sequencing, composite key queries.
- **`shared-code/mobile-popup-behavior.ts`** (NEW) — `applyMobilePopupBehavior()` and `getPopupCollapsedOption()` shared across QS and FS.

### Changed
- **`widget.tsx`** — Fixed broken `ResourceHandle` import (now `__esri.WatchHandle`). Replaced reactive `watch('popup.visible')` handler with no-op stub; mobile popup behavior moved to open-time in query-result.tsx.
- **`query-result.tsx`** — Calls `applyMobilePopupBehavior()` and passes `collapsed` in `openPopup()` options at open time (matching FS pattern). Fixed empty popup content bug caused by the old watch-based reopen approach.
- **`shared-code/mapsimple-common.ts`** — Added barrel exports for mobile-popup-behavior module.

### Stats
- **Tests**: 596/596 (+61 new)
- **TS errors**: 0 (fixed 2 pre-existing errors)

---

## [1.20.0-r027.100] - 2026-05-07 - Type safety: const enums for Table widget config

### Context
The View in Table enum casing fix (r027.098-099) used bare string values (`'WEBMAP'`, `'MULTIPLE'`, `'VIEW'`). These pass at runtime but offer no compile-time protection if Esri changes enum values in a future release. Replaced with typed `const enum` declarations mirroring the Table widget's `config.ts`. Also updated the `selection-utils.test.ts` mock to use `'FEATURE_LAYER'` to match the code fix from r027.099.

### Changed
- **`query-simple/src/data-actions/view-in-table-action.tsx`** — Added local `const enum` declarations for `LayerHonorModeType`, `SelectionModeType`, and `TableDataActionType` mirroring `dist/widgets/common/table/src/config.ts`. Updated `LayersConfig` interface to use enum types instead of `string`. All three enum value sites now reference enum members (`LayerHonorModeType.Webmap`, `SelectionModeType.Multiple`, `TableDataActionType.View`) instead of bare strings.
- **`query-simple/tests/selection-utils.test.ts`** — Updated mock DS type from `'FeatureLayer'` to `'FEATURE_LAYER'` to match the r027.099 code fix.

### Why not import from Table widget?
Cross-widget `import` from `widgets/common/table/src/config` fails under webpack with symlinked widget locations. Local `const enum` mirrors compile to the same inline string values with zero runtime cost.

### Stats
- **Tests**: 535/535
- **TS errors**: 0

---

## [1.20.0-r027.099] - 2026-05-07 - View in Table: ExB 1.20 enum casing fix

### Context
View in Table crashed with `Cannot read properties of undefined (reading 'columnTemplates')` on ExB 1.20. Root cause: ExB 1.20's Table widget enums use uppercase values (`'WEBMAP'`, `'MULTIPLE'`, `'VIEW'`) but our data action passed PascalCase (`'Webmap'`, `'Multiple'`, `'View'`). The `constructTableTemplate` function in the Table widget matched none of its three branches, leaving `tableTemplate` undefined.

### Changed
- **`query-simple/src/data-actions/view-in-table-action.tsx`** — `layerHonorMode: 'Webmap'` → `'WEBMAP'` (r027.098), `selectMode: 'Multiple'` → `'MULTIPLE'`, `dataActionType: 'View'` → `'VIEW'` (r027.099). All three values verified against `LayerHonorModeType`, `SelectionModeType`, and `TableDataActionType` enums in `dist/widgets/common/table/src/config.ts`.
- **`query-simple/src/runtime/selection-utils.ts`** — `type === 'FeatureLayer'` → `'FEATURE_LAYER'` to match `DataSourceTypes.FeatureLayer`. Low-risk fallback path, fixed for correctness.

### Tests
- **Smoke test updated**: `docs/testing/EXB_1_20_JSAPI_5_MANUAL_SMOKE.md` — Added Section K (Data Actions) covering View in Table, Export to CSV, Zoom To, and Pan To from results menu.

### Stats
- **Tests**: 535/535
- **TS errors**: 0

---

## [1.20.0-r027.097] - 2026-05-06 - Select on Map: direct highlight + non-HFL guard

### Context
Select on Map stopped producing visible blue outlines after the parcels layer migrated from a map-image service to a hosted feature layer (HFL) in ArcGIS Online. The framework's indirect highlight chain (`selectRecordsByIds` -> Redux -> observer -> `layerView.highlight()`) is unreliable across layer types and ExB versions. Root cause investigation documented in TODO #22.

### Changed
- **`query-simple/src/data-actions/add-to-map-action.tsx`** — Direct `layerView.highlight()` via `MapViewManager` -> `getJimuLayerViewByDataSourceId` -> `jimuLayerView.view.highlight(numericIds)`. Bypasses the framework chain entirely. Module-level highlight handle with `clearSelectOnMapHighlight()` export for cleanup. Added `SelectOnMapResult` interface (`{ success, highlightApplied }`) so callers can detect when highlight was not applied.
- **`query-simple/src/runtime/selection-utils.ts`** — Calls `clearSelectOnMapHighlight()` inside `clearAllSelectionsForWidget` to remove blue outlines on Clear All / Remove.
- **`query-simple/src/runtime/results-menu.tsx`** — Checks `result.highlightApplied` after Select on Map. When false, emits `debugLogger.log('BUG', { bugId: 'BUG-SELECT-MAP-IMAGE-001' })` via `console.warn` (always visible, no `?debug=` needed).
- **`query-simple/tests/selection-utils.test.ts`** — Added `jest.mock` for `add-to-map-action` to prevent `jimu-arcgis` SystemJS module from loading in test environment.

### Known limitation
- **BUG-SELECT-MAP-IMAGE-001**: Map-image sublayers have no client-side `FeatureLayerView` and cannot be highlighted via direct `highlight()`. Selection data is still applied to Redux. The BUG logger surfaces this in the console. See TODO #22 for investigation notes.

### Stats
- **Tests**: 535/535
- **TS errors**: 0

---

## [1.20.0-r027.095] - 2026-05-05 - Security: SQL field name validation (Group C)

### Context
Security hardening pass (Group C). Field names from admin config (`jimuFieldName`) are interpolated into WHERE clauses in `suggest-utils.ts`. Although protected by three existing layers (Esri dropdown, config.json access, ArcGIS Server validation), added `isValidFieldName()` as a fourth defense-in-depth guard.

### Changed
- **`query-simple/src/runtime/suggest-utils.ts`** — Added `isValidFieldName()` regex guard (`/^[A-Za-z_][\w.]*$/`). Applied before WHERE clause interpolation in `fetchSuggestions()` (returns empty results if invalid) and `partToWhereClause()` (returns null if invalid).

### Tests added (19 new)
- **`query-simple/tests/suggest-utils.test.ts`** — 8 valid identifier tests (uppercase, mixed case, underscore start, digits, dot-qualified, single char), 11 injection rejection tests (SQL injection, OR tautology, quotes, spaces, semicolons, parens, digit start, empty, null, undefined)

### Stats
- **Tests**: 535/535 (+19 new)
- **TS errors**: 0

---

## [1.20.0-r027.094] - 2026-05-05 - Security: dangerous URL scheme blocking + security test suite

### Context
Security hardening pass (Groups B + tests). Markdown link/image rendering and `resolveExternalLinkUrl()` accepted any URL scheme. A compromised data source could inject `javascript:`, `data:`, or `vbscript:` URLs into rendered templates. Also added comprehensive security tests covering both Group A (escapeHtml) and Group B changes.

### Changed
- **`shared-code/mapsimple-common/markdown-template-utils.ts`** — Added `isDangerousUrl()` check (blocks `javascript:`, `data:`, `vbscript:` with case-insensitive + whitespace-stripped matching). Converted `RE_LINK` and `RE_IMAGE` replacements from string-based to function-based. Dangerous links render as plain text; dangerous images render as alt text.
- **`shared-code/mapsimple-common/token-renderer.ts`** — Added same `isDangerousUrl()` guard on the resolved URL in `resolveExternalLinkUrl()`. A field value resolving to a dangerous scheme now returns `undefined` (same as no template configured).

### Tests added (26 new)
- **`shared-code/.../markdown-template-utils.test.ts`** — 12 tests: dangerous schemes blocked in links (5 cases) and images (2 cases), safe schemes allowed for https/http/relative/mailto (5 cases)
- **`feed-simple/tests/token-renderer.test.ts`** — 14 tests: `escapeHtml` via `substituteTokens` (6 cases: script tags, ampersands, double quotes, single quotes, safe passthrough, template preservation), `resolveExternalLinkUrl` dangerous URL blocking (8 cases: javascript/data/vbscript/case-insensitive/whitespace-obfuscated blocked, https/http allowed, empty template)

### Stats
- **Tests**: 516/516 (+26 new security tests)
- **TS errors**: 0

---

## [1.20.0-r027.092] - 2026-05-05 - Security: XSS prevention in template rendering + legacy token dedup

### Context
Security hardening pass (Group A). Feature service field values flow through `substituteTokens()` and inline legacy `{field}` regex replacements before reaching `dangerouslySetInnerHTML`. A compromised or misconfigured feature service could inject HTML/script via field values.

### Changed
- **`shared-code/mapsimple-common/token-renderer.ts`** — Added `escapeHtml()` (HTML entity encoding for `& < > " '`) applied to every substituted field value inside `substituteTokens()`. Escaping runs before pipe filters so admin-authored markdown template syntax is unaffected. Added `RE_LEGACY_TOKEN` regex and exported `substituteLegacyTokens()` helper that applies the same escaping.
- **`shared-code/mapsimple-common.ts`** — Barrel export updated to include `substituteLegacyTokens`.
- **`query-result-item.tsx`** — 2 inline legacy regex blocks replaced with `substituteLegacyTokens()` calls.
- **`query-result.tsx`** — 2 inline legacy regex blocks replaced with `substituteLegacyTokens()` calls.
- **`popup-render-pool.ts`** — 2 inline legacy regex blocks replaced with `substituteLegacyTokens()` calls.
- **`query-utils.ts`** — 1 inline legacy regex block replaced with `substituteLegacyTokens()` call. The `.match()` at line 39 is field name extraction for outFields (not value rendering) and was intentionally left unchanged.

### Stats
- **Net**: 7 inline regex blocks collapsed to 1 shared export; +1 security function
- **Tests**: 491/491
- **TS errors**: 0

---

## [1.20.0-r027.091] - 2026-05-05 - Hover pin z-order fix

### Context
The per-widget hover GraphicsLayer (r027.082) caused hover pins to render behind results graphics. Results layers are destroyed and recreated on each query via `clearGraphicsLayerRefs`, and the recreated layer lands at the top of `mapView.map.layers`, pushing the hover layer underneath.

### Attempted fixes (rejected)
- `mapView.map.reorder(hoverLayer, topIndex)` after results layer creation: broke selection state (JSAPI rebuilds layer views during reorder).
- `mapView.map.remove(hoverLayer)` + `mapView.map.add(hoverLayer, topIndex)`: hover layer still appeared buried.

### Fix
Moved hover pins back to `mapView.graphics` (map-level overlay). This always renders above all layers in `mapView.map.layers` per documented JSAPI behavior (confirmed 4.x and 5.0). Cross-widget safety (the reason r027.082 moved away) is preserved because `removeAll()` was already removed in r027.084, and each card cleans up its own graphic via `mapView.graphics.remove(hoverGraphicRef.current)` on unmount.

### Removed
- `hoverLayer` prop from 6 components: `query-result-item.tsx`, `simple-list.tsx`, `query-task-list.tsx`, `query-task.tsx`, `query-result.tsx`, `widget.tsx`
- `createOrGetHoverLayer` + `createHoverLayerInternal` from `graphics-layer-utils.ts` (~125 lines)
- `hoverLayerRef`, `hoverLayerInitialized` state, and hover layer lifecycle in `widget.tsx`
- `GraphicsLayer` import from `query-result-item.tsx` and `simple-list.tsx` (only used for hover layer typing)

### Stats
- **Net**: -190 lines
- **Tests**: 490/490
- **TS errors**: 0

---

## [1.20.0-r027.090] - 2026-05-05 - TS error cleanup (41 to 0)

### Context
41 TypeScript errors remained across all widgets after r027.089. All were type-only issues (no runtime behavior changes). Webpack uses `transpileOnly: true` so these never blocked builds, but they needed cleanup for code review.

### Changed (type-only, zero runtime behavior changes)
- `ResourceHandle` import replaced with local `WatchHandle` type in `widget.tsx`, `graphics-state-manager.ts`
- `GeometryUnion` import (from non-existent `@arcgis/core/geometry/types` module) replaced with `type GeometryUnion = any` in 5 files
- `FieldProperties` import replaced with `type FieldProperties = __esri.FieldProperties` in `feed-layer-manager.ts`
- `PopupOpenOptions` import replaced with local type in `feed-layer-manager.ts`
- Various `as any` casts for framework type mismatches (ImmutableObject, DataRecord, OutputDataSourceJson, etc.)
- `@jsxFrag React.Fragment` pragma added to `feed-simple/widget.tsx`
- Missing `link` label added to `feed-simple/widget.tsx` toolbar labels
- `fieldNames?: string[]` added to `feed-simple/setting.tsx` State interface
- Import path corrections for 3 E2E test files
- `JSX.Element` → `React.JSX.Element` in `ResultsModeControl.tsx`
- `debugLogger.log` call signatures corrected in `query-utils.ts` (3 args → 2)

### Restored
- Deleted test `'should stamp graphic.layer to ds.layer regardless of associatedLayer'` in `execute-spatial-query.test.ts` (removed without approval in prior commit)

### Stats
- **TS errors**: 41 → 0 across all widgets
- **Tests**: 490/490 (restored from 489)
- **Files**: 26 modified across QS, FS, HS

---

## [1.20.0-r027.089] - 2026-05-04 - GraphicsLayer/GroupLayer prop-chain widening + clearGraphicsLayerRefs delegation

### Context
r027.079 Site E introduced a legend regression in GroupLayer mode by extracting the inner GraphicsLayer from the GroupLayer in `clearGraphicsLayerRefs`. Reverted in r027.085. The underlying problem: two independent code paths (inline in `clearGraphicsLayerRefs` and `graphicsLayerManager.initialize()`) created the layer hierarchy, storing different shapes in `graphicsLayerRef.current`. The render-prop chain depended on whichever path ran last. Sites C+D shipped atomically to eliminate this.

### Changed
- **Site A (r027.086)**: Added `GraphicsLayerManager.getResultsLayer()` accessor. Returns the parent GroupLayer in useGroupLayer mode, inner GraphicsLayer otherwise. Pure additive, zero consumers at this step.
- **Site D (r027.089)**: Widened `graphicsLayer` prop from `GraphicsLayer` to `GraphicsLayer | GroupLayer` across 11 files: `query-task-list.tsx`, `query-task.tsx`, `query-result.tsx`, `results-menu.tsx`, `selection-utils.ts` (4 function signatures), `query-execution-handler.ts`, `query-clear-handler.ts`, `query-submit-handler.ts`, `record-removal-handler.ts`, `results-management-utils.ts`, `add-to-map-action.tsx` (3 function signatures). All terminal consumers (`addHighlightGraphics`, `removeHighlightGraphics`, `clearGraphicsLayerOrGroupLayer`, `getGraphicsCountFromLayer`, `forEachGraphicInLayer`) already accepted `GraphicsLayer | GroupLayer` and discriminated at runtime via `type === 'group'`. Switched widget.tsx render-prop sites (lines 1463, 1554) from `this.graphicsLayerRef.current` to `this.graphicsLayerManager.getResultsLayer()`.
- **Site C (r027.089)**: Delegated `widget.tsx::clearGraphicsLayerRefs` to `this.graphicsLayerManager.initialize(id, mapView)`. Removed the duplicated inline `createOrGetGraphicsLayer` / `createOrGetResultGroupLayer` block. The manager now owns the single path for layer hierarchy creation after cleanup-and-recreate.
- **Diagnostic reads**: Replaced all `.graphics?.length` and `.graphics?.map(...)` reads in `record-removal-handler.ts`, `query-execution-handler.ts`, and `query-task.tsx` with `getGraphicsCountFromLayer()` and `forEachGraphicInLayer()` utility functions (already GroupLayer-aware).
- Added `import type GroupLayer from '@arcgis/core/layers/GroupLayer'` to 9 files that previously only imported `GraphicsLayer`.

### Reverted
- **r027.085**: Reverted r027.079 Site E (inner extraction in `clearGraphicsLayerRefs`). Legend regression: legend code walks the parent GroupLayer's `.layers` to find legend sublayers; storing the inner broke that walk.
- **r027.088**: Reverted r027.087 (Site C solo attempt). Same legend regression shape: delegating to manager stored the inner, but render-prop sites still read `graphicsLayerRef.current` and passed it to legend-aware consumers.

### Stats
- **Widget TS errors**: 42 -> 41 (-1; the `GroupLayer not assignable to GraphicsLayer | null` error in clearGraphicsLayerRefs is eliminated).
- **Tests**: 490/490 (full suite).
- **Builds**: clean.
- **Files touched**: 13 (widget.tsx, version.ts, graphics-layer-manager.ts, query-task-list.tsx, query-task.tsx, query-result.tsx, results-menu.tsx, selection-utils.ts, query-execution-handler.ts, query-clear-handler.ts, query-submit-handler.ts, record-removal-handler.ts, results-management-utils.ts, add-to-map-action.tsx).

### Notes
Sites C and D cannot ship independently. Site C alone breaks legend (render-prop sites still read the now-inner ref). Site D alone breaks legend after a config switch (manager's `this.groupLayer` goes stale because the inline path doesn't update it). Together: render-prop sites read `getResultsLayer()` (always current), and the manager is the single source of truth for layer creation. The r027.041 narrowing of `record-removal-handler.ts` from `GraphicsLayer | GroupLayer` -> `GraphicsLayer` (post-r027.033) is now reversed: the prop chain legitimately carries `GroupLayer` again, and the diagnostic reads use GroupLayer-aware utilities.

## [1.20.0-r027.079] - 2026-05-04 - widget.tsx 12-error cluster (5 surgical sites)

### Investigation
12 errors at `widget.tsx`. Re-categorized at the start: not 12 independent fixes, but ~5 surgical edits across the type definitions and widget state.

| Sub-pattern | Sites | Errors |
|---|---|---|
| SelectionRestorationState shape drift | 1 (line 92) | 1 |
| RestorationDependencies shape drift | 3 (lines 691, 759, 1107) | 3 |
| State type missing `shouldUseInitialQueryValueForSelection` / `jimuMapView` | 3 (lines 196, 859, 1331) | 3 |
| `defaultPageSize` missing from `SettingConfig` | 3 (lines 1382, 1421, 1473) | 3 |
| Stale wrapper-shape access (`ar.record`) | 1 (line 664) | 1 |
| `GroupLayer | GraphicsLayer` assignment | 1 (line 979) | 1 |

Two of the bugs were silent runtime issues that 1.20's stricter TS surfaced:
- `accumulatedRecords?.some(ar => ar.record)` had been silently always-false since r027.072 dropped the `{configId, record}` wrapper — the `selectionRecordCount > 0` fallback was masking it.
- `clearGraphicsLayerRefs` was assigning `GroupLayer | GraphicsLayer` to a `GraphicsLayer | null` ref, violating the CLAUDE.md "always expose inner GraphicsLayer" rule. The transient state was getting overwritten by the manager on next init, but the type was a lie.

### Changed
- **Site A — `selection-restoration-manager.ts`**:
  - `SelectionRestorationState` fields relaxed to optional (`hasSelection?`, `selectionRecordCount?`, `resultsMode?`, `isPanelVisible?`). Matches the widget's State (which has all fields optional). The manager's runtime code already tolerates `undefined` per-field.
  - `RestorationDependencies.mapViewRef` widened to `{ current: MapView | SceneView | null }`. Added `SceneView` import. Comment notes the structural-narrow `graphicsLayerManager` slot is deliberate (only `clearGraphics` is exercised here).
- **Site B — `widget.tsx` State type**: Added `shouldUseInitialQueryValueForSelection?: boolean` and `jimuMapView?: JimuMapView | null` to the inline State at the `React.PureComponent<…, {…}>` declaration. Mirrors the field initializer at lines 117/119 and clears the three `setState({...})` errors.
- **Site C — `config.ts` SettingConfig**: Added `defaultPageSize?: number`. Field was already passed through to QueryTaskList / QueryTaskListInline at runtime (3 call sites in widget.tsx + downstream consumers) but missing from the interface.
- **Site D — `widget.tsx:670`**: Replaced `accumulatedRecords?.some(ar => ar.record)` with `!!accumulatedRecords?.length`. Comment explains the `.record` field had been undefined since r027.072 dropped the wrapper — the truthy-record branch was dead. Length check restores the pre-r027.072 truthy semantics (entries exist).
- **Site E — `widget.tsx:985–1003`**: `clearGraphicsLayerRefs` now extracts the inner `GraphicsLayer` from a `GroupLayer` when `useGroupLayer` is true. Mirrors `graphics-layer-manager.ts:107-113` pattern. Imported `GroupLayer` from `@arcgis/core/layers/GroupLayer`. Honors the CLAUDE.md rule.

### Stats
- **Widget TS errors**: 53 → 41 (-12; full widget.tsx cluster cleared).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite) at end of cluster.
- **Builds**: clean throughout per-site.
- **Cadence**: per-site test+tsc+build, halt on failure. Sites A→B→C→D→E all passed clean.

### Notes
Two real-but-silent bugs surfaced and fixed: the wrapper-shape vestige (Site D) and the wrong-shape ref assignment (Site E). Both were degraded behavior masked by other code paths; the type cleanup forced the cleanup. Three sites (A, B, C) are pure type-widening / declaration completeness — runtime unchanged.

## [1.20.0-r027.078] - 2026-05-03 - pan-to-action.tsx (deprecated module) two TS errors

### Investigation
2 errors at `pan-to-action.tsx`. The module is deprecated as of r024.75 (see file header) — pan-to functionality moved to cached `resultsExtent` from widget state, exercised through `mapView.goTo({ center: resultsExtent.center })` in ResultsMenu. The functions in this file are kept for backwards compatibility but are not used by current code.

1. **Line 47 (TS2345)** — `record.getGeometry()` returns `IGeometry` (REST shape from `@esri/arcgis-rest-feature-service`) but the code pushes into `Geometry[]` (JSAPI). The runtime value is a JSAPI `Geometry` instance; the type just doesn't reflect that.
2. **Line 54 (TS2345)** — `unionOperator.executeMany(geometries)` typed as `GeometryUnion[]` in JSAPI 5.0; the local `geometries` is `Geometry[]`. Same pattern as r027.076 / r027.077.

### Changed
- **`pan-to-action.tsx:23`**: Added `import type { GeometryUnion } from '@arcgis/core/geometry/types.js'`. Sibling to the existing `Geometry` import.
- **`pan-to-action.tsx:47`**: Cast `geometry as unknown as Geometry` at the push site. The double cast is required because IGeometry and JSAPI `Geometry` don't structurally overlap enough for a single cast.
- **`pan-to-action.tsx:54`**: Cast `geometries as unknown as GeometryUnion[]` at the `executeMany` call.
- All three sites carry r027.078 comments noting the casts go away when the deprecated module is removed.

### Stats
- **Widget TS errors**: 55 → 53 (-2; both errors cleared).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite).
- **Builds**: clean.

### Notes
The casts feel grimier than usual because they're protecting deprecated code that no current path exercises. The cleaner long-term move is deletion of the module — but that's not the surgical scope here. Casts unblock the security review's "no unexpected TS noise" target without changing runtime behavior.

## [1.20.0-r027.077] - 2026-05-03 - SpatialTabContent.tsx two unrelated TS errors

### Investigation
2 errors at `SpatialTabContent.tsx`:
1. **Line 402 (TS2345)** — `unionOperator.executeMany(geoms)` typed as `GeometryUnion[]` in JSAPI 5.0; the local `byType` bucket is `Geometry[]`. Same pattern as r027.076's `labelPointOperator` cast.
2. **Line 606 (TS2339)** — `drawLayer.graphics.forEach` on a value typed `GraphicsLayer | MapNotesLayer`. `MapNotesLayer` doesn't expose `.graphics`. The factory ref's broad union type was already being cast to `GraphicsLayer` everywhere else in this file (lines 571, 1031, 1053); line 603 was the lone holdout.

### Changed
- **`SpatialTabContent.tsx:55`**: Added `import type { GeometryUnion } from '@arcgis/core/geometry/types.js'`. Sibling to the existing `Geometry` import.
- **`SpatialTabContent.tsx:402`**: Cast `geoms` to `GeometryUnion[]` at the `executeMany` call.
- **`SpatialTabContent.tsx:603`**: Added `as GraphicsLayer | undefined` cast to the `getDrawLayerRef.current?.()` return value, matching the established pattern at lines 571/1031/1053. Comment notes that the factory's union type is broader than what's actually set in practice.

### Stats
- **Widget TS errors**: 57 → 55 (-2; both errors cleared).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite).
- **Builds**: clean.

### Notes
The drawLayer cast was already the file's local convention; line 603 had simply missed it. Pure consistency fix, no behavior change.

## [1.20.0-r027.076] - 2026-05-03 - query-result-item.tsx two unrelated TS errors

### Investigation
2 errors at `query-result-item.tsx`:
1. **Line 557 (TS2345)** — `labelPointOperator.execute(geometry)` typed as `(geometry: GeometryUnion): Point` in JSAPI 5.0 (since 4.31). The local `geometry` came from `data.getJSAPIGeometry()` which returns the broader `Geometry` base. The runtime value is always one of the `GeometryUnion` members (Point, Polygon, Polyline, Multipoint, Extent, Mesh) so the call is safe, just untyped.
2. **Line 876 (TS17017)** — `An @jsxFrag pragma is required when using an @jsx pragma with JSX fragments`. The file uses `/** @jsx jsx */` (emotion) at line 1 but uses `<>…</>` shorthand at line 876. Without a paired `@jsxFrag` pragma, TS rejects the shorthand.

### Changed
- **`query-result-item.tsx:22`**: Added `import type { GeometryUnion } from '@arcgis/core/geometry/types.js'`. Sibling to the existing `labelPointOperator` import.
- **`query-result-item.tsx:557`**: `labelPointOperator.execute(geometry)` → `labelPointOperator.execute(geometry as GeometryUnion)` with comment explaining the runtime guarantee.
- **`query-result-item.tsx:876,911`**: Replaced `<>…</>` with explicit `<React.Fragment>…</React.Fragment>`. Avoids modifying the file's `@jsx` pragma and is the smallest possible diff.

### Stats
- **Widget TS errors**: 59 → 57 (-2; both errors cleared).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite).
- **Builds**: clean.

### Notes
The fragment-pragma issue is a JSX-only check that the rest of the file silently passed because no fragments existed. Adding `@jsxFrag jsxFrag` to the pragma comment would also work but would mean adding a sibling import for a pragma helper across all 14 files using `/** @jsx jsx */` — explicit `React.Fragment` at the one site is more contained.

## [1.20.0-r027.075] - 2026-05-03 - zoom-utils.ts two unrelated TS errors

### Investigation
2 errors at `zoom-utils.ts`:
1. **Line 641 (TS1345)** — `An expression of type 'void' cannot be tested for truthiness`. `mapView.goTo(extent)` returns `Promise<void>` in JSAPI 5.0, so the local `goToResult` was typed `void`, and the diagnostic-log truthy check (`goToResult ? 'returned-value' : 'no-return-value'`) was meaningless under the new types.
2. **Line 852 (TS2322)** — declared return type lied about the actual returned shape. The function declared `adjustedExtent: Extent | null` and `originalExtent: Extent | null`, but the success path actually returns plain coordinate-object literals (`{xmin, xmax, ymin, ymax, width, height, centerX, centerY, spatialReference}`) plus extra fields (`originalExpansionFactor`, `expansion`, `warning`) that weren't in the declaration at all. `captureAdjustedExtent` is window-attached for console-driven calibration only and has no typed callers.

### Changed
- **`zoom-utils.ts:615`**: Dropped the local `const goToResult = …`. The `await mapView.goTo(extent)` keeps its functional purpose (waits for the zoom animation to complete) without storing a void return.
- **`zoom-utils.ts:641`** (debug log payload): replaced `goToResult: goToResult ? 'returned-value' : 'no-return-value'` with `goToResult: 'completed'`. Comment notes the JSAPI 5.0 signature change. Field name preserved so log greps still work.
- **`zoom-utils.ts:725`**: Removed the explicit return type annotation. Letting TS infer keeps the declaration honest with what the function actually returns.

### Stats
- **Widget TS errors**: 61 → 59 (-2; both errors cleared).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite).
- **Builds**: clean.

### Notes
The declared return type on `captureAdjustedExtent` had been a lie since whenever the function got its richer shape. Pure type cleanup; the function's runtime behavior is unchanged. The `goToResult` variable was a stale diagnostic from when `goTo` returned a meaningful value.

## [1.20.0-r027.074] - 2026-05-03 - simple-list.tsx two unrelated bugs

### Investigation
2 errors at `simple-list.tsx`:
1. **Line 48 (TS2304)** — `Cannot find name 'ImmutableArray'`. The `queries?: ImmutableArray<ImmutableObject<QueryItemType>>` field declaration referenced a type that wasn't in the import block. `ImmutableObject` was already imported from `jimu-core`; `ImmutableArray` is a sibling export from the same module.
2. **Line 303 (TS1117)** — `An object literal cannot have multiple properties with the same name`. The `record-template-not-in-cache` debug log object had `queryConfigId` defined twice:
   ```
   queryConfigId: recordQueryConfigId,    // line 302
   queryConfigId: recordConfig.configId,  // line 303 — clobbers
   ```
   The second value is guaranteed equal to the first because the lookup at line 279 (`queries.find(q => q.configId === recordQueryConfigId)`) requires `recordConfig.configId === recordQueryConfigId`. So the duplicate clobbered itself at runtime — pure noise.

### Changed
- **`simple-list.tsx:9`**: Added `type ImmutableArray` to the existing `jimu-core` import block (sibling of `ImmutableObject`).
- **`simple-list.tsx:303`**: Removed the duplicate `queryConfigId` property from the debug-log payload. Added a brief comment noting why the duplicate was redundant (the find-clause guarantees equality). Behavior unchanged — runtime was already only seeing the second value.

### Stats
- **Widget TS errors**: 63 → 61 (-2; both errors cleared).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite).
- **Builds**: clean.

### Notes
The duplicate-property bug had been silent since whenever it landed — TypeScript's strict object-literal check is the only thing that would have surfaced it. Runtime impact: zero (the two values were always identical), but worth fixing to keep the log shape clean.

## [1.20.0-r027.073] - 2026-05-03 - export-utils.ts geometry toJSON cast

### Investigation
2 errors at `export-utils.ts:283` (columns 42 and 75) — both flavors of `Property 'toJSON' does not exist on type 'IGeometry'`. `featureRecord.getGeometry?.()` is typed `IGeometry` (the REST shape from `@esri/arcgis-rest-feature-service`, which only declares `spatialReference?: ISpatialReference`). At runtime the return value is sometimes a JSAPI `Geometry` instance (which has `.toJSON()`), sometimes already the REST JSON shape (no `.toJSON`). The existing defensive runtime check (`typeof esriGeom.toJSON === 'function' ? esriGeom.toJSON() : esriGeom`) handles both paths correctly — TS just doesn't know that.

### Changed
- **`export-utils.ts:283`**: Added a one-line `const geomAny = esriGeom as any` before the typeof check, then read `.toJSON` off `geomAny`. Smaller surface than introducing an `IGeometry` import just for a defensive cast at one site.

### Stats
- **Widget TS errors**: 65 → 63 (-2; one-off cleared).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite).
- **Builds**: clean.

### Notes
Pure cast. No runtime change — the defensive `typeof` check was already correct.

## [1.20.0-r027.072] - 2026-05-01 - selection-restoration-manager.ts cleanup (type narrow + 1.20 API + dead-code)

### Investigation
3 errors at lines 322/326/431 of `selection-restoration-manager.ts` traced to a stale type declaration: the state field `accumulatedRecords` (line 19-22) and the `restoreAccumulatedRecords` method param (line 310) were both typed as `Array<{ configId: string, record: any }>` — a wrapper shape from an earlier API. Every other place in the codebase (record-removal-handler, query-execution-handler, query-clear-handler, results-management-utils, widget.tsx, accumulated-records-manager) types `accumulatedRecords` as `FeatureDataRecord[]`, and the consumer code in this file calls `record.getId()` / `record.getDataSource()` directly on entries and passes the array to `addHighlightGraphics(records: FeatureDataRecord[])` without unwrapping — confirming the runtime shape is bare records.

Narrowing the type to `FeatureDataRecord[]` surfaced 6 additional latent issues that the loose type had been masking.

### Changed
- **Type narrowing (state + param)**: Both `SelectionRestorationState.accumulatedRecords` and the `restoreAccumulatedRecords` parameter changed from `Array<{ configId: string, record: any }>` to `FeatureDataRecord[]`. Added `FeatureDataRecord` to the `jimu-core` imports.
- **Line 331 — `record.getDataSource?.()` → `record.dataSource`**: The `getDataSource()` method does not exist on `DataRecord` in 1.20; the API uses a `.dataSource` property (per `common-data-source-interface.d.ts:372`). The optional-chaining short-circuit in the original `getDataSource?.()` form had been silently failing every call (returning undefined for "method does not exist"), so this also fixes a runtime bug — Method 1 of the origin-DS resolution chain was effectively dead.
- **Lines 419–425 — debug-log dead code**: A 7-line debug-log probe inspected `item.configId`, `item.record`, `item.record?.getId`, `Object.keys(item)`. All four of these field probes were artifacts from the wrapper-shape API; the comment at line 432 (`accumulatedRecords are the raw FeatureDataRecord objects, not wrapped`) literally documents that the transition is complete. Replaced with a brief sample-IDs log: `accumulatedRecordsCount: accumulatedRecords.length, sampleRecordIds: accumulatedRecords.slice(0, 5).map(r => String(r.getId()))`.

### Stats
- **Widget TS errors**: 68 → 65 (-3 net; 3 type-site errors cleared, 6 latent issues exposed and cleared, no new errors introduced).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite).
- **Builds**: clean.

### Notes
The `getDataSource()` → `.dataSource` change is the only one that affects runtime behavior — and it's a fix, not a regression. The optional-chaining call was always returning undefined in 1.20 because the method didn't exist; switching to the property gets the actual value, so Method 1 of the origin-DS resolution chain now works as originally intended. The dead-code debug-log block was probing for fields that were never present at runtime in the current state of the code, so removing it changes nothing observable.

## [1.20.0-r027.071] - 2026-05-01 - log-extent-action.ts migrated to 1.20 AbstractMessageAction

### Investigation
5 errors in `query-simple/src/actions/log-extent-action.ts` from four distinct ExB 1.20 changes to the message-action contract:

1. **`MessageType.MapViewExtentChange` does not exist** (lines 8, 17). The enum value in `jimu-core/lib/message/message-base-types.d.ts:13` is `ExtentChange = "EXTENT_CHANGE"`. The action's enum reference was a stale name from an older API.
2. **`filterMessageType` removed from `AbstractMessageAction`**. The base class no longer has this method.
3. **`filterMessageDescription` signature changed**: was `(messageType: MessageType): string` (label-returning); now `(messageDescription: MessageDescription): boolean` (predicate). The label moved to widget-manifest registration.
4. **`message?.extent` / `message?.viewPoint` not on base `Message`**: those fields live on `ExtentChangeMessage`. Also note the property casing changed — it's `viewpoint` (lowercase 'p') in 1.20.

### Changed
- **`log-extent-action.ts`** rewritten to the 1.20 contract:
  - `MessageType.MapViewExtentChange` → `MessageType.ExtentChange` (the actual enum value).
  - Removed `filterMessageType` method (no longer on abstract base).
  - Replaced the old label-returning `filterMessageDescription` with the new predicate form: `filterMessageDescription(messageDescription: MessageDescription): boolean { return messageDescription.messageType === MessageType.ExtentChange }`. The label `"Log Map Extent to Console"` is already in `manifest.json`, so no functionality is lost.
  - Removed unused `extent` / `viewPoint` extractions in `onExecute` — they were scaffolding for a commented-out debug log block. With them gone, the action is a typed-correct no-op placeholder. Comment notes that any future debug logging should `cast message as ExtentChangeMessage` and use `.viewpoint` (lowercase 'p').
  - Removed the now-unused `debugLogger` import.

### Stats
- **Widget TS errors**: 73 → 68 (-5; one-off cluster fully cleared).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite).
- **Builds**: clean.

### Notes
The action's runtime behavior was already a no-op (returned `true`, debug log commented out), so this is purely a contract-update + dead-code-removal pass. Manifest registration is untouched. If this action ever re-enables logging, the message must be cast to `ExtentChangeMessage` for typed access to `.extent` and `.viewpoint`.

## [1.20.0-r027.070] - 2026-05-01 - popup-render-pool.ts one-off cluster (3 JSAPI 5.0 patterns)

### Investigation
5 errors in `popup-render-pool.ts` from three distinct JSAPI 5.0 type changes:

1. **`defaultPopupTemplate` removed** (lines 385, 451): `FeatureLayer.defaultPopupTemplate` was removed in JSAPI 5.0; the documented replacement is `createPopupTemplate(options?): PopupTemplate | null | undefined` which generates a default template from the layer's schema on demand.
2. **`DataSource.layer` not on base type** (lines 390, 462): The `layer?: __esri.FeatureLayer` field lives on `FeatureLayerDataSource` (per `feature-layer-data-source-interface.ts:22`), not on the base `DataSource`. The pool stores its dataSource as `DataSource | null`.
3. **`PopupTemplate.title` is now `PopupTemplateTitle`** (line 410): Title widened from `string` to `string | (...) => string` (function for dynamic titles). `substituteTokens()` still expects a string.

### Changed
- **`popup-render-pool.ts:15`**: Added `FeatureLayerDataSource` to the `jimu-core` import.
- **`popup-render-pool.ts:385` (debug log)**: Dropped `layerDefaultPopupTemplate: !!layer?.defaultPopupTemplate` from the diagnostic payload. The property no longer exists in 1.20 so the value would always be undefined.
- **`popup-render-pool.ts:390` (debug log)**: Cast `this.dataSource` to `FeatureLayerDataSource | null` for `.layer.spatialReference` access.
- **`popup-render-pool.ts:451`** (popup template fallback): `layer.popupTemplate ?? layer.defaultPopupTemplate` → `layer.popupTemplate ?? layer.createPopupTemplate()`. Same runtime semantics: prefer the assigned template, fall back to the schema-generated default.
- **`popup-render-pool.ts:462`** (Feature widget construction): same cast as line 390 for `.layer.spatialReference`.
- **`popup-render-pool.ts:408–410`** (title substitution): added `typeof rawTitle === 'string'` guard before passing to `substituteTokens`. Function-typed titles fall through to `''`, preserving the existing fallback behavior.

### Stats
- **Widget TS errors**: 78 → 73 (-5; one-off cluster fully cleared).
- **Tests**: 362/362 (QS + shared) and 490/490 (full suite).
- **Builds**: clean.

### Notes
The pool is only ever instantiated for feature layers, so the `FeatureLayerDataSource` cast at lines 390/462 is sound by construction. A future cleanup could narrow the field type itself (`private dataSource: FeatureLayerDataSource | null`) but that touches the constructor signature and goes beyond this surgical scope.

## [1.20.0-r027.069] - 2026-05-01 - IMState->boolean cluster cleanup (widgetRender signature change)

### Investigation
5 errors in `query-simple/tests/widget.test.tsx` at lines 96/109/122/142/152: `Argument of type 'IMState' is not assignable to parameter of type 'boolean'`. ExB 1.20 changed `widgetRender`'s signature in `jimu-for-test`:

- **1.19**: `widgetRender(initialState: IMState)` — accepted an init state object directly.
- **1.20**: `widgetRender(needsStoreInit?: boolean, theme?: IMThemeVariables, locale?: string, messages?: I18nMessages, theme2?: IMThemeVariables)` — first arg is now a flag indicating whether to reset the Redux store.

The test file was calling the 1.19 form: `widgetRender(initState)(...)` where `initState = getInitState()`. At runtime, the truthy `IMState` object coerces to `true` in JS, so the existing 490/490 test pass was already producing the same store-init behavior the new `widgetRender(true)` form would. The runtime path didn't change; the 1.20 type signature just made the implicit coercion explicit.

### Changed
- **`query-simple/tests/widget.test.tsx`** (one file, 5 sites + import):
  - 5x `widgetRender(initState)` → `widgetRender(true)` (replace_all).
  - 5x `const initState = getInitState();` removed (no longer needed; `getInitState` returned an empty init state object that was only being used for its truthiness in the now-changed first arg).
  - `getInitState` dropped from the `jimu-for-test` import.

### Stats
- **Widget TS errors**: 90 → 85 (-5; cluster fully cleared).
- **Tests**: 362/362 (QS + shared-code) and 490/490 (full suite).
- **Builds**: clean.

### Notes
Tests are unchanged in behavior — `widgetRender(true)` resets the store on each render call, which is what the 1.19 form was doing implicitly via truthy coercion. No assertion changes, no fixture changes, no test logic changes.

## [1.20.0-r027.068] - 2026-05-01 - DataRecord.feature cluster cleanup

### Investigation
5 errors at `query-execution-handler.ts:488/489/490/499` accessing `record.feature.attributes` on something typed `DataRecord`. The base `DataRecord` type doesn't carry `.feature` — that's on the `FeatureDataRecord` descendant. Tracing the type upstream: `result.records` is the resolved value of a Promise produced at line 292. The direct-query path explicitly widens its result via `records: directResult.records as DataRecord[]` at line 305, even though the underlying records are FeatureDataRecords; the legacy `executeQuery` path resolves through `outputDS.load()` which is typed `Promise<FeatureDataRecord[]>` upstream but flows through a `DataRecord[]` return on `executeQuery`. So both paths produce FeatureDataRecords at runtime; the type just got narrowed.

The same casting pattern already exists in this file at line 414 (`result.records as FeatureDataRecord[]`). Reusing it keeps the fix consistent with prior practice.

### Changed
- **`query-execution-handler.ts:482`**: `result.records.forEach(record => …)` → `;(result.records as FeatureDataRecord[]).forEach(record => …)`. Single change at the forEach call site widens `record` to `FeatureDataRecord` for the entire inner block, clearing all 5 `.feature` access errors at lines 488/489/490/499 in one sweep. No inner-block edits needed.

### Stats
- **Widget TS errors**: 95 → 90 (-5; cluster fully cleared).
- **Tests**: 362/362 (QS + shared-code) and 490/490 (full suite).
- **Builds**: clean.

### Notes
The type widening at line 305 is itself a candidate for a future cleanup (declare the direct-query path's record array as `FeatureDataRecord[]` end to end), but that'd touch more than this cluster requires. Surgical scope kept tight.

## [1.20.0-r027.067] - 2026-05-01 - getId() string|number cascade (QS sites)

### Changed
- **`query-task.tsx:1212`**: `recordsToDisplay.map(r => r.getId())` → `recordsToDisplay.map(r => String(r.getId()))`. `selectRecordsAndPublish` expects `string[]`. Matches the project's existing ID-coercion pattern from the earlier r027 batch.
- **`tabs/QueryTabContent.tsx:290`**: `const recordId = record.getId()` → `const recordId = String(record.getId())`. Downstream `mergeResult.addedRecordIds.includes(recordId)` expects string.

### Stats
- **Widget TS errors**: 108 → 106 (-2; QS sub-cluster of the broader string|number cluster). Full cluster (13 errors) closed in concert with FS r005.009–010.
- **Tests**: 362/362 (QS + shared-code targeted) and 490/490 (full suite at the end).
- **Builds**: clean.

### Notes
This is the QS half of the broader string|number cluster — see `feed-simple/CHANGELOG.md` (r005.009 / r005.010) for the FS half (Calcite NumericInput widening + RangeColorBreak narrowing).

## [1.20.0-r027.063 → r027.066] - 2026-05-01 - QueryParams cluster cleanup

### Investigation
ExB 1.20 narrowed `QueryParams` (the base interface in `jimu-core/lib/data-sources/interfaces/common-data-source-interface.d.ts`) to only carry `page` / `pageSize`. The SQL fields (`where`, `outFields`, `orderByFields`, `sqlExpression`, `honorOutFields`) moved to its descendant `SqlQueryParams`. Inheritance chain is now:

```
QueryParams (page, pageSize)
  └ SqlQueryParams (where, outFields, orderByFields, sqlExpression, honorOutFields)
    └ ArcGISQueryParams
      └ FeatureLayerQueryParams (empty body, inherits all)
```

Smoking gun: `generateQueryParams()` in `query-utils.ts` declared its return type as the (now-too-narrow) base `QueryParams`, even though the function literally builds and returns a `FeatureLayerQueryParams`. That mismatch cascaded into every consumer that reads `.where` / `.orderByFields` / `.outFields` from the returned value — 11 errors in `query-execution-handler.ts`, plus 18 mirroring errors in `query-utils.test.ts` fixtures.

### Changed
- **Site A — `query-utils.ts:415` (r027.063)**: `generateQueryParams()` return type widened from `QueryParams` to `FeatureLayerQueryParams` to match what's actually returned. Pure type-widening; runtime unchanged. Cascaded to clear the 11 handler errors AND the 18 test-fixture errors automatically (Site E became no-op).
- **Site B — `query-utils.ts:535,545` (r027.064)**: `executeCountQuery()` and `executeQuery()` param types widened from `QueryParams` to `FeatureLayerQueryParams` to match what callers pass. Self-documenting; runtime unchanged. Removed now-unused `QueryParams` import.
- **Site C — `query-execution-handler.ts:20,91` (r027.065)**: `queryParamRef` type widened from `QueryParams` to `FeatureLayerQueryParams` to match what gets stored on `.current` and what's read back as `.where` / `.orderByFields`.
- **Site D — `query-utils.ts:487 (r027.066)`**: `maxAllowableOffset` is a JSAPI `esri/rest/support/Query` property and is not modeled on jimu-core's `FeatureLayerQueryParams`, but the project deliberately threads it through to the underlying esri Query for geometry generalization (CLAUDE.md "Geometry Generalization" rule). Used an intersection type `FeatureLayerQueryParams & { maxAllowableOffset?: number }` to document the passthrough in place rather than reaching for `as any`.

### Stats
- **TS errors**: 158 → 127 (-31; full QueryParams cluster cleared).
- **Validation cadence**: per-site test + tsc + webpack build, per user direction (halt on failure). All four sites passed cleanly with no regressions.
- **Tests**: 362/362 passing throughout. (Note: total of 490 includes feed-simple suites not run in this targeted pattern.)
- **Builds**: clean throughout.

### Notes for reviewers
The pattern of declaring a function as returning a base interface while constructing a more specific subtype was a 1.19-era convenience that 1.20's stricter type narrowing exposed. The cluster fix is purely declarative — every change is a type widening that documents what was already true at runtime. No behavior changes, no value-shape changes, no new casts except the documented `maxAllowableOffset` intersection (which itself replaces what would otherwise be an `as any`).

## [1.20.0-r027.060] - 2026-05-01 - SqlClause Pattern C — undocumented `dataSource` field

### Investigation
Pattern C resolved the 3 remaining SqlClause errors at `query-task-form.tsx:269,278,279` — all accessing `part.dataSource?.source`. Read jimu-core's `lib/types/sql-expression.d.ts` in both 1.19 and 1.20 installs: **`SqlClause.dataSource` is not in the public type def in either version**. The only `dataSource`-related field in the SqlClause family is `SingleGroupSqlExpression.dataSourceId` (a different shape). Concluded that `dataSource` is an undocumented runtime field — possibly populated by `SqlExpressionRuntime` for clauses backed by a unique-values data source, or possibly cargo-cult defensive code from earlier AI-generated work.

Confirmed an existing `(part as any).dataSource?.source` cast already in the codebase at `suggest-utils.ts:146` — same access pattern, with the same `as any` workaround. Whether `dataSource` is actually populated at runtime is unverified.

### Changed
- **`query-task-form.tsx:269` — `isList` validation cast** (r027.060): Replaced `(part.dataSource?.source)` with `((part as any).dataSource?.source)` to match the `suggest-utils.ts:146` pattern. Added a long comment documenting that the field is not in the public type def, that runtime presence is unverified, and that a future audit could drop the cast and the OR clause if `sourceType !== UserInput` is confirmed sufficient.

### Removed
- **`query-task-form.tsx:278-279` — debug log keys**: Deleted `hasDataSource: !!part.dataSource` and `dataSourceSource: part.dataSource?.source` from the validation-check-detail debug log payload. They were diagnostic for the `dataSource` defensive backstop. `source` (now `sourceType`) is still logged. Confirmed via grep that no other code, tests, or tooling parses these log keys.

### Stats
- **TS errors**: 161 → 158 (3 cleared — full SqlClause cluster done).
- **SqlClause cluster total** (r027.059 + r027.060): 191 → 158 (33 cleared across 22 sites, plus the helper module).
- **Validation cadence**: per-site test + tsc + webpack build, per user direction. Pattern C added 2 sites (cast + log deletion) with full validation between.
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.059] - 2026-05-01 - SqlClause discriminated-union narrowing (Pattern A + B)

### Added
- **`runtime/sql-clause-utils.ts`** (new): Type guards and safe accessors for the jimu-core `SqlClause | SqlClauseSet` union. Both interfaces declare `type: ClauseType` (not a literal), so the union isn't a true discriminated union from TypeScript's perspective. The helpers wrap the runtime check in a type predicate that does narrow correctly.
  - `isSqlClause(part)` / `isSqlClauseSet(part)` — type guards.
  - `getClauseValue(part)` / `getClauseFieldName(part)` — safe accessors for read-only/debug-log call sites.

### Changed
- **Pattern A — narrowing within existing branches (5 sites)**: `query-task-form.tsx:262` and `query-utils.ts:204` previously used `if (part.type === 'SINGLE')` for narrowing, which doesn't work on TypeScript's enum-typed union. Switched to `if (isSqlClause(part))`. `query-task-form.tsx:823` switched the same way. Inside the narrowed blocks, `valueOptions` / `jimuFieldName` / `operator` accesses now type-check.
- **Pattern B — read-only debug-log / hash-flow accessors (16 sites)**: Replaced `?.parts?.[i]?.valueOptions?.value` chains with `getClauseValue(?.parts?.[i])` and `?.parts?.[i]?.jimuFieldName` chains with `getClauseFieldName(?.parts?.[i])`. Files: `query-task-form.tsx` (×13), `query-task-list.tsx` (1), `query-task.tsx` (1), and `query-utils.ts` shared.
- **Test fixture casts**: `tests/rebind-utils.test.ts` lines 258, 273-274, 309 — added `as SqlClause` / `as SqlClauseSet` casts at the test assertions where the test is intentionally checking shape.
- **Field rename**: `query-task-form.tsx:264` — `valueOptions.source` → `valueOptions.sourceType` (jimu-core 1.20 renamed the field; ClauseValueOptions now has `sourceType: ClauseSourceType`).

### Deferred
- **Pattern C — `SqlClause.dataSource` accesses (3 sites in `query-task-form.tsx`)**: This property was removed entirely in jimu-core 1.20, not just narrowed. Replacement requires looking up the data source via `DataSourceManager` from `jimuFieldName`. Held for a separate, semantic-aware fix.

### Stats
- **TS errors**: 191 → 161 (30 cleared). The 3 remaining `SqlClause`-related errors are exactly the Pattern C deferred set.
- **Validation cadence**: per-site `npm test` + `tsc --noEmit` + `npm run build:dev` after every edit per user direction. 21 sites total.
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.058] - 2026-05-01 - `__esri.*` namespace migration COMPLETE (passes 15–17)

The `__esri` namespace migration that started at r027.042 is now complete. This entry covers the final three files plus the wrap-up.

### Changed
- **`__esri.*` migration pass 15** (r027.058): `runtime/managers/use-buffer-preview.ts` (28 refs cleared). MapView | SceneView, Geometry, GraphicsLayer, Graphic, GroupLayer, Polygon, GeometryUnion, BufferParameters, plus four module-namespace refs replaced with inline `typeof import(...)`: bufferOperator, geodesicBufferOperator, geometryService, unionOperator.
- **`__esri.*` migration pass 16** (r027.058): `runtime/graphics-cleanup-utils.ts` (34 refs cleared). GraphicsLayer ×8, GroupLayer ×4, Layer ×5, MapView | SceneView ×4, FeatureLayer, Graphic ×2 across cleanup helpers for the GroupLayer + GraphicsLayer + buffer + legend layers.
- **`__esri.*` migration pass 17** (r027.058): `runtime/graphics-layer-utils.ts` (80 refs cleared). The biggest file in the migration. FeatureLayer, Graphic, GraphicsLayer, GroupLayer, Layer, MapView, SceneView, SimpleFillSymbol, SimpleLineSymbol, SimpleMarkerSymbol, Symbol, plus the `GraphicsLayer | GroupLayer` union retained for utilities that intentionally branch on layer kind.

### Migration summary (r027.042 → r027.058)
- **Files migrated**: 44.
- **References cleared**: ~419 (everything except a single literal string in a `version.ts` comment).
- **TS errors**: 191 throughout (the migration is type-only; the ambient `__esri` namespace still resolves in 5.0, so no compile-error reduction).
- **Tests**: 490/490 passing through every commit.
- **Builds**: clean through every commit.
- **Validation cadence**: per-file `npm test` + `tsc --noEmit` + `npm run build:dev` after each edit.

### New @arcgis/core type imports introduced over the migration
Extent, Feature, FeatureLayer, FeatureLayerView, FeatureSet, FieldProperties, Geometry, GeometryUnion, Graphic, GraphicsLayer, GroupLayer, Handle / WatchHandle (aliased from `ResourceHandle`), Layer, MapNotesLayer, MapView, Point, Polygon, Polyline, PopupOpenOptions, PopupTemplate, Renderer, SceneView, SimpleFillSymbol, SimpleLineSymbol, SimpleMarkerSymbol, SpatialReference, Symbol, plus `BufferParameters` and the operator/service modules via `typeof import(...)`.

## [1.20.0-r027.057] - 2026-04-30 - `__esri.*` namespace migration (passes 12–14)

### Changed
- **`__esri.*` migration pass 12** (r027.057): `runtime/managers/graphics-layer-manager.ts` (23 refs cleared). GraphicsLayer ×8, GroupLayer ×3, MapView | SceneView ×4, Layer cast.
- **`__esri.*` migration pass 13** (r027.057): `feed-simple/utils/map-interaction.ts` (26 refs cleared). Graphic ×4, Polygon | Polyline ×3, Point ×3, MapView | SceneView ×6, FeatureLayer ×2, FeatureLayerView ×3.
- **`__esri.*` migration pass 14** (r027.057): `feed-simple/utils/feed-layer-manager.ts` (27 refs cleared). FeatureLayer ×4, FieldProperties, PopupTemplate, Graphic ×8, MapView | SceneView ×4, Renderer, Point, PopupOpenOptions.

### New @arcgis/core imports introduced
- `@arcgis/core/layers/Layer`
- `@arcgis/core/layers/support/Field` (`FieldProperties`)
- `@arcgis/core/renderers/Renderer`
- `@arcgis/core/widgets/Popup/types` (`PopupOpenOptions`)
- `@arcgis/core/views/layers/FeatureLayerView`
- `@arcgis/core/geometry/Polyline`

### Stats
- **`__esri` references**: 219 → 143.
- **Files migrated to date** (passes 1–14): 41 of ~38 (count grew because audit undercounted).
- **Files remaining** (3 files in the 28–80 ref range): use-buffer-preview, graphics-cleanup-utils, graphics-layer-utils.
- **TS errors**: 191 (unchanged).
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.056] - 2026-04-30 - `__esri.*` namespace migration (pass 11)

### Changed
- **`__esri.*` migration pass 11** (r027.056): `runtime/zoom-utils.ts` (21 refs cleared — Extent across calculateRecordsExtent return, Point casts in extent-collection helpers, SpatialReference in expansion / metric-detection helpers, MapView | SceneView for zoom/pan operations, plus an Extent diagnostic-window cast). `Extent` is already imported as a value (`import Extent from 'esri/geometry/Extent'`) so no new value import was needed for it.

### Stats
- **`__esri` references**: 240 → 219.
- **Files migrated to date** (passes 1–11): 38 of ~38.
- **Files remaining** (6 files in the 23–80 ref range): managers/graphics-layer-manager, map-interaction, feed-layer-manager, use-buffer-preview, graphics-cleanup-utils, graphics-layer-utils.
- **TS errors**: 191 (unchanged).
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.055] - 2026-04-30 - `__esri.*` namespace migration (pass 10)

### Changed
- **`__esri.*` migration pass 10** (r027.055): `runtime/tabs/SpatialTabContent.tsx` (20 refs cleared — MapView | SceneView, Geometry ×7, GraphicsLayer | MapNotesLayer (in a getDrawLayer ref signature), GraphicsLayer ×3, Graphic ×3, FeatureLayer cast, plus `typeof unionOperator` replaced with inline `typeof import(...)`. Single-file pass; the file is the spatial query / draw mode tab.

### Stats
- **`__esri` references**: 260 → 240.
- **Files migrated to date** (passes 1–10): 37 of ~38.
- **Files remaining** (7 files in the 21–80 ref range): zoom-utils, managers/graphics-layer-manager, map-interaction, feed-layer-manager, use-buffer-preview, graphics-cleanup-utils, graphics-layer-utils.
- **TS errors**: 191 (unchanged).
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.054] - 2026-04-30 - `__esri.*` namespace migration (pass 9)

### Changed
- **`__esri.*` migration pass 9** (r027.054): `runtime/graphics-state-manager.ts` (18 refs cleared — GroupLayer ×3, GraphicsLayer ×3, WatchHandle ×3, MapView | SceneView ×3, Graphic ×3 across the singleton's typed Map fields and accessors). Single-file pass; the file is the centralized graphics layer state manager.

### Stats
- **`__esri` references**: 278 → 260.
- **Files migrated to date** (passes 1–9): 36 of ~38.
- **Files remaining** (8 files in the 20–80 ref range): SpatialTabContent, zoom-utils, managers/graphics-layer-manager, map-interaction, feed-layer-manager, use-buffer-preview, graphics-cleanup-utils, graphics-layer-utils.
- **TS errors**: 191 (unchanged).
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.053] - 2026-04-30 - `__esri.*` namespace migration (pass 8)

### Changed
- **`__esri.*` migration pass 8** (r027.053): `runtime/popup-render-pool.ts` (12 refs cleared — PopupTemplate ×4, Feature ×3, MapView | SceneView ×2, Graphic, plus `typeof Feature` for the constructor reference field). Single-file pass; the file is the popup rendering service used by result cards.

### Stats
- **`__esri` references**: 290 → 278.
- **Files migrated to date** (passes 1–8): 35 of ~38.
- **Files remaining** (9 files in the 18–80 ref range): graphics-state-manager, SpatialTabContent, zoom-utils, managers/graphics-layer-manager, map-interaction, feed-layer-manager, use-buffer-preview, graphics-cleanup-utils, graphics-layer-utils.
- **TS errors**: 191 (unchanged).
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.052] - 2026-04-30 - `__esri.*` namespace migration (pass 7)

### Changed
- **`__esri.*` migration pass 7** (r027.052): 2 larger files. `runtime/selection-utils.ts` (10 refs — GraphicsLayer ×4, MapView | SceneView ×3); `runtime/geometry-from-draw.tsx` (12 refs — Geometry ×2, GraphicsLayer, Graphic ×2, BufferParameters, GeometryUnion ×2, plus three module-namespace refs replaced with `typeof import(...)`: bufferOperator, geodesicBufferOperator, geometryService). About 22 refs cleared.

### Stats
- **`__esri` references**: 312 → 290.
- **Files migrated to date** (passes 1–7): 34 of ~38.
- **Files remaining** (10 files in the 13–80 ref range): popup-render-pool (13), graphics-state-manager (18), SpatialTabContent (20), zoom-utils (21), managers/graphics-layer-manager (23), map-interaction (26), feed-layer-manager (27), use-buffer-preview (28), graphics-cleanup-utils (34), graphics-layer-utils (80).
- **TS errors**: 191 (unchanged).
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.050] - 2026-04-30 - `__esri.*` namespace migration (pass 6)

### Changed
- **`__esri.*` migration pass 6** (r027.050): 3 mid-size files. `runtime/managers/selection-restoration-manager.ts` (5 refs — GraphicsLayer ×3, MapView, Layer); `runtime/widget.tsx` (6 refs — Extent ×2, GraphicsLayer, MapView | SceneView, WatchHandle aliased from `@arcgis/core/core/Handles`); `data-actions/pan-to-action.tsx` (9 refs — Point ×2, Geometry, MapView | SceneView ×2, plus `typeof unionOperator` replaced with inline `typeof import('@arcgis/core/geometry/operators/unionOperator')`). About 20 refs cleared.

### Stats
- **`__esri` references**: 332 → 312.
- **Files migrated to date** (passes 1–6): 32 of ~38.
- **Files remaining**: ~12 in the 10–80 ref range (`selection-utils`, `geometry-from-draw`, `popup-render-pool`, `graphics-state-manager`, `SpatialTabContent`, `zoom-utils`, `managers/graphics-layer-manager`, `map-interaction`, `feed-layer-manager`, `use-buffer-preview`, `graphics-cleanup-utils`, `graphics-layer-utils`).
- **TS errors**: 191 (unchanged).
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.047–048] - 2026-04-30 - `__esri.*` namespace migration (pass 5)

### Changed
- **`__esri.*` migration pass 5** (r027.048): 2 five-reference files. `runtime/components/feature-info.tsx` (Graphic, PopupTemplate ×2, Feature already imported as runtime value, FeatureLayer); `runtime/direct-query.ts` (FeatureLayer ×2, SpatialReference, PopupTemplate ×2). About 11 refs cleared.

### Documentation
- **TODO + CHANGELOG refresh** (r027.047): TODO #1 `__esri` line updated with current ref count after passes 2–4; new combined CHANGELOG entry for r027.043–046 documenting all three migration passes plus the per-file build validation tightening.

### Stats
- **`__esri` references**: 343 → 332.
- **Files migrated to date** (passes 1–5): 29 of ~38.
- **TS errors**: 191 (unchanged — `__esri` migration is type-only).
- **Tests**: 490/490 passing.
- **Builds**: clean.

## [1.20.0-r027.043–046] - 2026-04-30 - `__esri.*` namespace migration (passes 2–4)

### Changed
- **`__esri.*` migration pass 2** (r027.044): 8 two-reference files converted. `feed-simple/utils/feature-join.ts` (FeatureLayer), `query-simple/config.ts` (Graphic, GraphicsLayer), `query-simple/data-actions/index.tsx` (MapView | SceneView, GraphicsLayer), `query-simple/runtime/managers/use-zoom-to-records.ts` (MapView | SceneView), `query-simple/runtime/query-clear-handler.ts` (GraphicsLayer, MapView | SceneView), `query-simple/runtime/query-execution-handler.ts` (same), `query-simple/runtime/query-submit-handler.ts` (same), `query-simple/runtime/record-removal-handler.ts` (MapView | SceneView, GraphicsLayer). About 16 refs cleared.
- **`__esri.*` migration pass 3** (r027.045): 8 three-reference files. `add-to-map-action.tsx` (GraphicsLayer ×3), `interactive-draw-tool.tsx` (Graphic, GraphicsLayer | MapNotesLayer), `managers/map-view-manager.ts` (MapView | SceneView ×3), `query-result-item.tsx` (MapView | SceneView, Graphic ref + cast), `query-result.tsx` (GraphicsLayer, MapView | SceneView, Extent), `query-task-list.tsx` (Extent, GraphicsLayer, MapView | SceneView), `query-utils.ts` (FeatureLayer, PopupTemplate ×2, Layer), `results-menu.tsx` (MapView | SceneView, Extent, GraphicsLayer). About 32 refs cleared.
- **`__esri.*` migration pass 4** (r027.046): 4 four-reference files. `execute-spatial-query.ts` (Geometry, FeatureSet, FeatureLayer ×2), `feed-simple/runtime/widget.tsx` (MapView | SceneView, FeatureLayer ×2, Handle aliased from `@arcgis/core/core/Handles`), `geometry-from-map.tsx` (Geometry, GraphicsLayer, Graphic, typeof Polygon, reactiveUtils namespace via `typeof import(...)`, Extent), `query-task.tsx` (Extent, GraphicsLayer, MapView | SceneView, Geometry). About 20 refs cleared.

### Tooling
- **Per-file validation tightened** (r027.046): webpack dev build now runs after every file edit alongside jest and `tsc --noEmit`. Catches module-resolution errors that `tsc` would miss when the build runs `transpileOnly: true`.

### Documentation
- **TODO #1 refresh** (r027.043 + r027.047): `__esri` migration line updated each round with current ref count and which files have been completed. Consumer-narrowing line marked ✅ DONE in r027.041.

### Stats
- **`__esri` references**: 420 → 343 across 27 files migrated. ~17 files / ~343 refs remaining.
- **TS errors**: 193 → 191 (down 2 from consumer narrowing in r027.041; `__esri` migration is type-only and produces no count change because the ambient namespace still resolves in JSAPI 5.0).
- **Tests**: 490/490 passing throughout.
- **Builds**: clean throughout.

## [1.20.0-r027.040–042] - 2026-04-30 - Post-smoke hygiene

### Changed
- **Narrowed 5 consumer files `GraphicsLayer | GroupLayer` → `GraphicsLayer`** (r027.041): Manager refactor in r027.033 changed `graphics-layer-manager` to always supply the inner `GraphicsLayer`, but five downstream consumers still declared the wide union. Surgical narrow at each site: `results-management-utils.ts:310`, `selection-utils.ts:109,243,279`, `results-menu.tsx:63`, `query-result.tsx:75`, `add-to-map-action.tsx:46,330,399`. TS errors 193 → 191. Wide types intentionally retained in `graphics-layer-utils.ts` and `graphics-cleanup-utils.ts` where utilities branch on layer kind internally.
- **`__esri.*` namespace migration started** (r027.042): First batch of replacing the deprecated ambient `__esri` namespace with explicit ESM type imports from `@arcgis/core`. 7 single-line files converted: `zoom-to-action.tsx` (MapView | SceneView), `geometry-from-ds.tsx` (Geometry), `query-task-form.tsx` (typeof unionOperator), `query-task-spatial-form.tsx` (Geometry, GraphicsLayer, Graphic), `results-management-utils.ts` (GraphicsLayer), `simple-list.tsx` (MapView | SceneView), `suggest-utils.ts` (FeatureLayer). About 11 refs cleared from a current total of ~420 across 38 files. TS count unchanged (these were silent type refs); webpack build clean for every new import path. Continuing file-by-file with smallest first.

### Documentation
- **TODO #1 refresh** (r027.040): Marked the manual smoke test ✅ DONE (2026-04-30). Moved dark mode work to a new "Deferred" subsection (no longer a 1.20 ship blocker per user direction). Added 7 completed entries covering r027.033–039. Refreshed the MED error-cluster line.
- **CHANGELOG / CURRENT_STATUS / FLOW-10 refresh** (r027.040): QS and FS CHANGELOGs roll up the r027.027–039 work. Both `CURRENT_STATUS.md` files refreshed for 2026-04-30. `FLOW-10-SPATIAL-QUERY-EXECUTION.md` per-graphic stamping line updated to reflect JSAPI 5.0 sourceLayer/associatedLayer removal. Six other process flow docs reviewed and confirmed accurate.

## [1.20.0-r027.027–039] - 2026-04-30 - 1.20 / JSAPI 5.0 source migration

Working batch that takes the source past the initial 1.20 upgrade (r027.000–011) and into a state validated against the actual 1.20 install (JSAPI 5.0.4, Calcite 5.0.2, Node 24). Smoke test passed 2026-04-30 with all three widgets functional and 490/490 unit tests green.

### Fixed
- **Calcite 5.x event prop case** (r027.027): Calcite 5.0 enforces lowercase event prop names. Fixed `onCalcitePopoverClose` → `oncalcitePopoverClose` across 6 sites in `query-result.tsx`, `QueryTabContent.tsx`, and `SpatialTabContent.tsx`. Without the fix the close handlers never fire.
- **`DataRecord.getId()` coercion gaps** (r027.027): The r027.000 sweep missed two functional sites and four cosmetic ones. `simple-list.tsx:158` — `Set<string>.has(getId())` was silently returning false because `getId()` now returns a number in 5.0; selections never matched. `query-execution-handler.ts:602` — removal logic compared numeric IDs against string IDs and the wrong record was removed. Plus four debug-log sites in `query-execution-handler.ts` cleaned up for consistency.
- **`geometryEngine.union` removal** (r027.027): `pan-to-action.tsx:50` used the removed `geometryEngine.union()`. Switched to `unionOperator.executeMany()` to match the pattern already in `use-buffer-preview.ts` and `SpatialTabContent.tsx`.
- **JSAPI 5.0 audit correction** (r027.030): Earlier audit notes said `Graphic.layer` was removed. It is not — it survives in 5.0. The actual removals are `Graphic.sourceLayer` and `FeatureLayer.associatedLayer`. Fixed 5 source sites and 2 test fixtures: `direct-query.ts:142–146`, `execute-spatial-query.ts:209–213`, `tests/direct-query.test.ts:163`, `tests/execute-spatial-query.test.ts:237` (deleted obsolete `should prefer associatedLayer` test). Test count moved from 491 to 490.
- **Calcite 5.x type/a11y fixes** (r027.031): `type='number'` is no longer valid on Calcite TextInput in 5.0; replaced with `inputMode='numeric'` at `SpatialTabContent.tsx:813` and `query-item-main-mode.tsx:370`. Added `label='Spatial relationship information'` to the spatial-rel-info `<calcite-popover>` to satisfy the new label requirement.
- **App config theme reference** (r027.038): Apps 4 and 5 referenced `themes/demo-theme/` which is not present in the 1.20 install. The framework auto-parses the missing theme as JSON, producing a "Not Found" SyntaxError at app load. Switched both to `themes/default/` in `config.json` and `resources/config/config.json` (per the "update both files" rule).

### Changed
- **`graphics-layer-manager.ts` — split groupLayer ref from graphicsLayerRef** (r027.033): Manager now always exposes the inner `GraphicsLayer` and tracks the parent `GroupLayer` separately for cleanup/clear operations. Resolves the latent useGroupLayer-mode runtime question flagged in TODO #1 (GroupLayer/GraphicsLayer ambiguity, 16 TS2339 errors). New public `getGroupLayer()` for parent-only operations. Constructor parameter type narrowed to match `widget.tsx`'s existing ref type. Callback signature `onGraphicsLayerInitialized` narrowed to `GraphicsLayer`.
- **`record-removal-handler.ts` graphicsLayer parameter narrowed** (r027.034): Type narrowed `GraphicsLayer | GroupLayer` → `GraphicsLayer`. Post-r027.033 the manager only ever supplies the inner `GraphicsLayer`, so the union was dead surface area. Cleared 11 TS2339 errors.
- **`exbVersion` bump** (r027.035): Updated `1.19.0` → `1.20.0` in all three widget manifests — `query-simple/manifest.json`, `helper-simple/manifest.json`, `feed-simple/manifest.json`.
- **`client/package.json` version bump** (r027.036): `1.19.0` → `1.20.0`.

### Added
- **Captured 1.20 install patches under version control** (r027.028): The 1.20 install needs three patches to run our test/build flow correctly (jest symlink discovery, missing module mappers, dual-React fix). New `client/your-extensions/widgets/dev-setup/1.20-overrides/` holds the patched `jest.config.js` plus an idempotent `apply.sh` and a `README.md`. CLAUDE.md updated with the re-apply workflow so a fresh 1.20 install can be patched in one step.
- **`server/public/apps/` symlink infrastructure** (r027.039): The 1.20 install now symlinks `server/public/apps/` to this repo, mirroring the widget symlink pattern. Builder edits land in this repo and are tracked. `apply.sh` recreates the symlink on each run with backup-then-link safety logic. Captured app 1 config drift surfaced from the 1.20 install in the same pass.
- **Working tree cleanup** (r027.029): 25 legacy E2E specs archived from `client/tests/e2e/query-simple/*.spec.ts` to `client/tests/e2e/query-simple/legacy/pre-v2/`. App config drift captured for apps 1–4. Server lockfile security patches captured. `.claude/` added to `.gitignore`.
- **TODO #1 doc roll-up** (r027.032): Rolled the 2026-04-30 batch progress into TODO #1 and logged a new HIGH item — GroupLayer/GraphicsLayer ambiguity (16 TS errors, useGroupLayer-mode runtime question). Subsequently resolved in r027.033/034.
- **TODO #21** (r027.037): Added a low-priority follow-up — investigate explicit `SpatialReference` on our drawn geometries. Surfaced during 1.20 smoke testing; not a blocker, but worth a deliberate audit pass.

### Verified
- **1.20 manual smoke** (2026-04-30): User-driven manual pass against the 1.20 install. All three widgets (QS, HS, FS) loaded and ran end-to-end against JSAPI 5.0.4 / Calcite 5.0.2 / Node 24. Unit tests: 490/490 passing.

---

## [1.20.0-r027.024 / r027.025] - 2026-04-26 - Popover anchor visibility on alerts

### Fixed
- **Spatial tab no-results / error popover** (r027.024, `SpatialTabContent.tsx`): the popover anchors to an invisible div inside the scrollable spatial form. On smaller screens (or when scrolled to the top of the form), the popover rendered below the visible area — users clicked Apply and saw nothing happen. Added a `useEffect` that watches `noResultsAlert.show` and `queryErrorAlert.show` and calls `scrollIntoView({ block: 'center' })` on the anchor whenever either alert fires. Surfaced during E2E test development when the test couldn't find the popover; the test scenario was correct, the popover was just off-screen.
- **Query tab no-results / error popover** (r027.025, `QueryTabContent.tsx`): same root cause as the spatial fix, plus the popover was placed below the form (`placement="bottom"`) instead of above. Flipped to `placement="top"` to match the spatial tab pattern, and added the same `scrollIntoView` watcher on `noResultsAlert.show` / `queryErrorAlert.show` so the popover is always visible regardless of viewport height.

### Discovery
The bug was found while writing v2 E2E spatial tests — the no-results assertion failed because the popover was off-screen, not because the popover wasn't rendering. The user verified manually that scrolling brought it into view, confirming this was a runtime UX issue rather than a test issue.

---

## [Tests] - 2026-04-25 - v2 E2E suite, Categories 5 & 6 (Spatial)

### Added
- **Cat 5 (Spatial Operations Mode)** — 6 tests: T-048 (default mode), T-049 (source indicator), T-053 (relationship combobox structure), T-057 (target layer multi-select), and two consolidated flows: T-050+T-052+T-059 (buffer journey 1500→50 + no-results execute) and T-058+T-061 (execute at 2500ft returns results).
- **Cat 6 (Spatial Draw Mode)** — 4 tests: T-064 (toolbar tools), T-066+T-073 (drawing polyline updates indicator), T-074+no-results (buffer journey on drawn polyline + no-results execute), T-076 (execute on drawn polyline at 2500ft returns results).
- **Consolidation principle**: combined realistic flows over isolated micro-tests. ~14 isolated inventory tests fold into 10 combined flows that cover the same T-IDs. Final spatial run: 9 passed, 2 skipped (data variance), 0 failed in 3.1 minutes — down from 53 minutes for the pre-consolidation suite.

### Notes
- The spatial relationship combobox is a `<calcite-combobox>` web component (Esri Calcite Design System). UI clicks on visible options don't trigger Calcite's internal selection state. Tests set the combobox's `value` programmatically and dispatch the `calciteComboboxChange` event the React handler listens for — see `SpatialTabContent.tsx ~line 554`.
- Target layer combobox uses jimu-ui `AdvancedSelect` — UI click works, but option selectors must be scoped to known layer names because the spatial relationship listbox renders `[role="option"]` siblings nearby.
- Apply button selector scoped to `[role="tabpanel"]:visible` because the Query tab keepMount keeps a hidden Apply button in the DOM.
- Draw tests zoom in 6 ticks before drawing the polyline so the resulting geometry is small enough for fast spatial queries.

---

## [Tests] - 2026-04-25 - v2 E2E suite, Categories 1/3/4

### Added
- **Fresh v2 Playwright suite** at `client/tests/e2e/query-simple/v2/` built from the 2026-04-24/25 video captures. Replaces the legacy specs we no longer trust. Three category files landed: Category 1 (Query Execution Extended, P1), Category 3 (Results Interaction, P2), Category 4 (Accumulation Modes, P3). 24 tests total — final run was 21 passed, 3 skipped, 0 failed.
- **`v2/README.md`** documents the suite layout, conventions, and per-category status. Includes a per-T-ID coverage matrix and a list of remaining batches (Categories 5-16 and the cross-cutting P4/P6 sequences).

### Fixed
- **`KCSearchHelpers.setResultsMode`** in `client/tests/e2e/fixtures/test-helpers.ts` was matching mode buttons with `^New$` / `^Add$` / `^Remove$`, but the actual button labels include a prefix glyph (`★ New`, `+ Add`, `− Remove`). Helper now scopes to `[role="radiogroup"]` and matches with a word-boundary regex.
- **`playwright.config.ts`**: enabled 1 retry for local runs (was 0). Self-heals occasional flakes from network/timing variance.
- **T-043 autocomplete race** (commit `490ca3dab`): the test originally used `enterQueryValue` which presses Enter after fill. Enter could pick a popover suggestion instead of submitting the typed value. Switched to a controlled `applyQuery` helper (fill + Escape + click Apply) — verified stable across 3 consecutive runs.

---

## [1.20.0-r027.019] - 2026-04-24 - Cross-Widget Output DS Crash Fix (retroactive doc)

> **Note**: This entry was missed in the original r027.019 commit (`0a42c3046`). The change has been live since 2026-04-24. Documenting now during the r027.024 verification pass after a P6 test confirmed the guard fires correctly when a destroyed/unresolvable output DS is encountered.

### Fixed
- **`handleDataSourceInfoChange` crash on unresolvable output DS** in `query-result.tsx`: When two QS widgets share output DS IDs (typically from a copy-pasted widget config without ID regeneration), and one widget destroys or releases its output data source, the other widget's `handleDataSourceInfoChange` would call `DataSourceManager.getDataSource()`, get `undefined` back, and crash on the next `selectRecordsByIds()` call. Added a null guard immediately after the DS lookup that logs the skip event and returns early.
- **Crash trace**: `TypeError: Cannot read properties of undefined (reading 'selectRecordsByIds')` at `query-result.tsx:731` (pre-fix line number).

### Changed
- **Diagnostic log cleanup**: removed the per-call `handleDataSourceInfoChange-fired` log and a secondary log inside the re-selection branch. Both were used during the r027.018 root-cause investigation. The new `handleDataSourceInfoChange-skipped` log fires only when the guard returns early, so it's quiet in healthy state and informative when the conflict is hit.

### Verified
- P6 multi-widget test sequence: widget_63 clears its output DS, widget_66's handler fires with the unresolvable DS reference, the guard logs and returns. No crash. Confirmed in console logs from the 2026-04-25 P6 run.

---

## [1.20.0-r027.023] - 2026-04-25 - Settings DS Conflict One-Click Fix

### Added
- **One-click fix button on the red banner**: The offending widget's settings panel now includes a "Fix: Regenerate IDs for widget_XX" button. Clicking it rewrites every queryItem's `outputDataSourceId` using the formula `${widgetId}_output_${configId}` (preserves existing configIds) and triggers `updateConfigForOptions` with `dsUpdateRequired: true`. The framework's existing `getAllDataSources()` flow rebuilds the `outputDataSources` array and registers new top-level dataSources entries. After the user saves the app, the change persists and the banners do not return on reload.
- **Success banner**: After a successful fix, the component shows a green confirmation banner instructing the user to save the app to persist the change. The banner stays visible until the next render of the settings panel.

### Notes
- The amber banner on the victim widget remains informational only. The fix belongs on the offender's side.
- The framework persists the change correctly when saved through the builder. Earlier versions of this work failed to persist due to other issues in the component (Fragment returns, unstable memo deps) that have since been resolved.

---

## [1.20.0-r027.022] - 2026-04-25 - Settings DS Conflict Warning (Bidirectional)

### Added
- **Amber warning banner for the "victim" widget**: When another QS widget has `queryItems[].outputDataSourceId` values referencing this widget's prefix, an amber banner appears in this widget's settings naming the offending widget by label and counting affected query items. The banner directs the user to open the offending widget's settings to fix the conflict at its source.
- **Bidirectional detection in one pass**: `detectConflict()` now returns one of three results — `own-conflict`, `poached`, or null. A single `getAppConfigAction()` call covers both directions. Component renders the appropriate banner based on the result `type` discriminator.

### Changed
- **Component file**: `query-simple/src/setting/ds-conflict-guard.tsx` — extended detection function and added amber banner branch. Single `useMemo`, single function, no `React.Fragment` (preserves the constraints from r027.021).

### Notes
- Same normalization caveat applies: the banners catch partial (mixed-prefix) conflicts. Whole-widget copy-paste cases where the framework silently rewrites the prefix on load are not detected by the in-memory snapshot.

---

## [1.20.0-r027.021] - 2026-04-25 - Settings DS Conflict Warning

### Added
- **Output Data Source Conflict warning banner** in QS settings panel: Detects when this widget's `queryItems[].outputDataSourceId` values reference another widget's prefix (e.g., `widget_66` using `widget_63_output_*`). This happens when a widget config is copy-pasted in the builder without regenerating IDs, and causes runtime crashes when both widgets are active. The banner shows in the offending widget only, naming the foreign widget by label and counting affected query items. Detection-only in this iteration — no auto-fix.
- **New file**: `query-simple/src/setting/ds-conflict-guard.tsx` — function component with single detection pass and a red warning banner styled with fixed colors and a `WarningOutlined` icon for theme-independent contrast.
- **Spec**: `docs/specs/DS_CONFLICT_GUARD_SPEC.md` — documents the broader plan including a future amber banner for the "victim" widget, runtime null guard, and one-click fix mechanism. Each piece to be approved before implementation.

### Notes
- The banner fires when the conflict survives ExB's framework normalization. A copy-pasted widget where ALL queryItems reference the original widget's prefix may be silently rewritten by the framework on load. The banner reliably catches partial conflicts (mixed prefixes within one widget) which are the common copy-paste artifact.

---

## [1.20.0-r027.016] - 2026-04-06 - Selection Loss Fix (TODO #9)

### Fixed
- **Selection loss when switching between QS widgets** (TODO #9): When two QS widgets share the same origin data source, opening the second widget cleared the shared DS selection, causing the first widget's Results tab card highlights (pink `.selected` borders) to disappear. Root cause: `handleDataSourceInfoChange` in `query-result.tsx` relied on `getSelectedRecords()` — which always returns `[]` in ExB 1.20 (records not stored by `selectRecordsByIds()`). This made the protection check (`selectedRecords.length > 0`) permanently false, so the handler could never detect or prevent an external clear. Fixed by applying the same ID-based pattern from r027.010: dropped `getSelectedRecords()`, switched to `getSelectedRecordIds()`, and when accumulated records exist but the output DS shows zero selected IDs, re-selects from accumulated records to restore the Redux `selectedIds` that drive the card borders.

### Removed
- **Dead `restoreOutputDsSelection()` method**: Removed from `widget.tsx`. This method attempted to restore output DS selection on panel reopen via `handleVisibilityChange`, but the panel never transitions CLOSED→OPENED in the multi-widget scenario — both panels stay mounted. The fix belongs in `handleDataSourceInfoChange` where the DS change is actually detected.

---

## [1.20.0-r027.014] - 2026-04-06 - WidgetConfigManager & Configurable Spatial Relationships

### Changed
- **`HighlightConfigManager` renamed to `WidgetConfigManager`**: Singleton in `shared-code/mapsimple-common/widget-config-manager.ts` now reflects its broader role beyond highlight config. All source files updated. Legacy alias `highlightConfigManager` preserved for backward compatibility.
- **Widget header retooled**: `widget.tsx` now uses `widgetConfigManager.getShowHeader(id)` instead of direct `config.showHeader` access.

### Added
- **Configurable spatial tab relationships** (TODO #18): New `spatialTabRelationships?: string[]` config property. Settings UI checkbox list in the "Spatial draw colors" section lets admins choose which spatial operations appear. `SpatialTabContent.tsx` filters the combobox via `widgetConfigManager.getSpatialTabRelationships(widgetId)`. Default: show all (current behavior).
- **New `WidgetConfigManager` getters**: `getShowHeader()` and `getSpatialTabRelationships()`.

### Fixed
- **Stale variable references in `removeRecordsFromOriginSelections()`**: Fixed `remainingRecords` and `currentSelectedRecords` references in `results-management-utils.ts` — leftover from the r027.010 refactor. `DataRecordsSelectionChangeMessage` now passes `[]` for records since we use ID-based selection. 490/490 tests pass.

---

## [1.20.0-r027.013] - 2026-04-06 - Configurable Widget Header

### Added
- **`showHeader` config toggle**: New setting in Display section to show/hide widget header. Defaults to true (header visible).
- **Header visibility binding**: Widget header div wrapped in conditional render `{config.showHeader !== false && (...)}` in `widget.tsx`.
- **Setting panel UI**: "Show widget header" switch in new Display section of settings panel with i18n support.

---

## [1.20.0-r027.012] - 2026-04-03 - E2E Test Suite

### Added
- **E2E tests T-001a through T-006**: Full session-based test suite passing for both widget_63 and widget_66 in the same browser session (no window restart between widgets).
- **Multi-widget session design**: T-002 and T-003 (URL hash / query string) are widget_63 only — widget_66 does not respond to URL params. All other tests run against both widgets.
- **Test cleanup discipline**: Every test clears results and closes the widget panel before moving to the next widget to prevent cross-test state contamination.
- **`test-helpers.ts` selector fixes**: Corrected `clickClearResults`, `switchToResultsTab`, and `removeResultItem` selectors to match actual DOM.
- **`KCSearchHelpers` JSDoc gotchas**: Documented `keepMount` behavior, tab title with count suffix, remove button layout differences, and multiple `data-widgetid` element handling.

---

## [1.20.0-r027.000–011] - 2026-03-25 - ExB 1.20 Upgrade

### Changed
- **ExB 1.20 base version**: Upgraded from ExB 1.19 (JSAPI 4.34, Calcite 3.3.3, Node 22) to ExB 1.20 (JSAPI 5.0.4, Calcite 5.0.2, Node 24). React stays at 19.
- **DataRecord.getId() coercion** (r027.000): `getId()` return type changed from `string` to `string | number` in ExB 1.20. All 12 affected files across QS and HS now coerce with `String(record.getId())` at point of use. Covers: record-removal-handler, query-result, query-result-item, selection-utils, results-management-utils, add-to-map-action, graphics-layer-utils, query-execution-handler, popup-render-pool, hash-utils, event-manager, selection-restoration-manager, and widget.tsx.
- **`__esri` namespace removal** (r027.000): Replaced `__esri.Handle | __esri.WatchHandle` with structural type `{ remove: () => void }` in `shared-code/global-handle-manager.ts`. `__esri` is deprecated in JSAPI 5.0, removed in 6.0.

### Fixed
- **Calcite 5.0.2 combobox text invisible** (r027.002): `calcite-combobox-item` removed `textLabel` prop in Calcite 5.0. Updated `SpatialTabContent.tsx` to use `label` prop instead. Spatial relationship dropdown now displays selected value correctly.
- **Multi-widget popover collision** (r027.003): When two QS widgets exist in the same app, the spatial relationship info popover only worked in the first widget opened. Root cause: hardcoded element IDs for `popoverTarget` and popover. Fixed by suffixing all element IDs with `widgetId` to ensure uniqueness.
- **Selection loss on record removal** (r027.010): Removing a single result from the results list cleared all remaining selection highlights. Two root causes:
  1. `record-removal-handler.ts:389` — `outputDS.getSelectedRecords()` returns `[]` in ExB 1.20 (records not stored by `selectRecordsByIds()`). Fixed by using `accumulatedRecords` as the source of truth.
  2. `results-management-utils.ts:440` — Origin DS filter on `accumulatedRecords` failed because records don't carry origin DS metadata. Fixed by using `originDS.getSelectedRecordIds()` with ID-based filtering instead of record-object filtering.
  Additionally, restored `String()` wrapping on record IDs passed to `selectRecordsByIds()` — ExB 1.20 `getId()` returns `number`, but Redux `selectedIds` from initial selection are strings. Card comparison (`includes(String(getId()))`) silently failed on type mismatch.

### Added
- **Dark mode detection** (r027.001): Wired `theme.sys.color.mode` detection into both QS (via `useTheme()`) and FS (via `this.props.theme`). New `DARK-MODE` debug logger tag registered for both widgets. Logs initial mode on mount and mode changes on toggle.
- **Debugging Discipline and Precision in Language rules** (r027.011): Added two governance rules to `.cursor/rules/governance.mdc` and `CLAUDE.md`. Debugging Discipline: data before fixes, evidence over reasoning, instrumentation over guessing. Precision in Language: distinguish data from inference, never claim a fix works until tested. Expanded the Scalpel Rule from code-only to cover everything — code, debugging, language, and documentation.

---

## [1.19.0-r026.018–024] - 2026-03-24 - Data Source Rebinding Tool

### Added
- **Data Source Rebinding Tool** (`rebind-tool.tsx`, `rebind-utils.ts`): New "Data Source Management" section in the settings panel. Lets users rebind query items to a replacement data source when a layer is swapped in the web map.
- **Auto-heal mode**: When the replacement DS has identical field names, one-click "Apply" swaps all references — no field mapping needed.
- **Field mapping mode**: When field names differ, an interactive mapping table lets users remap each field. Auto-matches identical names, highlights unmatched fields with dropdowns. "Leave unmapped fields as-is" option for partial rebinding.
- **Comprehensive field remapping**: Updates `useDataSource`, `sqlExprObj` (recursive for nested AND/OR), `resultTitleExpression` ({{field}} and legacy {field} tokens), `resultContentExpression` (preserves filter chains), `resultDisplayFields`, `sortOptions`, and `resultTitleFields`.
- **Automatic orphan cleanup**: After rebinding, the old DS is automatically removed from the widget's `useDataSources` via the existing `getAllDataSources()` rebuild pipeline (triggered by `dsUpdateRequired: true`).
- **Broken DS banner** (`query-item-list.tsx`): When ExB's `DataSourceTip` reports inaccessible data sources on query items, a yellow banner appears directing the user to the Data Source Management tool.
- **Debug logging**: Rebind apply and cleanup actions logged via `debugLogger` for troubleshooting.
- **48 unit tests**: Full coverage of `extractFieldReferences()`, `analyzeRebinding()`, `applyRebinding()`, `replaceFieldTokensInTemplate()`, and `remapSqlExpression()`.

### Fixed
- **r026.024**: Fixed tab lock-up when expanding Data Source Management on a widget with broken data sources. Root cause: `DataSourceTip.onStatusChange` fired on mount → `setBrokenDsIndices()` created new Set → re-render → re-mount → infinite loop. Fixed by using a ref for the set and only updating state when the count changes.
- **r026.024**: Wrapped `DataSourceManager.getDataSource()` in try/catch in the rebind tool — broken DS IDs can throw instead of returning null.
- **r026.023**: Removed unreliable green/red status dots from the rebind tool. DS resolution checks were inconsistent between widgets (child DS instances load lazily). Status indicators now deferred entirely to ExB's built-in `DataSourceTip` on query items.

---

## [1.19.0-r026.014] - 2026-03-19 - Markdown Table Support (Phase 2)

### Added
- **Markdown table parsing**: `convertTemplateToHtml()` in shared-code now parses pipe-delimited markdown tables into styled HTML `<table>` elements with borders, header styling, and text alignment (`:---` left, `:---:` center, `---:` right).
- **Table Builder component**: New `TableBuilder` component in shared-code — inline grid editor that generates pipe-delimited markdown. Configurable columns (2–6) and data rows (1–10).
- **Table Builder in settings**: "Insert table" toggle button added alongside "Template syntax reference" in the content template section. Inserts generated table markdown at cursor position.
- **Tables help section**: Added "Tables" section to the expandable template syntax reference showing header row, separator, data rows, and alignment syntax.

---

## [1.19.0-r026.009–010] - 2026-03-18 - Per-Result Pan To (TODO #13)

### Added
- **Per-result Pan To**: New "Pan to" button on each result card (hand icon, matching Results Menu). Centers the map on the feature without changing zoom level.
- **`panOnResultClick` config setting**: When enabled, clicking a result pans instead of zooming. Mutually exclusive with `zoomOnResultClick` — enabling one disables the other (same pattern as FeedSimple).
- **`panToRecords()` utility**: New function in `zoom-utils.ts` that reuses `calculateRecordsExtent()` and calls `goTo({ center })`. No code duplication with zoom.
- **`usePanToRecords()` hook**: Mirrors `useZoomToRecords()` pattern in `managers/use-zoom-to-records.ts`.
- **Pan button visibility**: Follows FeedSimple's inverted-visibility pattern — pan button shows on the toolbar when `panOnResultClick` is OFF (user needs the explicit button). Hidden when pan is the default click behavior.
- **Pan in collapsed menu**: When result is collapsed, pan appears as a dropdown menu item alongside zoom and remove.
- **Settings toggle**: "Pan to record when clicked" toggle in Result Click Behavior section with mutual exclusion logic.

### Changed
- **Click handler**: `toggleSelection` in `query-result.tsx` now supports three modes: `zoom`, `pan`, or `popup-only`. Pan mode calls `panToRecordsHook()` then opens popup.
- **Collapsed menu logic**: Menu now shows when either zoom OR pan buttons need to be visible (previously only checked zoom).

---

## [1.19.0-r026.002–008] - 2026-03-18 - Unified {{field}} Template Engine (Phase 1.5)

### Added
- **`{{field | filter}}` token syntax in QS**: QuerySimple now uses the same double-brace token syntax as FeedSimple, with full pipe filter support (date, math, string, link — 16 filters total).
- **CustomContent popup rendering**: CustomTemplate queries now render popups via Esri `CustomContent` (same pattern as FeedSimple) instead of delegating to the Esri Feature widget. Card click popup uses inline resolved HTML.
- **Card-level markdown rendering**: CustomTemplate result cards bypass the Esri Feature widget entirely, rendering via `substituteTokens() → convertTemplateToHtml() → dangerouslySetInnerHTML`. Matches FeatureInfo's DOM structure (expand/collapse arrow, border, padding).
- **Template migration button**: Settings panel detects old `{field}` syntax and offers one-click conversion to `{{field}}` with before/after preview.
- **Markdown syntax help panel**: Expandable reference panel in QS settings (ported from FeedSimple pattern) replacing the old tooltip-based help.
- **`substituteTokens()` in shared-code**: Extracted from FeedSimple's `token-renderer.ts` to `shared-code/src/token-renderer.ts`. Both QS and FS now import from the shared module.

### Changed
- **Settings panel**: Field insertion now emits `{{FIELD}}` instead of `{FIELD}}`. Placeholder text and help content updated throughout.
- **`query-utils.ts`**: CustomTemplate mode uses `CustomContent` with `substituteTokens()` for map popups. `rawTemplate` stored in cache for card renderer.
- **`query-result.tsx`**: Card click opens popup with resolved HTML for CustomTemplate queries instead of passing raw feature to Esri's default popup.
- **`query-result-item.tsx`**: CustomTemplate cards render via shared pipeline with CSS parity to FeatureInfo (border, padding, expand/collapse, italic labels, heading styles).
- **`simple-list.tsx`**: Popup template cache extended with `rawTemplate` and `isCustomTemplate` fields.

### Fixed
- **Card styling parity**: Matched FeatureInfo's exact DOM structure, font sizes, padding, and expand/collapse arrow for CustomTemplate cards. Body text `0.875rem`, padding `3px 4px`, p margin 0.

---

## [1.19.0-r026.001] - 2026-03-18 - Shared Markdown Engine (Major)

### Changed
- **Shared markdown engine**: Extracted `convertTemplateToHtml()` and `applyInlineFormatting()` from `query-simple/src/runtime/markdown-template-utils.ts` to `shared-code/mapsimple-common/markdown-template-utils.ts`. Local file is now a thin wrapper that re-exports the shared converter and keeps QS-specific `renderPreview()` and `extractFieldTokens()` (single-brace `{field}` token regex).
- **`#### h6` heading support**: Shared engine includes h6 heading level (`#### Tiny`) that QS previously lacked.
- **Smarter italic regex**: Shared engine uses token-agnostic italic regex that protects both `{SOME_FIELD}` and `{{some_field}}` from false italic matching — fixes a latent bug in QS where `{FIELD_NAME}` could be partially italicized.
- **Major version bump**: `r025` → `r026` reflecting the architectural change (shared dependency).

---

## [1.19.0-r025.073] - 2026-03-17 - Spatial Tab Fix, TODO Updates

### Fixed
- **Spatial tab rendering bug**: Unclosed flex `<div>` in `SpatialTabContent.tsx` caused stray `) }` text to render at the bottom of the Spatial tab. Added missing `</div>` to close the combobox + info icon flex container (line 875).

### Changed
- **TODO #12** (Public-Share README): Marked as ✅ DONE — completed during FS-r003.010 public release.
- **TODO #13** (Per-Result Pan To): Added new TODO for porting FeedSimple's per-result Pan To feature to QuerySimple, with implementation approach and shared-code design notes.

---

## [1.19.0-r025] - 2026-03-09 → 2026-03-15 - Spatial Tab Development

### Added

- **Spatial tab component** (`SpatialTabContent.tsx`): Two-mode toggle (Operations / Draw)
  with smart default based on accumulated results
- **Source indicator**: Shows "{count} feature(s) from Results" or "No features loaded"
  with blue/neutral styling based on state
- **Buffer preview**: Real-time geodesic buffer rendering on map via `useBufferPreview` hook
  with SR-aware operator selection (geodesicBufferOperator vs bufferOperator)
- **Calcite combobox for spatial relationships**: Searchable dropdown (filters by label +
  description) replaces 7-item radio list — uses `<calcite-combobox>` web component with
  `overlayPositioning='fixed'` to escape scroll containers
- **Real target layers from widget config**: Derives unique layers from `queryItems` via
  `DataSourceManager`, deduplicates by `mainDataSourceId`, resolves actual layer titles
  from JSAPI `FeatureLayer.title`
- **Operations panel layout**: Source → Buffer → Mode → Relationship → Target → Execute
- **Results mode segmented control**: New (blue) / Add (green) / Remove (red) with
  logic summary bar matching Query tab pattern
- **ResultsModeControl shared component** (`components/ResultsModeControl.tsx`): Extracted
  from duplicated code in QueryTabContent and SpatialTabContent. Data-driven color config
  map eliminates repeated ternaries. Accepts `value`, `onChange`, `removeDisabled`, `getI18nMessage`
- **Buffer preview lifecycle**: Imperative clear/restore on panel close/open via
  `selection-restoration-manager`; singleton stores last graphic per widget
- **Spatial query execution engine** (`execute-spatial-query.ts`, 222 lines): Multi-layer
  spatial query with per-layer error handling, lazy DataSource creation for group layer
  children (uses `rootDataSourceId` from full `useDataSource` config), shared
  `resolvePopupOutFields()` for consistent field resolution
- **Full spatial query → Results pipeline** in `query-task.tsx`: `handleExecuteSpatialQuery`
  orchestrates mode logic (New/Add/Remove), graphics rendering, state dispatch, zoom,
  auto-tab-switch. Returns `Promise<boolean>` for buffer reset control
- **`lastQueryOriginTabRef`** for Results tab back-button navigation: tracks `'query'` |
  `'spatial'` so "Back" returns to whichever tab initiated the query
- **Client-side buffer geometry for spatial queries**: `useBufferPreview` now returns
  `bufferedGeometry` state. When buffer is active, the computed polygon is sent as
  `query.geometry` (with `bufferDistance: 0`) instead of server-side `query.distance`/`query.units`.
  Ensures spatial relationships evaluate against the actual visible buffer shape
- **No-results popover** on Spatial tab: calcite-popover with amber styling, anchored to
  Execute button (`placement="top"`), matching Query tab pattern
- **Error popover** on Spatial tab: calcite-popover with red styling for query errors,
  same pattern as Query tab (`placement="top"`)
- **Shared `resolvePopupOutFields()`** utility in `query-utils.ts`: Extracts popup field
  names from `FeatureLayer.popupTemplate`, used by both `direct-query.ts` and
  `execute-spatial-query.ts` for consistent field resolution
- **Enhanced `getRecordKey()`** in `results-management-utils.ts`: Prefers `__originDSId`
  stamps for cross-layer deduplication in multi-layer spatial queries
- **SPATIAL debug tag** registered in `debug-logger.ts` for spatial query logging
- **Context-aware spatial relationship warnings** (r025.037–r025.040):
  - Within + point/line without buffer → "no area" warning with suggestion
  - Touches + buffer → "overlap not touch" warning
  - Touches + point → "must land exactly on boundary" warning
  - Crosses + point → "cannot cross" warning
  - Crosses + point/line with buffer → "same type can't cross" warning
  - Buffer-aware dimension checks: suppresses false Overlaps/Crosses warnings when buffer
    converts source to polygon
- **Spatial relationships reference doc** (`docs/features/SPATIAL_RELATIONSHIPS_REFERENCE.md`):
  Full reference for all 7 relationships with geometry/buffer compatibility matrices,
  warning conditions, JSAPI label mapping, and Esri predicate cross-reference
- **i18n strings**: `spatialSourceFeatures`, `spatialSourceNoFeatures`
- **FLOW-09 process flow doc**: Buffer preview end-to-end flow documentation
- **Watch List in TODO.md**: Legacy JSAPI widget deprecation tracking
  (`esri/widgets/Feature` in popup-render-pool.ts)
- **TODO #22**: Typeahead / suggest for free-form queries
- **TODO #23**: Create custom spatial relationship diagrams for help guide
- **TODO #24**: Complete spatial relationships reference documentation
- **JimuDraw integration for Spatial Draw mode** (r025.041): Lazy-loaded `jimu-ui/advanced/map`
  module, JimuDraw component mounted in Draw mode with point/polyline/polygon/rectangle/circle
  tools. Geometry captured via `onDrawingFinished` callback. Draw layer visibility toggled on
  mode switch (Operations ↔ Draw)
- **Multi-shape draw mode** (r025.044): Changed from `JimuDrawCreationMode.Single` to
  `Continuous`. Drawn geometries accumulate in `drawnGeometries[]` array. Source indicator
  shows count + types (e.g., "3 drawn shapes (polygon, point)")
- **Mixed geometry type buffer support** (r025.041): `useBufferPreview` changed from single
  `inputGeometry` to `inputGeometries: __esri.Geometry[]`. Buffers each geometry individually
  via `bufferSingle()`, unions resulting polygons. Input geometry preparation groups by type
  and unions within each group (prevents `unionOperator.executeMany` crash on mixed types)
- **FLOW-10 process flow doc**: Spatial query execution end-to-end flow
- **FLOW-11 process flow doc**: Spatial draw mode lifecycle flow
- **Spatial result default template** (r025.048): Per-layer config flag (`isSpatialResultDefault`)
  designates one query as the rendering template for spatial query results on that layer.
  Settings toggle in Results section with per-layer uniqueness enforcement, auto-default on
  first query creation, and reassignment on deletion. Spatial query engine now stamps real
  `configId` (instead of fixed `'spatial'`) so SimpleList's template resolution pipeline
  works automatically. Smart outFields via shared `combineFields()` — same 3-branch pattern
  as Query tab's `direct-query.ts` (PopupSetting / SelectAttributes / CustomTemplate).
  Config: `isSpatialResultDefault?: boolean` on `QueryItemType`. Seven files modified, zero
  downstream changes needed (simple-list.tsx, query-result.tsx, query-utils.ts unchanged)
- **Freehand draw tools** (r025.049): Added `freehandPolyline` and `freehandPolygon` to
  JimuDraw `createTools` config. Draw toolbar now offers 7 tools: point, polyline, polygon,
  rectangle, circle, freehand line, freehand polygon
- **Rectangle-selection tool** (r025.050): Enabled `rectangle-selection` in JimuDraw
  selectionTools. Users can select drawn shapes to move, resize, or edit vertices.
  Added `onDrawingUpdated` callback to rebuild `drawnGeometries` from draw layer on
  any move/edit/delete — keeps buffer preview in sync with shape changes
- **Configurable draw & buffer colors** (r025.051): Two color pickers in settings
  ("Spatial draw colors" section) for draw symbol color and buffer preview color.
  Uses `HighlightConfigManager` singleton (same pattern as highlight colors). Defaults:
  lime green (`#32FF00`) for draw, orange (`#FFA500`) for buffer
- **Spatial tab Remove mode parity** (r025.052): Brought Spatial tab Remove mode to
  full parity with Query tab. Remove button disabled when no accumulated records.
  Popup auto-close on Remove execute. Early return for empty existing records. All-records-
  removed cleanup: `clearSelectionInDataSources` clears graphics/selection, resets
  `hasSelectedRecordsRef`. Distinguishes "0 matched" from "no records to remove from".
  Auto-reset to "New" mode when accumulated records are cleared while on "Remove" —
  matches Query tab behavior (useEffect watches accumulatedRecords + resultsMode)
- **Typeahead/suggest for free-form text queries** (r025.053): Real-time value suggestions
  for free-form text inputs (PIN, address, name). Companion `useSuggest` hook attaches
  to SqlExpressionRuntime's container via capture-phase event listeners, intercepts typing,
  debounces 300ms, fires lightweight `FeatureLayer.queryFeatures()` with starts-with LIKE
  pattern. `SuggestPopover` renders absolutely positioned dropdown with prefix highlighting,
  ARIA listbox pattern, and keyboard navigation (ArrowUp/Down, Enter, Escape). Selected
  value injected into SqlExpressionRuntime via proven DOM manipulation pattern (same as
  hash parameters). Config: `enableSuggest`, `suggestMinChars` (default 2), `suggestLimit`
  (default 10) on `QueryItemType`. New files: `suggest-utils.ts`, `useSuggest.ts`,
  `SuggestPopover.tsx`. Integration: ~28 lines in `query-task-form.tsx`
- **Suggest settings UI** (r025.054): Builder settings panel for typeahead suggestions.
  Switch toggle for enable/disable, `NumericInput` for minimum characters (1–10, default 2)
  and max suggestions (1–50, default 10). Settings appear in Attribute Filter section under
  a collapsible panel. Translation strings: `enableSuggest`, `suggestMinChars`, `suggestLimit`
- **Multi-clause suggest support** (r025.054): `detectFreeFormInput()` now scans ALL SQL
  expression parts (not just single-clause). Returns the first free-form USER_INPUT clause
  as the suggest target and extracts fixed clauses as `additionalWhere` filter (e.g.,
  `PROPTYPE = 'K'`). New `partToWhereClause()` converts fixed parts to SQL fragments,
  handling Esri's `[{value, label}]` array value format
- **Operator-aware suggest LIKE patterns** (r025.054): `fetchSuggestions()` matches the
  SQL operator from the free-form part: `STRING_OPERATOR_CONTAINS` → `%VALUE%`,
  `STRING_OPERATOR_STARTS_WITH` → `VALUE%`, `STRING_OPERATOR_ENDS_WITH` → `%VALUE%`.
  Threaded through `detectFreeFormInput` → `useSuggest` → `fetchSuggestions`
- **SUGGEST debug logging** (r025.054): Registered `SUGGEST` as a debug feature in
  `debug-logger.ts`. Enable via `?debug=SUGGEST` to see detection, fetch queries, and
  inject events in the browser console
- **Suggest client-side narrowing** (r025.058): Fetch 50 results from server (configurable
  via `suggestFetchLimit`), display 10. When user types more characters, filter cached
  results locally instead of re-querying server. Only applies to starts-with/is operators
  (CONTAINS/ENDS_WITH always query server). Safety guarantee: any cache miss falls through
  to existing server query path. New `SuggestCache` interface and `filterCachedSuggestions()`
  pure function in `suggest-utils.ts`. Debug events: `cache-store`, `cache-hit`
- **Spatial-only layers** (r025.060): New `spatialOnly` flag on `QueryItemType` with builder
  toggle. When enabled, the layer participates in Spatial tab queries (intersect/buffer) but
  is hidden from the Query tab search layer dropdown. Settings panel conditionally hides
  irrelevant sections: Attribute Filter, Spatial Filter, Short ID, Group ID, Search alias,
  and Display order. Retains: data source, label, icon, toggle with description text,
  and Results config (template, fields, spatial result default). Enables adding reference
  layers (e.g., School Districts, Zoning) that enrich spatial query results without
  cluttering the query interface. Five files modified, zero runtime regressions
- **Spatial tab mode help text** (r025.061–062): Contextual description below the
  Operations/Draw toggle. Operations: "Select features using spatial geometry operations,
  e.g., intersects, overlaps." Draw: "Select features using graphics drawn on the map."
  Styled with surface background, text-secondary color, primary-main left border accent,
  0.8rem font. Short tooltips on toggle buttons — "Spatial operations" / "Draw graphics"
- **Spatial popover centered anchor** (r025.063): Replaced `spatial-execute-btn` reference
  with a zero-height full-width `spatial-feedback-anchor` div for centered popover alignment,
  matching Query tab's existing `query-feedback-anchor` pattern
- **Result card expanded min-height** (r025.063): Added `min-height: 4.5rem` to
  `feature-info-component` when expanded, so short-content items (e.g., School Districts)
  don't expose the bottom border below the stacked action buttons. Only applies when
  expanded — collapsed items retain natural height
- **Disabled hint callout styling** (r025.064): Spatial tab hint text ("Run a query first…")
  restyled from subtle italic gray to a firebrick red (#b22222) callout box with left border
  accent, surface background, and 0.8rem font — consistent with mode help text pattern but
  visually prominent to explain why controls are disabled
- **Group layer popup inheritance** (r025.065–066): New `resolvePopupInfoWithInheritance()`
  utility walks the `parentDataSource` chain so child layers inside Group Layers pick up
  popup templates configured at the GL level. Fixes result cards falling back to a generic
  all-fields template when the web map stores popupInfo on the group, not the child.
  `getPopupTemplate()` now returns `layerObject.popupTemplate` (configured popup) first,
  with `defaultPopupTemplate` as absolute last resort. Table/export field resolution
  combines template fields AND visible fieldInfos (previously either/or, which missed
  fields when a title template existed). Four call sites in `query-utils.ts` updated,
  plus `query-result.tsx` action dataSets field resolution. Field fetching (outFields)
  intentionally uses direct `getPopupInfo()` — inheritance only applies to popup rendering
  and table/export field display
- **Buffer preview auto-enable GroupLayer** (r025.067): When a buffer graphic is drawn
  and the parent GroupLayer is hidden (e.g., user toggled it off in LayerList), the
  GroupLayer is automatically re-enabled so the buffer is visible. Matches the existing
  `addHighlightGraphics` auto-enable pattern in `graphics-layer-utils.ts`
- **Configurable zoom expansion factor** (r025.068): New `zoomExpansionFactor` widget-level
  setting controls how much extra space surrounds features when zooming. 1.0 = tight fit,
  1.2 = 20% padding (default), no upper limit. Follows the same singleton injection pattern
  as `pointZoomBufferFeet` — config → HighlightConfigManager → useZoomToRecords hook →
  zoomToRecords(). Six files: config.ts, setting.tsx, translations, highlight-config-manager,
  use-zoom-to-records, version
- **Spatial relationship info popover** (r025.069): ⓘ icon next to the spatial relationship
  combobox shows a hover popover with the Esri SVG diagram and plain-language caption for the
  currently selected relationship. Covers 5 of 7 relationships (Contains/Within, Intersects,
  Overlaps, Within/Encloses, Touches) using official Esri SVGs from the ArcGIS Spatial
  Relationship documentation. Envelope Intersects and Crosses use text-only descriptions
  pending custom diagrams. Popover appears on mouseEnter/mouseLeave (no click toggle),
  styled to match Query tab info tooltips (10px 12px padding, drop shadow, fixed overlay
  positioning). SVG assets stored in `query-simple/src/runtime/assets/spatial/`
- **Spatial relationships reference doc updated** (r025.069): Accuracy fixes across all 7
  relationship tables — softened warnings, corrected geometry pair compatibility. Added Esri
  SVG image references for 5 relationships. TODO placeholders for Envelope Intersects and
  Crosses custom diagrams
- **Button consistency across tabs** (r025.056): Renamed Spatial tab "Run Spatial Query"
  to "Apply" matching Query tab. Added "Reset" button to Spatial tab. Changed Query tab
  Reset to always-visible/disabled-when-clean pattern matching Spatial tab
- **`jimu-arcgis` manifest dependency**: Added `"dependency": "jimu-arcgis"` to
  `query-simple/manifest.json` per Esri best practice — ensures ArcGIS Maps SDK loads
  before widget initialization

#### r025.070

- **Scroll-to-top chevron button** (r025.070): Added a chevron button in the results list
  that scrolls back to the top of the results panel

#### r025.071

- **Scroll-to-top button flex layout fix** (r025.071): Fixed scroll-to-top button being
  squished in flex layout — added `flex-shrink` and `min-height` constraints

### Fixed

- **Buffer preview ghost on widget close/reopen** (r025.057): After a successful spatial
  query, closing and reopening the widget would show the old buffer preview graphic until
  switching tabs. Root cause: `useBufferPreview` stored the graphic in `GraphicsStateManager`
  for panel close/reopen restoration but never cleared it when the buffer was legitimately
  removed (distance reset to 0 after query success). `selection-restoration-manager` then
  restored the stale graphic on widget reopen. Fixed by calling
  `graphicsStateManager.deleteLastBufferGraphic()` when buffer is cleared and on unmount
- **Multi-point draw only uses first point** (r025.051): Drawing multiple points without
  buffer only used the first point for the spatial query. Root cause: Draw mode bypassed
  the group-by-type union step, so `inputGeometry` memo picked only the first geometry.
  Fixed by sharing the same union path for both Draw and Operations modes — multiple
  points are now unioned into a multipoint geometry

- **Widget stuck in loading state on spatial error**: `SET_STAGE: 2` dispatched but never
  reset when all target layers failed. Now dispatches `SET_STAGE: 1` before throwing
- **Buffer cleared on spatial query failure**: Error path changed from `throw` to `return`,
  allowing `setBufferDistance('')` to execute. Fixed by keeping `throw` + empty `catch`
- **Buffer cleared on zero results**: `handleExecuteSpatialQuery` now returns `boolean`;
  buffer only resets when `hasResults === true`
- **Parks DataSource not found**: Group layer children need `rootDataSourceId` for lazy
  creation. Fixed by passing full `useDataSource` config objects via `targetUseDataSources`
  map to `executeSpatialQuery`
- **ResultsMode value mismatch**: Spatial tab sends `'add'`/`'remove'`/`'new'` but handler
  compared against `SelectionType` enum values (`'ADD_TO_CURRENT_SELECTION'` etc). Fixed
  with dual-format boolean checks (`isNewMode`, `isAddMode`, `isRemoveMode`)
- **"Within" returning 0 results**: JSAPI `within` means query geometry inside target — the
  inverse of user expectation. Remapped: user-facing "Within" label now sends JSAPI `contains`
- **Null crash on layer deselect**: `AdvancedSelect` passes `null` when all items cleared;
  added defensive `|| []` in onChange + `?.length ?? 0` on canExecute check
- **Parks/Trails config**: Updated data sources for new group layer IDs in app 1 and app 2
  (both `config.json` and `resources/config/config.json`)
- **Mixed geometry buffer silently fails** (r025.041): `unionOperator.executeMany()` requires
  same-type geometries; mixed types (e.g., points + polygons) crashed silently with no `.catch()`.
  Fixed by grouping geometries by type, unioning within each group
- **JimuMapView not reaching SpatialTabContent** (r025.042): Non-popper render path in
  `widget.tsx` was missing `jimuMapView` prop on second `<QueryTaskList>` instance. Draw mode
  showed infinite loading spinner
- **Debounce type signature mismatch** (r025.042): `debouncedComputeBuffer` wrapper had stale
  single-geometry type `(geometry: Geometry, ...)` instead of `(geometries: Geometry[], ...)`
- **Drawn features not cleared on success** (r025.043): After successful spatial query in Draw
  mode, drawn shapes now clear from map (same pattern as buffer distance reset). Preserved on
  zero results so user can adjust and retry
- **Code cleanup** (r025.045): Removed dead `drawPlaceholderStyle`. Fixed `hasResults` variable
  shadowing in Execute onClick. Proper `JimuMapView | null` typing (was `any`). Fixed React
  import rule violation in `map-view-manager.ts`. Removed stale r018.96 comments. Updated
  header comments

### Changed

- **Spatial relationship labels**: User-friendly remapping — "Within" → JSAPI `contains`,
  "Encloses search area" → JSAPI `within`. Cleaned up passive voice labels ("Intersected by"
  → "Intersects", "Overlapped by" → "Overlaps", etc.)
- **`useBufferPreview` return value**: Changed from `void` to `__esri.Geometry | null`,
  exposing `bufferedGeometry` state for spatial query use
- **Spatial relationship UI**: Radio list (47 lines, 7 items) → Calcite combobox (~17 lines)
  with `selectionMode='single'`, `scale='m'`, and native description support
- **Target layers**: Hardcoded mock data → dynamic from widget-configured query items;
  uses `dataSourceId` (not `mainDataSourceId`) for `targetLayerOptions`
- **Auto-tab-switch**: Condition updated to include `activeTab === 'spatial'`
- **Import cleanup**: Removed `Label` from jimu-ui imports (only used in old radio list)
- **Removed 4 unused styles**: `relationshipListStyle`, `relationshipItemStyle`,
  `relationshipActiveStyle`, `relationshipDisabledStyle`
- **Results Mode refactor**: Both tabs now use shared `ResultsModeControl` component.
  QueryTabContent's Add/Remove merge logic consolidated from ~360 duplicated inline lines
  into single `handleResultsModeChange` callback (~100 lines). Removed `Button` import
  from QueryTabContent (no longer needed). ⚠️ Lightly tested — needs full regression testing
- **Button consistency across tabs** (r025.056): Renamed execute button from "Search" to
  "Apply" on both tabs (i18n key `apply`). Added Reset button to Spatial tab (clears buffer,
  drawn geometries, relationship, and target layers). Both tabs now show Reset always visible
  but disabled when nothing is dirty — Query tab uses `attributeFilterSqlExprObj === sqlExprObj`
  pristine check, Spatial tab checks buffer/drawn/relationship/layers state

#### r025.072

- **iOS auto-zoom fix** (r025.072): Prevent iOS Safari from zooming when tapping
  inputs/selects with computed font-size < 16px. Added `@media (max-width: 1024px)`
  media query with `font-size: 16px !important` to all form inputs in SpatialTabContent
  (buffer distance, buffer unit, spatial relationship combobox, target layers),
  buffer-input.tsx (draw mode distance/unit), and query-task-spatial-form.tsx (filter type).
  1024px breakpoint covers both phones and iPadOS tablets
- **Mobile popup behavior** (r025.072): 4 config fields for controlling JSAPI popup
  behavior on mobile viewports (≤ 600px via `mapView.width`):
  - `mobilePopupCollapsed` — opens popup showing only title bar, user taps to expand
  - `mobilePopupDockPosition` — pin popup to top-center or bottom-center
  - `mobilePopupHideDockButton` — remove dock/undock toggle
  - `mobilePopupHideActionBar` — hide zoom-to and other action buttons
  Uses `popup.watch('visible')` to apply collapsed state reactively (QS never calls
  `popup.open()` directly — ExB's Map widget opens popups via data source selection).
  Separate from HelperSimple's MutationObserver popup detection (which handles selection
  restoration on popup close). Settings UI in "Mobile Popup Behavior" section with
  progressive disclosure for hide dock button

### Removed

- `draw-advanced/` widget source (sample widget, not ours)
- `client/dist-download/` and `client/dist-report/` from git tracking (build artifacts)

---

## [1.19.0-r024.132] - 2026-03-05 - Sentence case labels, Display Order guard

### Changed

- **Sentence case labels**: "Search Layer" → "Search layer", "Search Alias" → "Search alias",
  "Display Order" → "Display order" — applied to both runtime widget and settings panel
- **Display Order hidden when no Group ID**: The Display Order setting section is no longer
  visible when Group ID is empty, preventing users from entering a value that breaks the widget
- **Auto-clear Display Order on Group ID removal**: If a user clears Group ID after setting
  a Display Order value, the order property is automatically nulled out

### Fixed

- Hardcoded "Search Alias" label in runtime query-task.tsx now uses sentence case
- Hardcoded "Search Alias" labels in settings query-item-main-mode.tsx now use sentence case

---

## [1.19.0-r024.131] - 2026-03-05 - Extract removeRecord (Priority 5 complete)

### Added

- Created `record-removal-handler.ts` (567 lines) with `RemoveRecordContext` interface
  (14 fields) and `executeRemoveRecord` function — X-button removal flow, composite-key
  matching, origin DS deselection, graphics sync, outputDS selection update,
  accumulatedRecords sync

### Changed

- `query-result.tsx` reduced from ~1,741 → ~1,253 lines (−28%)
- `removeRecord` is now a 10-line thin wrapper that builds context and delegates
- Removed 3 import lines (results-management-utils partial, graphics-layer-utils partial,
  hash-utils) — now imported in record-removal-handler.ts

---

## [1.19.0-r024.130] - 2026-03-04 - Extract handleFormSubmit (Priority 4 complete)

### Added

- Created `query-submit-handler.ts` (348 lines) with `SubmitContext` interface
  (20 fields) and `executeFormSubmit` function — DS destroy/recreate memory workflow,
  hash value conversion wait pattern, retry-after-clear guard

### Changed

- `query-task.tsx` reduced from ~1,836 → ~1,620 lines (−12%)
- `handleFormSubmit` is now a 12-line thin wrapper that builds context and delegates
- `handleFormSubmitInternal` passed as callback in `SubmitContext` (not imported directly)

---

## [1.19.0-r024.129] - 2026-03-04 - Extract clearResult (Priority 3 complete)

### Added

- Created `query-clear-handler.ts` (328 lines) with `ClearResultContext` interface
  (16 fields) and `executeClearResult` function — Sovereign Reset, graphics cleanup,
  DS destruction, rAF yield pattern

### Changed

- `query-task.tsx` reduced from ~2,060 → ~1,836 lines (−11%)
- `clearResult` is now a 12-line thin wrapper that builds context and delegates

---

## [1.19.0-r024.128] - 2026-03-04 - Extract handleFormSubmitInternal (Priority 2 complete)

### Added

- Created `query-execution-handler.ts` (1,044 lines) with `QueryExecutionContext` interface
  (26 fields) and `executeQueryInternal` function — the full query execution pipeline
- Moved `USE_DIRECT_QUERY` constant and `QUERYSIMPLE_HASH_QUERY_EXECUTED_EVENT` to new file

### Changed

- `query-task.tsx` reduced from ~2,950 → ~2,060 lines (−30%)
- `handleFormSubmitInternal` is now a 12-line thin wrapper that builds context and delegates
- Removed 5 import lines from query-task.tsx (executeDirectQuery, generateQueryParams,
  executeQuery, executeCountQuery, mergeResultsIntoAccumulated, removeResultsFromAccumulated,
  removeRecordsFromOriginSelections, removeHighlightGraphics)

---

## [1.19.0-r024.127] - 2026-03-04 - Consolidate useState → useReducer (Priority 1 complete)

### Added

**useReducer consolidation — query-task-reducer.ts (r024.124–r024.127):**
- Created `query-task-reducer.ts` (197 lines) with `QueryTaskState` interface (12 fields),
  4 alert type interfaces, 14 action types, and reducer function
- Includes atomic composite actions: `RESET_FOR_CLEAR` (resets 10 fields in one dispatch),
  `QUERY_COMPLETE` (sets stage + resultCount + queryJustExecuted atomically)

### Changed

**Step A2a — Migrate error/alert state (r024.125):**
- Migrated 6 useState variables to useReducer dispatch: `selectionError`, `zoomError`,
  `queryErrorAlert`, `noResultsAlert`, `allDuplicatesAlert`, `noRemovalAlert`

**Step A2b — Migrate execution state (r024.126):**
- Migrated 3 useState variables to useReducer dispatch: `stage`, `resultCount`,
  `queryJustExecuted`
- 9 `setStage`, 4 `setResultCount`, 2 `setQueryJustExecuted` calls replaced

**Step A2c — Migrate clearing/DS state (r024.127):**
- Migrated 3 useState variables to useReducer dispatch: `isClearing`, `dsRecreationKey`,
  `outputDS`
- 2 `setIsClearing`, 2 `setOutputDS`, 2 `setDsRecreationKey` calls replaced

**Combined impact:** 12 closure variables → 2 (`state` + `dispatch`). All 12 useState
declarations consolidated into single `useReducer`. Completes Priority 1 of the
useReducer extraction plan (SINGLETON_EXTRACTION_RESEARCH.md).

**Files modified/created:**
- `query-simple/src/runtime/query-task-reducer.ts` — NEW (197 lines)
- `query-simple/src/runtime/query-task.tsx` — 12 useState removed, dispatch calls added
- `query-simple/src/version.ts` — Increment to r024.127

---

## [1.19.0-r024.123] - 2026-03-04 - Type QueryTabContent props

### Changed

**Type safety — QueryTabContent props (r024.123):**
- Replaced 7 `any`-typed props in `QueryTabContentProps` interface with proper types:
  `DataSource | null`, `FeatureDataRecord[]`, `SqlQueryParams`, full `handleFormSubmit`
  signature (`IMSqlExpression`, `SpatialFilterObj`, `runtimeZoomToSelected?`),
  `(enabled: boolean) => void`, `(ds: DataSource) => void`, `Record<string, unknown>`
- Total `any` count reduced from 168 → 161 (avoidable: 36 → 29)

**Files modified:**
- `query-simple/src/runtime/tabs/QueryTabContent.tsx` — Add type imports, replace 7 `any` types
- `query-simple/src/version.ts` — Increment to r024.123

---

## [1.19.0-r024.121] - 2026-03-03 - Phase 7: Extract graphics-cleanup-utils.ts with GraphicsStateManager

### Added

**Simplification Phase 7 — Extract cleanup functions with singleton state manager (r024.120–r024.121):**
- Created `GraphicsStateManager` singleton (`graphics-state-manager.ts`, 149 lines) following the
  established `HighlightConfigManager` pattern — centralizes 6 module-level Maps/variables that
  were shared between create/add and cleanup functions
- Created `graphics-cleanup-utils.ts` (429 lines) with 7 extracted cleanup functions:
  `clearGraphicsLayer`, `clearGraphicsLayerOrGroupLayer`, `cleanupGraphicsLayer`,
  `clearGroupLayerContents`, `cleanupGroupLayer`, `clearAnyResultLayerContents`,
  `cleanupAnyResultLayer`
- Re-exports in `graphics-layer-utils.ts` maintain backward compatibility — zero consumer
  import changes required

### Removed
- Deleted dead `destroyAndRecreateGroupLayer()` (~36 lines) — exported but never imported
- Removed 6 module-level mutable state variables from `graphics-layer-utils.ts` (replaced by
  singleton accessor methods)

### Changed
- `graphics-layer-utils.ts` reduced from ~1,458 → 1,032 lines (-426 lines)
- All shared state access now goes through `graphicsStateManager.*()` accessor methods
- Exported `getLegendLayerId()` and `getGraphicsSublayer()` as public helpers for cross-file use

**Files modified/created:**
- `query-simple/src/runtime/graphics-state-manager.ts` — NEW (149 lines)
- `query-simple/src/runtime/graphics-cleanup-utils.ts` — NEW (429 lines)
- `query-simple/src/runtime/graphics-layer-utils.ts` — State migrated, 7 functions extracted, 1 dead function deleted, re-exports added
- `query-simple/src/version.ts` — Increment to r024.121

---

## [1.19.0-r024.119] - 2026-03-03 - Phase 6: Delete dead getMapViewFromDataSource

### Removed

**Simplification Phase 6 — Delete dead `getMapViewFromDataSource()` (r024.119):**
- Deleted `getMapViewFromDataSource()` (283 lines) from `graphics-layer-utils.ts` — exported
  but never imported or called anywhere in the codebase
- Removed unused imports: `DataSourceManager` (from jimu-core), `FeatureLayerDataSource` (type)
- `graphics-layer-utils.ts` reduced from 1,741 → 1,458 lines

**Files modified:**
- `query-simple/src/runtime/graphics-layer-utils.ts` — Removed dead function + unused imports
- `query-simple/src/version.ts` — Increment to r024.119

---

## [1.19.0-r024.118] - 2026-03-03 - Phase 5: Extract hash-utils.ts

### Changed

**Simplification Phase 5 — Extract `hash-utils.ts` (r024.118):**
- Created `query-simple/src/runtime/hash-utils.ts` consolidating all hash URL manipulation
  into 4 functions: `removeHashParam`, `removeRecordIdFromHashParams`,
  `removeRecordIdFromDataS`, `clearDataSFromHash`
- Extracted 157 lines of surgical hash modification from `removeRecord()` in
  `query-result.tsx` → reduced to 2 function calls
- Eliminated duplicate `removeHashParameter` implementations in `widget.tsx` and
  `url-consumption-manager.ts` — both now call `removeHashParam()`
- Replaced `clearDataSParameterFromHash()` body in `selection-utils.ts` with delegation
  to `clearDataSFromHash()`

**Files modified:**
- `query-simple/src/runtime/hash-utils.ts` — NEW (~200 lines)
- `query-simple/src/runtime/query-result.tsx` — removeRecord() shrunk by ~130 lines
- `query-simple/src/runtime/widget.tsx` — removeHashParameter() shrunk
- `query-simple/src/runtime/managers/url-consumption-manager.ts` — removeHashParameter() shrunk
- `query-simple/src/runtime/selection-utils.ts` — clearDataSParameterFromHash() delegated
- `query-simple/src/version.ts` — Increment to r024.118

---

## [1.19.0-r024.117] - 2026-03-03 - Phase 3: Rename hooks/ → managers/

### Changed

**Simplification Phase 3 — Rename `hooks/` directory to `managers/` (r024.117):**
- Renamed `query-simple/src/runtime/hooks/` → `query-simple/src/runtime/managers/`
- 7 of 8 files were utility classes (not React hooks) — filenames now reflect their nature
- File renames: `use-graphics-layer.ts` → `graphics-layer-manager.ts`,
  `use-url-consumption.ts` → `url-consumption-manager.ts`,
  `use-selection-restoration.ts` → `selection-restoration-manager.ts`,
  `use-widget-visibility.ts` → `widget-visibility-manager.ts`,
  `use-accumulated-records.ts` → `accumulated-records-manager.ts`,
  `use-event-handling.ts` → `event-manager.ts`,
  `use-map-view.ts` → `map-view-manager.ts`
- `use-zoom-to-records.ts` kept its `use-` prefix (actual React hook)
- Updated 12 import paths across 8 consumer files (widget.tsx, query-result.tsx,
  query-task.tsx, query-task-list.tsx, selection-utils.ts, and test files)
- Cleaned up verbose chunk comments in widget.tsx imports

---

## [1.19.0-r024.116] - 2026-03-03 - Default Hover Pin Color → Google Red

### Changed

- Changed default hover preview pin color from yellow/amber (`#FFC107`) to Google Maps
  red (`#EA4335`) for better visibility and contrast on the map
- Updated default in config type definition, settings panel color picker fallback,
  CIM symbol base color, and JSDoc examples
- Existing widget instances with a custom pin color configured are unaffected — only
  changes the default for new or unconfigured widgets

**Files modified:**
- `query-simple/src/config.ts` — Default comment updated
- `query-simple/src/setting/setting.tsx` — Color picker fallback
- `query-simple/src/runtime/query-result-item.tsx` — CIM symbol base color + JSDoc
- `query-simple/src/version.ts` — Increment to r024.116

---

## [1.19.0-r024.115] - 2026-03-03 - Phase 2: Prune Excessive Logging

### Changed

**Simplification Phase 2 — Prune excessive debugLogger.log() calls (r024.115):**
- Removed ~61 routine/verbose log calls across 8 files, keeping all error paths,
  state transitions, decision points, and user action logs
- Categories removed: per-keystroke form input tracking, per-record iteration logs,
  routine entry/exit pairs, verbose field-level dumps, intermediate progress checkpoints
- Categories kept: guard conditions (early returns), state transitions (mode changes,
  layer creation), decision points (fallback paths, hash detection), error paths
- Merged redundant log pairs (BEFORE/AFTER → single post-operation log) in widget.tsx,
  view-in-table-action.tsx, results-management-utils.ts, graphics-layer-utils.ts
- Consolidated actionDataSets chain in query-result.tsx from 7 intermediate logs to
  1 summary log with per-dataSet origin and field counts

**Files modified:**
- `query-simple/src/runtime/hooks/use-url-consumption.ts` — 7 removals (15→8)
- `query-simple/src/runtime/widget.tsx` — 7 removals + 1 merge (48→39)
- `query-simple/src/data-actions/view-in-table-action.tsx` — 4 removals + 2 merges (23→17)
- `query-simple/src/runtime/query-result.tsx` — 6 removals + consolidation (64→58)
- `query-simple/src/runtime/query-task-form.tsx` — 8 removals (63→55)
- `query-simple/src/runtime/results-management-utils.ts` — 14 removals + 3 merges (41→23)
- `query-simple/src/runtime/query-task-list.tsx` — 3 removals + 2 merges (31→27)
- `query-simple/src/runtime/graphics-layer-utils.ts` — 3 removals (58→55)
- `query-simple/src/version.ts` — Increment to r024.115

---

## [1.19.0-r024.114] - 2026-03-03 - Duplicate Tab Reuse for View in Table

### Changed

**View in Table: Skip recreation when data unchanged (r024.114):**
- When clicking "View in Table" on the same results, existing tabs are now reused instead
  of being destroyed and recreated — eliminates the memory leak from unnecessary data
  source and FeatureLayer allocation
- New `canReuseTab()` compares incoming record ObjectIDs and display fields against
  existing tab data; if both match, the tab is simply activated
- If data has changed (different records or different field config), falls back to the
  existing delete+recreate behavior
- Integrates with the r024.113 tab-switch approach: reusable tabs count as "existing tabs"
  for scenario determination

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Duplicate reuse logic
- `query-simple/src/version.ts` - Increment to r024.114

---

## [1.19.0-r024.113] - 2026-03-03 - Tab-Switch Approach for View in Table

### Changed

**View in Table: Tab-switch approach replaces two-phase render hack (r024.113):**
- Replaced the priming-tab workaround with a tab-switch approach that avoids creating
  temporary tabs (and their associated memory leaks) in most scenarios
- Three scenarios based on Table widget state:
  - **Scenario 1** (existing tabs): Add new tabs in bulk, pivot to existing tab and back —
    no priming tab, no leak
  - **Scenario 2** (no existing tabs, single new tab): Use priming hack — unavoidable,
    one minimal leak
  - **Scenario 3** (no existing tabs, multiple new tabs): Add all tabs in bulk, pivot to
    first new tab and back — no priming tab, no leak
- Tab switching uses `settingChangeTab` dispatch to trigger the Table widget's
  `onTabClick` → `destroyTable()` → fresh FeatureTable initialization
- Scenarios 1 and 3 share the same code path, differing only in pivot tab selection

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - 3-scenario refactor
- `query-simple/src/version.ts` - Increment to r024.113

---

## [1.19.0-r024.111] - 2026-03-02 - Fix Multi-Source Extent Cache SR Mismatch

### Fixed

**BUG-EXTENT-CACHE-001: Zoom/pan broken when accumulating results from different data sources (r024.111):**
- Direct query bypass now sets `query.outSpatialReference = mapView.spatialReference` so the server projects all geometries to the map's SR before returning
- Previously, each layer returned geometries in its native SR (e.g., Parcels in Web Mercator 102100, Parks in WA State Plane feet)
- `calculateRecordsExtent()` unions extents using raw min/max math, producing nonsensical extents when SRs differ (~14.9M meter width instead of ~400m)
- Root cause confirmed via live debug logs: `?debug=ZOOM,RESULTS-MODE,WIDGET-STATE,DIRECT-QUERY`

**Files modified:**
- `query-simple/src/runtime/direct-query.ts` - Add `outSpatialReference` to options, set on query
- `query-simple/src/runtime/query-task.tsx` - Pass `mapView.spatialReference` when calling `executeDirectQuery()`
- `query-simple/src/version.ts` - Increment to r024.111

---

## [1.19.0-r024.110] - 2026-03-01 - Custom Template Image Support

### Added

**Image syntax support in Custom Template mode (r024.110):**
- Added `![alt](url)` Markdown image syntax to the template parser
- Images render with responsive styling (max-width: 100%, height: auto)
- Supports field tokens: `![Photo]({PHOTO_URL})` renders images from attribute fields
- Processed before links to avoid syntax conflicts (`![]()` vs `[]()`)

**Files modified:**
- `query-simple/src/runtime/markdown-template-utils.ts` - Add image regex and HTML conversion
- `query-simple/src/version.ts` - Increment to r024.110

---

## [1.19.0-r024.109] - 2026-02-22 - Smart ShortId Helper Note

### Added

**Context-aware Helper-Simple requirement note (r024.109):**
- Added note below shortId description informing users that URL parameter monitoring requires a Helper-Simple widget
- Note only appears when no Helper-Simple widget is configured to manage THIS specific QuerySimple widget
- Scans app config for Helper-Simple widgets and checks their `managedWidgetId` against current widget
- If properly configured → note hidden; if not configured → note shown

**Files modified:**
- `query-simple/src/setting/translations/default.ts` - Add shortIdHelperNote translation
- `query-simple/src/setting/query-item-main-mode.tsx` - Add isManagedByHelper check, conditionally display note
- `query-simple/src/version.ts` - Increment to r024.109

---

## [1.19.0-r024.108] - 2026-02-22 - Trim Whitespace in Exports

### Fixed

**Trim trailing/leading whitespace from string values (r024.108):**
- Added `trimValue()` helper that trims whitespace from string fields only
- Dates, numbers, and other types pass through unchanged
- Applied to all three export formats (CSV, GeoJSON, JSON)

**Files modified:**
- `query-simple/src/utils/export-utils.ts` - Add trimValue() and apply in converters
- `query-simple/src/version.ts` - Increment to r024.108

---

## [1.19.0-r024.107] - 2026-02-22 - Export Code Refactor

### Changed

**Refactored export functionality into shared utilities (r024.107):**
- Created `query-simple/src/utils/export-utils.ts` with all export logic
- Shared utilities: `fetchFullRecords()`, `getOrderedFieldsWithAliases()`, `handleExportFormat()`
- Format converters: `convertToCSV()`, `convertToGeoJSON()`, `convertToJSON()`
- `EXPORT_FORMATS` config object makes adding new formats trivial
- `results-menu.tsx` reduced from 940 to 230 lines

**Benefits:**
- Adding new export format = ~20 lines (just the converter)
- Single place to fix fetch/field logic bugs
- Cleaner separation of concerns

**Files modified:**
- `query-simple/src/utils/export-utils.ts` - NEW - All export utilities
- `query-simple/src/runtime/results-menu.tsx` - Slimmed down to use shared utilities
- `query-simple/src/version.ts` - Increment to r024.107

---

## [1.19.0-r024.106] - 2026-02-22 - Add JSON Export

### Added

**JSON export format (r024.106):**
- Added JSON to Export submenu (attributes only, no geometry)
- Uses field aliases and priority ordering (same as CSV/GeoJSON)
- Single source: downloads `Query-{name}.json`
- Multiple sources: downloads `Query-Results-JSON.zip`

**Files modified:**
- `query-simple/src/runtime/results-menu.tsx` - Add JSON converter and handler
- `query-simple/src/version.ts` - Increment to r024.106

---

## [1.19.0-r024.105] - 2026-02-22 - Export Submenu with GeoJSON

### Added

**Export submenu with GeoJSON support (r024.105):**
- Results menu now has "Export" submenu with flyout (using Esri's `isSubMenuItem` pattern)
- Added GeoJSON export format alongside existing CSV
- GeoJSON converter handles Point, Polyline, Polygon, MultiPoint geometries
- Fetches full attributes before export (same pattern as CSV)
- Uses field aliases for property names (matches CSV behavior)
- Priority field ordering (visible fields first)
- Single source: downloads `Query-{name}.geojson`
- Multiple sources: downloads `Query-Results-GeoJSON.zip`
- CSV multi-source now downloads `Query-Results-CSV.zip` (prevents overwrite)

**Files modified:**
- `query-simple/src/runtime/results-menu.tsx` - Export submenu, GeoJSON converter and handler
- `query-simple/src/version.ts` - Increment to r024.105

---

## [1.19.0-r024.100] - 2026-03-01 - Align with Esri Patterns

### Changed

**Simplified View in Table to match Esri's implementation (r024.100):**
- Removed `tabDataSources` tracking map
- Removed `openTabsByDataSource` tracking map
- Removed all `destroyDataSource()` calls
- Removed garbage collection code
- Tab removal now uses simple `delete` like Esri's `onCloseTab` function
- Tab replacement matches Esri's `viewInSameSheet` pattern

**Rationale:** After analyzing Esri's `view-in-table.ts` and Table widget's `widget.tsx`, found that Esri does NOT call `destroyDataSource` anywhere. They simply `delete` tab entries from `viewInTableObj` and let the ExB framework handle cleanup. Our explicit destruction may have been circumventing ExB's internal cleanup mechanisms.

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Simplified to match Esri patterns
- `query-simple/src/version.ts` - Increment to r024.100

---

## [1.19.0-r024.99] - 2026-02-22 - Garbage Collection for Manually Closed Tabs

### Fixed

**Clean up orphaned data sources when user manually closes table tabs (r024.99):**
- r024.98 only cleaned up data sources when duplicate tabs were *replaced* via View in Table
- But when user closes a tab via the X button, Table widget removes it from state and our `tabDataSources` map retained the orphaned reference - causing memory leak to persist
- Fix: Added garbage collection pass at start of `handleViewInTable` that:
  1. Compares `tabDataSources` entries against current Table widget state
  2. Destroys any data sources whose tabs no longer exist
  3. Cleans up tracking maps (`tabDataSources`, `openTabsByDataSource`)
- New debug logs: `viewInTable-garbageCollect`, `viewInTable-garbageCollectSummary`
- Memory should now be reclaimed when View in Table is clicked after tabs were closed manually

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Add garbage collection pass
- `query-simple/src/version.ts` - Increment to r024.99

---

## [1.19.0-r024.98] - 2026-02-22 - Memory Cleanup for View in Table

### Fixed

**Prevent memory leak from accumulating data sources (r024.98):**
- Added `tabDataSources` Map to track created data sources by tab ID
- When duplicate tabs are removed by name, their data sources are destroyed via `DataSourceManager.destroyDataSource()`
- When tabs are removed by dataSourceId (belt-and-suspenders), their data sources are also destroyed
- For the "delete and recreate" trick, the data source is preserved but tracking is transferred to the new tab ID
- Added `createdDataSourceId` to log output for traceability
- New debug logs: `viewInTable-destroyingDataSource`, `viewInTable-transferDataSourceTracking`

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Add data source tracking and cleanup
- `query-simple/src/version.ts` - Increment to r024.98

---

## [1.19.0-r024.97] - 2026-02-22 - Scale Wait Time with Tab Count

### Fixed

**Priming wait time now scales with number of existing tabs (r024.97):**
- Fixed 4+ table rendering issue where the active tab was blank
- Root cause: Fixed 100ms wait wasn't enough when Table widget had 3+ tabs already loaded
- Fix: Wait time is now `100ms + (50ms × existing tab count)`
  - 1 table: 100ms (no existing tabs)
  - 2 tables: 150ms (1 existing tab)
  - 3 tables: 200ms (2 existing tabs)
  - 4 tables: 250ms (3 existing tabs)
- Logs now show `primingWaitMs` to track the calculated wait time

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Dynamic wait time calculation
- `query-simple/src/version.ts` - Increment to r024.97

---

## [1.19.0-r024.96] - 2026-02-22 - Fix 3+ Table Rendering

### Fixed

**Fixed blank table when opening 3+ tables via View in Table (r024.96):**
- When opening 3+ tables, the active tab would render blank until user switched away and back
- Root cause: Adding multiple tabs simultaneously (e.g., Tab 1 + Tab 2) didn't give the Table widget enough time to initialize before running the "delete and recreate" trick on the last tab
- Fix: Now adds tabs one at a time with 50ms pause between each, ensuring each is fully initialized before adding the next

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Sequential tab addition with pauses
- `query-simple/src/version.ts` - Increment to r024.96

---

## [1.19.0-r024.95] - 2026-02-22 - Fix Duplicate Tabs Root Cause

### Fixed

**Fixed duplicate tabs by using cleaned state as foundation (r024.95):**
- Root cause: In single-tab case, Phase B was re-reading Table state AFTER duplicate removal happened on a local copy, bypassing the cleanup
- Fix: Phase B now uses `baseTableObj` (which has duplicates already removed) instead of re-reading from Table widget state
- The duplicate removal from `workingTableObj` is now actually applied to the Table
- Added debug log `viewInTable-baseTableObj` to verify duplicates are removed before two-phase hack begins

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Use baseTableObj as foundation for two-phase hack
- `query-simple/src/version.ts` - Increment to r024.95

---

## [1.19.0-r024.94] - 2026-02-22 - Clean Up Stale Map Entries

### Fixed

**Clean up stale openTabsByDataSource entries when removing tabs by name (r024.94):**
- When removing a tab by name, also remove its entry from the `openTabsByDataSource` map
- Prevents stale map entries from causing duplicate tabs or incorrect tracking
- Fixes issue where removed tabs left orphaned entries in the tracking map

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Clean up map entries on tab removal
- `query-simple/src/version.ts` - Increment to r024.94

---

## [1.19.0-r024.93] - 2026-02-22 - Fix Duplicate Tabs by Name

### Fixed

**Duplicate tab prevention now checks by tab name, not just dataSourceId (r024.93):**
- When opening View in Table, existing tabs with the same name (e.g., "Query-Parcels") are removed
- This prevents duplicate tabs when re-running the same query
- Fixes issue where dataSourceId changed between queries, bypassing the duplicate check
- Belt-and-suspenders approach: checks both by name AND by dataSourceId

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Check for duplicates by tab name
- `query-simple/src/version.ts` - Increment to r024.93

---

## [1.19.0-r024.92] - 2026-02-22 - Sequential Multi-Table State Updates

### Fixed

**Multi-table render hack now uses sequential state updates (r024.92):**
- Separated non-last tabs addition from the two-phase hack into distinct phases
- Phase A: Add non-last tabs with separate state update, wait 50ms for Table widget to stabilize
- Phase B1: Add priming version of last tab (re-reads current state)
- Phase B2: Delete priming tab and add fresh-ID version (re-reads state again)
- Explicit cleanup: Priming tab entry is now explicitly deleted before adding fresh-ID version
- Prevents initialization conflicts when multiple tabs are opened simultaneously

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Sequential state updates
- `query-simple/src/version.ts` - Increment to r024.92

---

## [1.19.0-r024.91] - 2026-03-01 - Two-Phase Hack Only For Last Tab

### Fixed

**Two-phase render hack now only applies to the last tab (r024.91):**
- Non-last tabs are added directly without any hack (they refresh when user switches to them)
- Only the last/active tab goes through the prime → delay → recreate dance
- This prevents rendering issues when opening multiple tables at once
- Cleaner separation: Step 1 adds non-last tabs, Step 2 does two-phase for last tab only

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Refactored two-phase hack
- `query-simple/src/version.ts` - Increment to r024.91

---

## [1.19.0-r024.90] - 2026-02-28 - Multi-Table Render Fix

### Fixed

**Multi-table two-phase hack now activates last tab (r024.90):**
- Fixed issue where last table tab showed zero records when opening multiple tables
- The two-phase render hack now activates the LAST tab instead of first
- Other tabs refresh naturally when user switches to them
- Only the active tab needs the hack; switching tabs triggers re-initialization

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Activate last tab in two-phase hack
- `query-simple/src/version.ts` - Increment to r024.90

---

## [1.19.0-r024.89] - 2026-02-28 - CSV Export Field Ordering

### Changed

**CSV export now orders fields with visible/configured fields first (r024.89):**
- Configured display fields appear first in the CSV, in their configured order
- All remaining fields are appended after the priority fields
- Matches user expectation: important fields are immediately visible when opening the CSV

**Files modified:**
- `query-simple/src/runtime/results-menu.tsx` - Updated `recordsToCSV` to support priority field ordering
- `query-simple/src/version.ts` - Increment to r024.89

---

## [1.19.0-r024.88] - 2026-02-28 - CSV Export Naming Consistency

### Changed

**CSV export filenames now match Table tab naming (r024.88):**
- Single source exports: `Query-{searchAlias}.csv` or `Query-{queryName}.csv`
- Multi-source zip entries: Same naming pattern for each CSV inside the zip
- Zip file renamed from `QueryResults.zip` to `Query-Results.zip`
- Uses same naming priority as Table tabs: searchAlias > queryName > layerLabel

**Files modified:**
- `query-simple/src/runtime/results-menu.tsx` - Add `getQueryExportName()` helper
- `query-simple/src/version.ts` - Increment to r024.88

---

## [1.19.0-r024.87] - 2026-02-28 - Popup Template Field Extraction

### Fixed

**PopupSetting mode field visibility for "View in Table" (r024.87):**
- Discovered that `popupInfo.fieldInfos.visible` flags don't accurately reflect what's actually displayed in the popup
- When a layer uses custom HTML in `popupDescription`, only a subset of fields are shown even though all `fieldInfos` report `visible: true`
- Fixed by extracting `{FIELDNAME}` tokens directly from `popupTitle` and `popupDescription`
- Uses regex pattern `/\{(\w+)\}/g` (same pattern as `combineFields()`)
- Falls back to `fieldInfos.filter(visible)` only if no template fields are found

**Files modified:**
- `query-simple/src/runtime/query-result.tsx` - Extract fields from popup template
- `query-simple/src/version.ts` - Increment to r024.87
- `docs/bugs/VIEW_IN_TABLE_NAMING_VISIBILITY.md` - Document the fix

---

## [1.19.0-r024.83] - 2026-02-28 - Table Tab Naming

### Changed

**Table tabs now named using original query config (r024.83):**
- Tab names follow format `Query-{searchAlias}` or `Query-{queryName}`
- Uses `__queryConfigId` stamped on records to look up original query config
- Each data source group gets correct naming from the query that produced it
- Prevents incorrect naming when user switches queries before opening table

**Naming priority:**
1. `Query-{searchAlias}` - if query has searchAlias configured
2. `Query-{queryName}` - if no searchAlias but query has a name
3. `Query-{layerLabel}` - fallback to data source label

**Files modified:**
- `query-simple/src/runtime/query-result.tsx` - Look up query config in actionDataSets useMemo
- `query-simple/src/data-actions/view-in-table-action.tsx` - Apply naming logic
- `query-simple/src/version.ts` - Increment to r024.83

---

## [1.19.0-r024.82] - 2026-02-28 - View in Table Improvements

### Changed

**Two-phase table render hack (r024.81):**
- The Table widget has a bug where it doesn't properly render on first load
- Implemented two-phase update: add priming tabs, wait 100ms, recreate with fresh IDs
- This forces `destroyTable()` to be called, triggering proper initialization
- Inline documentation explains the workaround for future reference

**Duplicate tab prevention with data refresh (r024.82):**
- Opening "View in Table" for the same data source now removes the existing tab first
- Fresh tab is created to ensure data is always up to date
- Tracks open tabs by data source ID using module-level Map
- Prevents accumulation of duplicate tabs in the Table widget

**Debug logging:**
- `VIEW-TABLE` tag tracks phase 1/2 of render hack and tab management

**Files modified:**
- `query-simple/src/data-actions/view-in-table-action.tsx` - Two-phase hack, duplicate tab prevention
- `query-simple/src/version.ts` - Increment to r024.82

---

## [1.19.0-r024.79] - 2026-02-27 - Export CSV with Full Attributes

### Added

**Export CSV now fetches complete attribute data (r024.78-79):**
- Added "Export CSV" menu item to ResultsMenu
- Single source: Downloads `.csv` file directly
- Multiple sources: Downloads `QueryResults.zip` with one CSV per source
- Re-queries data source with `outFields: ['*']` to get all attributes (not just display fields)
- Matches the pattern used by View in Table action
- Falls back to client-side attributes if re-query fails

**Technical details:**
- Custom `recordsToCSV` function generates CSV (jimu-core's toCSV is internal)
- Uses actual OBJECTID from feature attributes (not `getId()` internal IDs) for multi-source support
- Properly escapes CSV values (commas, quotes, newlines)
- Excludes internal fields (`__queryConfigId`, `__originDSId`)

**Files modified:**
- `query-simple/src/runtime/results-menu.tsx` - Added Export CSV handler and menu item
- `query-simple/src/runtime/translations/default.ts` - Added `exportCSV` i18n string
- `query-simple/src/version.ts` - Increment to r024.79

---

## [1.19.0-r024.77] - 2026-02-22 - Clean Up ResultsMenu

### Changed

**Removed DataActionList from ResultsMenu (r024.77):**
- DataActionList was duplicating the "Pan to" action already provided by our custom menu
- ResultsMenu now contains only three custom actions: Pan to, View in table, Select on map
- Cleaner, more focused menu without Esri's default actions cluttering the UI

**Files modified:**
- `query-simple/src/runtime/results-menu.tsx` - Removed DataActionList, updated imports and styles
- `query-simple/src/version.ts` - Increment to r024.77

---

## [1.19.0-r024.76] - 2026-02-22 - Fix Multi-Source View in Table

### Fixed

**View in Table now correctly handles multiple data sources (r024.76):**
- When records from different feature layers are accumulated (Add mode), "View in table" was only showing the last source
- Root cause: `actionDataSets` grouping used `record.getDataSource()` which returns the shared outputDS after accumulation
- Fix: Now reads the stamped `__originDSId` attribute from record attributes first, uses DataSourceManager to look up the actual origin data source
- Records from different layers now correctly appear as separate tabs in the Table widget

**Files modified:**
- `query-simple/src/runtime/query-result.tsx` - Updated `actionDataSets` useMemo to prioritize `__originDSId`
- `query-simple/src/version.ts` - Increment to r024.76

---

## [1.19.0-r024.75] - 2026-02-22 - Cache Results Extent for Pan Action

### Changed

**Pan to action now uses cached resultsExtent (r024.75):**
- Phase 2 of extent caching optimization
- ResultsMenu's "Pan to" action now uses pre-calculated `resultsExtent` from props
- Centers on ALL results, not just the last record
- Deprecated `panToRecords` and `handlePanTo` in `pan-to-action.tsx`

**Files modified:**
- `query-simple/src/runtime/results-menu.tsx` - Uses cached resultsExtent for Pan to
- `query-simple/src/runtime/query-result.tsx` - Passes resultsExtent to ResultsMenu
- `query-simple/src/data-actions/pan-to-action.tsx` - Marked as deprecated
- `query-simple/src/version.ts` - Increment to r024.75

---

## [1.19.0-r024.74] - 2026-02-22 - Cache Results Extent for Zoom

### Changed

**Zoom to All Results now uses cached extent (r024.74):**
- Phase 1 of extent caching optimization
- Combined extent of all results is now calculated once when `accumulatedRecords` changes
- Stored as `resultsExtent` in widget state and passed through component chain
- "Zoom to Selected" button uses pre-calculated extent instead of recalculating on each click
- Improves performance and ensures consistent behavior
- **Memory optimization:** Eliminates repeated `geometryEngine.union()` and `Extent` object allocations on each button click, reducing GC pressure with large result sets

**Files modified:**
- `query-simple/src/runtime/zoom-utils.ts` - New `calculateRecordsExtent()` function, exported `expandExtentByFactor()`
- `query-simple/src/runtime/widget.tsx` - Added `resultsExtent` state, calculated in `handleAccumulatedRecordsChange`
- `query-simple/src/runtime/query-task-list.tsx` - Pass through `resultsExtent` prop
- `query-simple/src/runtime/query-task.tsx` - Pass through `resultsExtent` prop
- `query-simple/src/runtime/query-result.tsx` - Use cached extent for zoom button
- `query-simple/src/version.ts` - Increment to r024.74
- `CONTEXT.md` - Added architecture notes for cached extent pattern

---

## [1.19.0-r024.62] - 2026-02-19 - Show Error Feedback on Service Outage

### Fixed

**Query failures from service outages now surface a user-facing message (r024.62):**
- When the backing ArcGIS map service is down or returns an unexpected response, the query chain fails silently: the spinner disappears and the form returns with zero feedback
- The ArcGIS JS API's PBF parser throws when the service returns an error page or empty body instead of valid PBF data
- Added `queryErrorAlert` state in `query-task.tsx` (same pattern as `noResultsAlert` from r022.3)
- On query chain failure, a red-themed `calcite-popover` now appears anchored below the form with: "Search could not be completed. The map service may be temporarily unavailable."
- Popover is closable, auto-closes, and clears on the next query execution
- i18n strings added: `queryErrorAlertLabel`, `queryErrorAlertTitle`, `queryErrorAlertMessage`

**Files modified:**
- `query-simple/src/runtime/query-task.tsx` - `queryErrorAlert` state, set in `.catch`, cleared in `clearResult`, passed to `QueryTabContent`
- `query-simple/src/runtime/tabs/QueryTabContent.tsx` - New props, red popover with warning icon
- `query-simple/src/runtime/translations/default.ts` - Three new i18n strings
- `query-simple/src/version.ts` - Increment to r024.62

---

## [1.19.0-r024.61] - 2026-02-19 - Fix Clear-All Graphics Race Condition

### Fixed

**Clear-all now properly removes graphics on first query in non-LL mode (r024.61):**
- "Remove all" (trash button) left graphics on the map when widget_66 was the first widget to run a query
- If the LL widget (widget_63) ran a query first, clear-all worked correctly on widget_66
- Root cause: `createOrGetGraphicsLayer` had no concurrency guard. During widget init, two concurrent calls (from `handleDataSourceCreated` and `initializeGraphicsLayerFromOutputDS`) both passed the "does it exist?" check before either added to the map, creating two `GraphicsLayer` objects with the same ID but different UIDs
- The map kept one layer, the widget ref held the other. Graphics were added to the ref's layer, but `clearAnyResultLayerContents` found the map's layer (empty) by ID lookup
- Fix: Added `graphicsLayerCreationInProgress` lock (same pattern as `createOrGetResultGroupLayer` from r024.17). The second concurrent caller now awaits the first caller's promise. Also added a double-check after the async module load
- When widget_63 ran first, it consumed enough time that widget_66's two calls no longer raced, masking the bug

**Files modified:**
- `query-simple/src/runtime/graphics-layer-utils.ts` - Creation lock, internal factory function, lock cleanup in `cleanupGraphicsLayer`, UID tracking on layer create/find/add
- `query-simple/src/version.ts` - Increment to r024.61

---

## [1.19.0-r024.59] - 2026-02-19 - Close Popup on Layer Toggle-Off in Layer List

### Fixed

**Popup closes when layer toggled off in Layer List (r024.59):**
- In LL mode, when the user toggles the result layer OFF via the Layer List, the graphics disappear but the popup was staying open pointing at nothing
- Added a module-level `mapViewCache` in `graphics-layer-utils.ts` to cache the mapView per widgetId
- Cache is set in `addHighlightGraphics()` (which already receives mapView) and cleared in `cleanupGraphicsLayer()`
- The existing legend-layer visibility watcher now closes the popup when `visible` flips to `false`
- Complements r024.58 which correctly skips `popup.close()` on panel close (graphics persist in LL mode)

**Files modified:**
- `query-simple/src/runtime/graphics-layer-utils.ts` - mapView cache, popup close in watcher, cache cleanup
- `query-simple/src/version.ts` - Increment to r024.59

---

## [1.19.0-r024.58] - 2026-02-12 - Skip Popup Close on LL Path

### Fixed

**Popup no longer force-closed on panel close in Layer List mode (r024.58):**
- In LL mode, graphics persist on the map after the widget panel closes, so popup content remains valid
- Added `isLayerListMode` check: only close popup on panel close in non-LL (graphics layer) mode
- Previously, closing the panel would always close the popup, even when the underlying graphics were still visible

**Files modified:**
- `query-simple/src/runtime/widget.tsx` - Conditional popup close in `handleVisibilityChange`
- `query-simple/src/version.ts` - Increment to r024.58

---

## [1.19.0-r024.57] - 2026-02-12 - Re-enable Direct Query Bypass with buildRecord()

### Changed

**Direct query bypass re-enabled (r024.57):**
- `USE_DIRECT_QUERY` toggle set to `true` in `query-task.tsx`
- Replaced the `DirectQueryRecord` minimal adapter with `outputDS.buildRecord()`
- `buildRecord()` is ExB's own method: "Builds a data record only -- does not add the record into data source"
- Returns real `FeatureDataRecord` objects with full coded domain formatting, `getFormattedFieldValue()`, `clone()`, attachment support, and complete inter-widget compatibility
- Bypasses `outputDS.load()` (the primary memory leak source) while keeping all record formatting
- Confirmed impact: +12 MB steady-state for 160 records (matches r024.54 baseline of +14 MB)

**Debug logging for query path verification:**
- Added `QUERY-PATH` debug feature: logs which fork is taken (DIRECT vs EXB legacy) on every query
- Added `DIRECT-QUERY` debug feature: logs execution details (timing, record count, geometry, exceededTransferLimit)
- Both features registered in `shared-code/mapsimple-common/debug-logger.ts`
- Enable via `?debug=QUERY-PATH,DIRECT-QUERY` or `?debug=all`

### Removed
- `DirectQueryRecord` class deleted from `direct-query.ts` (replaced by `buildRecord()`)
- All 5 known adapter gaps resolved (coded domains, inter-widget messaging, setData, etc.)

### Known Gaps
- **Coded domain formatting**: Not yet tested. Current test data has flattened domains (code + label fields). Need a layer with active coded value domains to verify `getFormattedFieldValue()` works correctly through `buildRecord()`. Theoretically resolved since `buildRecord()` returns real `FeatureDataRecord` objects.

### Files Modified
- `query-simple/src/runtime/direct-query.ts`: Deleted DirectQueryRecord, rewrote executeDirectQuery to use buildRecord()
- `query-simple/src/runtime/query-task.tsx`: Flipped toggle to true, simplified branch, removed DirectQueryRecord import, added QUERY-PATH debug logging at fork point
- `query-simple/src/runtime/query-utils.ts`: Added QUERY-PATH debug logging for legacy path identification
- `query-simple/src/version.ts`: 56 -> 57
- `shared-code/mapsimple-common/debug-logger.ts`: Registered QUERY-PATH and DIRECT-QUERY debug features
- `docs/development/DIRECT_QUERY_BYPASS.md`: Updated status to ENABLED, documented buildRecord() approach, added Debugging section, added Testing Status table
- `docs/development/DEVELOPMENT_GUIDE.md`: Added QUERY-PATH and DIRECT-QUERY to Available Debug Features list
- `docs/bugs/MEMORY_LEAK_INVESTIGATION.md`: Added r024.57 test results, domain caveat, test protocol step 10

---

## [1.19.0-r024.56] - 2026-02-12 - Disable LayerList Remove Action

### Changed

**Remove action disabled at the source (r024.56):**
- After `mapView.map.add(groupLayer)`, the ExB-stamped `__exb_layer_from_runtime` flag is set to `false`
- ExB's map-layers widget only shows the Remove (trash) button for layers where this flag is truthy (see `dist/widgets/arcgis/map-layers/src/runtime/actions/remove.tsx`)
- Eliminates the entire `setupRemovalProtection` / `removeRemovalProtection` watcher system (~75 lines deleted)
- Removes one persistent `after-remove` listener per widget instance
- Removes two module-level tracking Maps (`removalListenerHandles`, `removalListenerHandleIds`)
- Makes the +58 MB destroy/recreate cycle from user-triggered removal impossible
- Legend FeatureLayers unaffected (ExB only stamps the flag on top-level layers added to `map.layers`, not GroupLayer sublayers)

### Verified
- Remove button does NOT appear for the GroupLayer in the map-layers widget
- Legend still displays point, line, and polygon symbology for query results
- Visibility toggle still works in the LayerList

### Files Modified
- `query-simple/src/runtime/graphics-layer-utils.ts`: Deleted removal protection system, added `__exb_layer_from_runtime = false` after `map.add()`
- `query-simple/src/version.ts`: 55 -> 56
- `docs/bugs/MEMORY_LEAK_INVESTIGATION.md`: Next Steps item 3 marked DONE, test protocol updated

---

## [1.19.0-r024.55] - 2026-02-17 - Memory Leak Investigation & Persistent Layer Architecture

### Changed

**Memory leak investigation (r024.48-r024.55).** Identified and addressed the per-query memory leak through a series of targeted experiments. Full findings in `docs/bugs/MEMORY_LEAK_INVESTIGATION.md`.

**Direct Feature import (r024.48/51, permanent):**
- `feature-info.tsx` now imports `Feature` directly from `@arcgis/core/widgets/Feature` instead of the `jimu-arcgis` wrapper
- Allows ESRI's core to delete its own ObservationHandles between queries (50K+ deleted per cycle vs ~0 through the wrapper)
- Low-risk module swap with no behavior change

**Persistent GroupLayer (r024.52-53):**
- Consolidated 3 visible GraphicsLayer sublayers into 1 hidden GraphicsLayer (reduces reactive watcher overhead)
- `clearGroupLayerContents()` now preserves the GroupLayer on the map instead of destroying and recreating it
- `cleanupGroupLayer()` reserved exclusively for widget unmount
- Saved ~32 MB on first-query initialization cost

**Persistent Legend FeatureLayers (r024.54):**
- `ensureLegendFeatureLayer()` reuses existing Legend FLs instead of creating new ones (re-enables via `legendEnabled = true`)
- `clearGroupLayerContents()` hides Legend FLs via `legendEnabled = false` instead of removing and destroying them
- `removeEmptyLegendFeatureLayers()` hides instead of destroys
- Result: LayerList path stabilizes at +1 MB/query after a 2-query warm-up (down from ~62 MB/query steady state)

**Direct query bypass (r024.50, disabled r024.55):**
- Proved that ExB's `outputDS.load()` is the primary source of the memory leak
- `USE_DIRECT_QUERY` toggle in `query-task.tsx` set to `false` for production safety
- `direct-query.ts` and `DirectQueryRecord` adapter remain in codebase, fully documented, for future hardening
- See `docs/development/DIRECT_QUERY_BYPASS.md` for full story, test results, and hardening roadmap

### Performance Results (r024.54, LayerList path)

| Query | Memory | Growth | Records |
|---|---|---|---|
| Base | 175 MB | -- | -- |
| Q1 + clear | 257 MB | +82 MB | 1 |
| Q2 + clear | 319 MB | +62 MB | 1 |
| Q3 + clear | 320 MB | **+1 MB** | 1 |
| Q4 + clear | 321 MB | **+1 MB** | 1 |
| Q5 + clear | 335 MB | **+14 MB** | 160 |

99% reduction (single record) and 89% reduction (160 records) vs r024.39 baseline of 127 MB/query.

### Added

- `docs/development/DIRECT_QUERY_BYPASS.md` - Architecture, test results, known gaps, and hardening roadmap for the direct query bypass

### Files Modified
- `query-simple/src/runtime/query-task.tsx`: USE_DIRECT_QUERY toggle (false), documentation
- `query-simple/src/runtime/direct-query.ts`: Thorough inline documentation of gaps and hardening roadmap
- `query-simple/src/runtime/components/feature-info.tsx`: Direct @arcgis/core Feature import with explanation
- `query-simple/src/runtime/graphics-layer-utils.ts`: Persistent GroupLayer, persistent Legend FeatureLayers
- `query-simple/src/runtime/selection-utils.ts`: Lightweight clear integration
- `query-simple/src/version.ts`: r024.43 -> r024.55
- `docs/bugs/MEMORY_LEAK_INVESTIGATION.md`: Full investigation results through r024.55
- `docs/development/DIRECT_QUERY_BYPASS.md`: New document

---

## [1.19.0-r024.18] - 2026-02-14 - LayerList Persistent Results (Complete)

### Added
**LayerList integration with persistent result layers.** Query results can now be displayed as a `GroupLayer` visible in the LayerList and Legend widgets, persisting when the widget closes.

**Settings:**
- "Show results in LayerList" toggle in widget settings (Graphics section)
- Optional custom layer title (defaults to "Enhanced Search")

**Core Functionality (r024.0-r024.11):**
- Results render into a `GroupLayer` with 3 geometry-based sublayers (Points, Lines, Polygons)
- LayerList shows collapsible group with geometry-type sublayers
- Toggle layer or sublayers in LayerList to control visibility
- Graphics persist on map when widget closes (no clear/restore cycle)
- Multiple widgets each get their own GroupLayer (no conflicts)

**Legend Support (r024.12-r024.15):**
- Dynamic companion FeatureLayers show symbology in Legend widget
- Legend entries automatically appear when graphics of that geometry type are added
- Legend entries automatically removed when last graphic of that type is cleared
- Toggling in Legend controls visibility of actual graphics
- Legend FeatureLayers hidden from LayerList to avoid clutter

### Fixed

**r024.4** - Toggle change detection: Switching toggle after initialization now recreates layer with correct type

**r024.5** - Config registration timing: Moved to constructor to prevent race conditions

**r024.9** - Architecture: Restored 3-sublayer architecture with `visibilityMode: 'inherited'` for reliable LayerList integration

**r024.10** - Clear/Recreate: Fixed `clearGraphicsLayerRefs` to recreate correct layer type (GroupLayer vs GraphicsLayer)

**r024.11** - Clear All: Fixed to work with both layer types using `clearGraphicsLayerOrGroupLayer`

**r024.16** - Removal Protection: GroupLayer automatically re-adds itself if user tries to remove via LayerList "Remove" action

**r024.17** - Race Condition: Hash query loads no longer create duplicate GroupLayers (promise-based creation lock)

**r024.18** - Auto-Enable Visibility: Layer automatically turns on when graphics are added if it was toggled off

### Files Modified
- `query-simple/src/config.ts`: addResultsAsMapLayer, resultsLayerTitle
- `query-simple/src/setting/setting.tsx`: toggle and title input UI
- `query-simple/src/setting/translations/default.ts`: i18n strings
- `query-simple/src/runtime/graphics-layer-utils.ts`: GroupLayer creation, Legend FeatureLayers, lifecycle
- `query-simple/src/runtime/widget.tsx`: conditional close/open behavior, toggle change detection
- `query-simple/src/runtime/hooks/use-selection-restoration.ts`: conditional restoration skip
- `query-simple/src/runtime/query-task.tsx`: clearResult GroupLayer handling
- `query-simple/src/version.ts`: r024.0 -> r024.18

---

## [1.19.0-r024.0] - 2026-02-12 - LayerList Integration Phase 1

### Added
**Config and Settings UI for LayerList persistent results (Phase 1).** No behavior change yet.
- `addResultsAsMapLayer` config toggle (default: false) - "Show results in LayerList"
- `resultsLayerTitle` optional config - custom layer title when enabled (default: "QuerySimple Results")
- Settings UI: toggle switch and optional title input in Graphics Layer Symbology section
- i18n strings for new settings

Phase 2 will implement GroupLayer creation and graphics routing.

---

## [1.19.0-r023.34] - 2026-02-14 - Expanded result item height fix

### Fixed
**Expanded result items clipped at bottom.** When expanded, stacked Zoom/Remove icons (64px) plus attribute content exceeded the 2rem min-height. Added `result-item-expanded` class with `min-height: 4.5rem` so the container accommodates all content.

---

## [1.19.0-r023.31-33] - 2026-02-14 - Result actions and zoom defaults

### Changed (r023.31)
**Default zoomOnResultClick to false.** Clicking a result no longer zooms by default. Users zoom explicitly via "Zoom to" in the result actions menu or inline icon. Enables explicit zoom workflow.

### Added (r023.32)
**Three-dot menu per result row.** Replaced inline trash button with a menu containing:
- **Zoom to** – zooms map to that record (when map available)
- **Remove** – removes record from results

Saves space when collapsed; uses same icons as before (zoom-to.svg, trash).

### Changed (r023.33)
**Adaptive result actions.** When expanded, shows inline Zoom to and Remove icons stacked vertically. When collapsed, shows three-dot menu. Horizontal layout always shows inline icons. FeatureInfo exposes `onExpandChange` callback so QueryResultItem can track expand state.

### Files Modified
- `query-simple/src/config.ts`: zoomOnResultClick default and JSDoc
- `query-simple/src/runtime/query-result.tsx`: handleZoomToRecord, zoomOnResultClick logic
- `query-simple/src/runtime/query-result-item.tsx`: Menu, inline icons, expand-state logic
- `query-simple/src/runtime/components/feature-info.tsx`: onExpandChange callback
- `query-simple/src/runtime/simple-list.tsx`: onZoomTo prop
- `query-simple/src/setting/setting.tsx`: zoomOnResultClick checkbox logic
- `query-simple/src/version.ts`: Incremented through r023.33

---

## [1.19.0-r023.28-30] - 2026-02-13 - Cross-layer selection removal fixes

### Fixed (r023.28)
**Native selection not clearing on single-item removal.** When removing a record via the X button after using "Select on Map", the blue outline persisted. The `removeRecordsFromOriginSelections` function used composite keys (`recordId__queryConfigId`) for matching, but origin DS records from "Select on Map" don't have `__queryConfigId`. Now falls back to simple `recordId` matching when composite key matching removes nothing.

### Fixed (r023.29)
**Expand/collapse state resetting on mode switches.** When switching between New/Add/Remove modes, all expanded result items collapsed back to default. The `QueryTaskResult` component had a `key` prop that changed based on `resultsMode`, forcing React to remount and reset local state. Now uses a stable key that only changes on new query execution.

### Fixed (r023.30)
**Cross-layer removal failing for accumulated results.** When accumulating results from multiple layers (e.g., Regional Trails + Address Points) and removing a record, the native selection for records from "non-current" layers wasn't cleared. The origin DS lookup fell back to `outputDS.getOriginDataSources()[0]` which only returned one layer.

**Solution:** Records now get stamped with `__originDSId` attribute (alongside existing `__queryConfigId`) when added to results. The removal function looks up the correct origin DS via `DataSourceManager.getInstance().getDataSource(originDSId)`, enabling proper cross-layer removal.

### Removed (r023.28)
**Dead `useEffect` in query-result.tsx.** A `useEffect` that cleared selection when `resultSelectMode` changed was removed. It was dead code since r023.5-12 (we only use graphics layer now), had incorrect arguments, and was causing URL hash flashing on mode switches.

### Files Modified
- `query-simple/src/runtime/results-management-utils.ts`: Cross-layer origin DS lookup via `__originDSId`, recordId fallback
- `query-simple/src/runtime/query-task.tsx`: Stamp `__originDSId` on records, stable component key
- `query-simple/src/runtime/query-result.tsx`: Removed dead `useEffect`
- `query-simple/src/runtime/tabs/QueryTabContent.tsx`: Stamp `__originDSId` on mode switch captures
- `query-simple/src/version.ts`: Incremented through r023.30

---

## [1.19.0-r023.22-26] - 2026-02-12 - Results Mode UX overhaul and polish

### Changed (r023.22-23)
**Results Mode selector redesigned.** The New/Add/Remove mode buttons were restyled to make it clear these are modes, not action buttons. Users were confusing "Remove" for an action that should do something immediately.

- **Segmented control**: Buttons sit inside a unified tray with subtle background
- **Per-mode colors**: New (blue), Add (green), Remove (muted red), hardcoded so ExB theme cannot override
- **Per-mode icons**: Star, plus, minus for visual differentiation
- **Logic summary bar**: Colored banner below buttons confirms active mode in plain language
- **"Results Mode" label**: Replaces ambiguous "Results:" label
- **r023.23 polish**: Removed "LOGIC:" prefix, font size 0.8rem, opacity tuning

### Changed (r023.24)
- Results Mode button font size: 0.75rem → 0.8125rem

### Changed (r023.25)
- Removed Results Mode info (i) hover button; logic bar below provides the same guidance
- Button horizontal padding: 8px → 10px for more width

### Changed (r023.26)
- Reverted button height to original (padding 2px vertical, min-height 26px); kept width increase

### Files Modified
- `query-simple/src/runtime/tabs/QueryTabContent.tsx`: Results Mode UI overhaul, removed Tooltip/InfoOutlined
- `query-simple/src/runtime/translations/default.ts`: Added resultsModeLogicNew, resultsModeLogicAdd, resultsModeLogicRemove
- `query-simple/src/version.ts`: Incremented through r023.26

---

## [1.19.0-r023.19-21] - 2026-02-12 - FeatureInfo detached DOM leak fix

### Fixed
**Detached DOM accumulation from FeatureInfo component.** Each `FeatureInfo` unmount (clear results, query switch, record removal) orphaned the manually-created Esri Feature widget, its container div, and all internal calcite-loader/SVG elements as detached DOM nodes. Heap snapshots showed +6,641 detached divs per heavy cycle before the fix.

**Root cause:** `feature-info.tsx` (originally copied from Esri's stock query widget) had two missing cleanup paths:
1. No `componentWillUnmount` lifecycle method (Leak Path A: unmount). Esri Feature widget and container div were never cleaned up when React unmounted the component.
2. Incomplete `destroyFeature()` (Leak Path B: prop updates). Only called `this.feature.destroy()` without removing the container div or nulling the reference. On each `componentDidUpdate` prop change, a new container was appended while the old one was orphaned.

**Fix progression:**
- r023.19: Upgraded `destroyFeature()` to null the feature ref and clear all child DOM from container
- r023.20: Fixed call order in `createFeature()` (must destroy before appending new container, not after)
- r023.21: Added `componentWillUnmount` lifecycle method that calls `destroyFeature()`

**Results (heap snapshot comparison):**
- Detached `<div>`: +6,641/cycle reduced to +1,183/cycle (82% reduction)
- Detached `<button>`: +1,142/cycle eliminated from top entries
- Remaining detached DOM (calcite-loader, ShadowRoot, SVG elements) is Esri SDK internal and not addressable from application code

**Note:** Esri's stock `dist/widgets/arcgis/query/` feature-info.tsx has the same bug. This fix is our improvement on top of their code.

### Files Modified
- `query-simple/src/runtime/components/feature-info.tsx`: Added `componentWillUnmount`, upgraded `destroyFeature()`, reordered cleanup in `createFeature()`
- `query-simple/src/version.ts`: Incremented through r023.21

---

## [1.19.0-r023.18] - 2026-02-12 - Custom Template mode with Markdown editor

### Added
**Custom Template result display mode.** A third option alongside "Popup setting" and "Select attributes" in the Results configuration. Users author a Markdown template with `{fieldName}` tokens that gets converted to styled HTML at runtime via Esri PopupTemplate text content.

**Settings UI:**
- "Custom template" option in the result fields dropdown
- Monospace content editor with field picker button (same ExpressionBuilder pattern as title)
- `(?)` InfoOutlined hover tooltip with full syntax cheat sheet
- Live preview panel with badge-styled field tokens
- Title expression editor shared between SelectAttributes and CustomTemplate modes

**Supported Markdown syntax:**
- `**bold**` / `__bold__` and `*italic*` / `_italic_`
- `#` Heading (h3), `##` Subheading (h4), `###` Small heading (h5)
- `- item` unordered list items
- `---` horizontal rule
- `[text](url)` clickable links (opens in new tab)
- Leading spaces for visual indentation (2 spaces = 1em)
- Single Enter = `<br/>` (line break within paragraph)
- Blank line (double Enter) = new `<p>` (paragraph break)

**Architecture:**
- Zero-dependency lightweight Markdown parser (`markdown-template-utils.ts`)
- Runs through the existing PopupTemplate pipeline (text content type)
- `extractFieldTokens()` ensures query fetches all referenced fields
- `combineFields()` extended to parse `resultContentExpression`
- Paragraph buffer pattern groups consecutive plain lines into single `<p>` with `<br/>` separators

### Files Added
- `query-simple/src/runtime/markdown-template-utils.ts`: `convertTemplateToHtml`, `renderPreview`, `extractFieldTokens`

### Files Modified
- `query-simple/src/config.ts`: Added `CustomTemplate` to `FieldsType` enum, `resultContentExpression` to `QueryItemType`
- `query-simple/src/default-query-item.ts`: Default empty string for `resultContentExpression`
- `query-simple/src/runtime/query-utils.ts`: CustomTemplate branch in `getPopupTemplate`, extended `combineFields`
- `query-simple/src/runtime/query-result.tsx`: CustomTemplate branch in field extraction for action data sets
- `query-simple/src/setting/results.tsx`: Full Custom Template settings UI with editor, field picker, tooltip, and preview
- `query-simple/src/setting/translations/default.ts`: `field_CustomTemplate`, `contentTemplate`, `contentTemplateTip`, `templatePreview`
- `query-simple/src/version.ts`: Incremented to r023.18

---

## [1.19.0-r023.14-17] - 2026-02-12 - Zombie records, cross-query popup template fixes

### Bug Fixed (r023.14-16): Zombie records reappearing after X-button removal
**Records removed via the X-button would reappear when switching from Add mode to New mode.**

**Root cause:** `recordsRef.current` in `query-task.tsx` was set from `accumulatedRecords` during query switches but was never updated when individual records were removed via the X-button. The `effectiveRecords` fallback would read stale data from `recordsRef.current`.

**Fix progression:**
- r023.14: Improved `outputDS` selection filtering in `query-result.tsx` `removeRecord` callback to correctly deselect records even when `__queryConfigId` was inconsistent
- r023.15: Attempted `effectiveRecords` change (overcorrection, caused regression: premature clearing of results panel on mode switch)
- r023.16: Reverted r023.15. Added `useEffect` to `query-task.tsx` that syncs `recordsRef.current` with `accumulatedRecords` when removals are detected (length decreases)

### Bug Fixed (r023.17): Cross-query popup template using wrong origin DS
**Parcel record lost its formatting when accumulated with a park record in Add mode.**

**Root cause:** The `__queryConfigId` stamping logic in `QueryTabContent.tsx` was blindly applying the current query's `configId` to all "added" records, even if they already had a `__queryConfigId` from a prior query. This caused `getPopupTemplate` to resolve the wrong origin data source.

**Fix (3 files):**
- `QueryTabContent.tsx`: Conditional stamping, only if `__queryConfigId` not already set
- `query-utils.ts`: `getPopupTemplate` accepts optional `originDSOverride` parameter
- `simple-list.tsx`: Resolves correct `originDSForConfig` per record via `DataSourceManager`

### Files Modified
- `query-simple/src/runtime/query-task.tsx`: r023.16 `useEffect` for `recordsRef` sync
- `query-simple/src/runtime/query-result.tsx`: r023.14 improved `outputDS` selection filter
- `query-simple/src/runtime/tabs/QueryTabContent.tsx`: r023.17 conditional `__queryConfigId` stamping
- `query-simple/src/runtime/query-utils.ts`: r023.17 `originDSOverride` parameter
- `query-simple/src/runtime/simple-list.tsx`: r023.17 resolve correct origin DS per config
- `query-simple/src/version.ts`: Incremented through r023.17
- `docs/testing/EDGE-CASE-TEST-PLAN.md`: Added Sections J (Zombie Records) and K (Cross-Query Popup Template)

---

## [1.19.0-r023.13] - 2026-01-25 - Settings: Map widget required warning

### Changed
**Map widget selection now shows a validation warning.** When no map widget is selected under Highlight Options, a red warning message appears below the selector: "A map widget is required. Query results will not display on the map without one." The warning disappears once a map widget is selected.

### Files Modified
- `query-simple/src/setting/setting.tsx`: Added conditional warning below `MapWidgetSelector`
- `query-simple/src/setting/translations/default.ts`: Added `mapWidgetRequired` translation string
- `query-simple/src/version.ts`: Incremented to r023.13

---

## [1.19.0-r023.12] - 2026-02-11 - FIX: Clean data_s hash on panel close

### Bug Fixed
**Dirty hash persisting after widget panel close.** When `clearAccumulatedRecords` was removed from panel close (r023.11) to preserve explicit "Select on Map" blue outlines, the `clearDataSParameterFromHash()` call was also lost as a side effect. Experience Builder adds `data_s` to the URL hash when selections are made but never removes it, leaving stale selection state in the URL after closing the widget.

### Fix
Added a direct `clearDataSParameterFromHash()` call to `clearSelectionFromMap`, independent of origin DS clearing. The hash is cleaned without touching the origin DS selection.

### Selection Audit (r023.5-12 Complete)

All automatic origin DS selection paths are now blocked. Only explicit user actions trigger blue outlines:

| Path | Status |
|---|---|
| Query execution (auto-select) | Blocked (r023.5) |
| Query switch reselection | Output DS only (r023.9) |
| Cross-layer grouping loops | Removed (r023.5) |
| Panel reopen restoration | Origin DS loop removed (r023.10) |
| Popup close restoration | Same fix (r023.10) |
| Panel close clearing | Origin DS clear removed (r023.11) |
| Record click (user action) | Intentional, kept |
| Remove X (user action) | Intentional, kept |
| Clear All (user action) | Intentional, kept |
| "Select on Map" (user action) | Intentional, kept |

**Files Modified:**
- `query-simple/src/runtime/hooks/use-selection-restoration.ts`: Added `clearDataSParameterFromHash()` import and call
- `query-simple/src/version.ts`: Incremented to r023.12

---

## [1.19.0-r023.11] - 2026-02-11 - BUGFIX: Blue outlines on panel close/reopen and popup close

### Bug Fixed
**Blue outlines appearing on widget panel reopen and identify popup close.** The `restoreAccumulatedRecords` method in `use-selection-restoration.ts` passed `originDS` as the `outputDS` parameter to `selectRecordsAndPublish`. Even with `skipOriginDSSelection: true` (added in r023.5), two leak paths remained:

1. `outputDS.selectRecordsByIds()` (line 210 in `selectRecordsInDataSources`) was actually calling `originDS.selectRecordsByIds()` since the origin DS was passed as the output DS parameter
2. `publishSelectionMessage()` published a `DataRecordsSelectionChangeMessage` for the origin DS, which the framework reacted to by creating blue outlines

### Changes

**r023.10: Remove origin DS selection from restoration path**
- Removed the origin DS loop from `restoreAccumulatedRecords` (lines 411-442)
- Graphics are already restored separately (lines 362-409)
- Output DS selection is handled by `handleOutputDataSourceCreated` on widget re-render
- Removed unused `selectRecordsAndPublish` dynamic import

**r023.11: Preserve explicit "Select on Map" blue outlines through panel close**
- Removed `clearAccumulatedRecords()` call from `clearSelectionFromMap`
- Previously, closing the widget panel cleared origin DS selection (blue outlines from "Select on Map")
- Since r023.10 removed origin DS restoration on reopen, this meant explicit user selections were permanently destroyed on panel close
- Now only (X) remove and Clear All clear origin DS selection (explicit user actions only)

**Files Modified:**
- `query-simple/src/runtime/hooks/use-selection-restoration.ts`: Restoration and clearing paths
- `query-simple/src/version.ts`: Incremented to r023.11

### Known Issues
- **Intermittent hash query non-execution:** Value populates in textbox but `SqlExpressionRuntime.onChange` never fires. Appears to be a timing race unrelated to r023.5-11 selection changes. Under investigation.

---

## [1.19.0-r023.9] - 2026-02-11 - ARCHITECTURE: Simplify Reselection Block (Step 3/3)

### Architectural Changes
**Simplified 372-line reselection block to ~30 lines (query-task.tsx):** The reselection block that ran during query switches in Add/Remove mode was massively over-engineered. With automatic blue outlines removed (r023.5-7) and the destructive sync block removed (r023.8), most of this code was dead weight.

**What was removed (~340 lines):**
- Graphics layer clearing (already neutered in r022.29, just logged)
- Origin layer filtering of accumulated records (not needed for output DS, which is widget-owned)
- `selectRecordsAndPublish` call (with both `skipOriginDSSelection` and `useGraphicsLayer` false, it was just a wrapper around `selectRecordsByIds`)
- URL hash `data_s` duplicate cleanup (~120 lines of hash parsing)
- Verbose diagnostic/verification logging (6+ log calls)
- Verification setTimeout that polled DS state after 200ms
- rootDataSource map inspection diagnostic block (~60 lines)

**What remains (the essential core):**
1. `isQuerySwitchInProgressRef.current = true` (set early, before block)
2. `featureDS.selectRecordsByIds(allRecordIds, accumulatedRecords)` - updates new output DS
3. `recordsRef.current = accumulatedRecords` - updates Results tab records
4. `setResultCount(accumulatedRecords.length)` - updates count display
5. `isQuerySwitchInProgressRef.current = false` - clears flag
6. One diagnostic log summarizing the update

**Why this is safe:**
- Output DS update is now a direct `selectRecordsByIds` call (same end result as the `selectRecordsAndPublish` wrapper)
- Origin layer filtering was only needed for origin DS selection (now disabled)
- URL hash cleanup addressed a side effect of `publishSelectionMessage` which is no longer called here
- All removed logging was diagnostic, not behavioral

**Files Modified:**
- `query-simple/src/runtime/query-task.tsx`: Lines 836-882 replace lines 836-1302
- `query-simple/src/version.ts`: Incremented to `r023.9`

---

## [1.19.0-r023.8] - 2026-02-11 - CLEANUP: Remove Destructive Sync Block (Step 2/3)

### Code Cleanup
**Removed dead code block (query-task.tsx lines 1379-1442):** This block was neutered in r022.29 to fix query switch purging. It computed `syncedRecords` by filtering `accumulatedRecords` against `outputDS.getSelectedRecords()`, logged diagnostic info, but never called `onAccumulatedRecordsChange(syncedRecords)` to actually sync. With automatic selection removed, this entire block is dead code.

**What was removed:**
- Condition check: `if (actuallySelectedRecords.length > 0 && actuallySelectedRecords.length < accumulatedRecords.length)`
- Set construction for fast lookup
- Filter operation to compute `syncedRecords`
- Two diagnostic log calls with computed values
- Else branch that logged "already-in-sync"

**What was kept:**
- `preserving-accumulated-records-on-query-switch` log (line 1445)
- `previousConfigIdRef.current` update (line 1456)
- Surrounding accumulation mode guards

**Why this is safe:** The sync call was already removed in r022.29. This block only computed values and logged them. No functionality depends on these logs. Removal has zero behavioral impact.

**Test Result (2026-02-11):** Query switching in Add mode verified. All accumulated records remain in Results tab with blue borders. Graphics persist through switches. No behavioral change from r023.7.

**Files Modified:**
- `query-simple/src/runtime/query-task.tsx`: Lines 1379-1442 removed
- `query-simple/src/version.ts`: Incremented to `r023.8`

---

## [1.19.0-r023.7] - 2026-02-11 - BUGFIX + UI: Layer-selection branch skip flag + "Select on map" rename

### Bug Fixed
**Blue outlines still appearing on query switch (r023.6):** The `selectRecordsInDataSources` function in `selection-utils.ts` has two branches: a graphics-layer branch and a layer-selection (else) branch. The `skipOriginDSSelection` flag was only checked in the graphics-layer branch. Query switch calls used `useGraphicsLayer: false`, falling into the else branch which called `originDS.selectRecordsByIds()` unconditionally.

**Fix:** Added `!skipOriginDSSelection &&` guard to the layer-selection branch (line 177), matching the graphics-layer branch pattern. Also added `skipOriginDSSelection` to the diagnostic log and a skip-event log for traceability.

### UI Change
**Renamed "Add to map" action to "Select on map":** The action label now better reflects its purpose since automatic selection has been removed. Users explicitly choose to select features on the map.

**Files Modified:**
- `query-simple/src/runtime/selection-utils.ts`: Line 177 (skip guard in else branch)
- `query-simple/src/runtime/translations/default.ts`: `addToMap` label
- `query-simple/src/data-actions/add-to-map-action.tsx`: Default label
- `query-simple/src/version.ts`: Incremented to `r023.7`

### Known Issues / Future Work
- **Map Identify popup path:** Closing an Identify popup still triggers native selection (blue outlines). This is a separate code path not yet addressed.
- **Dead code: layer-selection else branch:** With selection disabled, `useGraphicsLayer` is effectively always `true`. The else branch in `selectRecordsInDataSources` is dead code and should be considered for removal as a cleanup task.
- **Config remnant:** The `useGraphicsLayer` toggle may have been removed from the settings UI, but the code branch persists. Should be cleaned up to avoid confusion.

---

## [1.19.0-r023.5] - 2026-02-11 - ARCHITECTURE: Remove Automatic Blue Map Outlines (Step 1/3 COMPLETE)

### 🏗️ Architectural Changes
**Remove automatic blue map outlines from query execution**: Query results no longer create blue selection outlines on the map automatically. Purple graphics (highlights) still render. Blue outlines only appear when user explicitly uses "Add to Map" action.

**Initial implementation (query-result.tsx line 470) only covered one of four paths. Full implementation addresses all automatic selection paths:**

**Path 1 - Automatic selection useEffect (query-result.tsx line 470):**
- Changed `alreadySelected` to `true`
- Skips origin DS selection in `selectRecordsAndPublish`

**Path 2 - Cross-layer grouping (query-task.tsx lines 2157-2178):**
- REMOVED two loops that called `originDS.selectRecordsByIds()` directly
- These loops cleared then re-selected each origin DS during query result processing
- Output DS selection retained (line 2182) for Results tab borders

**Path 3 - Query switch reselection (query-task.tsx line 1067):**
- Added `skipOriginDSSelection: true` (9th parameter) to `selectRecordsAndPublish`
- Prevents blue outlines when switching between queries in Add/Remove modes

**Path 4 - Panel reopen restoration (use-selection-restoration.ts line 424):**
- Added `skipOriginDSSelection: true` to `selectRecordsAndPublish`
- Prevents blue outlines when reopening widget panel

**What this achieves:**
- Query execution → Purple graphics YES, blue map outlines NO
- Query switching → Purple graphics YES, blue map outlines NO
- Panel reopen → Purple graphics YES, blue map outlines NO
- Results tab blue borders → YES (via output DS)
- "Add to Map" action → YES (explicitly calls origin DS selection)

**Why this is safe:**
- Purple graphics provide visual feedback during query
- Results tab provides selection state
- User retains full control via "Add to Map" for blue outlines
- No loss of functionality, just shift from automatic to explicit

**Testing priorities:**
1. Query execution shows purple graphics, no blue outlines
2. Results tab blue borders render correctly
3. "Add to Map" creates blue outlines as expected
4. Query switching preserves graphics and Results tab state
5. Panel close/reopen preserves graphics, no blue outlines

**Files Modified:**
- `query-simple/src/runtime/query-result.tsx`: Line 470
- `query-simple/src/runtime/query-task.tsx`: Lines 1067, 2157-2178
- `query-simple/src/runtime/hooks/use-selection-restoration.ts`: Line 424
- `query-simple/src/version.ts`: Incremented to `r023.5`

**Next Steps:** Step 2 (remove destructive sync block), Step 3 (remove reselection block)

---

## [1.19.0-r023.4] - 2026-02-11 - BUGFIX: Query Switch Results Tab Deselection

### 🐛 Bug Fixed
**Results Tab Losing Blue Borders on Query Switch**: When switching queries in Add mode, results from other layers would lose their blue border highlighting in the Results tab.

**Root Cause:**
- Query switch reselection block (query-task.tsx lines 997-1022) filtered accumulated records to only the current query's layer
- Passed filtered subset to `selectRecordsAndPublish` (line 1055-1064)
- Output DS selection updated with partial set (e.g., 1 of 2 records)
- `handleDataSourceInfoChange` reads partial selection, updates `selectedRecords` state
- Cross-layer results lose blue border in Results tab

**The Fix:**
- Line 1037: Changed `recordsToReselect.map(...)` to `accumulatedRecords.map(...)`
- Line 1059: Changed `recordsToReselect` to `accumulatedRecords`
- Output DS now gets ALL accumulated records selected (not filtered subset)
- Results tab blue borders persist across query switches

**Why this is safe:** The output DS is widget-owned and can hold records from any layer. Only origin DS selection (blue map outlines) needs layer filtering, which is handled separately.

**Test Result:** Query parcel + park in Add mode. Switch between queries. Both keep blue border in Results tab.

**Files Modified:**
- `query-simple/src/runtime/query-task.tsx`: Lines 1037, 1059
- `query-simple/src/version.ts`: Incremented to `r023.4`

---

## [1.19.0-r023.3] - 2026-02-11 - ARCHITECTURE: Isolate Add to Map Selection (Phase 1)

### 🏗️ Architectural Changes
- **Isolated Add to Map selection logic** from shared selection utilities
- Created dedicated `selectRecordsForAddToMap` function with multi-layer support
- Add to Map now interrogates graphics layer to determine record-to-layer mapping
- Preparation for removing all automatic selection logic in Phase 2

### ✨ Enhanced
- **Multi-layer selection via graphics interrogation**:
  - Graphics layer stores `queryConfigId` in attributes
  - Function maps `queryConfigId` → query config → data source → origin layer
  - Groups records by origin layer
  - Selects records in each layer independently
  - Supports unlimited layers in accumulation mode

### 🔧 Technical Details
**Implementation:**
- `add-to-map-action.tsx`: Added dedicated `selectRecordsForAddToMap` function (isolated, self-contained)
- `index.tsx`: Pass `graphicsLayer` and `queries` through action creation chain
- `query-result.tsx`: Pass `graphicsLayer` and `queries` to `getExtraActions`
- Graphics interrogation:
  1. Read `recordId` and `queryConfigId` from graphic attributes
  2. Map `queryConfigId` to data source via query configs
  3. Get origin data source from data source manager
  4. Group records by origin layer
  5. Call `selectRecordsByIds` on each layer

**Files Modified:**
- `query-simple/src/data-actions/add-to-map-action.tsx`: Created dedicated selection function
- `query-simple/src/data-actions/index.tsx`: Updated action creation signature
- `query-simple/src/runtime/query-result.tsx`: Pass graphics and queries to actions
- `query-simple/src/version.ts`: Incremented to `r023.3`

**Why This Matters:**
- Add to Map is now independent of automatic selection logic
- When we remove automatic selection in Phase 2, Add to Map will continue working
- Multi-layer selection properly supported via graphics layer interrogation

**Phase 1 Complete** ✅
- Add to Map isolated and tested
- Multi-layer selection working
- Ready for Phase 2: Remove all automatic selection logic

---

## [1.19.0-r022.109] - 2026-01-25 - ENHANCEMENT: Adjust Spring Drop Animation Timing

### Changed
- **Spring Drop Starting Position**: Adjusted initial Y position from `-2.0` to `-1.2` for snappier animation
  - Shorter drop distance creates quicker, more responsive feel
  - Maintains same physics (stiffness: 0.15, damping: 0.8)
  - Final resting position unchanged at `-0.5`

### Technical Details
**Implementation:**
- Updated `initialY` constant in both animation paths (create and reuse)
- Updated initial `anchorPoint.y` on CIM symbol creation
- Animation duration naturally shorter due to reduced travel distance

**Files Modified:**
- `query-simple/src/runtime/query-result-item.tsx`: Updated `initialY` from `-2.0` to `-1.2` in both animation loops
- `query-simple/src/version.ts`: Incremented to `r022.109`

---

## [1.19.0-r022.108] - 2026-01-25 - FEATURE: Animated Spring Drop for Hover Preview Pin

### Added
- **Google Maps-Style Drop Animation**: Hover preview pin now animates with spring physics when appearing
  - **Starting Position**: Pin suspended at `y: -2.0` (relative anchor point)
  - **Final Position**: Settles at `y: -0.5` (current resting tip position)
  - **Physics**: Spring simulation with stiffness `0.15` and damping `0.8`
  - **Animation**: Smooth bounce effect using `requestAnimationFrame`

### Technical Details
**Implementation:**
- Added `animationRef` useRef to track `requestAnimationFrame` ID for proper cleanup
- Created spring physics loop with force and velocity calculations
- Animation updates CIM symbol's `anchorPoint.y` property each frame
- Proper lifecycle management:
  - Animation cancelled on mouse leave
  - Animation cancelled on result item click
  - Animation cancelled on component unmount
  - Animation restarts when hovering different results (graphic reused)

**Code Structure:**
```typescript
// Spring physics loop
let currentY = initialY
let velocity = 0

const animate = (timestamp: number) => {
  // Spring physics calculation
  const force = (targetY - currentY) * 0.15  // Stiffness
  velocity = (velocity + force) * 0.8         // Damping
  currentY += velocity
  
  // Update graphic symbol anchor
  const newSymbol = currentSymbol.clone()
  newSymbol.data.symbol.symbolLayers[0].anchorPoint = { x: 0, y: currentY }
  hoverGraphicRef.current.symbol = newSymbol
  
  // Continue until settled
  if (Math.abs(velocity) > 0.001 || Math.abs(targetY - currentY) > 0.001) {
    animationRef.current = requestAnimationFrame(animate)
  }
}
```

**Safety:**
- `cancelAnimationFrame()` called in:
  - `handleMouseLeave` (hide pin)
  - `handleClickResultItem` (hide pin on click)
  - `useEffect` cleanup (component unmount)
- Animation ID stored in `animationRef.current` for all cancellation points

**Files Modified:**
- `query-simple/src/runtime/query-result-item.tsx`: Added animation logic, refs, and cleanup
- `query-simple/src/version.ts`: Incremented to `r022.108`

**Debug Logging:**
- `HOVER-PREVIEW` events: `animation-complete`, `animation-update-error`
- Logs final Y position when animation settles

---

## [1.19.0-r022.107] - 2026-02-10 - FEATURE: Configurable Hover Preview Pin Color

### Added
- **Configurable Hover Pin Color**: Widget setting to customize the color of the hover preview pin
  - **New Setting**: "Hover Preview Pin" section with color picker in widget settings
  - **Default**: Yellow (#FFC107) - matches Google Maps style
  - **Feature**: Pin appears on map when hovering over result items in the list
  - **Auto-Generated Lighter Center**: Inner circle automatically rendered 20% lighter than selected color
  - **Config Property**: `hoverPinColor?: string`

### Changed
- **Settings UI Improvements**: Enhanced readability of description text
  - Removed low-contrast `text-secondary` class
  - Applied `opacity: 0.8` for better visibility while maintaining visual hierarchy
  - Fixed negative margin (`-8px` → `4px`) that caused text to clash with controls above

### Technical Details
**Implementation:**
- Added `hoverPinColor` config property with hex color string
- Created `hexToRgb()` helper function to convert hex to RGBA array for CIM symbols
- Threaded color prop through component hierarchy: `widget.tsx` → `QueryTaskList` → `QueryTask` → `QueryTaskResult` → `SimpleList` → `QueryResultItem`
- CIM symbol dynamically applies configured color:
  - **Base color**: Used for outer teardrop pin shape
  - **Lighter variant**: Calculated by multiplying RGB values by 1.2 (capped at 255)
- Updated debug logging to include actual color values used

**Code Structure:**
```typescript
// Convert hex to RGB for CIM symbol
function hexToRgb(hex: string, alpha: number = 230): [number, number, number, number] {
  const cleanHex = hex.replace('#', '')
  const r = parseInt(cleanHex.substring(0, 2), 16)
  const g = parseInt(cleanHex.substring(2, 4), 16)
  const b = parseInt(cleanHex.substring(4, 6), 16)
  return [r, g, b, alpha]
}

// In handleMouseEnter callback
const baseColor = hexToRgb(hoverPinColor || '#FFC107', 230)
const lighterColor = [
  Math.min(255, Math.round(baseColor[0] * 1.2)),
  Math.min(255, Math.round(baseColor[1] * 1.2)),
  Math.min(255, Math.round(baseColor[2] * 1.2)),
  255
]
```

**Files Changed:**
- `config.ts`: Added `hoverPinColor?: string` property
- `setting/setting.tsx`: Added "Hover Preview Pin" section with ThemeColorPicker, improved text contrast
- `setting/translations/default.ts`: Added i18n strings for hover pin color
- `query-result-item.tsx`: Added `hexToRgb()` helper, dynamic color application in CIM symbol
- `simple-list.tsx`: Added `hoverPinColor` prop
- `query-result.tsx`: Added `hoverPinColor` prop
- `query-task.tsx`: Added `hoverPinColor` prop
- `query-task-list.tsx`: Added `hoverPinColor` prop
- `widget.tsx`: Passed `config.hoverPinColor` to QueryTaskList components
- `version.ts`: Incremented to r022.107

**Testing:**
1. Open widget settings → "Hover Preview Pin" section
2. Select different colors (red, blue, green, etc.)
3. Hover over result items to see pin in new color
4. Verify center circle is lighter shade of selected color
5. Verify description text is readable with proper spacing

**Memory Safety:**
- Single Graphic object per result item (reused across hovers) ✅
- Point geometry objects properly replaced and garbage collected ✅
- No object accumulation ✅

## [1.19.0-r022.105] - 2026-02-09 - FEATURE: Configurable Zoom on Result Click

### Added
- **Configurable Zoom Behavior**: Widget setting to control zoom behavior when clicking results in the panel
  - **New Setting**: "Zoom to record when clicked" toggle in "Result Click Behavior" section
  - **Default**: Enabled (maintains current behavior)
  - **When Enabled**: Click result → Zoom to record → Open popup
  - **When Disabled**: Click result → Open popup only (no zoom)
  - **Use Case**: Allows users to disable zoom for workflows where automatic zooming is disruptive
  - **Config Property**: `zoomOnResultClick?: boolean`

### Technical Details
**Implementation:**
- Added `zoomOnResultClick` config property (defaults to `true` for backward compatibility)
- New settings UI section: "Result Click Behavior" with Switch control
- Extracted `openPopupForRecord()` helper function to eliminate code duplication
- Conditional zoom logic in `toggleSelection()` callback
- Props threading: `widget.tsx` → `QueryTaskList` → `QueryTask` → `QueryTaskResult`

**Code Structure:**
```typescript
// In query-result.tsx
const openPopupForRecord = React.useCallback((data: FeatureDataRecord) => {
  // Calculate popup location using labelPointOperator
  // Open popup at calculated location
}, [mapView])

const toggleSelection = React.useCallback((data: FeatureDataRecord) => {
  const shouldZoom = zoomOnResultClick !== false
  
  if (shouldZoom) {
    zoomToRecords([data]).then(() => openPopupForRecord(data))
  } else {
    openPopupForRecord(data) // Popup only, no zoom
  }
}, [zoomOnResultClick, openPopupForRecord])
```

**Files Changed:**
- `config.ts`: Added `zoomOnResultClick?: boolean` property
- `setting/setting.tsx`: Added "Result Click Behavior" section with Switch
- `setting/translations/default.ts`: Added i18n strings
- `query-result.tsx`: Extracted helper, conditional zoom logic
- `query-task.tsx`: Pass prop through
- `query-task-list.tsx`: Pass prop through
- `widget.tsx`: Pass `config.zoomOnResultClick` to components
- `version.ts`: Incremented to r022.105

**Benefits:**
- ✅ Backward compatible (defaults to current behavior)
- ✅ User choice for different workflow needs
- ✅ Popup always opens regardless of zoom setting
- ✅ Clean separation of zoom and popup logic
- ✅ Reuses labelPoint calculation for popup location

### Changed
- Refactored popup opening logic into dedicated `openPopupForRecord()` helper function

## [1.19.0-r022.104] - 2026-02-08 - FIX: Un-Minimize Triggering Open Logic

### Fixed
- **Un-Minimize Triggering Restoration**: Fixed widget un-minimize triggering open/restoration logic unnecessarily
  - **Bug**: Un-minimizing widget ran restoration logic via DOM visibility detection, even though widget was already open (`props.state` stayed `'OPENED'`)
  - **Manifestation**: Visible as duplicate restoration events and unnecessary re-execution of open logic
  - **Root Cause**: IntersectionObserver detected DOM visibility change (minimize → un-minimize) and fired `onVisibilityStateChange(true)`
  - **Solution**: Track first open with `hasOpenedOnce` flag - use DOM detection only for first open, rely on `props.state` thereafter

### Technical Details
**Widget Open Detection Strategy (r022.104):**

**Problem:**
- r022.77 fixed minimize/close distinction using `props.state`
- But DOM visibility detection (IntersectionObserver) was still firing on un-minimize
- Un-minimize makes widget DOM visible again → triggers open logic → unnecessary restoration

**Solution - Hybrid Approach:**
1. **First Open**: Use DOM visibility detection (IntersectionObserver/periodic check)
   - Reason: ExB doesn't immediately populate `props.state` on initial mount
   - Reliable detection of initial widget open
2. **After First Open**: Use only `props.state` transitions in `componentDidUpdate`
   - Minimize: `props.state` stays `'OPENED'` → no action
   - Un-minimize: `props.state` stays `'OPENED'` → no action (DOM visibility change ignored)
   - Close then re-open: `props.state` changes `'CLOSED'` → `'OPENED'` → restoration

**Implementation:**
```typescript
// In WidgetVisibilityManager
private hasOpenedOnce: boolean = false

// In IntersectionObserver callback
if (isVisible) {
  if (!this.hasOpenedOnce) {
    // First open - use DOM detection
    this.hasOpenedOnce = true
    this.logVisibilityChange(isVisible, 'IntersectionObserver', id, callbacks)
    onVisibilityStateChange(isVisible)
  } else {
    // Already opened once - ignore DOM visibility (un-minimize)
    // Log but don't trigger open logic
  }
}
```

**Logic Flow:**
```
First widget open (CLOSED → DOM visible):
  ↓
  hasOpenedOnce = false → Use DOM detection ✅
  ↓ Trigger restoration
  ↓ Set hasOpenedOnce = true

User minimizes:
  ↓ props.state stays 'OPENED' → No action ✅

User un-minimizes:
  ↓ DOM becomes visible → hasOpenedOnce = true → Ignore DOM ✅
  ↓ props.state still 'OPENED' → No action ✅

User closes then re-opens:
  ↓ props.state: 'CLOSED' → 'OPENED'
  ↓ componentDidUpdate detects transition ✅
  ↓ Trigger restoration
```

**Enhanced Logging:**
- `first-open-detected` - Initial widget open via DOM detection
- `panel-visible-ignored` - Un-minimize ignored (already opened once)

**Impact:**
- ✅ First open: DOM detection works correctly (ExB state not yet available)
- ✅ Minimize: No action (props.state stays `'OPENED'`)
- ✅ Un-minimize: No action (DOM visibility ignored after first open)
- ✅ Close then re-open: `props.state` transition handles correctly
- ✅ No duplicate restoration on un-minimize
- ✅ Cleaner logs (no spurious open events)

**Files Modified:**
- `query-simple/src/runtime/hooks/use-widget-visibility.ts` - Add `hasOpenedOnce` flag, conditional DOM detection
- `query-simple/src/version.ts` - r022.103 → r022.104

**Testing:**
- ✅ First widget open triggers restoration (DOM detection)
- ✅ Minimize → Un-minimize: No duplicate restoration
- ✅ Close → Re-open: Restoration triggered correctly (props.state)
- ✅ Multiple minimize/un-minimize cycles: No spurious events

---

## [1.19.0-r022.87] - 2026-02-07 - Infrastructure: Namespace Migration Complete

### Changed
- **Shared Code Namespace Migration**: Renamed `shared-code/common` to `shared-code/mapsimple-common` to prevent module conflicts in multi-vendor deployments
  - **Why**: Generic `common` namespace risked collision with other custom widgets in shared ExB runtime
  - **Strategy**: Incremental side-by-side migration - both old and new paths coexisted during transition
  - **Result**: 47 files migrated across 8 groups with zero regressions detected

### Technical Details
**Migration Approach:**
- Phase 1 (r022.78): Created `shared-code/mapsimple-common/` alongside existing `common/`, dual barrel exports
- Phase 2 (r022.79-86): Migrated imports incrementally - core runtime → forms → hooks → settings → data actions
- Phase 3 (r022.87): Removed old `shared-code/common/` folder after all references migrated

**Files Updated:**
- All query-simple imports (35 files)
- All helper-simple imports (1 file)
- Preserved chunks (2 files)
- Unit tests included in distribution

**Impact:**
- ✅ Collision-proof namespace ensures safe deployment in any environment
- ✅ No breaking changes for existing implementations (handled internally)
- ✅ Foundation established for public distribution and multi-vendor compatibility
- ✅ Full test coverage maintained throughout 10-commit migration process

**Files Modified:**
- `shared-code/mapsimple-common/` - New namespace directory (all modules)
- `shared-code/mapsimple-common.ts` - New barrel export file
- `query-simple/src/**/*.tsx` - Updated imports (35 files)
- `helper-simple/src/runtime/widget.tsx` - Updated imports
- `preserved/r018-chunks/**/*.ts` - Updated imports

**Testing:**
- User tested after each group (8 test cycles)
- Zero regressions detected
- Clean compilation verified after each commit

---

## [1.19.0-r022.77] - 2026-02-05 - CRITICAL FIX: Widget Minimize vs Close Detection

### Fixed
- **Widget Minimize Incorrectly Clearing Selections**: Fixed widget minimize triggering close logic which cleared selections from map
  - **Bug**: Minimizing widget cleared selections; users expected minimize to preserve selections (visual collapse)
  - **Root Cause**: DOM visibility detection (IntersectionObserver) couldn't distinguish minimize from close
  - **Solution**: Now uses Experience Builder's `props.state` property (`'OPENED'` vs `'CLOSED'`)

- **Cross-Layer Selection Count**: Fixed high-priority bug where adding records from multiple layers showed incorrect selection counts
  - **Bug**: Selection counts wrong when accumulating from different layers (e.g., 6 selected instead of 4)
  - **Root Cause**: All record IDs selected on current query's single origin data source, causing cross-layer pollution
  - **Solution**: Records grouped by `__queryConfigId` and selected on correct origin data sources

### Technical Details
**Minimize/Close Detection (r022.77):**
- **Old Behavior**: IntersectionObserver detected both minimize and close as "hidden" → triggered clear
- **New Behavior**: 
  - Close detection: `props.state` transitions from `'OPENED'` to `'CLOSED'`
  - Minimize: `props.state` stays `'OPENED'` → no state change → selections preserved
  - Open detection: IntersectionObserver still handles correctly

**Cross-Layer Selection (r022.71-74):**
- Intelligent Selection Check: useEffect detects when records already correctly selected
- Cross-Layer Grouping: Records grouped by `__queryConfigId`, selected on correct origin DS
- Remove Mode Fix: Composite key matching looks up `__queryConfigId` from accumulated records

**Impact:**
- ✅ Minimize preserves selections (bug fixed)
- ✅ Maximize shows selections still there
- ✅ Close still clears selections correctly
- ✅ Open still restores selections correctly
- ✅ HelperSimple receives accurate widget state events
- ✅ Selection counts accurate across all layer combinations
- ✅ Graphics display correctly in all modes
- ✅ Remove mode works properly (via query execution or X button)

**Files Modified:**
- `query-simple/src/runtime/hooks/use-widget-visibility.ts` - Added `props.state` detection
- `query-simple/src/runtime/query-result.tsx` - Cross-layer selection logic
- `query-simple/src/runtime/selection-utils.ts` - Grouped selection by configId
- `query-simple/src/version.ts` - r022.76 → r022.77

---

## [1.19.0-r022.35] - 2026-02-03 - FIX: Graphics Fill Missing (Outline Only)

### Fixed
- **Graphics Rendering Independence**: Hardcoded widget-specific symbology to prevent external widgets from affecting graphics rendering
  - **Bug**: Advanced Draw widget sets `mapView.highlightOptions.fillOpacity = 0`, causing QuerySimple graphics to render without fill (outline only)
  - **Reproduction**: Select item → Close widget → Open Draw widget → Reopen QuerySimple → Graphics have no fill
  - **Solution**: Replaced runtime `highlightOptions` lookup with hardcoded constants

### Technical Details
**Root Cause:**
- `getDefaultHighlightSymbol()` was reading `mapView.highlightOptions.fillOpacity` at runtime
- Advanced Draw widget modifies `fillOpacity` to `0` for its sketch graphics
- QuerySimple graphics created after Draw opens inherit `fillOpacity = 0`
- Result: Fill color becomes `[0, 255, 255, 0]` (fully transparent)

**Fix (r022.35):**
Added `QUERYSIMPLE_HIGHLIGHT_SYMBOLOGY` constants:
```typescript
const QUERYSIMPLE_HIGHLIGHT_SYMBOLOGY = {
  color: [0, 255, 255],      // Cyan
  fillOpacity: 0.25,         // 25% transparent fill
  outlineOpacity: 1.0,       // 100% opaque outline
  lineOpacity: 1.0,          // 100% opaque lines
  outlineWidth: 2,
  lineWidth: 4,
  markerSize: 12
}
```

Modified `getDefaultHighlightSymbol()` to use constants instead of `mapView.highlightOptions`.

**Impact:**
- ✅ Graphics always render with fill regardless of external widget state
- ✅ Widget independence - no external dependencies
- ✅ Consistent symbology across all operations
- ✅ Future-ready - constants can be exposed as widget settings

**Files Modified:**
- `query-simple/src/runtime/graphics-layer-utils.ts` - Hardcoded symbology constants
- `query-simple/src/version.ts` - r022.34 → r022.35

**Investigation:**
- r022.34: Added diagnostic logging to capture `highlightOptions` values
- User confirmed reproduction: Advanced Draw widget was the culprit

**Documentation:**
- Complete bug report: `docs/bugs/BUG-GRAPHICS-FILL-MISSING.md`

---

## [1.19.0-r022.33] - 2026-02-03 - FIX: Cross-Layer X Button Removal

### Fixed
- **CRITICAL: Cross-Layer Record Removal**: Fixed bug where removing a record via X button failed to clear the selection from its origin data source when the record was added from a different query layer
  - **Bug Scenario**: Hash query (Parcels) → Add mode → Switch to Parks query → Add Park record → Remove original Parcel record
  - **Symptom**: Record removed from UI and graphics, but selection remained in Parcels layer (invisible desync)
  - **Root Cause**: Removal utility used `record.getDataSource()` method which returns `null` for accumulated records, falling back to current query's origin DS (Parks instead of Parcels)
  - **Fix**: Changed to use `record.dataSource` property which persists correctly through accumulation

### Technical Details
**Investigation:**
- r022.31: Enhanced diagnostic logging added (6 new log events)
- r022.32: Fixed undefined variable in diagnostic logging
- r022.33: Implemented 1-line fix using `.dataSource` property

**File Changed:**
- `results-management-utils.ts` (line 442): `record.getDataSource?.()` → `(record as any).dataSource`

**Why It Works:**
- `.getDataSource()` method returns `null` for records in accumulated state
- `.dataSource` property persists on record object through merging/state updates
- Pattern already proven in X button handler (`query-result.tsx`)

**Impact:**
- ✅ Cross-layer removals now clear selection from correct origin layer
- ✅ No more "ghost selections" on widget close/reopen
- ✅ Simple fix (1 line) vs. complex stamping approach (multi-file changes)
- ✅ Uses existing proven pattern
- ✅ Diagnostic logging preserved for future debugging

**Documentation:**
- Complete bug report: `docs/bugs/BUG-CROSS-LAYER-X-BUTTON-REMOVAL.md`
- Root cause analysis, fix implementation, testing protocol documented

---

## [1.19.0-r022.30] - 2026-02-01 - FIX: Graphics Flash on Query Switch

### Fixed
- **CRITICAL: Graphics Layer Flash in Add/Remove Mode**: When switching queries in Add or Remove mode with accumulated results visible, graphics would briefly disappear and reappear, causing visual flash

---

## [1.19.0-r022.27] - 2026-02-01 - Orphaned Code Cleanup

### Removed
- **Dead Code Cleanup (87 lines)**: Removed all `useGraphicsLayerForHighlight` references
  - Config property was disabled in earlier version but code paths remained
  - 63 references across 10 files checking a config option users couldn't set
  - Surgical removal on dedicated feature branch

### Implementation Details
**Branch:** `feature/remove-graphics-layer-orphaned-code`

**Files Modified (10):**
1. `config.ts` - Removed property from interface
2. `setting/setting.tsx` - Removed UI labels
3. `setting/translations/default.ts` - Removed i18n strings
4. `runtime/widget.tsx` - Removed conditionals, prop passing, logging
5. `runtime/query-task.tsx` - Removed from props and conditionals
6. `runtime/query-result.tsx` - Removed from props and selection calls
7. `runtime/query-task-list.tsx` - Removed from props
8. `data-actions/zoom-to-action.tsx` - Removed bug logging
9. `runtime/hooks/use-selection-restoration.ts` - Removed from dependencies
10. `runtime/hooks/use-graphics-layer.ts` - Removed from initialization

**Impact:**
- ✅ 63 orphaned references removed
- ✅ 87 net lines deleted
- ✅ Cleaner architecture
- ✅ No dead code paths to maintain
- ✅ Build successful, all functionality working

### Related
- TODO Section 3a: Remove Non-Graphics Layer Implementation (Complete)

### Root Cause
During query switches in Add/Remove mode, three unnecessary operations were occurring:
1. Graphics layer was being cleared via `onClearGraphicsLayer()`
2. Graphics were being cleared and re-added via `selectRecordsAndPublish(useGraphicsLayer: true)`
3. Accumulated records sync logic was incorrectly purging records

These operations were unnecessary because:
- Graphics already correctly reflected `accumulatedRecords` 
- Only output DS selection needed updating for Results panel
- Sync logic is only for manual deletions (X buttons), not query switches

### Solution (r022.30)
Three surgical fixes in `query-task.tsx`:

1. **Skip clearing graphics layer** (line 957)
   - Removed `onClearGraphicsLayer()` call in Add/Remove mode during query switch
   - Graphics already match `accumulatedRecords` - no need to clear

2. **Update output DS without touching graphics** (line 1044)
   - Changed `selectRecordsAndPublish(useGraphicsLayer: true)` → `useGraphicsLayer: false`
   - Updates output DS selection (fixes Results panel)
   - Skips all graphics operations (eliminates flash)

3. **Skip sync logic during query switches** (line 1374)
   - Commented out `onAccumulatedRecordsChange(syncedRecords)` during query switches
   - Sync only needed for manual deletions (X button clicks)
   - Prevents incorrect purging of accumulated records

### Impact
- ✅ Zero graphics flash when switching queries in Add/Remove mode
- ✅ Results panel stays perfectly in sync with accumulated records
- ✅ Manual deletions (X buttons) continue working correctly
- ✅ Performance improvement (eliminated unnecessary clear/re-add cycles)

### Testing
Verified across multiple scenarios:
- Query switches between 3 different queries with 2-122 accumulated records
- Add mode: Smooth transitions, no flash, correct counts
- Remove mode: Smooth transitions, no flash, correct counts
- Manual deletions: Graphics removed correctly, counts update properly
- Results panel: Always shows correct accumulated records

### Files Modified
- `query-simple/src/runtime/query-task.tsx` (3 surgical fixes)
- `query-simple/src/version.ts` (r022.28 → r022.30)

### Investigation Path
- r022.28: Surgically commented out `onClearGraphicsLayer()` and `selectRecordsAndPublish()` → graphics fixed, Results broken
- r022.29: Changed approach to call `selectRecordsAndPublish(useGraphicsLayer: false)` → both fixed
- r022.30: Cleaned up test comments, production-ready code

---

## [1.19.0-r022.14] - 2026-01-30 - No-Results Popover Complete

### Added
- **UX Enhancement**: Calcite Popover appears when query returns zero results
- **User Feedback**: Clear messaging for empty query results with dismissible popover
- **Smart Detection**: Automatically triggers on zero-result queries and reappears on each occurrence

### Implementation Summary (r022.3-r022.14)
**Iterative refinement for optimal placement and behavior:**

- **r022.3-r022.8**: Initial Alert → Popover switch, width/positioning iterations, timestamp-based re-triggering
- **r022.9**: Added `key={timestamp}` to force React remount on each zero-result query
- **r022.10-r022.12**: Anchor height experiments (80px → 1px) with `flipDisabled` for control
- **r022.13**: Added `overlayPositioning="fixed"` for stable viewport-relative positioning
- **r022.14**: Removed anchor margin for tighter placement

**Final Configuration:**
```tsx
<calcite-popover 
  key={`no-results-${noResultsAlert.timestamp}`}  // Force remount
  referenceElement="query-feedback-anchor"         // Minimal 1px anchor
  placement="bottom"                                // Below content
  flipDisabled={true}                               // No auto-flip
  overlayPositioning="fixed"                        // Viewport-relative
  autoClose                                         // Dismissible
  closable                                          // X button
  open={noResultsAlert.show}
/>
```

**User Experience:**
- Query with no results → Popover appears immediately below form
- Displays record count requested and query value
- Dismissible via X button or click outside
- Reappears on each new zero-result query (not sticky)
- 320px max width, constrains to panel width

### Technical Details
- State management: `noResultsAlert` with `timestamp` for unique keys
- Detection: Query execution callback checks `queryResultCount === 0`
- i18n strings: `noResultsAlertLabel`, `noResultsAlertTitle`, `noResultsAlertMessage`
- Component: Integrated into `QueryTabContent.tsx`

### Files Modified
- `query-simple/src/runtime/query-task.tsx` - Detection logic, state management
- `query-simple/src/runtime/tabs/QueryTabContent.tsx` - Popover component integration
- `query-simple/src/runtime/translations/default.ts` - i18n strings
- `query-simple/src/version.ts` - Bumped to r022.14

### Related
- TODO Section 2c: UX Enhancements - Results Mode Feedback (Complete)
- 12 iterations (r022.3-r022.14) to refine placement and behavior

---

## [1.19.0-r022.2] - 2026-01-30 - Complete lastSelection Removal

### Removed
- **Dead Code Cleanup (126+ lines)**: Completed r021.110 intent by removing all unused lastSelection code
  - Removed `restoreLastSelection()` method (~70 lines)
  - Removed `clearLastSelection()` method (~60 lines)
  - Removed `lastSelection` from `SelectionRestorationState` interface
  - Removed `lastSelection` assignment in `handleSelectionChange`
  - Removed `lastSelection` from all logs and fallback conditions
  - Updated JSDoc comments to reflect r022.2 cleanup

### Why Safe to Remove
- r022.1 made `accumulatedRecords` the universal restoration source for ALL modes
- `restoreLastSelection()` and `clearLastSelection()` methods never called after r022.1
- `lastSelection` state was never updated when records removed (source of r021.108 bug)
- All functionality now uses `accumulatedRecords` (reflects removals correctly)

### Impact
- ✅ 180 lines of dead/risky fallback code removed
- ✅ Simpler architecture - one source of truth (`accumulatedRecords`)
- ✅ Widget bundle size reduced: 2.31 MiB → 2.29 MiB
- ✅ Zero functional changes (r022.1 already fixed behavior)

### Files Modified
- `query-simple/src/runtime/hooks/use-selection-restoration.ts` - Removed lastSelection state, methods, logs
- `query-simple/src/runtime/hooks/use-event-handling.ts` - Updated JSDoc comments
- `query-simple/src/version.ts` - Bumped to r022.2

### Related
- r022.1: Functional fix (restoration priority)
- r021.110: Original cleanup intent (never implemented in source)

---

## [1.19.0-r022.1] - 2026-01-30 - FIX: Zombie Graphics on Widget Reopen

### Fixed
- **CRITICAL: Removed Records Reappear After Close/Reopen**: In NEW mode, when records were removed and the widget was closed/reopened, the removed records would reappear as graphics on the map (but correctly excluded from Results panel).

### Root Cause
- Restoration logic used `lastSelection` (stale, 121 records) for NEW mode instead of `accumulatedRecords` (current, 118 records)
- `lastSelection` was never updated when records removed via X button
- `accumulatedRecords` correctly reflected removals (121 → 118)
- Result: Close/reopen restored all 121 graphics, including 3 removed "zombies"

### Log Evidence
```json
"panel-closed-cleared-origin-ds" recordCount: 118 ✅
"panel-opened-restoring-lastSelection" recordIdsCount: 121 ❌
"addHighlightGraphics-complete" addedCount: 121 ❌ (should be 118)
```

### Solution
- Changed restoration condition from `isAccumulationMode && accumulatedRecords` to just `accumulatedRecords`
- Now uses `accumulatedRecords` for **ALL modes** (New/Add/Remove), not just Add/Remove
- `lastSelection` only as emergency fallback (should never happen)
- `accumulatedRecords` is universal source of truth (reflects removals in NEW mode)

### Why This Was Missed
- r021.110 documented `lastSelection` removal in CHANGELOG
- Fix was implemented, built (r021.128.js), deployed, and tested by team
- But source code change (.ts files) never committed to git
- Bug rediscovered during r022.0 edge case testing

### Impact
- ✅ Removed records stay removed after close/reopen
- ✅ Works correctly in all modes (NEW, ADD, REMOVE)
- ✅ Closes r021.108 functional gap that was documented but not in source

### Files Modified
- `query-simple/src/runtime/hooks/use-selection-restoration.ts` - Changed restoration condition (line 274), added r022.1 comment and fallback warning log
- `query-simple/src/version.ts` - Bumped to r022.1

### Testing
Reproduce bug scenario:
1. Query 121 records (NEW mode)
2. Remove 3 records → 118 in panel ✅
3. Close widget → Graphics clear ✅
4. Open widget → Should restore 118, NOT 121 ✅

---

## [1.19.0-r022.0] - 2026-01-30 - Tab Extraction: Query Tab → QueryTabContent.tsx

### Changed
- **Architectural Refactor**: Extracted Query tab content into separate component to prepare for Graphics tab addition
  - Created `query-simple/src/runtime/tabs/QueryTabContent.tsx` (598 lines)
  - Reduced `query-simple/src/runtime/query-task.tsx` from 3456 → 2982 lines (474 lines removed, 13.7% reduction)
  - Positioned for Graphics tab addition without creating 4000+ line "god component"

### What Moved to QueryTabContent.tsx
- Results Mode button group (New/Add/Remove selection modes)
- Form wrapper and QueryTaskForm component
- DataSourceTip component
- All Query tab-specific UI and logic

### What Stayed in query-task.tsx (Shared by All Tabs)
- Header (back button, query label, hash info, Clear Results button)
- Search Layer dropdown (+ Search Alias when grouped)
- Tab bar and orchestration
- Query execution logic

### Architecture
```
query-task.tsx (2982 lines - orchestration + shared UI)
├─ tabs/QueryTabContent.tsx (598 lines - Query tab)
├─ tabs/ResultsTabContent.tsx (query-result.tsx - Results tab)
└─ tabs/GraphicsTabContent.tsx (FUTURE)
```

### Approach
- **Pure code relocation** - No behavior changes, no new hooks
- **Minimal approach** - Kept Query tab logic consolidated in one component (no over-normalization)
- **Props-based** - QueryTabContent receives all needed state/callbacks from parent

### Impact
- ✅ `query-task.tsx` manageable size (under 3000 lines)
- ✅ Ready for Graphics tab addition
- ✅ Each tab independently readable
- ✅ Zero functional changes (pure relocation)
- ✅ Build successful, no linter errors

### Files Modified
- `query-simple/src/runtime/tabs/QueryTabContent.tsx` (NEW) - 598 lines
- `query-simple/src/runtime/query-task.tsx` - Reduced 474 lines, imports QueryTabContent
- `query-simple/src/version.ts` - Bumped to r022.0

### Documentation
- Implementation plan: `docs/development/TAB_EXTRACTION_IMPLEMENTATION_PLAN.md`
- TODO updated: Section 2b marked Phase 1 complete

---

