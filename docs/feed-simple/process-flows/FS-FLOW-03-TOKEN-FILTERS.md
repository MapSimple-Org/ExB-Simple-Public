# FS-FLOW-03: Template Token Substitution and Filter Chain

## Overview

Describes the token substitution pipeline that transforms Markdown templates with
`{{fieldName}}` tokens into rendered HTML card content. Includes the chainable
pipe filter system (math, formatting, date, autolink, externalLink) and the
Markdown-to-HTML converter.

Line references below predate the current file sizes (shared token-renderer.ts is 452 lines, shared
markdown-template-utils.ts 449, feed-card.tsx 547 at c8a281d) and are not renumbered here; where a
behavior was corrected, the current anchor sits next to the old one, and the corrections section at
the end lists them all.

**Key files:**
- `feed-simple/src/utils/token-renderer.ts` -- Thin re-export wrapper (r004.001: engine extracted to shared-code)
- `feed-simple/src/utils/markdown-template-utils.ts` -- Thin wrapper: re-exports `convertTemplateToHtml` from shared-code; keeps FS-specific `renderPreview()` and `extractFieldTokens()` locally (r004.001)
- `shared-code/mapsimple-common/token-renderer.ts` -- Shared `substituteTokens` engine + 14 pipe filter forms: 9 named filters (`case` labels at :245-262), 4 math operators (:105), and the quoted date form (:211) (~364 lines when written, 452 at c8a281d)
- `shared-code/mapsimple-common/markdown-template-utils.ts` -- Shared Markdown-to-HTML converter with table support (~424 lines)
- `feed-simple/src/runtime/feed-card.tsx` -- FeedCard component that invokes the pipeline (~330 lines)

---

## Rendering Pipeline

```
 FeedCard render                             <- feed-card.tsx:33
      |
      +-- Has cardTemplate?                  :55
      |   |
      |   +-- YES ────────────────────────────────────┐
      |   |                                           |
      |   |   substituteTokens(template, item, ctx)   |  <- token-renderer.ts (wrapper)
      |   |        |                                  |     → shared-code token-renderer.ts:81
      |   |        v                                  |
      |   |   convertTemplateToHtml(substituted)      |  <- markdown-template-utils.ts (wrapper)
      |   |        |                                  |     → shared-code markdown-template-utils.ts:98
      |   |        |                                  |
      |   |        v                                  |
      |   |   dangerouslySetInnerHTML={{ __html }}    |  <- feed-card.tsx:69 (now :214)
      |   |                                           |
      |   |   Runs a second time for cardTemplateMobile|  <- feed-card.tsx:192, :231
      |   |   when it is set and differs from          |
      |   |   cardTemplate; the two divs toggle on a    |  <- feed-card.tsx:420-438
      |   |   media query                               |
      |   |                                           |
      |   +-- NO  ────────────────────────────────────┐
      |       Render raw fields:                      |
      |       Object.entries(item).map(...)           |  <- feed-card.tsx:76-83 (now :217-226)
      |       key: value for each field               |
      |       (JSX text nodes, not the HTML pipeline) |
      |
      +-- Status-driven background color     :41-48 (now :200-205)
      |   resolveCardColor(item, { statusField, colorMode,
      |     statusColorMap, rangeColorBreaks })
      |   from utils/color-resolver.ts (import :8)
      |
      +-- Highlight animation overlay        :126-135
      |   (yellow flash, fades out)
      |
      +-- Selected state border              :102
          isSelected → 2px solid blue
```

---

## Token Substitution (r002.023 — Chainable Pipes)

`substituteTokens()` (shared-code token-renderer.ts:81) replaces `{{token}}`
placeholders with values from the FeedItem. Supports chainable pipe filters
processed left-to-right. The FS local `token-renderer.ts` is a thin re-export
wrapper added in r004.001.

### Token Regex

