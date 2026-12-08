# CFG-12: HelperSimple managed widget

Configuration flow for the one HelperSimple setting, `managedWidgetId`, from the builder's Select
control to its runtime ends: the cross-widget read of QuerySimple `queryItems[].shortId`, the URL
match, the RegExp built from the widget id, the CSS selector built from app config, the events
dispatched to QuerySimple, and the Redux action. Written for the 2026-09 AI code review against
pinned head c9ab15d (`git diff --stat c9ab15d HEAD -- widgets/` printed nothing on 2026-09-12).
Facts and anchors only; no verdicts. Path prefixes: `HSS` = `widgets/helper-simple/src/setting/setting.tsx`,
`HSR` = `widgets/helper-simple/src/runtime/widget.tsx`, `WP` = `widgets/helper-simple/src/runtime/widget-placement.ts`,
`RT/` = `widgets/query-simple/src/runtime/`, `S/` = `widgets/query-simple/src/setting/`.

**Line numbers refreshed 2026-11-14** against QuerySimple r028.169 (parent commit `3e25138`). The anchors now match that code, not the `c9ab15d` pin above, which stays as the record of the original read.

## Purpose

HelperSimple is an always-mounted, invisible widget (`HSR:830-846` renders a `display: none` div)
that watches the URL and reveals one QuerySimple widget when a hash or query-string key matches one
of that widget's `shortId`s (`HSR:66-75` header comment, `HSR:385-481`). It owns a single config
key, `managedWidgetId?: string` (`widgets/helper-simple/src/config.ts:3-5`), shipped as `null`
(`widgets/helper-simple/config.json:2`). Everything else it acts on is read from another widget's
config in the app store or from `window.location`. HelperSimple does not register with
`widgetConfigManager`: `grep -rn "widgetConfigManager" widgets/helper-simple/src` exited 1;
control: the same pattern matches `RT/widget.tsx:15`.

## Entry points

| Id | Trigger | Where | Handler |
|---|---|---|---|
| B98 | builder picks a widget in the "Select Widget" dropdown | `HSS:92-107` `Select`, `onChange` at `:96-99` | `onSettingChange('managedWidgetId', value)` `HSS:29-34` |
| framework | settings panel render | `HSS:74-76` calls `getWidgetsWithShortIds()` | scans `getAppConfigAction().appConfig.widgets` `HSS:39-72` |
| framework | HelperSimple mount | `HSR:91-109` `componentDidMount` | `checkUrlParameters()` `:95`, `parseHashForWidgetSelection` `:105`, `startIdentifyPopupWatching` `:107` |
| framework | config prop change at runtime | `HSR:118-134` `componentDidUpdate` | re-runs `checkUrlParameters` `:121` and re-parses the hash `:128` when `managedWidgetId` differs |
| browser | `hashchange` | listener `HSR:93`, handler `:487-508` | `checkUrlParameters` `:501`, `parseHashForWidgetSelection` `:506` |
| QuerySimple | `querysimple-hash-query-executed` | listener `HSR:101`, handler `:550-585` | stores `lastExecutedHash` `:577` |
| QuerySimple | `querysimple-selection-changed` | listener `HSR:98`, handler `:514-541` | stores `querySimpleSelection` `:519-522` |
| DOM | `MutationObserver` on `document.body` | `HSR:732-799` | dispatches restore event on popup close `:773-781` |

## Walk: entry control to effect

