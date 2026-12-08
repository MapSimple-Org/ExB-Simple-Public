# CFG-08: Tab help text and popover color

Configuration flow for the Tab Help settings section: the master enable switch, the five
Markdown help strings (Query, Spatial, Results tabs; Operations and Draw spatial modes),
and the popover background color with its derived text color. Walk-sheet method: builder
operation in the settings panel, through the config write, through the runtime read, to the
terminal use. Anchors are from the working tree at pinned head c9ab15d.

Path prefixes: `S/` = `widgets/query-simple/src/setting/`, `RT/` = `widgets/query-simple/src/runtime/`,
`C` = `widgets/query-simple/src/config.ts`, `WCM` = `widgets/shared-code/mapsimple-common/widget-config-manager.ts`,
`MTU` = `widgets/shared-code/mapsimple-common/markdown-template-utils.ts`.

## Purpose

Record, for each of the seven `tabHelp*` keys, where a builder writes it, what runs between
the write and the runtime consumer, and where the value terminates: an HTML sink, a React
text child, a CSS custom property, or a render gate. For the five Markdown keys, record
whether the chain entity-encodes the template text and whether any field values are
substituted into it.

## Entry points

The whole section renders only when `this.props.config.queryItems.length > 0`
(`S/setting.tsx:583`). Every write goes through `updateConfigForOptions` (`S/setting.tsx:97-116`),
which does `config.set(key, value)` (`:103`) and then `this.updateWidgetJson({ config })` (`:114`).
No key in this section is `queryItems`, so the `dsUpdateRequired` branch (`:100-102`) is not taken.

| Operation | Builder action | Control | Write | Key |
|---|---|---|---|---|
| B31 | Toggle "Show tab help" | `Switch`, `checked={config.tabHelpEnabled !== false}` `S/setting.tsx:586-592` | `:589` `e.target.checked` | `tabHelpEnabled` |
| B32 | Type Query tab text | `TextArea` `S/setting.tsx:595-609`, placeholder `runtimeMessages.tabHelpQueryDefault` `:605` | `:607` `onChange`, per keystroke, `e.target.value` | `tabHelpQueryText` |
| B33 | Type Spatial tab text | `TextArea` `:612-626`, placeholder `:622` | `:624` `onChange` | `tabHelpSpatialText` |
| B34 | Type Results tab text | `TextArea` `:629-643`, placeholder `:639` | `:641` `onChange` | `tabHelpResultsText` |
| B35 | Type Operations mode text | `TextArea` `:646-660`, placeholder `:656` | `:658` `onChange` | `tabHelpOperationsText` |
| B36 | Type Draw mode text | `TextArea` `:663-677`, placeholder `:673` | `:675` `onChange` | `tabHelpDrawText` |
| B37 | Pick popup background | `ThemeColorPicker`, `value={config.tabHelpBackgroundColor \|\| ''}` `:680-686` | `:684` `onChange(color: string)` | `tabHelpBackgroundColor` |
| B38 | Click "Use theme default" | `Button`, rendered only when `config.tabHelpBackgroundColor` is truthy `:688-700` | `:694` writes `''` | `tabHelpBackgroundColor` |

The placeholders are the runtime i18n defaults imported at `S/setting.tsx:28`
(`import runtimeMessages from '../runtime/translations/default'`), strings at
`RT/translations/default.ts:58-62`. The panel footer prints `tabHelpDescription` and
`tabHelpSyntax` (`S/setting.tsx:701-705`; strings at `S/translations/default.ts:152-153`).

## Walk

### Runtime registration shared by every key

The runtime never reads `props.config` for these keys. `widget.tsx` registers the full config
into the singleton (`RT/widget.tsx:120`, `:443`, `:583` `widgetConfigManager.registerConfig`)
and unregisters on unmount (`:493`). Every consumer below calls a `WCM` getter with `widgetId`.

Two consumer components live in `RT/components/tab-help.tsx`:

- `TabHelp` (`:198-272`), mounted from `RT/query-task.tsx:1441-1446` with `widgetId`, `activeTab`,
  `getI18nMessage`, and the three tab button refs.
- `SpatialModeHelp` (`:287-330`), mounted from `RT/tabs/SpatialTabContent.tsx:892-896` with
  `widgetId`, `spatialMode`, `getI18nMessage`.