```
TOKEN_REGEX = /\{\{((?:(?!\}\}).)+)\}\}/g
```

Captures everything between `{{` and `}}`. The inner content is then split by
`|` (pipe) respecting quoted strings via `splitPipes()`.

### Token Resolution Flow

```
 substituteTokens(template, item, ctx)       <- shared-code token-renderer.ts:81
      |
      +-- Guard: empty template → ''         :86
      |
      +-- template.replace(TOKEN_REGEX, ...)  :88
          |
          +-- splitPipes(inner)               :90
          |   Splits by | respecting quoted strings
          |   e.g., 'field | "MMM D" | round:1'
          |   → ['field', '"MMM D"', 'round:1']
          |
          +-- key = segments[0].trim()        :94 (now :154)
          +-- rawValue = item[key]            :155
          +-- value = rawValue != null        :156
          |     ? escapeHtml(String(rawValue)) : ''
          |   (escapes & < > " ' per the map at :60-66;
          |    every filter below receives the escaped value)
          |
          +-- No filters? (segments.length===1) :99
          |   → return value (plain substitution)
          |
          +-- For each filter (segments 1..N): :102-105
              value = applyFilter(value, filter, item, ctx)
              (left-to-right chaining)
```

### Filter Router

```
 applyFilter(value, filter, item, ctx)       <- shared-code token-renderer.ts:144
      |
      +-- Quoted arg? (e.g., "MMM D, YYYY")  :151
      |   → applyDateFilter(value, format)
      |
      +-- Math operator? (/N, *N, +N, -N)    :157
      |   → applyMathOp(value, op, operand)
      |
      +-- Parameterized? (name:arg)           :163 (now :223-228)
      |   → applyNamedFilter(value, name, arg, item, ctx)
      |
      +-- Simple named filter                 :171 (now :231)
          → applyNamedFilter(value, name, undefined, item, ctx)
          (unknown names return value unchanged, :263-265)
```

### Named Filters (r002.023)

| Filter | Syntax | Example | Description |
|--------|--------|---------|-------------|
| `autolink` | `{{field \| autolink}}` | URLs → `<a>` tags | Convert plain-text URLs to links |
| `externalLink` | `{{field \| externalLink}}` | "View ↗" link | Uses `externalLinkTemplate` config |
| `round` | `{{field \| round:N}}` | `round:1` → 1 decimal | Round to N decimal places (default 0) |
| `prefix` | `{{field \| prefix:$}}` | `$42` | Prepend text |
| `suffix` | `{{field \| suffix: km}}` | `2.4 km` | Append text (leading space preserved) |
| `abs` | `{{field \| abs}}` | `-5` → `5` | Absolute value |
| `toFixed` | `{{field \| toFixed:N}}` | Alias for `round` | Same as round |
| `upper` | `{{field \| upper}}` | `hello` → `HELLO` | Uppercase |
| `lower` | `{{field \| lower}}` | `HELLO` → `hello` | Lowercase |

### Math Operations

| Operator | Syntax | Example |
|----------|--------|---------|
| Divide | `{{field \| /1000}}` | 2400 → 2.4 |
| Multiply | `{{field \| *0.001}}` | 2400 → 2.4 |
| Add | `{{field \| +10}}` | 5 → 15 |
| Subtract | `{{field \| -5}}` | 15 → 10 |

`applyMathOp` (:275-286) returns the input unchanged when it is not numeric (:277) or when the
divisor is 0 (:280). `applyRound` (:292-298) returns the input unchanged for a non-numeric value
(:294) or a negative or NaN decimals argument (:296).

### Chaining Example

```
{{distanceMeters | /1000 | round:1 | suffix: km}}
     2400.0000953674
  → /1000 → 2.4000000953674
  → round:1 → 2.4
  → suffix: km → "2.4 km"
```

---

## Filter Implementations

### Date Filter

