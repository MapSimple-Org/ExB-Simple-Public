# FS-FLOW-08: Color Resolution and Range Label Pipeline

## Overview

Describes the color resolution system that determines card background colors
from feed item values, supporting both exact string matching and numeric range
matching. Includes the virtual field enrichment that enables searching and
sorting by range labels.

**Key files:**
- `feed-simple/src/utils/color-resolver.ts` -- Color resolution + range label enrichment (~139 lines)
- `feed-simple/src/runtime/feed-card.tsx` -- Calls `resolveCardColor()` for card background
- `feed-simple/src/runtime/feed-controls.tsx` -- "Range label" sort option in dropdown
- `feed-simple/src/runtime/widget.tsx` -- Enrichment call + sort sentinel handling
- `feed-simple/src/config.ts` -- `RangeColorBreak` type, `colorMode` config field

Line references in this doc predate the current file sizes (r002.030 era;
color-resolver.ts is now 133 lines) and are not renumbered here. See the
corrections section at the end for the behavioral fixes verified 2026-09-12.

---

## Color Resolution Flow

```
 FeedCard render                             <- feed-card.tsx
      |
      +-- resolveCardColor(item, config)     <- color-resolver.ts:29
          |
          +-- Guard: no statusField or       :31
          |   no item[statusField]
          |   → return 'transparent'
          |
          +-- colorMode === 'range'?         :35
          |   +-- YES → resolveRangeColor()
          |   +-- NO  → resolveExactColor()
```

### Exact Match (`colorMode = 'exact'`)

```
 resolveExactColor(value, colorMap)          <- color-resolver.ts:46
      |
      +-- Guard: no colorMap → null          :47
      +-- mapped = colorMap[value]           :48
      +-- No match → null                   :49
      +-- Ensure '#' prefix                  :50
      → '#FF0000'
```

### Range Match (`colorMode = 'range'`)

```
 resolveRangeColor(value, breaks)            <- color-resolver.ts:58
      |
      +-- findMatchingBreak(value, breaks)   :59
          |
          +-- Guard: no breaks → null        :68
          +-- parseFloat(value)              :70
          |   NaN → null
          |
          +-- For each break:               :73-79
              aboveMin: min === null OR num >= min
              belowMax: max === null OR num < max
              Both true → return break
          |
          +-- No match → null               :81
```

**Matching rule:** `min <= value < max` (lower-inclusive, upper-exclusive).
`null` bounds are treated as unbounded (-∞ or +∞).

### Example

```
Config: rangeColorBreaks = [
  { min: null, max: 2.5,  color: '#D9EAD3', label: 'Low' },
  { min: 2.5,  max: 5.0,  color: '#FFE0B2', label: 'Moderate' },
  { min: 5.0,  max: null, color: '#F4CCCC', label: 'Severe' }
]

Item: { magnitude: '3.7' }

Resolution:
  parseFloat('3.7') → 3.7
  Break 0: null <= 3.7 < 2.5 → false (3.7 >= 2.5)
  Break 1: 2.5 <= 3.7 < 5.0 → true ✓
  → '#FFE0B2' (Moderate)
```

### Format handling of the resolved color

The only transformation applied to a resolver output is the `#` prefix:
`resolveExactColor` returns the mapped string as-is when it starts with `#` and
otherwise prepends `#` (color-resolver.ts:50); `resolveRangeColor` does the same
on `match.color` (color-resolver.ts:60). The result lands in the card's Emotion `css` rule
`background-color: ${bgColor};` (feed-card.tsx:458). I did not find a hex-format
validator in `widgets/feed-simple/src` or `widgets/shared-code/mapsimple-common`
with the pattern `0-9a-fA-F|0-9A-Fa-f|isValidHex|validHex|CSS\.supports`; the
two matches were `RE_TABLE_STYLE` at
`shared-code/mapsimple-common/markdown-template-utils.ts:73` and
`STYLE_HINT_RE` at `shared-code/mapsimple-common/table-builder.tsx:43`, both
table stripe-color parsing, neither on the card color path (those two hits are
the positive control for the pattern).

In exact mode, `colorMap[value]` (color-resolver.ts:48) uses the feed item's
field string directly as a property key on the `statusColorMap` object, followed
by a truthiness check on the result (color-resolver.ts:49). I did not find an
own-property check in color-resolver.ts with the pattern
`hasOwnProperty|Object\.hasOwn|\bin colorMap` (grep exit 1), nor anywhere under
`widgets/` for `hasOwnProperty|Object\.hasOwn` across `*.ts`, `*.tsx`, `*.js`
(grep exit 1); the positive control for that pattern is
`arcgis-experience-builder-1.20/client/dist/jimu-core/dnd.js` in the install,
which matched.

---

## Range Label Enrichment

`enrichItemsWithRangeLabels()` adds virtual fields to feed items so that range
labels (e.g., "Low", "Moderate", "Severe") are available for search and sort
without modifying the source data structure.

### Virtual Fields

