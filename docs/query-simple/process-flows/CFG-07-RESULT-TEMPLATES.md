# CFG-07: Result title and content templates

Configuration flow for the two free-text templates on a query item: `resultTitleExpression`
and `resultContentExpression`. Written for the 2026-09 AI code review in assessment mode.
Baseline c9ab15d; `git diff --stat c9ab15d HEAD -- widgets/` returned no output, so the
`widgets/` tree read here equals the pinned commit. Facts and anchors only; every `file:line`
below comes from reading the file in this pass. Where an input inventory says something
different, the disagreement is called out inline.

Path prefixes: `S/` = `widgets/query-simple/src/setting/`, `RT/` = `widgets/query-simple/src/runtime/`,
`SC/` = `widgets/shared-code/mapsimple-common/`.

## Purpose

Trace each template key from the settings control that writes it, through the config write
plumbing, to every runtime consumer, and record at each terminal sink what the string is
made of: builder-authored template text (converted to HTML without entity encoding) and
feature-attribute values substituted into it (entity-encoded). Also record which attribute
fields a template can reference, since the token names decide the query `outFields`.

Both keys are typed `string` on the query item (`widgets/query-simple/src/config.ts:157-158`;
the `:158` comment reads "Markdown template for CustomTemplate mode"). `resultContentExpression`
defaults to `''` (`widgets/query-simple/src/default-query-item.ts:39`); `resultTitleExpression`
has no default in that file.

## Entry points

| Op | Control | file:line | Handler | Writes |
|---|---|---|---|---|
| B87 | Title `TextArea`, shown when `resultFieldsType` is `SelectAttributes` or `CustomTemplate` | `S/results.tsx:299-314` (visibility `:215-216`) | `onChange` `handleTextChange` `:172-174` (local state); `onAcceptValue` `handleTextAccepted` `:176-178` | `resultTitleExpression` at `:177` |
| B88 | Title field-token popper (`ExpressionBuilder`) | `S/results.tsx:316-355` | `handleExpressionChange` `:180-190` appends `` {{jimuFieldName}} `` to local state only | nothing until B87 accepts |
| B92 | "Migrate to {{field}} syntax" button, shown when `showContentEditor && hasLegacySyntax` | `S/results.tsx:374-403` (button `:393-399`) | `handleMigrateTemplates` `:110-124` | both keys, `:117` and `:122` |
| B93 | Content `TextArea`, shown when `resultFieldsType` is `CustomTemplate` | `S/results.tsx:406-427` (visibility `:217`) | `onChange` `handleContentTextChange` `:193-195` (local); `onAcceptValue` `handleContentTextAccepted` `:197-199` | `resultContentExpression` at `:198` |
| B94 | Content field-token popper | `S/results.tsx:429-468` | `handleContentExpressionChange` `:202-212` (local only) | nothing until B93 accepts |
| B95 | "Insert table" / "Edit table" toggle and `TableBuilder` panel | `S/results.tsx:499-522`, `:525-548` | `onInsert` `:528-545` calls `handleContentTextAccepted(newContent)` at `:542` | `resultContentExpression` |
| B96 | "Template syntax reference" toggle | `S/results.tsx:473-497` | `setTemplateHelpOpen` `:475` | nothing |
| (preview) | Live preview `div` | `S/results.tsx:664-670` | `dangerouslySetInnerHTML={{ __html: renderPreview(contentExpression) }}` `:668` | nothing; a settings-panel sink |
| B11a (CFG-01) | Rebind "Apply" | `S/rebind-tool.tsx:228-271` | `applyRebinding` `S/rebind-utils.ts:267-338`, template rewrite `:294-301` | both keys |

The `TextArea` `onAcceptValue` callback is a `jimu-ui` prop; when the framework fires it
(blur, Enter) was not read in this pass. The `onChange` handlers only update local state, so
config is written on accept, not per keystroke.

## Walk

### Shared write plumbing (all operations)