Syntax: `{{fieldName | "MMM D, YYYY"}}` or `{{fieldName | "YYYY-MM-DD HH:mm:ss (UTCZ)"}}`

```
 applyDateFilter(value, formatString)        <- shared-code token-renderer.ts:261
      |
      +-- Guard: empty value → ''            :262
      |
      +-- Date.parse(value)                  :263
      |   if NaN → return raw value (not a date)
      |
      +-- Build timezone offset string       :275-280
      |   d.getTimezoneOffset() → minutes
      |   Positive = west of UTC (sign inverted for display)
      |   → e.g., "-07:00", "+05:30", "+00:00"
      |
      +-- Slot-based replacement             :292-307
          (prevents cascading regex matches)
          |
          +-- YYYY → full year               :292
          +-- YY   → 2-digit year            :293
          +-- MMM  → abbreviated month name  :294
          +-- MM   → zero-padded month       :295
          +-- M    → month (no padding)      :296
          +-- DD   → zero-padded day         :297
          +-- D    → day (no padding)        :298
          +-- HH   → zero-padded 24-hour     :299  (r002.025)
          +-- H    → 24-hour (no padding)    :300  (r002.025)
          +-- hh   → zero-padded 12-hour     :301
          +-- h    → 12-hour (no padding)    :302
          +-- mm   → zero-padded minutes     :303
          +-- ss   → zero-padded seconds     :304
          +-- A    → AM/PM uppercase         :305
          +-- a    → am/pm lowercase         :306
          +-- Z    → timezone offset         :307  (r002.025)
```

**Slot mechanism:** Each replaced token is temporarily stored as `\x00{index}\x00`
to prevent subsequent regex passes from consuming characters in already-replaced text
(e.g., "Mar" from MMM contains "M" which would be matched by the single-M pattern).

**Timezone offset (r002.025):** `Date.getTimezoneOffset()` returns minutes offset
from UTC. Positive values mean west of UTC. The sign is inverted for display:
`getTimezoneOffset() = 420` → `-07:00` (Pacific time).

### Autolink Filter

Syntax: `{{fieldName | autolink}}`

```
 applyAutolinkFilter(value)                  <- shared-code token-renderer.ts:319
      |
      +-- Guard: empty → ''                 :320
      |
      +-- Regex: match URLs                 :322-323
      |   Pattern: (?:https?://|www.)[^\s<>"']+
      |
      +-- For each URL match:               :324-327 (now :384-387)
          www. prefix? → prepend https://            :385
          Wrap in <a href="..." target="_blank" rel="noopener">   :386
          The input is the already-escaped value from
          substituteTokens (:156). The https:// prefix is the only
          transformation between the regex match and the href
          attribute; the matched text is also the link label.
```

### External Link Filter

Syntax: `{{fieldName | externalLink}}`

```
 applyExternalLinkFilter(_value, item, externalLinkTemplate) <- shared-code token-renderer.ts:355 (now :424-432)
      |
      +-- Guard: no externalLinkTemplate     :360-361 (now :407)
      |   → resolveExternalLinkUrl() returns undefined
      |
      +-- Substitute tokens in URL template  (resolveExternalLinkUrl :336-348, now :403-417)
      |   template.replace(RE_EXTERNAL_LINK_TOKEN, ...)     :408-414
      |   token chars [\w.@[\]] (:109); each token becomes
      |   String(item[name.trim()]) or '' (:411-412)
      |   (plain substitution only, no nested filters, and no
      |    escapeHtml on these values; the header comment at
      |    :399-401 states encodeURIComponent is intentionally
      |    not applied)
      |
      +-- isDangerousUrl(resolved)?          :415
      |   → return undefined
      |   (regex ^(javascript|data|vbscript): at :87, tested after
      |    whitespace removal and lowercasing, :90)
      |
      +-- url undefined? → return _value     :430
      |   (the escaped field value passes through unchanged)
      |
      +-- Return <a> tag                     :362 (now :431)
          <a href="{url}" target="_blank" rel="noopener">View ↗</a>
          (url interpolated as resolved)
```

