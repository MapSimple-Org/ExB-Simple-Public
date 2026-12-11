# FLOW-14: Typeahead Suggest

End-to-end flow for the typeahead/suggest dropdown that appears as the user
types in a free-form text input field.

## Key Files

| File | Role |
|------|------|
| `query-task-form.tsx` | Integration host: calls `useSuggest`, renders `SuggestPopover` |
| `useSuggest.ts` | Custom hook: state machine, input discovery, keyboard nav, debounce |
| `suggest-utils.ts` | Pure utilities: `fetchSuggestions()`, `injectValueIntoInput()`, cache |
| `SuggestPopover.tsx` | Dropdown UI: dual-path rendering (desktop/mobile), highlight matching |

## Architecture Overview

```
query-task-form.tsx
  |
  +-- useSuggest(options)
  |     |
  |     +-- MutationObserver discovers <input> inside SqlExpressionRuntime
  |     +-- Capture-phase input listener reads typed value
  |     +-- useReducer state machine (idle -> debouncing -> fetching -> results)
  |     +-- Debounce 300ms -> fetchSuggestions() via suggest-utils.ts
  |     +-- Client-side cache narrowing (avoids redundant server calls)
  |     +-- Keyboard handler (ArrowUp/Down, Enter, Escape)
  |     +-- Returns { suggestProps, resetSuggest }
  |
  +-- <SuggestPopover {...suggestProps} />
        |
        +-- Desktop: position:fixed div (viewport coords)
        +-- Mobile:  jimu-ui Popper (portaled to document.body)
```

## Flow Diagram

```
User types in free-form input
  |
  v
[input event captured] -----> useSuggest: dispatch SET_QUERY
  |                                 |
  |                          shouldSuggestForInput(typed, minChars) false?
  |                          (only spaces, or shorter than minChars as typed)
  |                              yes --> status: idle, popover closed
  |                              no  --> status: debouncing
  |                                         |
  |                                    [300ms debounce]
  |                                         |
  |                                  Cache hit for prefix?
  |                                   yes --> filterCachedSuggestions()
  |                                   no  --> fetchSuggestions()
  |                                              |
  |                                     FeatureLayer.queryFeatures()
  |                                     (UPPER(field) LIKE <pattern>,
  |                                      shape picked by operator:
  |                                      'V%' default, '%V%' contains,
  |                                      '%V' ends-with)
  |                                              |
  |                                     dispatch FETCH_SUCCESS
  |                                              |
  v                                              v
                                    SuggestPopover renders dropdown
                                              |
                                     +--------+--------+
                                     |                 |
                                  Desktop           Mobile
                                     |                 |
                              position:fixed     jimu-ui Popper
                              getBoundingClientRect  portals to body
                              scroll/resize listeners  autoUpdate
                                     |                 |
                                     +--------+--------+
                                              |
                                     User selects item
                                     (mousedown or Enter)
                                              |
                                     injectValueIntoInput()
                                     (DOM manipulation + React event)
                                              |
                                     dispatch SELECT_ITEM
                                     (popover closes, state resets)
```

## Dual-Path Rendering (r028.067-070)

The SuggestPopover dropdown uses two different positioning strategies depending
on the browser size mode. This is necessary because of conflicting CSS
constraints in the ExB layout hierarchy.

### Why Two Paths?

The DOM hierarchy between MobilePanel and the input has multiple
`overflow: hidden` ancestors (`.query-task__content`, Tabs container) AND
MobilePanel applies a CSS `transform` that creates a new containing block.

- `position: fixed` is trapped by the transform (behaves like `absolute`)
- `position: absolute` is clipped by `overflow: hidden` ancestors

Neither pure-CSS approach works on mobile. Desktop usually has no transform
trap, so `position: fixed` works there.

**r028.173 (BUG-SUGGEST-POSITION-001):** desktop does have the trap when the
widget is in a floating panel (opened from a controller), because the panel is
positioned with a CSS transform. The list rendered offset by the panel's
position. The desktop path now checks the input's ancestors for a transform,
perspective or filter, and takes the mobile (Popper) path when it finds one.

### Desktop Path

```
SuggestPopover
  |
  +-- div with position:fixed
  +-- top: inputElement.getBoundingClientRect().bottom
  +-- width: inputElement.getBoundingClientRect().width
  +-- maxHeight: max(60, min(240, viewport bottom - input bottom - 16))
  +-- scroll/resize event listeners update position
```

Detection: `hooks.useCheckSmallBrowserSizeMode()` returns `false` AND no ancestor of the input has a transform, perspective or filter (r028.173).

