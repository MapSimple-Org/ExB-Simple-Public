# FS-FLOW-02: Fetch and Parse Pipeline

## Overview

Describes the end-to-end data flow from HTTP fetch to parsed `FeedItem[]` array.
The pipeline is: URL validation, HTTP fetch, XML sanitization, DOMParser extraction,
change detection, and state update. Items are stored **unsorted** -- sorting now
happens at render time via the processing pipeline in `feed-pipeline.ts` (r002).

Line references below predate the current file sizes (widget.tsx is 1655 lines, feed-fetcher.ts 116,
custom-xml.ts 177 at c8a281d) and are not renumbered here; where a behavior was corrected, the current
anchor sits next to the old one, and the corrections section at the end lists them all.

**Key files:**
- `feed-simple/src/runtime/widget.tsx` -- `loadFeed()` orchestration (widget.tsx:384-477)
- `feed-simple/src/utils/feed-fetcher.ts` -- HTTP fetch wrapper (33 lines)
- `feed-simple/src/utils/parsers/interface.ts` -- `IFeedParser` contract, `FeedItem` type
- `feed-simple/src/utils/parsers/custom-xml.ts` -- XML parser with entity sanitization (67 lines)
- `feed-simple/src/utils/feed-pipeline.ts` -- render-time processing pipeline: filter, numeric range, search, sort, paginate (r002; imported at widget.tsx:43 from `'../utils/feed-pipeline'`)

---

## Flow Diagram