---

## Markdown-to-HTML Conversion

`convertTemplateToHtml()` (shared-code markdown-template-utils.ts:98) converts the
token-substituted Markdown into HTML. The conversion happens AFTER token substitution
so that pipe (`|`) and quote (`"`) characters in token syntax are not consumed by
Markdown parsing. The FS local `markdown-template-utils.ts` is a thin re-export
wrapper added in r004.001.

### Supported Markdown Syntax

All line references below are in `shared-code/mapsimple-common/markdown-template-utils.ts`.

| Syntax | HTML Output | Line Reference |
|--------|-------------|----------------|
| `# Heading` | `<h3>` | :195-199 |
| `## Subheading` | `<h4>` | :189-193 |
| `### Small` | `<h5>` | :183-187 |
| `#### Tiny` | `<h6>` | :177-181 |
| `**bold**` or `__bold__` | `<strong>` | :273-274 |
| `*italic*` or `_italic_` | `<em>` | :277-278 |
| `- item` or `* item` | `<ul><li>` | :203-211 |
| `---` | `<hr/>` | :169-173 |
| `[text](url)` | `<a>` (new tab); when `isDangerousUrl(url)` matches, the label text is emitted instead (now :281-284; checker :49-53) | :256-259 |
| `![alt](url)` | `<img>` (responsive); when `isDangerousUrl(url)` matches, the alt text is emitted instead (now :274-277) | :250-253 |
| `\| H \| H \|` | `<table>` with alignment | :158-163 (r026.014/r004.002) |
| Blank line | New `<p>` | :136-143 |
| Single newline | `<br/>` | :113-116 |
| Leading spaces | `padding-left` indent | :220-229 |

The markdown `isDangerousUrl` copy (:49-53) runs only on `[text](url)` and `![alt](url)` syntax.
Anchors already produced by the `autolink` and `externalLink` filters arrive here as literal
`<a ...>` markup; their `href` values are stashed at :291-295 before the bold and italic passes
and restored at :306, and do not pass through the markdown link regex.

### Table Support (r026.014 / r004.002)

Pipe-delimited Markdown tables are parsed into styled `<table>` HTML.

```
 parseTableBlock(rows, styleName, customStripeColor)  <- shared-code markdown-template-utils.ts:309
      |
      +-- Style presets: 'striped', 'plain', 'bordered'
      |   Configured via <!-- table:STYLE --> comment   :147-155
      |   Optional custom stripe color: <!-- table:striped:#aabbcc -->
      |
      +-- Custom stripe color logic (r005.004):         :322-328 (now :347-353)
      |   applied only when styleName === 'striped' (:347)
      |   customStripeColor sets evenRowBg (dark row)
      |   lightenHex(customStripeColor, 20) sets oddRowBg (light row)
      |
      +-- lightenHex(hex, amount)                       :287-292
      |   Increases each RGB channel by `amount` (0–255)
      |   Renamed from darkenHex in r005.004
      |
      +-- Alignment from separator row:
      |   :--- or ---  → left (default)
      |   :---:        → center
      |   ---:         → right
      |
      +-- Headerless tables supported
          (separator as first row → no <thead>)
```

### Inline Formatting Order

Processing order matters to avoid consuming partial matches:

```
 applyInlineFormatting(text)                 <- shared-code markdown-template-utils.ts:248
      |
      1. Images: ![alt](url)                :250-253
      |  (must be before links due to ! prefix)
      |
      2. Links: [text](url)                 :256-259
      |
      3. URL stash (r027.004)               :267-270
      |  Protects src/href attributes from bold/italic
      |
      4. Bold: **text** and __text__         :273-274
      |  (must be before italic)
      |
      5. Italic: *text* and _text_           :277-278
      |  (_text_ skips {{field_name}} tokens)
      |
      6. URL restore                         :281
```