`onPropertyChanged` on `ResultsSetting` is `updateProperty` from
`S/query-item-main-mode.tsx:190-198` (mounted at `:415`, keyed `` `${queryItem.configId}_result` ``).
`updateProperty` does `queryItem.set(prop, value)` (or `without` when `value == null`, `:192-195`)
and calls `onQueryItemChanged(index, newItem, dsUpdateRequired)`. That reaches
`Setting.updateQueryItem` (`S/setting.tsx:209-229`), which replaces the item in `queryItems`
and calls `updateConfigForOptions(['queryItems', queryItems, { dsUpdateRequired }])` (`:228`).
`updateConfigForOptions` (`:97-116`) sets the key on `this.props.config` and, when
`dsUpdateRequired` is true, rebuilds `useDataSources` and the output data source JSONs through
`getAllDataSources` (`:235-308`) before `updateWidgetJson` (`:106-112`).

Both template writes pass `dsUpdateRequired = true` (`S/results.tsx:177, :198, :117, :122`).
Inside `getAllDataSources`, `resultTitleExpression` is matched with
`/\{\{(\w+)(?:\|[^}]*)?\}\}|\{(\w+)\}/g` (`S/setting.tsx:252-253`); each token name that exists
in the data source schema is added to `useDataSources[dsId].fields` (`:256-264`, `:267-275`).
`resultContentExpression` is not read there: `grep -n "resultContentExpression\|resultTitleExpression" S/setting.tsx`
returned only `:250` and `:253`, both for the title key. When `resultFieldsType` is not
`SelectAttributes`, `useFieldsInPopupInfo = true` is set on the entry (`:278-280`).

No transformation of the template string happens on the main write path: `:177` and `:198`
pass the `TextArea` value straight to `onPropertyChanged`.

### B87 and B88: title expression

`expression` local state is seeded from `queryItem.resultTitleExpression` (`S/results.tsx:71`).
B88's popper appends `` ` {{${exp.parts[0].jimuFieldName}}}` `` (`:184`) or sets the token alone
when state is null (`:186`); the field list comes from `ExpressionBuilder` with
`useDataSources={[queryItem.useDataSource]}` (`:347-353`). B87's accept writes whatever the
textarea holds (`:177`). No preview exists for the title.

### B92: legacy migration

`hasLegacyTitle` / `hasLegacyContent` come from `RE_LEGACY_TOKEN = /(?<!\{)\{(\w+)\}(?!\})/g`
tested against local state (`:99-104`, with `lastIndex` resets). `handleMigrateTemplates`
applies `tmpl.replace(/(?<!\{)\{(\w+)\}(?!\})/g, '{{$1}}')` (`:111-112`) to each template that
matched, sets local state, and writes with `dsUpdateRequired = true` (`:114-123`). The banner
is gated on `showContentEditor` (`:374`), so a legacy-syntax title under `SelectAttributes`
mode does not show the button.

### B93, B94, B95: content template

`contentExpression` local state is seeded from `(queryItem as any).resultContentExpression || ''`
(`:73`). B94 appends a `{{field}}` token to local state (`:204-208`). B95's `TableBuilder`
(`SC/table-builder.tsx:297`) builds Markdown from its header and cell inputs at `:360-380`:
optional `<!-- table:STYLE[:#rrggbb] -->` hint (`:366-372`), header row, ` --- ` separator, data
rows, joined by `\n` (`:380`). Cell text is padded (`:361`) and otherwise concatenated as typed
(`updateHeader` `:342-348`, `updateCell` `:351-357`). Back in `S/results.tsx:528-545`, edit mode
splices the Markdown between `tableEditState.start` and `.end` (`:530-534`, from
`findTableBlockAtCursor` at `:84`); insert mode appends after a newline (`:537-539`). Either way
`handleContentTextAccepted(newContent)` writes the key (`:542`).

### In-panel preview sink

`S/results.tsx:668` renders `renderPreview(contentExpression)` through `dangerouslySetInnerHTML`.
`contentExpression` is the per-keystroke local state (`:193-195`), so the preview shows text
before it is accepted into config. `renderPreview` (`RT/markdown-template-utils.ts:27-43`)
returns a fixed placeholder for empty input (`:28`), otherwise runs `convertTemplateToHtml`
(`:31`) and replaces `{{token}}` / `{{token | filter}}` matches (`RE_PREVIEW_TOKEN` `:19`) with a
styled `<span>` whose text is the token name and filter (`:37-40`) by string concatenation. No
attribute values are substituted in the preview and no encoding is applied to the label text.

Handling at this sink: template text is builder-authored Markdown, converted by
`convertTemplateToHtml` (`SC/markdown-template-utils.ts:121`) without entity encoding; there are
no substituted field values on this path.