```
 loadFeed()                                  <- widget.tsx:384
      |
      +-- Determine loading mode              :386-393
      |   hasExistingData?
      |   +-- YES → clear fetchError only (non-blocking refresh)
      |   +-- NO  → set isLoading=true, clear errors
      |
      +-- debugLogger.log('FETCH', ...)       :395
      |
      v
 fetchFeed(feedUrl)                          <- feed-fetcher.ts:11 (now :17-54)
      |
      +-- Guard: url empty?                   :12-14 (now :18-20)
      |   → throw 'No feed URL configured'
      |
      +-- Transport 1: esriRequest            :25-49
      |   loadEsriRequest() resolves 'esri/request' through the AMD
      |   loader on window.require or window.parent.require (:57-92);
      |   returns null when no loader is found or the load rejects
      |   +-- esriRequest(url, { responseType: 'text' })   :29-31
      |   +-- text = response.data                          :33
      |   +-- status = response.httpStatus || 200           :34
      |   |   (no response.ok check on this branch)
      |   +-- Guard: empty text? → throw 'Feed response was empty'  :36-39
      |   +-- Return { text, status }                       :42
      |   Any throw inside this block, including the empty-text
      |   throw, is caught at :45 and falls through to Transport 2,
      |   so an empty feed body is requested a second time.
      |
      +-- Transport 2: fetchWithNativeFetch   :53, :95-115
      |   reached when the loader is missing, the AMD load
      |   rejects, or esriRequest throws
      |   +-- fetch(url), no init object      :96
      |   |   (browser Fetch API, subject to CORS)
      |   +-- Guard: !response.ok?            :98-101
      |   |   → throw 'Feed fetch failed: HTTP {status} {statusText}'
      |   +-- response.text()                 :103
      |   +-- Guard: empty response?          :105-108
      |   |   → throw 'Feed response was empty'
      |   +-- Return { text, status }         :111-114
      |
      v
 parser.parse(result.text, rootItemElement || 'item')  <- widget.tsx:401 (now :834)
      |                                      <- custom-xml.ts:31
      |
      +-- sanitizeXml(rawText)               <- custom-xml.ts:14-28
      |   Replace HTML entities invalid in XML:
      |   &nbsp;  → &#160;
      |   &mdash; → &#8212;
      |   &ndash; → &#8211;
      |   &lsquo; → &#8216;
      |   &rsquo; → &#8217;
      |   &ldquo; → &#8220;
      |   &rdquo; → &#8221;
      |   &bull;  → &#8226;
      |   &hellip;→ &#8230;
      |   &copy;  → &#169;
      |   &reg;   → &#174;
      |   &trade; → &#8482;
      |
      +-- DOMParser.parseFromString()        <- custom-xml.ts:33-34
      |   (mode: 'text/xml')
      |
      +-- Check for <parsererror>            <- custom-xml.ts:37-39
      |   → throw 'XML parse error: {detail}'
      |
      +-- getElementsByTagName(rootItemElement)  <- custom-xml.ts:42
      |
      +-- For each item element:             <- custom-xml.ts:130-156
      |   +-- flattenElement(itemEl, '')     <- custom-xml.ts:52-112
      |   |   Recursive tree walk: dot-path keys, @attrs,
      |   |   bracket arrays, namespace stripping
      |   |
      |   +-- GeoRSS point split            <- custom-xml.ts:140-148
      |   |   For keys matching 'point' or '*.point':
      |   |     Split "lat lon" on whitespace
      |   |     If 2 valid numbers → emit point_lat, point_lon
      |   |     Original 'point' value preserved
      |   |   (r001.037)
      |   |
      |   +-- Collect field names into fieldNameSet
      |
      +-- Sort fieldNames                    <- custom-xml.ts:167-172
      |   flat names first, then by dot depth, then localeCompare
      |
      +-- Return { items, fieldNames }       <- custom-xml.ts:160-161 (now :174)
      |
      v
 Back in loadFeed()                          <- widget.tsx:401
      |
      +-- (sorting removed from fetch path)   (r002)
      |   Items are stored UNSORTED in state.
      |   Sorting now happens at render time via
      |   runPipeline() in feed-pipeline.ts.
      |
      +-- Stamp item IDs                     <- widget.tsx:843-846
      |   fetchedItems = parsed.items
      |   item._feedItemId = computeItemId(item) for each item
      |
      +-- enrichItems(fetchedItems)          <- widget.tsx:848, :379-391
      |   enrichItemsWithRangeLabels() from utils/color-resolver.ts,
      |   then resets the pipeline memo cache
      |
      +-- Change detection                   <- widget.tsx:418-423 (now :851-856)
      |   if (config.highlightNewItems)
      |     changedIds = detectChanges(fetchedItems)
      |     if (changedIds.size > 0) → applyHighlights(changedIds)
      |   (see FS-FLOW-04 for highlight details)
      |
      +-- Build new ID set                   <- widget.tsx:426
      |   newItemIds = Set(items.map(getItemId))
      |
      +-- Check backoff recovery             <- widget.tsx:429
      |   wasBackedOff = (consecutiveFailures >= BACKOFF_THRESHOLD)
      |
      +-- setState (success)                 <- widget.tsx:431-441
      |   items: parsed.items (unsorted)
      |   fieldNames: parsed.fieldNames
      |   isLoading: false
      |   error: null, fetchError: null
      |   lastFetchTime: Date.now()
      |   previousItemIds: newItemIds
      |   consecutiveFailures: 0
      |   pollPaused: false
      |
      +-- setState CALLBACK (r002)           <- widget.tsx:874-884
      |   Runs after state is committed:
      |   +-- if isFeedMapLayerConfigured(config)          :876
      |   |   no feedFeatureLayer yet → syncFeedLayer(items, fieldNames)  :879
      |   |   layer exists → syncFeedLayerWithProcessedItems()            :881
      |   |   (ensures layer sync uses committed state, fixing race condition)
      |   +-- (see FS-FLOW-07 for layer sync details)
      |
      +-- Restore normal polling?            <- widget.tsx:443-446
      |   if (wasBackedOff) → startPolling()
      |
      +-- Map integration query              <- widget.tsx:449-453
          if (isMapIntegrationConfigured())
          → runQueryGeometries(items)
          (see FS-FLOW-05)
```

---

## Error Handling

```
 loadFeed() catch block                      <- widget.tsx:454
      |
      +-- Increment failure counter          :456
      |   failures = consecutiveFailures + 1
      |
      +-- Has existing data?                 :459-464 (now :902-908)
      |   +-- YES → setState({ fetchError, consecutiveFailures })
      |   |   (keep last good data visible, show warning banner)
      |   +-- NO  → setState({ isLoading: false, error, consecutiveFailures })
      |       (show full error state, no data)
      |   The same catch receives parser throws: an XML parse error
      |   message carries the parsererror element's textContent
      |   (custom-xml.ts:129-131) and lands in state.error or
      |   state.fetchError as err.message (:898)
      |
      +-- failures >= PAUSE_THRESHOLD (6)?   :468-471
      |   → stopPolling(), setState({ pollPaused: true })
      |
      +-- failures >= BACKOFF_THRESHOLD (3)? :472-474
          → startPolling() (with doubled interval)
          (see FS-FLOW-04 for backoff logic)
```