### Paragraph Buffering

```
 convertTemplateToHtml()                     <- shared-code markdown-template-utils.ts:98
      |
      +-- Split into lines                  :101
      |
      +-- For each line:                     :132-230
      |   +-- Blank line?    → flushParagraph(), flushTable()
      |   +-- Table style?   → capture pending style hint
      |   +-- Table row?     → accumulate in tableBuffer
      |   +-- Heading?       → flushParagraph(), emit <hN>
      |   +-- HR?            → flushParagraph(), emit <hr/>
      |   +-- List item?     → flushParagraph(), open <ul> if needed
      |   +-- Regular text?  → accumulate in paraBuffer
      |
      +-- flushParagraph()                   :113-117
      |   Join buffered lines with <br/>
      |   Wrap in single <p> tag
      |
      +-- flushTable()                       :120-130
          Parse tableBuffer via parseTableBlock()
          Apply pending style/stripe color
```

---

## Settings Preview Renderer

`renderPreview()` (feed-simple markdown-template-utils.ts:26-42) is an FS-specific
function that stays in the local file. It renders the template in the settings panel
with styled token badges instead of substituted values. Its output feeds
`dangerouslySetInnerHTML` in the settings panel (`feed-simple/src/setting/setting.tsx:1005`):

```
 renderPreview(markdown)                     <- feed-simple markdown-template-utils.ts:26
      |
      +-- convertTemplateToHtml(markdown)    :30  (from shared-code)
      |
      +-- Replace {{tokens}} with badges    :33-41
          Each token becomes a styled <span>:
          - Monospace font
          - Primary color background
          - Shows field name + filter info
```

---

## FilterContext

The `FilterContext` interface (shared-code token-renderer.ts:30-35) passes widget
config values to the renderer so it remains pure (no config imports). The FS
wrapper re-exports the type:

```typescript
interface FilterContext {
  externalLinkTemplate?: string   // URL template for externalLink filter
  dateFormatString?: string       // Global date format fallback
}
```

Built in widget.tsx render() at line 679-682 (now :1340-1343), and a second time in
`initFeedLayer()` (widget.tsx:539-542) where it is passed to `buildPopupTemplate()` (:544-546).
The feed layer popups run the same substitute-then-convert pipeline in
`feed-simple/src/utils/feed-layer-manager.ts` (:229-230 desktop, :242-243 mobile) with the
output assigned through `div.innerHTML +=` (:248, :254); the popup title uses `substituteTokens`
alone (:191).
```
const filterCtx: FilterContext = {
  externalLinkTemplate: config.externalLinkTemplate,
  dateFormatString: config.dateFormatString
}
```

---

*Last updated: r005.004 (2026-04-06); drift corrections 2026-09-12 (review), no code change*

## Corrections applied 2026-09-12 (flow drift verification)

All anchors are `path:line` at c8a281d; the working tree was diffed against c8a281d and c9ab15d with `git diff --stat c8a281d HEAD -- widgets/feed-simple widgets/shared-code docs/feed-simple` and `git diff --stat c9ab15d c8a281d -- widgets/feed-simple docs/feed-simple`, both empty. Source: `.review/2026-09-12/flow-drift/FS-FLOW-03.md`, section 1 rows and section 2 items as cited. TR = `widgets/shared-code/mapsimple-common/token-renderer.ts`, MD = `widgets/shared-code/mapsimple-common/markdown-template-utils.ts`.