```
Builder opens HelperSimple settings
  render()                                          HSS:74
    getWidgetsWithShortIds()                        HSS:39-72
      getAppConfigAction().appConfig.widgets        HSS:40,47      <- reads EVERY widget's config
      widget.config?.queryItems                     HSS:51-52      <- QuerySimple key, borrowed
      item.shortId && item.shortId.trim() !== ''    HSS:56         <- only filter on the borrowed value
      option label: `${widget.label || widgetId} (${shortIds.join(', ')})`   HSS:64,104
  <Select value={config.managedWidgetId || ''}>     HSS:95
    onChange: value = e.target.value || undefined   HSS:97         <- '' becomes undefined
    onSettingChange('managedWidgetId', value)       HSS:98
      props.config.set(key, value) -> props.onSettingChange({ id, config })   HSS:30-33

Runtime (props.config, no singleton)
  componentDidMount / componentDidUpdate / hashchange
    checkUrlParameters()                            HSR:385-481
      if (!config.managedWidgetId) return           HSR:388
      hash = location.hash.substring(1)             HSR:393
      query = location.search.substring(1)          HSR:394
      new URLSearchParams(hash|query)               HSR:410-411
      qsopen === 'true' -> revealManagedWidget      HSR:414-421
      shortIds = getWidgetShortIds(managedWidgetId) HSR:425
        getAppStore().getState()                    HSR:173
        isBuilder ? appStateInBuilder.appConfig : appConfig     HSR:174-176
        appConfig.widgets[widgetId].config.queryItems           HSR:182,186   <- cross-widget read
        item.shortId.trim() !== ''                  HSR:190
      for each shortId:
        findShortIdParamKeys(hashParams | queryParams, shortId)[0]   HSR:437-441   <- borrowed value matches the URL key IGNORING CASE (r028.169); hash value preferred, else query
        currentHash = `${shortId}=${hashValue}`     HSR:444
        if currentHash !== lastExecutedHash -> revealManagedWidget(managedWidgetId)   HSR:459,468

    revealManagedWidget(widgetId)                   HSR:243-282
      resolveWidgetSectionView(widgetId, appConfig) WP:33-79      <- walks layouts/views/sections
      placement ? revealInSection : openInController              HSR:264-268
        revealInSection -> clickSectionViewNavItem(sectionId, viewId)   HSR:294, WP:105-122
          root.querySelectorAll(`[aria-controls="${sectionId}_${viewId}"]`)   WP:113   <- selector from app config
          target.click()                            WP:120
          6 retries at 300 ms, then BUG log and openInController  HSR:307-323
        openInController -> getAppStore().dispatch(appActions.openWidget(widgetId))   HSR:336
      notifyManagedWidget(widgetId)                 HSR:281, :343-373
        loadWidgetClass(widgetId)                   HSR:207-219
        setTimeout 500 ms                           HSR:346
        window.dispatchEvent(new CustomEvent('helpersimple-open-widget', { detail: { widgetId } }))   HSR:352-357

    parseHashForWidgetSelection(managedWidgetId)    HSR:602-715
      urlParams.get('data_s') -> decodeURIComponent HSR:609,615
      widgetId.match(/widget_(\d+)/)                HSR:622       <- config value is the subject here
      new RegExp(`widget_${widgetNumber}_output_\\d+`)            HSR:627   <- config-derived digits are the pattern
      part.match(widgetPattern) / dsIdPart.match(widgetPattern)   HSR:661,682  (URL parts are the subject)
      returns { outputDsId, recordIds } -> previousHashEntry (log-only field)   HSR:703, :105,128,506,527

    MutationObserver callback                       HSR:732-791
      isIdentifyPopupOpen() literal selectors       HSR:38,57
      on close: dispatchEvent('querysimple-restore-on-identify-close', { detail: { widgetId: managedWidgetId, timestamp } })   HSR:773-781

QuerySimple side (consumers)
  'helpersimple-open-widget'  -> RT/managers/event-manager.ts:10,77 -> RT/widget.tsx:171 handleOpenWidgetEvent
      if (event.detail?.widgetId !== id) return     RT/widget.tsx:193
      then UrlConsumptionManager reads its OWN config.queryItems[].shortId   RT/managers/url-consumption-manager.ts:57-59
      findShortIdParamKeys(params, sid), then get(urlKey); keys match ignoring case (r028.169)   url-consumption-manager.ts:89-112
  'querysimple-restore-on-identify-close' -> event-manager.ts:9,83 -> RT/widget.tsx:1115
      if (customEvent.detail.widgetId !== id) return   RT/widget.tsx:1123
  'querysimple-hash-query-executed' dispatched at RT/query-execution-handler.ts:1055-1066
      detail { widgetId, shortId: queryItem.shortId, value: initialInputValue, hashParam: `${shortId}=${value}` }
      consumed HSR:550-585, `hashParam` stored verbatim as lastExecutedHash   HSR:577
```

## Trace 1: key to terminal use