Both render the shared `HelpPopoverButton` (`tab-help.tsx:115-196`), which owns the sink.

### B31: `tabHelpEnabled`

1. Write: `S/setting.tsx:589`, boolean from the Switch.
2. Type: `tabHelpEnabled?: boolean` (`C:269`), doc comment "Default true" (`C:268`).
3. Read: `getTabHelpEnabled` returns `config?.tabHelpEnabled !== false` (`WCM:314-317`).
4. Gates:
   - `TabHelp`: `if (!enabled) return null` (`tab-help.tsx:246`); the `aria-describedby`
     stamping effect sets the attribute when enabled and removes it otherwise (`:229-233`),
     with cleanup on unmount (`:235-239`).
   - `SpatialModeHelp`: `if (!enabled) return null` (`:309`).
   - `SpatialTabContent`: `tabHelpEnabled` read at `:866` gates `aria-describedby` on the two
     mode buttons (`:877`, `:886`).
5. Terminal use: render gate and attribute gate. Does not reach a sink.

### B32, B33, B34: `tabHelpQueryText`, `tabHelpSpatialText`, `tabHelpResultsText`

1. Write: `S/setting.tsx:607`, `:624`, `:641`, raw `e.target.value` on every keystroke.
2. Type: `string` (`C:273`, `:275`, `:277`); comment on the Query key: "{{field}} tokens are NOT
   substituted" (`C:272`).
3. Read: `getTabHelpQueryText` (`WCM:264-268`), `getTabHelpSpatialText` (`:274-278`),
   `getTabHelpResultsText` (`:284-288`). Each returns the string only when
   `typeof text === 'string' && text.trim() !== ''`, else `undefined`. The returned string is
   the stored value, not the trimmed one.
4. Dispatch table: `CONFIG_TEXT_GETTERS` (`tab-help.tsx:44-48`).
5. Resolve: `resolveHelpText(tab)` = getter result `??` `getI18nMessage(TAB_HELP_KEYS[tab])`
   (`:243-244`). Only `undefined` from the getter takes the fallback.
6. Two terminal uses per key:
   - UI text: all three tabs' resolved strings are rendered every time, not only the active tab,
     as screen-reader spans `{stripMarkdownToText(resolveHelpText(tab))}` (`:250-254`, JSX child
     at `:252`). `stripMarkdownToText` (`RT/markdown-template-utils.ts:66-83`) runs
     `convertTemplateToHtml`, deletes tags, and decodes six entities (`:77-82`). The span feeds
     `aria-describedby` on the tab buttons (`:230`), not the popover heading. The heading at
     `:180` is `getI18nMessage(TAB_TITLE_KEYS[activeTab])` (`:257`), i18n only.
   - HTML: the active tab's resolved string is passed as `helpMarkdown` (`:258`), converted once
     per render `const helpHtml = convertTemplateToHtml(helpMarkdown)` (`:123`), and rendered at
     the sink `dangerouslySetInnerHTML={{ __html: helpHtml }}` (`:189`).
7. Converter: `convertTemplateToHtml` is the shared engine (`MTU:121`) re-exported through the
   QS facade (`RT/markdown-template-utils.ts:12-15`). Inline stage `applyInlineFormatting`
   (`MTU:271`): image emit `<img src="${url}" alt="${alt}" ...>` (`:276`) and link emit
   `<a href="${url}" target="_blank" rel="noopener">${label}</a>` (`:283`) are each guarded by
   `isDangerousUrl` (`:51-53`, regex `RE_DANGEROUS_SCHEME = /^(javascript|data|vbscript):/`
   `:49`, whitespace removed and lowercased before the test). `url`, `alt`, and `label` are
   interpolated as captured. Block-level output is built by template literals around
   `applyInlineFormatting` (`:203-245`).
8. Handling statement: builder-authored template, trusted by design, not entity-encoded. No
   field values are substituted on this path (see the two commands below).

### B35, B36: `tabHelpOperationsText`, `tabHelpDrawText`

Same shape through `SpatialModeHelp`:

