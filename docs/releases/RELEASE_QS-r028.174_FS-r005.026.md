# Release QS-r028.174 + FS-r005.026

**Release Date:** 2026-12-07
**Experience Builder Version:** 1.20.0+
**Previous Release:** QS-r028.160 + FS-r005.024 (September 9, 2026)

A small release with fixes that matter. Text search now works on data that is not stored in
uppercase, searches containing an apostrophe work, Short IDs in links match whatever their letter
case, and the typeahead list sits where it should in a floating panel. One of these needs a minute
of your attention after you update: see "After you update" below.

## What's Included

| Family | Version | Status |
|--------|---------|--------|
| **QuerySimple + HelperSimple** | 1.20.0-r028.174 | Fixes and one new setting |
| **FeedSimple** | 1.20.0-r005.026 | No functional change, carried forward with the current shared-code |
| **shared-code** | Required by both | Updated (Short ID matching) |

> **Reminder (FeedSimple Installation):** Since r004, FeedSimple requires `shared-code/`. You
> must copy both `feed-simple/` and `shared-code/` into your widgets folder.

---

## After you update

**If your data is not stored in ALL UPPERCASE, open each query's settings once.**

Existing queries keep behaving exactly as they did before this release, so nothing changes until
you act. If a query's "is", "starts with", "ends with" or "contains" search returns nothing on your
data, this is why, and the fix is one click:

1. Open the widget's settings. A new **Text case check** section says how many of your queries have
   no saved text case mode, and has a **Check all queries** button that looks at each query's data
   and lists the ones that need a change.
2. Or open a single query's Attribute filter. The data is checked when the filter opens, and a
   warning appears under **Text case of the data** if the current choice would miss values, with a
   **Switch to Mixed case** button.

Nothing is saved until you press a switch button, and the check runs in settings only. The live app
makes no extra requests.

---

## What's New

### Text search works on mixed-case data (r028.170)

Reported on the Esri Community against r028.139: on a layer whose text values are stored in mixed
case, such as `Churchill`, a query using "is" or "contains" returned nothing, while "is any of"
worked. Earlier versions rewrote every text search to compare the field against an UPPERCASE value.
That is fast, and correct when the data is uppercase, and it matches nothing when the data is not
and the service is case sensitive.

Each query now has a **Text case of the data** setting, in its Attribute filter:

| Choice | What is sent | When to use it |
|---|---|---|
| **Mixed case (always correct)** | Experience Builder's own case-insensitive clause, untouched | Any data. The default for new queries. |
| **All uppercase (faster)** | The bare field, value uppercased | Only when every value in the searched fields is uppercase |
| **All lowercase (faster)** | The bare field, value lowercased | Only when every value is lowercase |

The fast choices exist because wrapping a field in a function stops the database from using that
field's index. Measured cost of the always-correct choice: about 80 ms per search on an indexed
field of a 637,000-row layer on ArcGIS Server, and 150 to 200 ms on an ArcGIS Online hosted layer.

- A query saved before this release has no saved choice and runs as All uppercase, exactly as
  before. No existing app changes behavior on update.
- New queries are created as Mixed case.
- Changing which fields a filter searches, picking a different layer, or rebinding a query to a new
  layer sets it back to Mixed case, because the old choice may not fit the new data.
- The setting has no effect on layers that are not case sensitive, such as ArcGIS Online hosted
  layers.

### Settings checks the data and tells you if the choice fits (r028.171)

You should not have to know how someone else's data is stored. When a query's Attribute filter is
opened in settings, the fields the setting affects are checked once, with no click:

- **A warning**, naming the fields, with **Switch to Mixed case**, when the current choice would
  miss values.
- **A suggestion**, "Searches in All uppercase will find every value.", with a switch button, when
  the query is on Mixed case and a faster choice is safe.
- **Nothing**, when the choice already fits.
- **Detect** runs the check again.
- **Check all queries**, in the new Text case check section, does this for every query with a
  filter, with progress and Cancel, and lists the results before anything is changed. One button
  switches every query that has a warning to Mixed case.

The check asks the layer for counts only. It never downloads records, never saves a choice without
a click, and never runs in the live app.

One thing to know when reading a suggestion: it means "this choice finds every value on this
layer". Some servers ignore letter case on their own, and on those the suggestion is correct even
though the data is mixed case.

### Searches containing an apostrophe work (r028.170)

A value such as `O'Brien` was escaped twice on its way to the service, so the search matched
nothing. Values are now escaped once, by Experience Builder's own SQL builder. Protection against
SQL injection is unchanged and is covered by 171 tests that run the real builder.

### Short IDs in links ignore letter case (r028.169)

`#PIN=123`, `#Pin=123` and `?PIN=123` now run the query whose Short ID is `pin`. Before, only the
exact spelling worked and any other was silently ignored, in the hash and in the query string, in
QuerySimple and in HelperSimple. The value after the `=` is passed through exactly as typed.

- Settings warns when two queries in one widget have Short IDs that differ only by case.
- Removing a record from the results now cleans the link for every Short ID the widget has
  configured, not a fixed list of five names.

### Typeahead list sits under its box in a floating panel (r028.173)

When QuerySimple was opened from a controller into a floating panel, the suggestion list appeared
away from its text box, offset by the panel's position on screen. It now sits directly under the
box. Also fixed: in a filter with more than one text box, typing in the second box no longer opens
the first box's list. Typeahead serves the first typed box in a filter.

### Smaller changes

- The text case warning is readable in the builder's dark theme (r028.172).
- Unused code and unused config fields found during a code review were removed, each verified
  unreachable. No behavior change (r028.161 to r028.163).
- Review sign-off comments were added to source files. No behavior change (r028.164 to r028.168).

## For developers

- New debug events on the `TASK` tag, all starting with `text-case`: what mode a search ran as and
  what was sent (`text-case-applied`), every time settings writes a mode (`text-case-mode-set`), and
  the settings check (`text-case-detect-start`, `text-case-detect-result`). Enable with
  `?debug=TASK`. Typeahead position is on the `SUGGEST` tag (`popover-position`).
- If you move these widgets to a newer Experience Builder version, run the injection tests first:
  `npx jest --runInBand query-value-escaping -t "TC-64"`. The apostrophe fix relies on Experience
  Builder's SQL builder doing the escaping, and those tests prove it still does.
- Full detail for each item is in `docs/query-simple/CHANGELOG.md`, entries r028.169 to r028.174.

**Tests:** 53 suites, 1843 tests for the full package, all passing on Experience Builder 1.20. A
FeedSimple-only install runs 10 suites, 329 tests.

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

- All existing configurations work unchanged. No migration is required.
- Existing queries keep the uppercase behavior until an author changes the setting. See "After you
  update".
- One behavior change in link handling: when a record is removed from the results, parameters named
  `id`, `parcel` or `shortId` are no longer removed from the link unless they are a Short ID the
  widget has configured.
