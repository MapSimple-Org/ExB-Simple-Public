# Release QS-r028.177 + FS-r005.026

**Release Date:** 2026-12-11
**Experience Builder Version:** 1.20.0+
**Previous Release:** QS-r028.174 + FS-r005.026 (December 7, 2026)

A small follow-up release. The Query tab now says in plain words why Search will not run, in a
place every layout draws and every user can read, and the typeahead no longer reacts to a box that
holds only spaces. The rule for when Search is blocked did not change, and no setting changed, so
there is nothing to do after you update.

## What's Included

| Family | Version | Status |
|--------|---------|--------|
| **QuerySimple + HelperSimple** | 1.20.0-r028.177 | Fixes, wording and accessibility |
| **FeedSimple** | 1.20.0-r005.026 | No change, carried forward |
| **shared-code** | Required by both | Unchanged |

> **Reminder (FeedSimple Installation):** Since r004, FeedSimple requires `shared-code/`. You
> must copy both `feed-simple/` and `shared-code/` into your widgets folder.

---

## What's New

### The Query tab says why Search is blocked (r028.175, r028.176)

Reported on the Esri Community against r028.174: on a filter with two text boxes, a "REQUIRED" tag
appeared beside the first box, which reads as "the first box is mandatory". That was never the
rule. The rule is "enter at least one value", and any box will do. Separately, in some layouts the
small popup that explained a blocked Search was not drawn at all, so pressing Search or Enter on an
empty form appeared to do nothing.

What you see now, when every box in a filter is empty:

- **A line of text above the boxes.** One box: "Enter a value to search". Two or more: "Enter at
  least one value to search". It is there from the start and goes away the moment any box has a
  value.
- **Pressing Search or Enter on the empty form turns that line into an alert, in place:** bold
  text in an outlined box, with one short shake. It stays until a box has a value. The shake does
  not run for people who have asked their system to reduce motion.
- **The "REQUIRED" tag and the popup are gone from the Query tab.** Keyboard focus now stays in the
  text box after a blocked press.
- **While a layer is still loading**, pressing Search shows "The data source is still loading. Try
  again in a moment." in the same place.
- **Spatial tab:** the tag beside an unmet input reads "Required" in sentence case. Nothing else on
  that tab changed.

Why it is built this way: the explanation is real text in the form, so it is drawn in every layout,
can be read by screen readers, does not depend on color to be noticed, and sits next to the boxes
the user has to fill. The boxes' group points at the line for assistive technology, and a blocked
press is still announced once. The full reasoning, with the WCAG 2.2 criteria each choice answers
to, is in `docs/query-simple/QUERY_TAB_BLOCKED_SEARCH_ACCESSIBILITY.md`.

### When Search is blocked, and when it is not

Nothing about the rule changed in this release, but it was never written down, so here it is. It is
also in `docs/user-guide/SETTINGS_AT_A_GLANCE.md`, under "Runtime behaviors".

| Your filter has | With nothing filled in |
|---|---|
| Only typed boxes (text, number, date) | Search is blocked and the line above the boxes says why. Filling any one box is enough, whatever the field type, and whether the clauses are joined with AND or OR. |
| At least one pick list (a dropdown of unique or predefined values) | Search is never blocked. An untouched pick list means "do not filter on this field", so an empty search returns every record the layer allows. |

Two things follow from that, and both have surprised people:

- Adding one pick list anywhere in a filter turns the empty-form block off for the whole filter.
  This is why some layers show the line and others do not.
- The **Show "- All -" option** checkbox in the SQL Expression Builder only shows or hides that
  entry in the list. It does not make a selection required.

There is no setting that turns the block on or off. If you do not want a search that returns
everything, build the filter from typed boxes only.

### Typeahead ignores a box that holds only spaces (r028.177)

Typing only spaces into a text box used to count toward the typeahead's minimum characters, so the
list opened with "No matches found" while the Search button, correctly, stayed blocked. Both now
agree: a box that holds only spaces is empty, and the typeahead does nothing. Once the box has a
real character, the text is counted and looked up exactly as typed, as before.

## For developers

- New debug events. On the `FORM` tag: `blocked-line` (which sentence is shown and whether it is a
  notice or an alert) and `search-refused` now carries the press count. On the `SUGGEST` tag:
  `input-ignored-whitespace`. Enable with `?debug=FORM,SUGGEST`.
- New pure functions with tests: `getQueryRequiredHint` and `getQueryFormLineKey` in
  `block-reason-utils.ts`, and `shouldSuggestForInput` in `suggest-utils.ts`.
- Full detail for each item is in `docs/query-simple/CHANGELOG.md`, entries r028.175 to r028.177.

**Tests:** 56 suites, 2059 tests for the full package, all passing on Experience Builder 1.20.

## Installation

Copy the widget folders to your Experience Builder installation:

```
your-extensions/widgets/
  query-simple/
  helper-simple/
  feed-simple/
  shared-code/
```

## Compatibility

- ArcGIS Experience Builder 1.20.0 or later
- Tested with ArcGIS Online and ArcGIS Enterprise

## Backward Compatibility

- All existing configurations work unchanged. No migration is required and no setting was added,
  removed or changed.
- The rule for when Search is blocked is the same as in the previous release. Only how it is
  explained changed.