---

## Sorting Strategy (r002 -- moved to pipeline)

Sorting was removed from `loadFeed()` in r002. Items are now stored in their
original feed order. Sorting happens at render time inside `runPipeline()`
(`feed-pipeline.ts`), which applies the full processing pipeline:

```
 runPipeline(items, options: PipelineOptions)  <- feed-pipeline.ts:228
      |   (the widget builds `options` from config and state in
      |    getProcessedItems(), widget.tsx:754-766)
      |
      +-- [1] Filter by status               (if statusField + filterByStatus configured)   :230
      +-- [1b] Numeric range filter          (statusField + filterNumericMin / Max)          :233, :34-54
      +-- [2] Search filter                  (if state.searchQuery is non-empty)            :236
      +-- [3] Sort                           (config sortField or state.runtimeSortField)   :239
      |       Smart type detection: numeric → date → string (:107-111;
      |       numeric is checked first because pure numbers also parse as dates)
      |       Direction from config or state.runtimeSortDirection
      |       reverseFeedOrder applied when no sort field
      +-- [4] Paginate                       (if maxItems > 0 → slice(0, visibleCount))     :242, :183-190
      |
      +-- Return { allProcessed, visible, totalCount, visibleCount }   :244-249
```

The widget calls `getProcessedItems()` which invokes the pipeline with
current state and config, returning the processed results for rendering
and for map layer sync.

---

## Item Identification

The `getItemId()` method (widget.tsx:397-399) returns the `_feedItemId` stamped on each item
in `loadFeed()` (widget.tsx:843-846) and falls back to `computeItemId()` (widget.tsx:406-413)
when the stamp is missing. `computeItemId()` picks the strategy:

| Config State | ID Strategy |
|-------------|-------------|
| `joinFieldFeed` configured + item has value | `item[joinFieldFeed]` |
| No join field | Hash of all field values: `Object.values(item).join('\|')` |

---

## Display Filtering (r002 -- moved to pipeline)

Display filtering was previously handled by `getDisplayItems()`. In r002, filtering
is now part of the `runPipeline()` processing pipeline in `feed-pipeline.ts`.
The pipeline applies status filtering, text search, sorting, and maxItems limiting
in a single pass. See the Sorting Strategy section above for the pipeline flow.

---

## Pluggable Parser Architecture

The `IFeedParser` interface (parsers/interface.ts) enables future format support:

```
interface IFeedParser {
  parse(rawText: string, rootItemElement: string): ParseResult
}

interface ParseResult {
  items: FeedItem[]
  fieldNames: string[]
}

interface FeedItem {
  [fieldName: string]: string  // flat key-value pairs
}
```

Currently shipped: `CustomXmlParser` (v1). Future candidates: RSS 2.0, Atom, GeoRSS, JSON Feed.

The parser is instantiated as a module-level singleton (widget.tsx:30, now :54):
```
const parser = new CustomXmlParser()
```
A second module-level instance lives in the settings panel (`setting.tsx:26`) for the
discover-fields path (`onDiscoverFields`, setting.tsx:148, which calls `fetchFeed` at :160
and `parser.parse` at :162).

---

*Last updated: r002.022 (2026-03-14); drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

All anchors are `path:line` at c8a281d; the working tree was diffed against c8a281d and c9ab15d with `git diff --stat c8a281d HEAD -- widgets/feed-simple widgets/shared-code docs/feed-simple` and `git diff --stat c9ab15d c8a281d -- widgets/feed-simple docs/feed-simple`, both empty. Source: `.review/2026-09-12/flow-drift/FS-FLOW-02.md`, section 1 rows and section 2 items as cited.