1. Write: `S/setting.tsx:658`, `:675`.
2. Type: `string` (`C:280`, `:282`).
3. Read: `getTabHelpOperationsText` (`WCM:294-298`), `getTabHelpDrawText` (`:304-308`), same
   blank-is-unset test.
4. Dispatch: `MODE_CONFIG_GETTERS` (`tab-help.tsx:60-63`). Resolve: `resolveModeText`
   (`:306-307`), fallback `getI18nMessage(MODE_HELP_KEYS[mode])`.
5. UI text: both modes' strings as SR spans at `:313-317` (JSX child `:315`), paired with
   `aria-describedby` on the mode buttons in `SpatialTabContent.tsx:877,886`.
6. HTML: active mode's string as `helpMarkdown` (`:321`) to the same `HelpPopoverButton`,
   `:123` conversion, `:189` sink. Heading at `:320` is i18n.
7. Handling statement: builder-authored template, trusted by design, not entity-encoded.

### Commands behind the "no substitution, no encoding" claims

I did not find a `substituteTokens`, `substituteLegacyTokens`, or `escapeHtml` call in the
tab-help component:

```
grep -n "substituteTokens\|substituteLegacyTokens\|escapeHtml" widgets/query-simple/src/runtime/components/tab-help.tsx
(no output, exit 1)
```

Positive control, the same pattern on the result-item template path:

```
grep -n "substituteTokens" widgets/query-simple/src/runtime/query-result-item.tsx | head -3
15:import { createQuerySimpleDebugLogger, substituteTokens, substituteLegacyTokens, convertTemplateToHtml, widgetConfigManager } from 'widgets/shared-code/mapsimple-common'
1042:              let substituted = substituteTokens(rawTemplate, attributes)
1046:              title = substituteTokens(titleTemplate, attributes)
```

I did not find entity encoding inside the shared converter:

```
grep -n "escapeHtml\|&amp;\|&lt;\|&gt;" widgets/shared-code/mapsimple-common/markdown-template-utils.ts
(no output, exit 1)
```

Positive control, the same pattern on the sibling shared file:

```
grep -n "escapeHtml" widgets/shared-code/mapsimple-common/token-renderer.ts | head -3
46:// PROTECTION: escapeHtml() encodes the 5 HTML-significant characters
54://   substituteTokens(template, item)   ← escapeHtml runs here on each value
69:function escapeHtml (str: string): string {
```

### B37, B38: `tabHelpBackgroundColor`

1. Write: `S/setting.tsx:684`, the string the `ThemeColorPicker` hands to `onChange`; reset at
   `:694` writes `''`. Whether the picker accepts typed text is not established by this walk
   (config-writes row 37 records it as unverified).
2. Type: `string` (`C:271`); comment "Hex background for the tab-help popover. Unset = theme
   surface. Text color is auto-computed for contrast." (`C:270`).
3. Read: `getTabHelpBackgroundColor` returns the stored string when
   `typeof color === 'string' && color.trim() !== ''`, else `undefined` (`WCM:324-328`). The
   reset value `''` therefore reads as unset.
4. Derived text color: `textColor = bgColor ? pickTextColorForBackground(bgColor) : undefined`
   (`tab-help.tsx:204`, `:292`). `pickTextColorForBackground` (`RT/contrast-utils.ts:40-46`)
   calls `parseHexColor` (`:16-34`), which trims, strips a leading `#`, and accepts
   `/^[0-9a-f]{3}$/i` or `/^[0-9a-f]{6}$/i`, returning `null` otherwise (`:33`). On `null` the
   result is `DARK_TEXT` `'#1a1a1a'` (`:42`); otherwise YIQ `>= 128` gives dark text, below gives
   `'#ffffff'` (`:44-45`).
5. Terminal use, CSS custom properties: when `bgColor` is truthy the popover `style` object
   gains `'--calcite-color-foreground-1': bgColor` and `'--calcite-color-text-1': textColor`
   (`tab-help.tsx:170-175`), spread into the `<calcite-popover style={...}>` prop (`:166-176`).
   The inner `div` also receives `style={{ color: textColor }}` when `textColor` is set (`:178`).
   The `bgColor` string is placed as read; `parseHexColor`'s result decides only `textColor`.
6. Handling statement: does not reach an HTML string sink; terminates in a React `style` value
   on the popover element and its inner `div`.