| Key | Written at (widget) | Validation on write | Read via | Terminal use and line | Escaping on the chain | Runtime guard |
|---|---|---|---|---|---|---|
| `managedWidgetId` | HelperSimple `HSS:98` via `config.set` `HSS:32`; options limited to ids the scan produced `HSS:102-106` plus `""` `HSS:101` | `e.target.value \|\| undefined` `HSS:97`; no format check on the id string in `HSS` (`grep -nE 'widget_\|startsWith\|\.test\(\|typeof' widgets/helper-simple/src/setting/setting.tsx` printed no lines; control: the same pattern printed `HSR:622,627,632`) | `props.config.managedWidgetId` at 30 lines: `HSR:104,105,120,125,127,128,388,398,417,420,425,448,462,468,472,493,505,506,518,525,555,559,727,755,768,775,785,806,822,825` (`grep -c` = 30) | (a) app-store lookup `appConfig.widgets[widgetId]` `HSR:178-186`; (b) `resolveWidgetSectionView` compares `content[entryId].widgetId === widgetId` `WP:48`; (c) Redux action `appActions.openWidget(widgetId)` `HSR:336`; (d) CustomEvent detail `{ widgetId }` `HSR:352-357`; (e) CustomEvent detail `{ widgetId, timestamp }` `HSR:773-781`; (f) RegExp source via `widgetNumber` `HSR:622-627`; (g) equality filter on inbound events `HSR:518,555` | (f): `widgetNumber` is capture group 1 of `/widget_(\d+)/` `HSR:622,626`, so the interpolated text is digits only; no escaping call (`grep -rnE 'replace\(/\[\|escapeRegExp\|RegExp\.escape\|CSS\.escape\|encodeURIComponent' widgets/helper-simple/src` exited 1; control: pattern matched `RT/hash-utils.ts:224`, `RT/popup-render-utils.ts:388`) | truthy gates `HSR:104,127,388,505,727,822`; `HSR:623-624` returns `null` when the id has no `widget_<digits>` substring; `WP:37` returns `null` on falsy id |
| `queryItems[].shortId` (borrowed, QuerySimple) | QuerySimple `S/query-item-main-mode.tsx:302-305` (CFG-03) | on the QS side `value.trim()`, `trimmedValue \|\| null` (CFG-03); on the HS side none at write time, HS never writes it | settings: `getAppConfigAction().appConfig.widgets[*].config.queryItems` `HSS:47-57`; runtime: `getAppStore().getState()` app config `HSR:173-176,186-191` | settings: option text `HSS:104`; runtime: URL key found by `findShortIdParamKeys` ignoring case `HSR:437-438` (r028.169), then `URLSearchParams.get(urlKey)` `HSR:439,441`; template string `currentHash` `HSR:444`; string compare against `lastExecutedHash` `HSR:459`; debug payloads `HSR:446-456,460-466,470-477` | none on the HS chain (same grep as above); the shortId is compared to URL keys ignoring case (`findShortIdParamKeys`, r028.169) | `item.shortId && item.shortId.trim() !== ''` `HSS:56`, `HSR:190`; `shortIds.length === 0` return `HSR:427-429` |
| `queryItems` (borrowed container) | QuerySimple (CFG-01, CFG-02) | n/a in HS | `widget.config?.queryItems` `HSS:51-52`; `appConfig.widgets[widgetId].config?.queryItems` `HSR:182,186` | `.forEach` `HSS:55`, `HSR:189` | n/a | `HSS:51` truthiness; `HSR:178-183` returns `[]` when widget or `queryItems` is absent |
| `label` (borrowed, framework widget JSON) | builder widget label | none | `widget.label \|\| widgetId` `HSS:64` | option text `HSS:104` | none, rendered as JSX text | fallback to id `HSS:64` |
| `layouts`, `views`, `sections` (borrowed app config) | builder layout | none | `resolveWidgetSectionView(widgetId, appConfig)` `HSR:255`, `WP:39-41` | `sectionId`, `viewId` into the CSS attribute selector `` `[aria-controls="${sectionId}_${viewId}"]` `` `WP:113`; `target.click()` `WP:120`; debug payloads `HSR:256-262,297-303,315-322` | none; string interpolation into the selector, no `CSS.escape` (same grep as above) | `WP:110` returns `'not-found'` on falsy `sectionId`/`viewId`/`root`; `WP:115` on zero candidates |
| `hashParam` (arrives by event, built from QS `shortId` + URL value) | QuerySimple `RT/query-execution-handler.ts:1055` | none | event detail `HSR:551` | stored verbatim `HSR:577`; compared with `currentHash` `HSR:459` | none | widget id equality `HSR:555` |