| Field | Constant | Value | Purpose |
|-------|----------|-------|---------|
| `__colorRangeLabel` | `RANGE_LABEL_FIELD` | Break label text (e.g., "Moderate") | Search target |
| `__colorRangeOrder` | `RANGE_ORDER_FIELD` | Break index as string (e.g., "1") | Sort ordering |

### Enrichment Flow

```
 loadFeed()            (fetch time)          <- widget.tsx:848
 componentDidUpdate()  (range config change) <- widget.tsx:277
      |   both call enrichItems() (widget.tsx:379), which builds a
      |   ColorResolverConfig from config and invalidates the pipeline cache.
      |   getProcessedItems() does not enrich (comment at widget.tsx:708-709).
      |   On config change the items are cloned first (widget.tsx:276).
      |
      +-- enrichItemsWithRangeLabels(items, resolverConfig)  <- color-resolver.ts:100
          |
          +-- Guard: colorMode !== 'range'?  :104
          |   → return items unchanged
          |
          +-- Guard: no breaks or no labels? :108-110
          |   → return items unchanged
          |
          +-- For each item:                 :112-135
              |
              +-- Get rawValue from statusField  :113
              |
              +-- No value?                  :114-118
              |   → label = '', order = breaks.length (last)
              |
              +-- Find matching break index  :120-126
              |   (same min/max logic as resolveRangeColor)
              |
              +-- Match found?               :128-130
              |   → label = breaks[idx].label
              |   → order = String(idx)
              |
              +-- No match?                  :131-133
                  → label = '', order = String(breaks.length)
```

**Sort ordering:** Uses the break's array index (0, 1, 2...) so items sort
in the order the user defined the breaks — not alphabetically. Unmatched items
sort last (`index = breaks.length`).

**In-place mutation:** Items are modified in-place for performance. The virtual
fields are added before the processing pipeline runs, so they're available to
both search and sort stages.

---

## Sort Dropdown Integration

```
 FeedControls                                <- feed-controls.tsx
      |
      +-- hasRangeLabels prop?
      |   (colorMode='range' && breaks have labels)
      |   +-- YES → show "Range label" option
      |   +-- NO  → hidden
      |
      +-- User selects "Range label"
      |   → sortField = '__rangeLabel__' (sentinel)
      |
      v
 getProcessedItems()                         <- widget.tsx
      |
      +-- rawSortField === '__rangeLabel__'?
      |   → effectiveSortField = RANGE_ORDER_FIELD
      |     ('__colorRangeOrder')
      |
      +-- Pipeline sorts by '__colorRangeOrder'
          sortItems() samples the column (feed-pipeline.ts:90-112);
          '0', '1', '2', ... pass Number(), so detectColumnType()
          returns 'numeric' (:109) and the numeric comparator runs
          (feed-pipeline.ts:134-144), not a string comparison.
```

The direction toggle (asc/desc) works with range label sort, allowing users
to reverse the range ordering.

---

## Search Integration

Range labels are automatically searchable because `enrichItemsWithRangeLabels()`
runs before the pipeline's `searchItems()` stage. When search is configured to
search all fields (default), `__colorRangeLabel` is included. Users can type
"Moderate" to filter to only items in the moderate range.

---

*Last updated: r002.030 (2026-03-14); drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

Source: `.review/2026-09-12/flow-drift/FS-FLOW-08.md`. Anchors are path:line at
c8a281d (working tree identical for these files). Line-offset-only rows from
that report are covered by the note under Key files and were not renumbered.

- Enrichment Flow header (report row L105). Doc said enrichment is called from
  `getProcessedItems()`. Code: `getProcessedItems`
  (`widgets/feed-simple/src/runtime/widget.tsx:704`) does not call it; the
  comment at `widget.tsx:708-709` says so. `enrichItems` (`widget.tsx:379-391`)
  is called from `loadFeed` at `widget.tsx:848` and from `componentDidUpdate`
  at `widget.tsx:277` after cloning items at `widget.tsx:276`. The second
  argument to `enrichItemsWithRangeLabels` is a `ColorResolverConfig` built at
  `widget.tsx:381-385`, not the widget config (report row L107).
- Sort Dropdown Integration, pipeline step (report row L163-164). Doc said the
  pipeline uses numeric string comparison. Code: `sortItems`
  (`widgets/feed-simple/src/utils/feed-pipeline.ts:121`) calls
  `detectColumnType` (`feed-pipeline.ts:90-112`); order values like '0' and '1'
  pass `Number()` so it returns 'numeric' at `feed-pipeline.ts:109` and the
  numeric comparator at `feed-pipeline.ts:134-144` runs.
- New subsection "Format handling of the resolved color" (report section 2,
  item 9 and the authoring-side paragraph). Doc did not state what is applied
  to the color string or how the exact-mode lookup is keyed. Code: `#` prefix
  only at `widgets/feed-simple/src/utils/color-resolver.ts:50` and `:60`;
  lookup `colorMap[value]` at `color-resolver.ts:48` with truthiness check at
  `:49`; sink `feed-card.tsx:458`. Both negatives (no hex validator, no
  own-property check) were re-run 2026-09-12 with the patterns and controls
  recorded in that subsection.