### Mobile Path

```
SuggestPopover
  |
  +-- jimu-ui Popper (backed by @floating-ui/react)
  +-- reference: inputElement
  +-- placement: bottom-start
  +-- offsetOptions: [-10, 6] (alignment tuning)
  +-- flipOptions: false (prevent upward flip)
  +-- autoUpdate: true (reposition on scroll/resize)
  +-- Portals to document.body (escapes overflow + transform)
  +-- trapFocus: false, autoFocus: false (input keeps focus)
  +-- Popper wrapper: boxShadow: none (clean appearance)
```

Detection: `hooks.useCheckSmallBrowserSizeMode()` returns `true`, OR on desktop an ancestor of the input traps `position: fixed` (r028.173). The `popover-position` log carries `path` and `fixedTrap`.

**One target box (r028.173):** typeahead serves the first free-form clause only. Input events from any other text box in the filter are ignored (`input-ignored-not-target`). Before r028.173 they opened the first box's list.

### Shared Between Both Paths

- `popoverBaseStyle`: background, border, scrollbar, `.suggest-item` styles
- `suggestionContent`: loading state, item list with highlight, no-results
- `onMouseDown` with `preventDefault()`: fires before blur to prevent
  the input losing focus before the selection registers
- ARIA: `role="listbox"`, `role="option"`, `aria-selected`, `id` attributes
- `maxHeight` calculation: `max(60, min(240, window.innerHeight - rect.bottom - 16))`

## State Machine (useReducer)

| Status | Meaning |
|--------|---------|
| `idle` | No query or query too short |
| `debouncing` | User is typing, waiting 300ms |
| `fetching` | Server query in flight |
| `results` | Suggestions available, popover open |
| `no-results` | Query returned nothing |
| `error` | Fetch failed |

Actions: `SET_QUERY`, `FETCH_START`, `FETCH_SUCCESS`, `FETCH_ERROR`,
`SELECT_ITEM`, `SET_ACTIVE_INDEX`, `CLOSE`, `RESET`.

## Input Discovery

`useSuggest` uses a `MutationObserver` on the `sqlExprRuntimeContainerRef` div
to find the `<input>` element rendered by `SqlExpressionRuntime`. This is
necessary because `SqlExpressionRuntime` is a framework component that does
not expose a ref to its internal input. The observer watches for `childList`
and `subtree` mutations, then queries for `input[type="text"]`.

## Cache Optimization

`suggest-utils.ts` defines the cache shape (`SuggestCache`: query, results,
isComplete, operator, additionalWhere; no field identifier). `useSuggest`
holds one cache entry per hook instance in `suggestCacheRef`, so the cache is
scoped per mounted form (the form remounts per `configId`), not keyed by field
name. When the user extends a previous query (e.g., "ABC" after "AB"),
`filterCachedSuggestions()` filters the cached results client-side instead of
hitting the server again.

`filterCachedSuggestions()` returns null (server re-query) when any of these
hold: no cache; the operator or `additionalWhere` differs from the cached
entry; the operator is not monotonic-narrowing (CONTAINS, ENDS_WITH); the
cached set was truncated at `fetchLimit` (`isComplete` false); or the new
query does not start with the cached query. The cache ref is also nulled on
unmount and by `resetSuggest()`. Field change is not a check inside
`filterCachedSuggestions()`; it is covered by the per-`configId` remount.

## Suggest WHERE Clause Builders

Two builders in `suggest-utils.ts` assemble the suggest `where` string. Config
provenance for the parts they read (`jimuFieldName`, `operator`,
`valueOptions.value`) is in `CFG-04-ATTRIBUTE-FILTER.md`; this table covers
the runtime transformation only. Anchors re-read at c8a281d.