### Debug log at the read site

Both components emit one `SETTINGS` record per render with `event: 'singletonConfigRead'`,
`source: 'tab-help'` (`tab-help.tsx:207-218`) or `'tab-help-mode'` (`:295-304`), carrying
`tabHelpEnabled`, the background color or `'(theme default)'`, the derived text color (main
component only), and per-key `'config'` or `'default'` source flags. The text values themselves
are not logged.

## Trace 1: write to terminal use

| key | written at | validation on write | read via | terminal use and sink line | escaping on the chain | runtime guard |
|---|---|---|---|---|---|---|
| tabHelpEnabled | `S/setting.tsx:589` Switch | boolean from `e.target.checked`; none other found | `getTabHelpEnabled` `WCM:314` | render gates `tab-help.tsx:246,309`; attribute gates `:229-233`, `SpatialTabContent.tsx:877,886` | not applicable | `!== false` (`WCM:316`): missing or non-boolean truthy reads as enabled |
| tabHelpQueryText | `:607` TextArea `onChange` | none found | `getTabHelpQueryText` `WCM:264` | HTML `tab-help.tsx:189` via `:258`, `:123`; UI text `:252` | `convertTemplateToHtml` only: scheme filter on link and image URLs (`MTU:49-53,276,283`), no entity encoding, no `substituteTokens` | `undefined` unless non-empty after trim (`WCM:267`); i18n fallback `tab-help.tsx:244`; any other string rendered as stored |
| tabHelpSpatialText | `:624` | none found | `getTabHelpSpatialText` `WCM:274` | `:189` via `:258`; UI text `:252` | same | `WCM:277`; fallback `:244` |
| tabHelpResultsText | `:641` | none found | `getTabHelpResultsText` `WCM:284` | `:189` via `:258`; UI text `:252` | same | `WCM:287`; fallback `:244` |
| tabHelpOperationsText | `:658` | none found | `getTabHelpOperationsText` `WCM:294` | `:189` via `:321`; UI text `:315` | same | `WCM:297`; fallback `:307` |
| tabHelpDrawText | `:675` | none found | `getTabHelpDrawText` `WCM:304` | `:189` via `:321`; UI text `:315` | same | `WCM:307`; fallback `:307` |
| tabHelpBackgroundColor | `:684` ThemeColorPicker; `:694` Button writes `''` | none found | `getTabHelpBackgroundColor` `WCM:324` | CSS custom property `--calcite-color-foreground-1` and `--calcite-color-text-1` in React `style` (`tab-help.tsx:172-173`); `color` on inner div (`:178`) | `parseHexColor` (`contrast-utils.ts:16-34`) informs `textColor` only; the background string is placed as read | `undefined` unless non-empty after trim (`WCM:327`); `bgColor ? ... : {}` omits both properties when unset (`tab-help.tsx:170-175`) |

## Trace 2: validation in versus out

| key | validation in | validation out | gap | trust statement |
|---|---|---|---|---|
| tabHelpEnabled | boolean control | `!== false` coercion (`WCM:316`) | none between a boolean write and a boolean read | `C:268` "Default true. When false, the tab-help "?" button and the per-tab SR descriptions are removed entirely." |
| tabHelpQueryText | none found (`S/setting.tsx:607`) | non-empty gate (`WCM:267`); URL scheme filter on `[..](url)` and `![..](url)` only (`MTU:51-53`) | template text written raw and read raw into `dangerouslySetInnerHTML` (`tab-help.tsx:189`); raw HTML typed into the TextArea passes through the converter unchanged | `S/setting.tsx:27` "runtime defaults reused as tab-help placeholders so admins see the text they are replacing"; `C:272` "Markdown help text for the Query tab "?" popover. Blank/unset = shipped default. {{field}} tokens are NOT substituted."; `S/translations/default.ts:152` "Markdown is supported. Leave a field blank to use the standard description shown as its placeholder. Field tokens are not replaced in help text."; `:153` lists `[text](url) link` |
| tabHelpSpatialText | none found (`:624`) | `WCM:277`; same filter | same | `C:274`; `S/setting.tsx:27`; `default.ts:152-153` |
| tabHelpResultsText | none found (`:641`) | `WCM:287`; same filter | same | `C:276`; same |
| tabHelpOperationsText | none found (`:658`) | `WCM:297`; same filter | same | `C:279`; same |
| tabHelpDrawText | none found (`:675`) | `WCM:307`; same filter | same | `C:281`; same |
| tabHelpBackgroundColor | none found (`:684`); reset writes `''` (`:694`) | non-empty gate (`WCM:327`); `parseHexColor` gates the derived text color, not the background value (`contrast-utils.ts:41-42`, `tab-help.tsx:172`) | a string that fails `parseHexColor` still lands in `--calcite-color-foreground-1` with `textColor` fixed at `'#1a1a1a'` | `C:270` "Hex background for the tab-help popover. Unset = theme surface. Text color is auto-computed for contrast."; `contrast-utils.ts:4-5` "the text color is auto-computed so an admin can never configure unreadable help" |