- Pipeline file path (row L15): the doc placed `feed-pipeline.ts` under `runtime/`. It lives at `widgets/feed-simple/src/utils/feed-pipeline.ts`, imported at `widgets/feed-simple/src/runtime/widget.tsx:43`.
- Transport (rows L37-38, L40-41, L43, L45-46; section 2 fetch record and item 6): the doc described a single `fetch(url)`. `fetchFeed` first tries `esriRequest(url, { responseType: 'text' })` (`widgets/feed-simple/src/utils/feed-fetcher.ts:29-31`), loaded through the AMD loader on `window.require` or `window.parent.require` with `['esri/request']` (:57-92). That branch reads `response.data` (:33) and `httpStatus || 200` (:34) with no `response.ok` check, throws on an empty body (:36-39), and any throw is caught at :45 so the function falls through to native `fetch(url)` (:53, :95-115), which has the `ok` check (:98-101), `text()` (:103), and empty guard (:105-108). An empty esriRequest body therefore leads to a second request over native fetch.
- Parser call (row L51; section 2 item 3): the second argument is `rootItemElement || 'item'`. `widgets/feed-simple/src/runtime/widget.tsx:834`.
- Field name order (row L91; section 2 item 4): `fieldNames` are sorted flat-first, then by dot depth, then `localeCompare` before return. `widgets/feed-simple/src/utils/parsers/custom-xml.ts:167-172`, return at :174.
- ID stamping and enrichment (section 2 items 1, 2): each parsed item receives `_feedItemId = computeItemId(item)` (`widgets/feed-simple/src/runtime/widget.tsx:843-846`) and `enrichItems(fetchedItems)` runs (:848; method :379-391, calling `enrichItemsWithRangeLabels` imported at :44 from `../utils/color-resolver`) before change detection.
- Change detection (row L101-104): the doc passed `sortedItems`; the argument is `fetchedItems` and `applyHighlights` runs only when `changedIds.size > 0`. `widgets/feed-simple/src/runtime/widget.tsx:851-856`.
- setState callback (row L123-127): gated by `isFeedMapLayerConfigured(this.props.config)` and branched on `this.feedFeatureLayer`: `syncFeedLayer(items, fieldNames)` when no layer exists, else `syncFeedLayerWithProcessedItems()`. `widgets/feed-simple/src/runtime/widget.tsx:874-884`.
- Error branches (row L148-152; section 2 fetch record, parse errors): both branches also write `consecutiveFailures`, and the no-data branch sets `isLoading: false` (`widgets/feed-simple/src/runtime/widget.tsx:902-908`). Parser throws propagate into the same catch; the XML parse error message is built from the `parsererror` element's `textContent` at `widgets/feed-simple/src/utils/parsers/custom-xml.ts:129-131` and becomes `err.message` at widget.tsx:898.
- `runPipeline` signature, steps, and result (rows L171, L173, L175-178, L179, L181; section 2 item 7): the signature is `runPipeline(items, options: PipelineOptions)` (`widgets/feed-simple/src/utils/feed-pipeline.ts:228`) with options built at `widgets/feed-simple/src/runtime/widget.tsx:754-766`; a numeric range filter step runs after the status filter (feed-pipeline.ts:233, :34-54); type detection checks numeric before date (:107-111); pagination slices to `visibleCount` with `pageSize` only as the zero gate (:183-190, called :242); the result is `{ allProcessed, visible, totalCount, visibleCount }` (:213-222, :244-249).
- Item identification (row L192): `getItemId` returns the cached `_feedItemId` and falls back to `computeItemId`, which holds the two strategies. `widgets/feed-simple/src/runtime/widget.tsx:397-399`, :406-413.
- Parser instances (row L231-234; section 2 item 10): a second module-level `CustomXmlParser` exists at `widgets/feed-simple/src/setting/setting.tsx:26`, used by `onDiscoverFields` (:148, `fetchFeed` at :160, `parser.parse` at :162).
- Not changed: rows marked line-number-only (loadFeed span, `fetchFeed` and `parse` anchors, per-item loop, catch block, sanitize table, flatten and GeoRSS rows) keep their original numbers per the note under Overview. The JOIN log in the `else` branch at widget.tsx:894-896 (row L132-135) and the pipeline memoization (section 2 item 8) and sort sentinels (item 9) were left to the render-path docs; they do not change the fetch and parse sequence described here.