| Element | Source | Transformation | Anchor (`suggest-utils.ts`) |
|---|---|---|---|
| Fixed-clause field name (`partToWhereClause`) | `part.jimuFieldName \|\| part.fieldName` | must pass `RE_VALID_FIELD_NAME = /^[A-Za-z_][\w.]*$/`, else null; interpolated unquoted | `:25`, `:214`, `:217` |
| Fixed-clause operator | `part.operator` | must start with `STRING_OPERATOR_` or `NUMBER_OPERATOR_`; unknown operator yields null | `:219-220`, `:236`, `:250`, `:245`, `:260`, `:264` |
| Fixed-clause string value | `part.valueOptions.value` (array or object unwrapped) | `String(value).replace(/'/g, "''")` only; no upper-casing, no trim, `%` and `_` pass through | `:215`, `:227-232`, `:237` |
| Fixed-clause number value | same | `Number(value)`; null on `isNaN` | `:251-252` |
| Fixed-clause emitted forms | | `=`, `<>`, `LIKE '%v%'`, `LIKE 'v%'`, `LIKE '%v'`, `NOT LIKE '%v%'`; numeric `= <> >= <= > <` | `:239-244`, `:254-259` |
| Fixed clauses joined | `sqlExprObj.logicalOperator` (default `AND`) | joined into `additionalWhere` | `:185-188` |
| Typed-clause field name (`fetchSuggestions`) | `options.fieldName` from `detectFreeFormInput` (`:166`) | `isValidFieldName` check; on failure logs `fetch-rejected` and returns `[]`; otherwise unquoted in `UPPER(field)`, `outFields`, and `orderByFields` | `:288-295`, `:341`, `:358`, `:362` |
| Typed-clause LIKE pattern | `options.operator` | CONTAINS and DOES_NOT_CONTAIN `'%q%'`; ENDS_WITH `'%q'`; everything else including null `'q%'` | `:329-340` |
| Typed value | `options.query` (the DOM input value) | `.replace(/'/g, "''").toUpperCase()`; no trim, no length cap, `%` and `_` pass through; the gate is upstream in `useSuggest.ts:270`: `shouldSuggestForInput` (r028.177), which refuses a spaces-only box whatever `minChars` is and otherwise counts the length as typed | `:327` |
| Combination | | `(typed) AND (additionalWhere)`, literal `AND` regardless of `logicalOperator` | `:344-346` |
| Send | | `createQuery()`, `queryObj.where = where`, `outFields`, `returnGeometry=false`, `returnDistinctValues=true`, `num=limit`, `orderByFields`; then `featureLayer.queryFeatures(queryObj)` | `:356-364` |

**Relation to the text case step (r028.170).** The typeahead's own lookup clause is
unchanged: `UPPER(field) LIKE <pattern>` with its own single apostrophe escape and
upper-casing (`:327-342`), and its fixed clauses with their own single escape
(`:237`). It does not call `sanitizeQueryInput` and is not touched by the query's
`textCaseMode`; the typeahead always upper-cases, whatever the mode. A suggestion
the user picks is written into the form's text box by `injectValueIntoInput`
(`:406`); the search that follows is submitted through the form like typed text, so
the value is escaped once, by Experience Builder's SQL builder, and the query's
text case mode applies to the search clause (FLOW-02, Text Case Step). This
section had no cross-reference to the old SQL rewrite to correct.

## Keyboard Navigation