### Runtime reads: the three template keys reach the runtime as queryItem props

Runtime consumers read the keys off the query item object (props or a `queryConfig`
parameter), not through `widgetConfigManager`: `RT/query-utils.ts:368` (destructure with
`= ''`), `:442` (`|| ''`), `RT/popup-render-utils.ts:111` (`|| ''`), `:167` (truthy gate),
`RT/query-result.tsx:415-417`, `RT/direct-query.ts:57-65`, `RT/execute-spatial-query.ts:134-139`.
The Path 3 popup reads from a module-level `Map` (`RT/result-feature-layer-popup.ts:130-137`)
fed by `setQueryConfigs(widgetId, queryItems.asMutable({ deep: true }))` at
`RT/widget.tsx:669-670` and `:927-928`.

### Runtime consumer 1: `outFields` from token names

`combineFields` (`RT/query-utils.ts:25-59`) builds the field set. Title tokens: `{{NAME}}` and
`{{NAME | filter}}` via `/\{\{([\w.@[\]]+)(?:\|[^}]*)?\}\}/g` (`:31-37`) and legacy `{NAME}`
(`:39-42`). Content tokens: `extractFieldTokens` (`RT/markdown-template-utils.ts:50-59`,
`RE_EXTRACT_TOKEN` `:20`) plus the legacy single-brace pass (`:52-53`). `idField` added at
`:55-57`. Callers: `RT/query-utils.ts:558-563` (into `outFields` at `:586`, re-forced at `:629-631`),
`RT/direct-query.ts:59-65` (query at `:130`), `RT/execute-spatial-query.ts:136-139` (query at
`:165`), `RT/query-result.tsx:415-417` (`dataSet.fields`). Token names are added verbatim; no
per-name check against the schema was found in `combineFields` (`:25-59` read in full; the
only filtering is `Set` de-duplication).

### Runtime consumer 2: content, Chain A (Path 3 popup and card-click popup)

1. `RT/popup-render-utils.ts:110-118`: `contentTemplate = queryConfig.resultContentExpression || ''`;
   if truthy, `renderCustomTemplateHtml(contentTemplate, attributes)` at `:115`.
2. `renderCustomTemplateHtml` (`:216-223`): `substituteTokens` (`:220`), `substituteLegacyTokens`
   (`:221`), `convertTemplateToHtml` (`:222`).
3. Sink `createPopupContentDiv` (`:197-207`): `div.innerHTML += html` at `:205`.
4. Reached from `RT/result-feature-layer-popup.ts:222` (`renderPopupContent` in the JSAPI
   `CustomContent` creator) and `:234` (`createPopupContentDiv(result.contentHtml)`), and from
   `RT/query-result.tsx:985-989` (`mapView.openPopup({ content: createPopupContentDiv(result.contentHtml) })`).

An empty content template under `CustomTemplate` falls through the `:112` gate to the
`SelectAttributes` check, `PopupSetting`, or `AllAttributesFallback` branches (`:121-150`).

Handling at `RT/popup-render-utils.ts:205`: template text is builder-authored Markdown,
converted by `convertTemplateToHtml` (`SC/markdown-template-utils.ts:121`) without entity
encoding; field values substituted into it pass `escapeHtml` at `SC/token-renderer.ts:156`
(double-brace tokens) and `:449` (legacy single-brace tokens).

### Runtime consumer 3: content, Chain B (JSAPI `CustomContent` in `getPopupTemplate`)