## Config that travels

None recorded for this doc. The plan's Trace 1 rows and config-reads section 5 record no
travel entry for any `tabHelp*` key; no consumer outside `RT/components/tab-help.tsx`,
`RT/tabs/SpatialTabContent.tsx`, and `WCM` was found on this walk (`grep -n "TabHelp\|getTabHelpEnabled\|tab-help"`
over `RT/query-task.tsx` and `RT/tabs/SpatialTabContent.tsx` returned the mount at
`query-task.tsx:45,1441` and the reads at `SpatialTabContent.tsx:72,866,877,886`).

## Files on this path

- `widgets/query-simple/src/setting/setting.tsx` (`:27-28` imports, `:97-116` write plumbing, `:583-707` section)
- `widgets/query-simple/src/setting/translations/default.ts` (`:143-153` labels and footer text)
- `widgets/query-simple/src/config.ts` (`:266-282` key types and comments)
- `widgets/shared-code/mapsimple-common/widget-config-manager.ts` (`:257-328` getters)
- `widgets/query-simple/src/runtime/widget.tsx` (`:120,443,493,583` register and unregister)
- `widgets/query-simple/src/runtime/query-task.tsx` (`:45` import, `:1441-1446` mount)
- `widgets/query-simple/src/runtime/tabs/SpatialTabContent.tsx` (`:72` import, `:866-896` gate and mount)
- `widgets/query-simple/src/runtime/components/tab-help.tsx` (all 330 lines)
- `widgets/query-simple/src/runtime/markdown-template-utils.ts` (`:12-15` facade, `:66-83` `stripMarkdownToText`)
- `widgets/shared-code/mapsimple-common/markdown-template-utils.ts` (`:49-53` scheme filter, `:121` entry, `:203-245` block emit, `:271-283` inline emit)
- `widgets/query-simple/src/runtime/contrast-utils.ts` (all 46 lines)
- `widgets/query-simple/src/runtime/translations/default.ts` (`:56-62` defaults and button labels)
- `widgets/shared-code/mapsimple-common/debug-logger.ts` (`:196` tag registration)

## Debug tags on this path

- `SETTINGS`: `singletonConfigRead` from `source: 'tab-help'` (`tab-help.tsx:207-218`) and
  `source: 'tab-help-mode'` (`:295-304`). Registered in the QuerySimple feature list at
  `debug-logger.ts:196`. Logger created at `tab-help.tsx:19` via `createQuerySimpleDebugLogger`.
- No tag fires on the settings-side write path (`S/setting.tsx:586-698` contains no
  `debugLogger` call; the section's handlers are the inline `updateConfigForOptions` calls listed
  in Entry points).

## Related flows

- `FLOW-11-SPATIAL-DRAW-MODE.md`: names `tab-help.tsx` and `contrast-utils.ts` in its file index
  (`:501-502`) and owns the Operations/Draw toggle that `SpatialModeHelp` sits beside.
- `FLOW-10` (spatial tab): the tab whose `?` button `TabHelp` renders for `activeTab === 'spatial'`.
- `CFG-07`: shares `convertTemplateToHtml` (`MTU:121`) with this doc. On the CFG-07 path the
  template goes through `substituteTokens` first, so field values are entity-encoded before the
  converter runs; on this path there is no substitution step and the string reaches the converter
  as stored.