Handled in `useSuggest` via a capture-phase `keydown` listener attached to the
`sqlExprRuntimeContainerRef` div (the input's ancestor), not to the input
itself:

| Key | Action |
|-----|--------|
| ArrowDown | Move activeIndex forward (wraps to 0) |
| ArrowUp | Move activeIndex backward (wraps to end) |
| Enter | Select active item (if any), otherwise normal form submit |
| Escape | Close popover (refocuses input) |
| Tab | Close popover (lets focus move on normally) |

The Enter key guard in `query-task-form.tsx:708` prevents form submission
when the user is selecting a suggestion with Enter.

## Integration Points

- **query-task-form.tsx:192** -- `useSuggest()` call with config from query item
- **query-task-form.tsx:708** -- Enter key guard for suggest selection
- **query-task-form.tsx:822** -- `resetSuggest()` as step 3 of `resetQuery`, which runs on the Reset button click (`:1474`); `sqlExprObj` is a `useCallback` dependency, not a trigger
- **query-task-form.tsx:1349** -- `<SuggestPopover {...suggestProps} />`

## Debug Logging

Activate with `?debug=SUGGEST`. 13 log points across `useSuggest.ts` and
`suggest-utils.ts`. The `popover-position` event in `SuggestPopover.tsx` logs
positioning data (rectBottom, spaceBelow, computedMaxHeight, isMobile).

## Test Coverage

| Test File | Tests | Coverage |
|-----------|-------|----------|
| `suggest-utils.test.ts` | 19 | `isValidFieldName` only (8 accepted identifiers, 11 rejected strings). No tests for `fetchSuggestions`, `filterCachedSuggestions`, `injectValueIntoInput`, or `detectFreeFormInput` |

---

*Last updated: r028.177 (2026-12-11): a box holding only spaces never starts a lookup (`shouldSuggestForInput` in `suggest-utils.ts`, logged as `input-ignored-whitespace` on the SUGGEST tag); text with a real character is counted and looked up as typed (BUG-SUGGEST-WHITESPACE-001). Prior: r028.173 (2026-12-07) -- desktop takes the Popper path inside a transformed ancestor (floating panel); input from a non-target text box is ignored. Prior: r028.170 (2026-12-07) -- added the relation to the text case step under Suggest WHERE Clause Builders; the typeahead's own clauses and escaping are unchanged. Prior: r028.118 (2026-06-02) -- accuracy audit: Enter-guard line ref, maxHeight floor, Tab key row. Drift corrections 2026-09-12 (review), no code change.*

## Corrections applied 2026-09-12 (flow drift verification)

Anchors are path:line at c8a281d (working tree identical for `widgets/`). Source: `.review/2026-09-12/flow-drift/FLOW-14.md`.

- Flow diagram, queryFeatures step: doc showed only `UPPER(field) LIKE 'VALUE%'`. Code picks the pattern by operator: `'%q%'` for CONTAINS and DOES_NOT_CONTAIN, `'%q'` for ENDS_WITH, `'q%'` for everything else. `widgets/query-simple/src/runtime/suggest-utils.ts:329-341`. Report section 1, row "54-55".
- Flow diagram, item selection: doc said "click or Enter". Pointer path is `onMouseDown` with `preventDefault`. `widgets/query-simple/src/runtime/SuggestPopover.tsx:210-214`. Report section 1, row "72-73".
- Cache Optimization: doc said `suggest-utils.ts` maintains a per-field cache. `SuggestCache` carries query, results, isComplete, operator, additionalWhere and no field identifier (`suggest-utils.ts:61-72`); the one cache ref lives in the hook instance (`widgets/query-simple/src/runtime/useSuggest.ts:192`), which remounts per `configId` (`widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx:390`). Report section 1, row "165-167".
- Cache Optimization, invalidation: doc listed field change and prefix mismatch. `filterCachedSuggestions` returns null on operator or `additionalWhere` change (`suggest-utils.ts:99`), non-narrowable operator (`:102`), incomplete result set (`:105`), prefix mismatch (`:110`); the ref is nulled on unmount (`useSuggest.ts:376`) and in `resetSuggest` (`:530`). Field name is not checked inside `:61-116` (report: `sed -n 61,72p` piped to `grep fieldName`, 0 hits; control `grep -c fieldName` on the file, 34). Report section 1, row "168-169".
- Keyboard Navigation: doc said the keydown listener is on the input. It is attached to the container div. `useSuggest.ts:471-472`. Report section 1, row "173".
- Integration Points: doc said `resetSuggest()` runs on `sqlExprObj` change at `:772`. It runs at `query-task-form.tsx:822` as step 3 of `resetQuery` (`:815-823`), which is invoked only from the Reset button `onClick` at `:1474` (`grep -n resetQuery`, 2 hits: `:815`, `:1474`). Report section 1, row "190".
- Test Coverage: doc said the 19 tests cover fetchSuggestions, cache, field validation, injection. The file imports only `isValidFieldName` (`widgets/query-simple/tests/suggest-utils.test.ts:8`), two describe blocks at `:12` and `:48`, 19 `it(` blocks. `grep -n 'fetchSuggestions\|filterCachedSuggestions\|injectValueIntoInput\|detectFreeFormInput'` on the test file: 0 hits, exit 1; the same pattern hits `suggest-utils.ts` and `useSuggest.ts`. Report section 1, row "203".
- Added "Suggest WHERE Clause Builders" section: `partToWhereClause` (`suggest-utils.ts:213-265`) and `fetchSuggestions` (`:284-385`) were not described anywhere in the prose. Config side pointed to `CFG-04-ATTRIBUTE-FILTER.md`. Report section 2c.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-14.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/default-query-item.ts` | 74 |
| `widgets/query-simple/src/runtime/SuggestPopover.tsx` | 270 |
| `widgets/query-simple/src/runtime/query-task-form.tsx` | 1510 |
| `widgets/query-simple/src/runtime/suggest-utils.ts` | 445 |
| `widgets/query-simple/src/runtime/tabs/QueryTabContent.tsx` | 504 |
| `widgets/query-simple/src/runtime/useSuggest.ts` | 549 |
| `widgets/query-simple/tests/suggest-utils.test.ts` | 92 |
| `widgets/shared-code/mapsimple-common.ts` | 23 |
| `widgets/shared-code/mapsimple-common/debug-logger.ts` | 245 |
| `widgets/shared-code/mapsimple-common/widget-config-manager.ts` | 474 |

Names in the report not resolved to a scope file: `.../client/jimu-ui/lib/components/overlay/popper/{popper,core,type}.d.ts`