Hash write: HelperSimple does not modify the URL. `grep -rnE 'replaceState|pushState|location\.hash\s*=|location\.href\s*=|location\.search\s*=' widgets/helper-simple/src` exited 1; control: `replaceState` matches `RT/hash-utils.ts:29`. The hash rewrite named in the plan (section 5 #2) is QuerySimple's `removeHashParam` (CFG-03, FLOW-06).

## Trace 2: validation in versus out

| Key | Validation in | Validation out | Gap | Trust statement quoted if any |
|---|---|---|---|---|
| `managedWidgetId` | value set only from Select options built by the scan (`HSS:101-106`); `'' -> undefined` (`HSS:97`); no check that the value matches `widget_<n>` | truthy gates at 6 sites; `/widget_(\d+)/` match at `HSR:622` returns `null` for non-matching ids (`HSR:623-624`); `appConfig.widgets[widgetId]` lookup returns `[]` on miss (`HSR:178-183`) | a stored id that no longer exists in `appConfig.widgets` passes every truthy gate, reaches `openWidget` `HSR:336` and both event dispatches `HSR:352,773`, and only `getWidgetShortIds` short-circuits | `HSS` translation `widgetDescription`: "Select a QuerySimple widget to manage. This widget will monitor URL hash parameters and open the selected widget when matching parameters are detected." (`widgets/helper-simple/src/setting/translations/default.ts:4`); `RT/widget.tsx:506` comment "Only HelperSimple can trigger hash parameter processing via OPEN_WIDGET_EVENT" |
| `queryItems[].shortId` (borrowed) | QS write trims and nulls empty (CFG-03); HS applies no write-time rule since it does not write | `trim() !== ''` filter at `HSS:56` and `HSR:190`; no character or length check before the case-insensitive key lookup `HSR:437-438` and `URLSearchParams.get(urlKey)` `HSR:439,441` | non-empty is the only property checked at either end on the HS chain; the QS write trims whitespace only | `S/translations/default.ts:66` (quoted in CFG-03) |
| `layouts`/`views`/`sections` ids (borrowed) | none in HS | `WP:110` falsy check; `WP:115` empty result check | ids are interpolated into an attribute selector without quoting or `CSS.escape`; the selector's own double quotes are the only delimiters (`WP:113`) | `WP:96-100` comment: ExB renders the tab with `aria-controls="${sectionId}_${viewId}"` |
| `data_s` URL value | none (URL input) | `decodeURIComponent` `HSR:615` inside no try/catch (`grep -n 'try' HSR` matches `:250` only, inside `revealManagedWidget`); `startsWith('id:')` `HSR:632`; `lastIndexOf(':')` `HSR:637-640` | the URL value is the subject of `.match`, not the pattern (`HSR:661,682`); result lands only in `previousHashEntry` and debug payloads | none |

## Config that travels

Every non-HelperSimple key HelperSimple reads, with the write anchor in the owning widget and the read anchor in HelperSimple.

| Key | Owner and write anchor | HelperSimple read anchor | Mode |
|---|---|---|---|
| `queryItems` | QuerySimple, `S/setting.tsx:191-233` (CFG-01, CFG-02) | `HSS:51-52`; `HSR:182,186` | settings and runtime |
| `queryItems[].shortId` | QuerySimple, `S/query-item-main-mode.tsx:302-305` (CFG-03); `_copy` suffix on duplicate `S/query-item-list.tsx:98`, `S/query-copy-utils.ts:46` (CFG-02, CFG-11) | `HSS:56-57`; `HSR:190-191` | settings and runtime |
| widget `label` | framework widget JSON | `HSS:64` | settings |
| app `layouts`, `views`, `sections` | framework layout config | `HSR:251-255` passes the whole app config; `WP:39-41` | runtime |
| `widgetsRuntimeInfo[widgetId].isClassLoaded` | framework runtime state (not config) | `HSR:212` | runtime |

In the other direction, QuerySimple's settings read HelperSimple's `managedWidgetId` once:
`S/query-item-main-mode.tsx:86-94` scans `appConfig.widgets` for `widget.uri?.includes('helper-simple') && widget.config?.managedWidgetId === widgetId`, and `:326` gates a warning block on `!isManagedByHelper`. Display only; no write.

Builder-mode source: `HSR:174-176` reads `state.appStateInBuilder?.appConfig` when `window.jimuConfig?.isBuilder` is set, `state.appConfig` otherwise. `HSS:40` reads `getAppConfigAction().appConfig`. The settings scan therefore sees the app config under edit; the runtime scan sees whichever store the page is running against.

## Files on this path

widgets/helper-simple/src/setting/setting.tsx
widgets/helper-simple/src/setting/translations/default.ts
widgets/helper-simple/src/config.ts
widgets/helper-simple/config.json
widgets/helper-simple/manifest.json
widgets/helper-simple/src/runtime/widget.tsx
widgets/helper-simple/src/runtime/widget-placement.ts
widgets/helper-simple/src/version-manager.ts
widgets/shared-code/mapsimple-common/debug-logger.ts
widgets/query-simple/src/runtime/managers/event-manager.ts
widgets/query-simple/src/runtime/widget.tsx
widgets/query-simple/src/runtime/managers/url-consumption-manager.ts
widgets/query-simple/src/runtime/query-execution-handler.ts
widgets/query-simple/src/setting/query-item-main-mode.tsx

`manifest.json:12-13` declares `hasConfig: true` and `hasSettingPage: true`; `version-manager.ts:4-10`
registers a single `1.0.0` upgrader that returns `oldConfig` unchanged.

## Debug tags on this path

Registered for HelperSimple at `widgets/shared-code/mapsimple-common/debug-logger.ts:207-212`:
`HASH`, `HASH-EXEC`, `SELECTION`, `WIDGET-STATE`, `RESTORE`.

| Tag | Events on this path |
|---|---|
| `HASH-EXEC` | `helpersimple-checkurlparameters-called` `HSR:396`; `-checkurl-opening-widget-qsopen` `:415`; `-checkurl-shortid-match-detected` `:446`; `-checkurl-opening-widget-shortid-match` `:460`; `-checkurl-skipping-already-executed-hash` `:470`; `-handlehashchange-fired` `:491`; `-reveal-starting` `:244`; `-reveal-strategy` `:256`; `-reveal-error` `:270`; `-reveal-navitem-<result>` `:297`; `-reveal-controller-fallback` `:331`; `-openwidget-dispatching-event` `:347`; `-openwidget-event-dispatched` `:358`; `-notify-error` `:366`; `-hash-query-executed-ignored-wrong-widget` `:556`; `-hash-query-executed-received` `:565`; `-last-executed-hash-updated` `:579` |
| `HASH` | `parsing-compound-hash-format` `:653`; `found-matching-widget-output-ds-id-compound-format` `:663`; `no-matching-widget-output-ds-id-compound-format` `:674`; `found-direct-format-widget-output-ds-id` `:685`; `parsed-hash-entry-successfully` `:696`; `no-widget-output-ds-id-found-in-hash` `:705` (each carries `widgetPattern.toString()`, so the built RegExp is visible in logs) |
| `SELECTION` | `selection-tracked-from-querysimple` `:530`; `identify-popup-opened` `:753`; `identify-popup-closed` `:766`; `identify-popup-closed-restore-event-dispatched` `:783`; `identify-popup-watching-started` `:804`; `identify-popup-watching-stopped` `:823` |
| `WIDGET-STATE` | `helpersimple-opened-via-props-state` `:140`; `helpersimple-closed-via-props-state` `:152` |
| `BUG` | `HS-REVEAL-NAVITEM-NOT-FOUND` `:315-322`. Not in the HelperSimple feature list at `debug-logger.ts:210`; `DebugLogger` special-cases the level at `debug-logger.ts:124` (enabled regardless of switches) and `:133-143` (`console.warn` even when debug is off) |
| `RESTORE` | registered for HelperSimple at `debug-logger.ts:210`, but I did not find a `RESTORE` log call in `HSR`: `grep -n "'RESTORE'" widgets/helper-simple/src/runtime/widget.tsx` exited 1; control: the same pattern matches `RT/widget.tsx:728,759` and the `handleRestoreOnIdentifyClose` body at `RT/widget.tsx:1115-1190`, which is the QS consumer of the HelperSimple restore event |

## Related flows

- FLOW-01 Initialization: HelperSimple mount sequence (`docs/query-simple/process-flows/FLOW-01-INITIALIZATION.md:145-165`).
- FLOW-06 URL Hash and Deep Linking: the runtime side this config drives, event constants table, and the drift report row 16 (`.review/2026-09-12/flow-drift/FLOW-06.md:116`) on the `HSR:622-627` RegExp and rows at `:190,:233` on the `WP:113` selector.
- CFG-03: owns `shortId` (write, trim, `_copy` suffix, QS-side `URLSearchParams` use, and the `removeHashParam` hash rewrite).
- CFG-01, CFG-02: own the `queryItems` container HelperSimple iterates.
- Phase 1 anchor: `.review/2026-09-12/REVIEW-query-simple.md:51` lists `HSR:627` among five non-literal RegExp constructions; `RT/hash-utils.ts:177` builds the same `widget_<n>_output_` shape from `widgetId` (drift FLOW-06 note at `:178`).