`RT/query-utils.ts:441-484`: `resultContentExpression = (queryItem as any).resultContentExpression || ''`
(`:442`); inside the `creator` callback, `substituteTokens` (`:454`), `substituteLegacyTokens`
(`:455`), `convertTemplateToHtml` (`:456`); sink `div.innerHTML += html` at `:467`. Errors log
`QUERY` `custom-template-popup-error` and return an empty div (`:469-472`). The same block
sets `PopupTemplate.title` to the raw `resultTitleExpression` (`:478`, comment: "Esri handles
this natively") and returns `rawTemplate: resultContentExpression` (`:482`) for the card.

Handling at `RT/query-utils.ts:467`: same statement as Chain A. Template text via
`convertTemplateToHtml` without entity encoding; substituted values via `escapeHtml` at
`SC/token-renderer.ts:156` and `:449`.

### Runtime consumer 4: content and title, Chain C (result card)

1. `rawTemplate` from `RT/query-utils.ts:482` is cached at `RT/simple-list.tsx:226`, read back
   at `:310`, passed as a prop at `:369`.
2. `RT/query-result-item.tsx:420` destructures `rawTemplate`; the custom branch renders only when
   `(isCustomTemplate && rawTemplate) || isSelectAttributes` (`:953`), otherwise `FeatureInfo`
   (`:1057`).
3. CustomTemplate branch (`:1040-1048`): `substituteTokens(rawTemplate, attributes)` `:1042`,
   `substituteLegacyTokens` `:1043`, `convertTemplateToHtml` `:1044`; title from
   `popupTemplate.title || ''` (`:1045`) through `substituteTokens` (`:1046`) and
   `substituteLegacyTokens` (`:1047`).
4. SelectAttributes branch (`:1020-1039`): a minimal `queryConfig` with
   `resultTitleExpression: popupTemplate?.title || ''` (`:1034`) goes to `renderPopupContent`
   (`:1037`); title then comes from `resolvePopupTitle` (`RT/popup-render-utils.ts:161-186`).
5. Wrap: `` titleHtml = title ? `<div class="esri-widget__heading">${title}</div>` : '' `` (`:1051`);
   `` contentHtml = ... `<div class="esri-feature__text">${html}</div>` `` (`:1052`).
6. Sink: `dangerouslySetInnerHTML={{ __html: ... }}` at `:1015`.

Handling at `RT/query-result-item.tsx:1015`, content: template text is builder-authored
Markdown, converted by `convertTemplateToHtml` without entity encoding; substituted values pass
`escapeHtml` at `SC/token-renderer.ts:156` and `:449`. Title: template text is builder-authored
and is not passed through `convertTemplateToHtml`; it is concatenated into the heading `div` at
`:1051` with no encoding; substituted values pass `escapeHtml` at `:156` and `:449`.

### Runtime consumer 5: title outside an in-repo HTML sink

`resolvePopupTitle` (`RT/popup-render-utils.ts:161-186`): when `queryConfig.resultTitleExpression`
is truthy, `substituteTokens` then `substituteLegacyTokens` (`:169-170`); otherwise the source
popup title (`:175-181`) or `searchAlias || name || 'Query Result'` (`:185`). Its string goes to
the JSAPI `PopupTemplate.title` function via `titleFn` (`RT/result-feature-layer-popup.ts:248-293`,
returned at `:284`, wired at `:296`) and to `mapView.openPopup({ title: result.title })`
(`RT/query-result.tsx:987-988`). `RT/query-utils.ts:411`, `:431`, `:478` also set
`PopupTemplate.title` to the raw expression. How the JSAPI popup renders a title string is
outside this repo and was not read.

### Engine facts used by every chain

`substituteTokens` (`SC/token-renderer.ts:141-169`): `TOKEN_REGEX` (`:96`) matches `{{...}}`;
the field value is `escapeHtml(String(rawValue))` (`:156`; map `:60-66` covers `& < > " '`)
before any filter runs (`:162-165`). Text outside tokens is returned unchanged by
`String.prototype.replace`. `substituteLegacyTokens` (`:443-451`): `{field}` values through
`escapeHtml` at `:449`; text outside tokens unchanged.

Filter arguments are template text: `prefix:` and `suffix:` concatenate `arg` to the value
(`:251-254`), the date filter's format string is the quoted argument (`:213`, `:351`), and
unknown filter names return the value unchanged (`:263-265`).

`applyAutolinkFilter` (`:379-389`) emits `<a href="${href}" target="_blank" rel="noopener">${url}</a>`
(`:386`) for each `RE_AUTOLINK` match (`:107`: `https?://` or `www.` prefix, character class
excludes whitespace and `< > " '`), operating on the already-escaped value. `isDangerousUrl`
(`:87-91`) is called at `:415` inside `resolveExternalLinkUrl` (`:403-417`), whose result feeds
the `externalLink` filter at `:429-431`. The brief for this doc cites `isDangerousUrl` at
`:386` and `:431`; `grep -n "isDangerousUrl" SC/token-renderer.ts` returned `:80` (comment),
`:89` (definition), and `:415` only, so the autolink branch reaches `:386` without a scheme
check and the externalLink branch reaches `:431` after the `:415` check. Every QuerySimple call
to `substituteTokens` passes two arguments (`RT/popup-render-utils.ts:169, :178, :220, :273, :297`;
`RT/query-utils.ts:454`; `RT/query-result-item.tsx:1042, :1046`), so `ctx.externalLinkTemplate`
is `undefined`, `resolveExternalLinkUrl` returns `undefined` at `:407`, and the `externalLink`
filter returns the value unchanged at `:430`.

`convertTemplateToHtml` (`SC/markdown-template-utils.ts:121-263`): line-based conversion;
`applyInlineFormatting` (`:271-309`) emits `<img src="${url}" alt="${alt}" ...>` (`:276`) and
`<a href="${url}" target="_blank" rel="noopener">${label}</a>` (`:283`) after `isDangerousUrl`
(`:49-53`, blocks `javascript:`, `data:`, `vbscript:` after whitespace removal and lowercasing)
on the URL capture only (`:275`, `:282`); `alt` and `label` are interpolated as captured. Table
cells go through `applyInlineFormatting` at `:370`, `:382`, `:425`, `:437`. Entity encoding:
`grep -nE 'escapeHtml|&amp;|&lt;|replace\(/\[&<>' SC/markdown-template-utils.ts` returned no
lines (exit 1); the same pattern on `SC/token-renderer.ts` matched `:61-62`, `:69`. Tag
removal: `grep -nE 'sanitize|DOMPurify|stripTags|<\[\^>\]' SC/markdown-template-utils.ts`
returned no lines (exit 1); the `<\[\^>\]` pattern matched `RT/markdown-template-utils.ts:74`
(`stripMarkdownToText`, a UI-text path not on these chains). The only `<`-aware handling read
in the converter body is the `<!-- table:STYLE -->` hint (`:73`, `:169-178`). Text that is
already HTML in the template is therefore carried into the output.

## Trace 1: key to sink

| key | written at | validation on write | read via | terminal use and sink line | escaping on the chain: template text / substituted values | runtime guard |
|---|---|---|---|---|---|---|
| resultContentExpression | `S/results.tsx:198` (TextArea accept); `:122` (migrate); `:542` (table builder); `S/rebind-utils.ts:299-301` (rebind) | none found on `:198` and `:542` (value passed as-is); migrate applies the `{x}` to `{{x}}` regex `:112`; rebind remaps token names only `S/rebind-utils.ts:189-210` | queryItem prop / `queryConfig` param: `RT/popup-render-utils.ts:111`; `RT/query-utils.ts:442, :482`; `RT/simple-list.tsx:226, :310, :369`; `RT/query-result-item.tsx:420, :1042` | HTML: `RT/popup-render-utils.ts:205` `innerHTML +=` (from `RT/result-feature-layer-popup.ts:222,234`, `RT/query-result.tsx:985-989`); `RT/query-utils.ts:467` `innerHTML +=`; `RT/query-result-item.tsx:1015` `dangerouslySetInnerHTML` (wrapped `:1052`); settings preview `S/results.tsx:668`. Query parameter: token names into `outFields` (`RT/query-utils.ts:45-53`) | template text: `convertTemplateToHtml`, no entity encoding, URL scheme filter on `[..](url)` and `![..](url)` only (`SC/markdown-template-utils.ts:275, :282`) / values: `escapeHtml` `SC/token-renderer.ts:156`, `:449`; `autolink` emits `<a href>` from the escaped value (`:386`) | default `''` (`default-query-item.ts:39`); `\|\| ''` at `RT/query-utils.ts:442, :560`, `RT/popup-render-utils.ts:111`, `RT/direct-query.ts:60`, `RT/execute-spatial-query.ts:136`; truthy gates `RT/popup-render-utils.ts:112`, `RT/query-result-item.tsx:953`; `if (!markdown) return ''` `SC/markdown-template-utils.ts:122`; any non-empty string is processed |
| resultTitleExpression | `S/results.tsx:177` (TextArea accept); `:117` (migrate); `S/rebind-utils.ts:294-296` (rebind) | none found on `:177`; migrate regex `:112`; rebind token remap `S/rebind-utils.ts:189-210` | queryItem prop / `queryConfig` param: `RT/query-utils.ts:368, :411, :431, :478`; `RT/popup-render-utils.ts:167`; `RT/query-result-item.tsx:1034, :1045` | HTML: `RT/query-result-item.tsx:1051` heading wrap then `:1015` `dangerouslySetInnerHTML`. Other: JSAPI `PopupTemplate.title` (`RT/query-utils.ts:411, :431, :478`; `titleFn` `RT/result-feature-layer-popup.ts:284, :296`); `mapView.openPopup({ title })` `RT/query-result.tsx:987`. Query parameter: token names into `outFields` (`RT/query-utils.ts:29-43`); settings-time `useDataSources[].fields` (`S/setting.tsx:252-271`) | template text: no `convertTemplateToHtml` on the title; concatenated at `RT/query-result-item.tsx:1051` without encoding / values: `escapeHtml` `SC/token-renderer.ts:156`, `:449` | `= ''` `RT/query-utils.ts:368`; `\|\| ''` `:561, :563`, `RT/direct-query.ts:61, :65`, `RT/execute-spatial-query.ts:137, :139`, `RT/query-result-item.tsx:1034, :1045`; truthy gate then fallbacks `RT/popup-render-utils.ts:168-185`; `if (!template) return ''` `SC/token-renderer.ts:146` |

## Trace 2: validation in versus validation out

| key | validation in | validation out | gap | trust statement in the panel code |
|---|---|---|---|---|
| resultContentExpression | none on `S/results.tsx:198`, `:542`; migrate rewrites `{x}` to `{{x}}` only (`:112`); rebind rewrites token names only (`S/rebind-utils.ts:189-210`) | values substituted into the template are entity-encoded (`SC/token-renderer.ts:156, :449`); Markdown link and image URLs are scheme-filtered (`SC/markdown-template-utils.ts:275, :282`); the template's own text, including any HTML already in it, is emitted as written (grep evidence above) | the template string is accepted on write and rendered on read with no step that encodes or strips the template text itself | none. `grep -inE 'builder\|admin\|trusted\|config-time\|author' S/results.tsx` matched only identifiers (`ExpressionBuilder`, `TableBuilder`, `showTableBuilder`, refs) and the comments at `:66`, `:141`, `:471`, `:524`, each naming a UI component |
| resultTitleExpression | none on `S/results.tsx:177`; migrate `:112`; rebind `S/rebind-utils.ts:189-210` | substituted values entity-encoded (`SC/token-renderer.ts:156, :449`); the template text is concatenated into the heading (`RT/query-result-item.tsx:1051`) or handed to the JSAPI as `PopupTemplate.title` (`RT/query-utils.ts:411, :431, :478`; `RT/result-feature-layer-popup.ts:296`) with no encoding step in this repo | the title text reaches the card heading by concatenation with no encoding and reaches the JSAPI title path whose handling is outside the repo | none (same grep) |

The only prose about how the text is interpreted, in the panel: the syntax reference lists
`[text](url)` (`S/results.tsx:589-590`) and `{{field | autolink}}` "URLs → clickable links"
(`:612`); the placeholder shows Markdown with `{{OWNER}}` style tokens (`:426`). The shared
engine comments describe the intent: `SC/token-renderer.ts:46-51` "encodes the 5 HTML-significant
characters (& < > " ') in every substituted field value ... so admin-authored markdown template
syntax (bold, links, etc.) is unaffected", and `:53-57` lists the pipeline order ending in
"dangerouslySetInnerHTML ← safe because values are escaped". Recorded as the authors'
statement, not as a finding of this doc.

## Config that travels

| # | what | from | to |
|---|---|---|---|
| R7 | token names from both templates, as `dataSet.fields` | `RT/query-result.tsx:415-417` via `combineFields` | Table widget `tableFields[*].visible` (`widgets/query-simple/src/data-actions/view-in-table-action.tsx:314-323`) |
| X4 (CFG-01) | title token names that match the schema | `S/setting.tsx:252-264` | this widget's `useDataSources[dsId].fields` (`:267-275`) |
| B100 (CFG-11) | `resultTitleExpression` exposed as a translation key with `valueType: 'textarea'` | `widgets/query-simple/src/tools/builder-operations.ts:84-91` | framework translation UI |
| B11a (CFG-01) | both keys rewritten on rebind | `S/rebind-utils.ts:294-301` through `replaceFieldTokensInTemplate` `:180-213`; applied by `S/rebind-tool.tsx:228-271`, `updateConfigForOptions` with `dsUpdateRequired: true` at `:259` | same widget config |

`resultContentExpression` is not exported by `builder-operations.ts` (the `:84-91` block is the
last entry and names the title key; config-writes B100 lists the same seven keys).

## Files on this path

- `widgets/query-simple/src/setting/results.tsx`
- `widgets/query-simple/src/setting/query-item-main-mode.tsx`
- `widgets/query-simple/src/setting/setting.tsx`
- `widgets/query-simple/src/setting/rebind-tool.tsx`
- `widgets/query-simple/src/setting/rebind-utils.ts`
- `widgets/query-simple/src/config.ts`
- `widgets/query-simple/src/default-query-item.ts`
- `widgets/query-simple/src/tools/builder-operations.ts`
- `widgets/query-simple/src/runtime/markdown-template-utils.ts`
- `widgets/query-simple/src/runtime/query-utils.ts`
- `widgets/query-simple/src/runtime/direct-query.ts`
- `widgets/query-simple/src/runtime/execute-spatial-query.ts`
- `widgets/query-simple/src/runtime/popup-render-utils.ts`
- `widgets/query-simple/src/runtime/result-feature-layer-popup.ts`
- `widgets/query-simple/src/runtime/query-result.tsx`
- `widgets/query-simple/src/runtime/query-result-item.tsx`
- `widgets/query-simple/src/runtime/simple-list.tsx`
- `widgets/query-simple/src/runtime/widget.tsx` (lines 665-672, 925-930 only)
- `widgets/query-simple/src/data-actions/view-in-table-action.tsx` (lines 312-324 only)
- `widgets/shared-code/mapsimple-common.ts` (barrel, lines 17-21)
- `widgets/shared-code/mapsimple-common/token-renderer.ts`
- `widgets/shared-code/mapsimple-common/markdown-template-utils.ts`
- `widgets/shared-code/mapsimple-common/table-builder.tsx`
- `widgets/shared-code/mapsimple-common/debug-logger.ts` (lines 184-202)

Framework code not read: `jimu-ui` `TextArea`, `ExpressionBuilder`, `Popper`; JSAPI
`PopupTemplate`, `CustomContent`, `MapView.openPopup`.

## Debug tags on this path

All registered in `createQuerySimpleDebugLogger` (`widgets/shared-code/mapsimple-common/debug-logger.ts:188-196`).

| Tag | Where | Event |
|---|---|---|
| `REBIND` | `S/rebind-tool.tsx:247`, `:261` | `apply` (with `fieldMap`), `cleanup-complete` |
| `TASK` | `RT/query-utils.ts:634` | `requesting-data` (the `outFields` sent) |
| `QUERY` | `RT/query-utils.ts:470` | `custom-template-popup-error` |
| `RESULTS-MODE` | `RT/simple-list.tsx:314` | `record-template-lookup` (`hasPopupTemplate`) |
| `POPUP` | `RT/result-feature-layer-popup.ts:224, :236, :252, :276, :286`; `RT/query-result.tsx:994` | `popup-content-rendered` (mode, attribute keys), `popup-creator-error`, `popup-title-no-attrs`, `popup-title-rendered` (`resolvedTitle`), `popup-title-error`, `popup-opened-shared-render` |

The settings panel logs nothing for these operations: `grep -c debugLogger S/results.tsx`
returned `0`; the same count on `S/rebind-tool.tsx` returned `4`. No log line was found in
`SC/token-renderer.ts` or `SC/markdown-template-utils.ts` (the `debugLogger.log(` grep over
the files on this path listed neither file; positive matches came from `RT/query-utils.ts`).

## Related flows

- FLOW-13 Popup rendering: the runtime side these chains end in (`renderPopupContent`,
  `resolvePopupTitle`, `createPopupContentDiv`).
- FLOW-02 Query execution: where `outFields` from `combineFields` is sent
  (`RT/query-utils.ts:586`, `RT/direct-query.ts:130`, `RT/execute-spatial-query.ts:165`).
- CFG-01: shared write plumbing (`S/setting.tsx:97-116`) and the rebind write site
  (`S/rebind-utils.ts:283-331`).
- CFG-06: the neighbouring results keys (`resultFieldsType`, which gates both editors at
  `S/results.tsx:215-217`; `resultDisplayFields`; `resultFieldAliases`).
- CFG-08: the tab-help Markdown strings, which share `convertTemplateToHtml` but not
  `substituteTokens`.