- Filter count (row L13): the doc said 16 pipe filters. Counted by form: 9 `case` labels in `applyNamedFilter` (TR:245-262), 4 operators in `RE_MATH_FILTER` (TR:105), and the quoted date form routed at TR:211, total 14.
- Card background (row L42-43): the doc said `statusColorMap[item[statusField]]`. The color comes from `resolveCardColor(item, { statusField, colorMode, statusColorMap, rangeColorBreaks })` at `widgets/feed-simple/src/runtime/feed-card.tsx:200-205`, imported from `widgets/feed-simple/src/utils/color-resolver.ts` (feed-card.tsx:8; function at color-resolver.ts:29).
- Mobile template and raw fields (section 2 items 9, 10): `renderTemplateContent` runs again for `cardTemplateMobile` when set and different (feed-card.tsx:192, :231) with the two divs toggled by a media query (:420-438); the raw-fields fallback renders JSX text nodes (:217-226).
- Value escaping (row L85; section 2 item 4): the doc said `value = item[key] ?? ''`. The code sets `value = rawValue != null ? escapeHtml(String(rawValue)) : ''` (TR:155-156), `escapeHtml` at TR:69-71 over the map at TR:60-66, before any filter runs.
- Filter router signature (rows L106-107, L109-110; section 2 item 6): `applyNamedFilter` receives `(value, name, arg, item, ctx)` (TR:227, :231, declaration :237-243); unknown names return the value unchanged (TR:263-265).
- Math and round edge returns (row L129-134 note; section 2 item 7): `applyMathOp` returns the input for a non-numeric value (TR:277) and a zero divisor (TR:280); `applyRound` returns the input for a non-numeric value (TR:294) or a negative or NaN decimals argument (TR:296).
- Autolink (section 2 item 1): the input is the escaped value from TR:156; the match becomes the `href` with `https://` prefixed for `www.` (TR:385) and is interpolated into the anchor at TR:386. Evidence for "the prefix is the only transformation": `grep -n "isDangerousUrl(\|encodeURI\|escapeHtml(" widgets/shared-code/mapsimple-common/token-renderer.ts` printed :46 (comment), :80 (comment), :156, :399 (comment), :415, :449; none fall inside `applyAutolinkFilter` (TR:379-389).
- External link (rows L218, L220-221, L223-225; section 2 items 2, 5): the filter signature is `(_value, item, externalLinkTemplate)` (TR:424-428). `resolveExternalLinkUrl` substitutes `String(item[name.trim()])` with no `escapeHtml` (TR:411-412), then returns `undefined` when `isDangerousUrl(resolved)` (TR:415; regex TR:87, normalization TR:90). The filter returns `_value` when the URL is undefined (TR:430) and otherwise interpolates the resolved URL into the anchor (TR:431). The header comment at TR:399-401 states `encodeURIComponent` is intentionally not applied.
- Markdown link and image branches (section 2 item 3): `[text](url)` emits the label and `![alt](url)` emits the alt text when the markdown `isDangerousUrl` copy (MD:49-53) matches (MD:281-284, :274-277). Anchors from `autolink` and `externalLink` reach `applyInlineFormatting` as literal markup; their `href` values are stashed at MD:291-295 and restored at MD:306.
- Stripe color gate (row L273-275): the custom stripe override applies only when `styleName === 'striped'` (MD:347-353).
- Settings preview sink (section 2 item 12): `renderPreview` output feeds `dangerouslySetInnerHTML` at `widgets/feed-simple/src/setting/setting.tsx:1005`.
- FilterContext second site and popup consumer (row L374-379; section 2 items 8, 11): `filterCtx` is also built in `initFeedLayer` (`widgets/feed-simple/src/runtime/widget.tsx:539-542`) and passed to `buildPopupTemplate` (:544-546); popups run `substituteTokens` then `convertTemplateToHtml` in `widgets/feed-simple/src/utils/feed-layer-manager.ts:229-230` and :242-243, assigned via `div.innerHTML +=` at :248 and :254; the popup title uses `substituteTokens` alone (:191).
- Not changed: the 54 rows the report marked as line-number-only drift keep their original numbers per the note under Overview. `substituteLegacyTokens` (section 2 item 4, TR:443-451) and `extractFieldTokens` (item 13) have no traced FS caller in the report and were not added to the flow.
