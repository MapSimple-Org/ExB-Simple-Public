# CFG-10: Layout and behavior flags

Configuration flow walk-sheet for the 2026-09-12 AI code review (assessment mode). Pinned head c9ab15d. Every line number below comes from opening the file at that commit.

## Purpose

Trace thirteen builder operations in the QuerySimple settings panel, from the control the builder touches to the runtime code that consumes the value. The keys are widget-level booleans, two enums, one three-value string, and two numbers:

- Layout: `arrangeType`, `arrangeWrap`, `showHeader`, `resultListDirection`
- Result click: `zoomOnResultClick`, `panOnResultClick`
- Zoom numbers: `pointZoomBufferFeet`, `zoomExpansionFactor`
- Map identify: `flashOnMapIdentify`
- Mobile popup: `mobilePopupCollapsed`, `mobilePopupDockPosition`, `mobilePopupHideDockButton`, `mobilePopupHideActionBar`

Two further widget-level keys that the plan assigns to this doc, `resultPagingStyle` and `defaultPageSize`, ship in `widgets/query-simple/config.json:7-8` but have no builder operation (config-writes rows 6 and 7: `-w resultPagingStyle` 0 hits and `-w defaultPageSize` 1 hit, a label at `widgets/query-simple/src/setting/translations/default.ts:63`, positive control `showHeader` 5 hits). They are listed in the Trace 1 table for completeness and get no walk subsection.

Abbreviations: `S/` = `widgets/query-simple/src/setting/`, `RT/` = `widgets/query-simple/src/runtime/`, `WCM` = `widgets/shared-code/mapsimple-common/widget-config-manager.ts`, `MPB` = `widgets/shared-code/mapsimple-common/mobile-popup-behavior.ts`, `C` = `widgets/query-simple/src/config.ts`, `J` = `widgets/query-simple/config.json`, `T` = `S/translations/default.ts`.

## Entry points

Every section below is rendered only while `this.props.config.queryItems.length > 0` (`S/setting.tsx:346,354,367,778,862`). The Arrangement section additionally requires `!this.props.controllerWidgetId` (`S/setting.tsx:346`).

| Op | Control | File:line |
|---|---|---|
| B12 | Arrangement ButtonGroup, one Button per `arrangementStyleMap` key | `S/arrangement.tsx:37-55`, click at `:42` |
| B13 | "Wrap items" Switch, rendered only when `arrangeType === QueryArrangeType.Inline` | `S/arrangement.tsx:57-61`, change at `:59` |
| B14 | "Show widget header" Switch | `S/setting.tsx:357-363`, change at `:359-361` |
| B15 | `DirectionSelector` (framework component from `jimu-ui/advanced/setting-components`, import at `S/setting.tsx:24`) | `S/setting.tsx:370-374` |
| B42 | "Zoom to record when clicked" Switch | `S/setting.tsx:781-793` |
| B43 | "Pan to record when clicked" Switch | `S/setting.tsx:799-811` |
| B44 | "Point zoom distance (ft)" NumericInput | `S/setting.tsx:817-825` |
| B45 | "Zoom expansion factor" NumericInput | `S/setting.tsx:831-838` |
| B46 | "Flash and scroll to card on map click" Switch, rendered only when `config.addResultsAsMapLayer === true` | `S/setting.tsx:843-852` |
| B47 | "Open collapsed" Switch | `S/setting.tsx:865-871` |
| B48 | "Dock position" Select with three fixed options | `S/setting.tsx:877-888` |
| B49 | "Hide dock button" Switch, rendered only when `config.mobilePopupDockPosition` is truthy | `S/setting.tsx:894-903` |
| B50 | "Hide action bar" Switch | `S/setting.tsx:911-917` |

## Write plumbing on this path

Ten of the thirteen operations write through `updateConfigForOptions` (`S/setting.tsx:97-116`), which reduces `[key, value]` pairs onto `this.props.config` with `config.set(key, value)` (`:103`) and hands the result to `updateWidgetJson` (`:91-95`), which calls `this.props.onSettingChange(widgetJson, ...restArgs)` (`:94`). None of the ten passes `dsUpdateRequired`, so the `getAllDataSources` branch at `:100-102` is not entered for these keys and the call lands at `:114` with `{ config }` only. CFG-01 owns the description of this plumbing.

Three handlers bypass it and call `this.props.onSettingChange` directly with `{ id: this.props.id, config: this.props.config.set(<key>, <value>) }`:

- `handleArrangeTypeChange` `S/setting.tsx:118-123` (B12)
- `handleArrangeWrapChange` `S/setting.tsx:125-130` (B13)
- `handleResultDirectionChange` `S/setting.tsx:132-137` (B15)

The plan (section 1, CFG-10 entry) attributes this observation to FLOW-07 section 3. Confirmed from source at the lines above: each of the three builds the widget JSON inline and does not go through `updateConfigForOptions` or `updateWidgetJson`. The written shape is the same as the `:114` path (`{ id, config }`).

## Runtime read plumbing on this path

The runtime registers the full `props.config` with the singleton in the constructor (`RT/widget.tsx:120`), on mount (`:443`), and on every `prevProps.config !== this.props.config` (`:583`), and unregisters on unmount (`:493`). `registerConfig` stores the object in a `Map` keyed by widget id (`WCM:38,58-59`). Two keys on this path (`arrangeType`, `arrangeWrap`) are read from `props.config` in `RT/widget.tsx` rather than through a getter; the rest go through `WCM` getters.

## Walk

### B12 arrangeType

1. Control: Button per entry of `arrangementStyleMap` (`S/arrangement.tsx:38-54`). The map has exactly three keys, `QueryArrangeType.Block`, `.Inline`, `.Popper` (`S/setting-config.ts:50-63`), whose string values are `'BLOCK'`, `'INLINE'`, `'POPPER'` (`C:29-33`).
2. Handler: `onArrangeTypeChanged(arrangementStyleKey as QueryArrangeType)` (`S/arrangement.tsx:42`) is bound to `handleArrangeTypeChange` (`S/setting.tsx:350`).
3. Transformation on write: none. The key string from the map is cast to the enum type at `S/arrangement.tsx:42` and written as-is.
4. Config write: `this.props.config.set('arrangeType', arrangeType)` inside a direct `onSettingChange` call (`S/setting.tsx:118-123`).
5. Runtime read: `config.arrangeType` from `props.config` (`RT/widget.tsx:1528,1547,1586`).
6. Consumer and effect: `=== QueryArrangeType.Popper && !controllerWidgetId` renders `TaskListPopperWrapper` around `QueryTaskList` (`RT/widget.tsx:1547-1584`); `=== QueryArrangeType.Inline && !controllerWidgetId` renders `TaskListInline` (`:1586-1601`); any other value, or any value when `controllerWidgetId` is set, reaches the block render at `:1603`. Shipped default `"BLOCK"` (`J:4`).

### B13 arrangeWrap

1. Control: Switch at `S/arrangement.tsx:59`, rendered only when `arrangeType === QueryArrangeType.Inline` (`:57`). Displayed value `arrangeWrap = false` when the prop is undefined (`:31`).
2. Handler: `onArrangeWrapChanged(e.target.checked)` (`:59`) bound to `handleArrangeWrapChange` (`S/setting.tsx:351`).
3. Transformation on write: none; the boolean from `e.target.checked` is written.
4. Config write: `config.set('arrangeWrap', arrangeWrap)` inside a direct `onSettingChange` call (`S/setting.tsx:125-130`).
5. Runtime read: `wrap={config.arrangeWrap}` from `props.config` (`RT/widget.tsx:1592`), only on the Inline branch.
6. Consumer and effect: `TaskListInline` destructures `wrap = false` (`RT/query-task-list-inline.tsx:34`) and toggles the CSS classes `flex-wrap` and `align-content-start` on the list container (`:115`). Shipped default `false` (`J:5`).

### B14 showHeader

1. Control: Switch at `S/setting.tsx:357-363`; displayed as `config.showHeader !== false` (`:358`).
2. Handler: inline `onChange` (`:359-361`).
3. Transformation on write: none; `(e.target as HTMLInputElement).checked`.
4. Config write: `updateConfigForOptions(['showHeader', checked])` (`:360`).
5. Runtime read: `widgetConfigManager.getShowHeader(id)` returns `config?.showHeader !== false` (`WCM:75-78`).
6. Consumer and effect: gates the `widget-header` div that renders `{label || widgetLabel}` in an `h3` (`RT/widget.tsx:1617-1632`). Also logged under `SETTINGS` at `:1534-1541`. No shipped default in `J` (config-writes row 2); the getter substitutes `true` when the key is absent.

### B15 resultListDirection

1. Control: `DirectionSelector` with `vertical={resultListDirection === ListDirection.Vertical}` (`S/setting.tsx:370-374`). The displayed value falls back to `config.queryItems?.[0]?.resultListDirection ?? ListDirection.Vertical` when the widget-level key is falsy (`:316-320`). That per-item key has no write site (config-writes row 72).
2. Handler: `handleResultDirectionChange(vertical: boolean)` (`:132-137`).
3. Transformation on write: boolean to enum, `vertical ? ListDirection.Vertical : ListDirection.Horizontal` (`:135`). Enum values are the strings `'Vertical'` and `'Horizontal'` (`C:88-91`).
4. Config write: `config.set('resultListDirection', ...)` inside a direct `onSettingChange` call (`:132-137`).
5. Runtime read: `getResultListDirection` returns `(config?.resultListDirection as string) || 'Vertical'` (`WCM:335-338`).
6. Consumers and effect:
   - `RT/query-result-item.tsx:450-451`: `isVerticalAlign = resultListDirection !== ListDirection.Horizontal`; drives the `result-item-expanded` class (`:932`), the expand/collapse button (`:986`), whether content HTML is rendered while collapsed (`:1052`), and the actions-menu layout branch (`:1075-1076`).
   - `RT/query-result.tsx:295,322`: `direction = (directionTypeInConfig as ListDirection) ?? ListDirection.Vertical`, passed as `direction={direction}` to `SimpleList` (`:1250`), which sets the `vertical` class when `direction === ListDirection.Vertical` (`RT/simple-list.tsx:282`).
   Shipped default `"Vertical"` (`J:6`).

### B42 and B43 zoomOnResultClick, panOnResultClick

1. Controls: two Switches displayed as `config.zoomOnResultClick === true` (`S/setting.tsx:782`) and `config.panOnResultClick === true` (`:800`).
2. Handlers: inline `onChange` at `:783-791` and `:801-809`.
3. Transformation on write, the mutual exclusion rule: when the zoom switch is turned on and `config.panOnResultClick === true`, the handler writes both keys in one call, `updateConfigForOptions(['zoomOnResultClick', checked], ['panOnResultClick', false])` (`:786-787`); otherwise it writes only its own key (`:789`). The pan handler mirrors this with the keys swapped (`:804-805`, `:807`). The comment at `:785` and `:803` states the two are mutually exclusive and that the single call avoids stale config. Turning a switch off never touches the other key.
4. Config writes: `:787`/`:789` and `:805`/`:807`.
5. Runtime read: `getZoomOnResultClick` returns `config?.zoomOnResultClick === true` (`WCM:209-212`); `getPanOnResultClick` returns `config?.panOnResultClick === true` (`WCM:218-221`). The getter comment at `WCM:215-216` repeats the exclusion; neither getter reads the other key.
6. Consumers and effect:
   - `RT/query-result.tsx:318-319` reads both. Inside the card click callback `toggleSelection` (`:1026-1093`): `shouldZoom = zoomOnResultClick === true` (`:1053`), `shouldPan = panOnResultClick === true` (`:1054`), then `if (shouldZoom) zoomToRecords([data])` (`:1065-1072`) `else if (shouldPan) panToRecordsHook([data])` (`:1073-1080`) else popup only (`:1081-1091`). The popup opens in every branch via `openPopupForRecord(data)`.
   - Runtime re-check of the exclusion: none. No code on the read side compares the two keys against each other. If both were `true` in a stored config, the `if`/`else if` order at `:1065` and `:1073` takes the zoom branch, while the `clickMode` string logged at `:1055` (`shouldPan ? 'pan' : (shouldZoom ? 'zoom' : 'popup-only')`) would read `'pan'`.
   - `RT/query-result-item.tsx:460-461` reads both; `!zoomOnResultClick` and `!panOnResultClick` gate the per-card "Zoom to" and "Pan to" buttons in the expanded toolbar (`:1082`, `:1094`), the collapsed trash-only branch (`:1117`), and the collapsed dropdown items (`:1168`, `:1179`). `stackedActionCount` at `:465` counts the buttons that survive those gates.
   No shipped defaults in `J` (config-writes rows 24, 25); both getters substitute `false`.

### B44 pointZoomBufferFeet

1. Control: `NumericInput` with `value={config.pointZoomBufferFeet ?? 300}`, `min={50}`, `max={5000}`, `step={50}` (`S/setting.tsx:817-825`).
2. Handler: inline `onChange={(value: number) => ...}` (`:822-824`).
3. Transformation on write: none in this file. The value arrives typed as `number` from the framework component and is written unchanged. I did not find `parseInt` or `parseFloat` in `S/setting.tsx`: `grep -n "parseInt\|parseFloat" widgets/query-simple/src/setting/setting.tsx` printed nothing; positive control `grep -c "NumericInput"` on the same file printed `8`. Whether `NumericInput` clamps to `min`/`max` is inside `jimu-ui` and was not read.
4. Config write: `updateConfigForOptions(['pointZoomBufferFeet', value])` (`:823`).
5. Runtime read: `getPointZoomBufferFeet` returns `config?.pointZoomBufferFeet ?? 300` (`WCM:434-437`).
6. Consumer and effect: `useZoomToRecords` (`RT/managers/use-zoom-to-records.ts:32-58`) injects the getter value into `mergedOptions.zeroAreaBufferFeet` only when the caller left it `undefined` (`:42-43`), then calls `zoomToRecords(mapView, records, mergedOptions)` (`:56`). In `zoomToRecords` (`RT/zoom-utils.ts:369`): `zeroAreaBufferFeet = options?.zeroAreaBufferFeet || DEFAULT_ZERO_AREA_BUFFER_FEET` (`:385`, so `0` also falls to `300`, constant at `:73`). When the computed extent has zero width or height (`:499`), `bufferDistance = isMetric ? zeroAreaBufferFeet * FEET_TO_METERS : zeroAreaBufferFeet` (`:502-505`, `FEET_TO_METERS = 0.3048` at `:76`, `isMetricSpatialReference` at `:260`), then `expandZeroAreaExtent` sets `xmin/xmax = centerX -/+ bufferDistance` and `ymin/ymax = centerY -/+ bufferDistance` (`:301-311`). The hook is bound at `RT/query-task.tsx:186` (auto-zoom after query, reached from `RT/query-execution-handler.ts:1002`) and `RT/query-result.tsx:160` (card click at `:1066`, "Zoom to" at `:1099`).

### B45 zoomExpansionFactor

1. Control: `NumericInput` with `value={config.zoomExpansionFactor ?? 1.2}`, `min={1.0}`, `step={0.1}`; no `max` prop (`S/setting.tsx:831-838`).
2. Handler: inline `onChange={(value: number) => ...}` (`:835-837`).
3. Transformation on write: none in this file (same grep as B44).
4. Config write: `updateConfigForOptions(['zoomExpansionFactor', value])` (`:836`).
5. Runtime read: `getZoomExpansionFactor` returns `config?.zoomExpansionFactor ?? 1.2` (`WCM:443-446`).
6. Consumer and effect: `use-zoom-to-records.ts:45-46` injects it as `mergedOptions.expansionFactor` when undefined. In `zoomToRecords`: `expansionFactor = options?.expansionFactor ?? DEFAULT_EXTENT_EXPANSION_FACTOR` (`RT/zoom-utils.ts:384`, constant `1.2` at `:65`). After any zero-area buffering, the extent is rebuilt as `center +/- (halfWidth * expansionFactor)` and `center +/- (halfHeight * expansionFactor)` (`:541-552`). Two zoom paths do not carry the config value: `expandExtentByFactor` (`:212-245`, same arithmetic at `:237-238`) is called from the zoom-to-all-results cached-extent path with the constant `DEFAULT_EXTENT_EXPANSION_FACTOR`, not the getter (`RT/query-result.tsx:686-690`); and `panToRecords` (`RT/zoom-utils.ts:677`) takes no options, so `usePanToRecords` (`use-zoom-to-records.ts:64-73`) reads neither number.

### B46 flashOnMapIdentify

1. Control: Switch displayed as `config.flashOnMapIdentify !== false` (`S/setting.tsx:847`), rendered only when `config.addResultsAsMapLayer === true` (`:843`).
2. Handler: inline `onChange` (`:848-850`).
3. Transformation on write: none; `e.target.checked`.
4. Config write: `updateConfigForOptions(['flashOnMapIdentify', e.target.checked])` (`:849`).
5. Runtime read: `getFlashOnMapIdentify` returns `config?.flashOnMapIdentify !== false` (`WCM:423-426`).
6. Consumer and effect: a `useEffect` in `RT/query-result.tsx:237-282` listens for `QUERYSIMPLE_POPUP_FEATURE_IDENTIFIED` (`:280`), which `RT/result-feature-layer-popup.ts:203-205` dispatches with `{ widgetId, compositeKey }` when a Path 3 feature popup renders. After the `widgetId` match (`:241`), the gate `if (!widgetConfigManager.getFlashOnMapIdentify(widgetId)) return` (`:243`) exits before any DOM work. When enabled: `querySelector([data-composite-key=...])` (`:249`), `scrollIntoView` (`:252`), `IntersectionObserver` at threshold 0.5 adds the `map-identified-flash` class and removes it on `animationend` (`:257-268`), then logs `map-to-card-flash` under `POPUP` (`:271-276`).
   The task brief placed this gate in `selection-utils`. I did not find it there: `grep -c -i "flash" widgets/query-simple/src/runtime/selection-utils.ts` printed `0`; positive control, the same pattern on `RT/query-result.tsx` matched `:235,236,242`. The full-tree grep `grep -rn "flashOnMapIdentify\|getFlashOnMapIdentify" widgets/query-simple/src widgets/shared-code --include='*.ts' --include='*.tsx'` (setting directory excluded on the path column) returned `C:252`, `RT/query-result.tsx:243,315`, `WCM:423,425`, nothing else.

### B47 through B50 mobile popup keys

1. Controls: `mobilePopupCollapsed` Switch (`S/setting.tsx:865-871`, displayed `=== true` at `:866`); `mobilePopupDockPosition` Select displayed as `config.mobilePopupDockPosition || ''` (`:877-888`) with options `''`, `'top-center'`, `'bottom-center'` (`:885-887`); `mobilePopupHideDockButton` Switch (`:897-903`, rendered only when `config.mobilePopupDockPosition` is truthy at `:894`); `mobilePopupHideActionBar` Switch (`:911-917`).
2. Handlers: inline `onChange` at `:867-869`, `:879-881`, `:899-901`, `:913-915`.
3. Transformation on write: none. Switches write `e.target.checked`; the Select writes `e.target.value`, constrained to the three rendered options by the control.
4. Config writes: `:868`, `:880`, `:900`, `:914`.
5. Runtime read: `getMobilePopupCollapsed` `=== true` (`WCM:369-372`), `getMobilePopupDockPosition` `|| ''` (`:377-380`), `getMobilePopupHideDockButton` `=== true` (`:385-388`), `getMobilePopupHideActionBar` `=== true` (`:393-396`). `RT/query-result.tsx:297-302` collects the four into `mobilePopupConfig` (memoized on `widgetId`).
6. Consumer and effect: inside `openPopupForRecord` (`RT/query-result.tsx`), just before opening the popup, `applyMobilePopupBehavior(mapView, mobilePopupConfig)` (`:969`) and `collapsed = getPopupCollapsedOption(mapView, mobilePopupConfig)` (`:970`); `collapsed` is passed to `mapView.openPopup({...})` on both the shared-render branch (`:983-989`) and the Esri default branch (`:1001-1006`). In `MPB`: `isMobile = mapView.width <= 600` (`:38`, constant at `:15`). When mobile and `mobilePopupDockPosition` is truthy, `popup.dockEnabled = true` and `popup.dockOptions = { position: params.mobilePopupDockPosition, buttonEnabled: !params.mobilePopupHideDockButton }` (`:40-45`); when not mobile, dock is reset to `{ buttonEnabled: true, position: 'auto' }` (`:46-53`). When mobile and `mobilePopupHideActionBar`, `popup.visibleElements.actionBar = false` (`:56-60`); when not mobile, `actionBar: true` (`:61-66`). `getPopupCollapsedOption` returns `true` only when mobile and `mobilePopupCollapsed` is truthy, otherwise `undefined` (`:75-84`). The dock position string reaches JSAPI `dockOptions.position` unchanged (`:43`); I did not find a membership check against the two non-empty values on the read side (pattern `mobilePopupDockPosition` over `RT/` and `widgets/shared-code`; matches were `RT/query-result.tsx:299,310`, `WCM:377-379`, `MPB:20,40,43`).

## Trace 1: key to terminal use

| key | written at | validation on write | read via | terminal use and line | coercion on the chain | runtime guard (default substituted) |
|---|---|---|---|---|---|---|
| arrangeType | `S/setting.tsx:121` | three fixed keys of `arrangementStyleMap` (`S/setting-config.ts:50-63`) | `props.config` `RT/widget.tsx:1547,1586` | render branch select `RT/widget.tsx:1547,1586,1603` | `as QueryArrangeType` cast at `S/arrangement.tsx:42` | non-matching value renders the block layout (`:1603`); shipped `"BLOCK"` `J:4` |
| arrangeWrap | `S/setting.tsx:128` | Switch boolean | `props.config` `RT/widget.tsx:1592` | CSS classes `flex-wrap`, `align-content-start` `RT/query-task-list-inline.tsx:115` | none | `wrap = false` destructure default `:34`; shipped `false` `J:5` |
| showHeader | `S/setting.tsx:360` | Switch boolean | `getShowHeader` `WCM:75` | header div render gate `RT/widget.tsx:1617` | none | `!== false` (`WCM:77`), absent reads `true` |
| resultListDirection | `S/setting.tsx:135` | boolean mapped to enum `:135` | `getResultListDirection` `WCM:335` | `isVerticalAlign` `RT/query-result-item.tsx:451`; `vertical` class `RT/simple-list.tsx:282` | none after the enum map | `\|\| 'Vertical'` (`WCM:337`); `!== Horizontal` at `:451` treats any other string as vertical; shipped `"Vertical"` `J:6` |
| resultPagingStyle | none (config-writes row 6) | n/a | `getResultPagingStyle` `WCM:343` | log objects and a `useEffect` dependency only (`RT/query-task.tsx:395,476`, `RT/query-result.tsx:307`); `pagingType = PagingType.Simple` is hard-set at `RT/query-result.tsx:321` | n/a | `\|\| 'Simple'` (`WCM:345`); shipped `"MultiPage"` `J:7` |
| defaultPageSize | none (config-writes row 7) | n/a | `getDefaultPageSize` `WCM:351` | no caller found (config-reads section 1a; control: the definition) | n/a | `?? 10` (`WCM:353`); shipped `20` `J:8` |
| zoomOnResultClick | `S/setting.tsx:787,789` | Switch boolean; writes `panOnResultClick=false` alongside when both would be true (`:786-787`) | `getZoomOnResultClick` `WCM:209` | `if (shouldZoom) zoomToRecords` `RT/query-result.tsx:1065`; button gates `RT/query-result-item.tsx:1082,1117,1168` | none | `=== true` (`WCM:211`), absent reads `false` |
| panOnResultClick | `S/setting.tsx:805,807` | mirror of the row above (`:804-805`) | `getPanOnResultClick` `WCM:218` | `else if (shouldPan) panToRecordsHook` `RT/query-result.tsx:1073`; button gates `RT/query-result-item.tsx:1094,1117,1179` | none | `=== true` (`WCM:220`); no read-side check that both are not true |
| pointZoomBufferFeet | `S/setting.tsx:823` | `min={50} max={5000} step={50}` props (`:819-821`); no parse in the handler | `getPointZoomBufferFeet` `WCM:434` | `bufferDistance` `RT/zoom-utils.ts:502-505`, `expandZeroAreaExtent` `:507` and `:301-311` | feet to meters `* 0.3048` when the map SR is metric (`:504`) | `?? 300` (`WCM:436`); `\|\| 300` again at `zoom-utils.ts:385` (so `0` reads `300`); no negative or NaN check found (config-reads section 3) |
| zoomExpansionFactor | `S/setting.tsx:836` | `min={1.0} step={0.1}` props (`:833-834`); no `max`; no parse | `getZoomExpansionFactor` `WCM:443` | `halfWidth * expansionFactor`, `halfHeight * expansionFactor` `RT/zoom-utils.ts:545-552` | none | `?? 1.2` (`WCM:445`); `?? 1.2` again at `zoom-utils.ts:384`; no range check found (config-reads section 3) |
| flashOnMapIdentify | `S/setting.tsx:849` | Switch boolean; control rendered only when `addResultsAsMapLayer === true` (`:843`) | `getFlashOnMapIdentify` `WCM:423` | early return before scroll and flash `RT/query-result.tsx:243` | none | `!== false` (`WCM:425`), absent reads `true` |
| mobilePopupCollapsed | `S/setting.tsx:868` | Switch boolean | `getMobilePopupCollapsed` `WCM:369` | `collapsed` in `mapView.openPopup` `RT/query-result.tsx:988,1005` via `MPB:79-83` | none | `=== true` (`WCM:371`); `MPB:80` also requires `mapView.width <= 600` |
| mobilePopupDockPosition | `S/setting.tsx:880` | three fixed `<option>` values (`:885-887`) | `getMobilePopupDockPosition` `WCM:377` | `popup.dockOptions.position` `MPB:43` | none; string passed unchanged | `\|\| ''` (`WCM:379`); falsy skips docking (`MPB:40`); no membership check on read |
| mobilePopupHideDockButton | `S/setting.tsx:900` | Switch boolean; control rendered only when a dock position is set (`:894`) | `getMobilePopupHideDockButton` `WCM:385` | `dockOptions.buttonEnabled = !hide` `MPB:44` | boolean negation | `=== true` (`WCM:387`); only applied when dock position truthy and mobile (`MPB:40`) |
| mobilePopupHideActionBar | `S/setting.tsx:914` | Switch boolean | `getMobilePopupHideActionBar` `WCM:393` | `popup.visibleElements.actionBar = false` `MPB:57-59` | none | `=== true` (`WCM:395`); applied only when mobile (`MPB:56`) |

## Trace 2: validation in versus validation out

| key | validation in (write side) | validation out (read side) | gap | trust statement in panel code or strings |
|---|---|---|---|---|
| arrangeType | enum-constrained by the three-entry map | two `===` compares, remainder to block | a value outside the enum is rendered as block without a log | none found in `S/setting.tsx:118-123` or `S/arrangement.tsx` |
| arrangeWrap | Switch boolean | truthy class toggle | none between boolean write and truthy read | none |
| showHeader | Switch boolean | `!== false` | any non-`false` value, including a non-boolean, shows the header | none |
| resultListDirection | boolean to enum map on write | `!== Horizontal` | a per-item `resultListDirection` is read for the panel's displayed value (`S/setting.tsx:319`) but never written and never read at runtime (config-writes row 72, config-reads 1b) | none |
| zoomOnResultClick / panOnResultClick | one-call exclusion on the write side (`:786-787`, `:804-805`) | none; two independent `=== true` getters | a config carrying both `true` (from a hand-edited config or a version that predates r026.011) is not corrected on read; the `if`/`else if` at `RT/query-result.tsx:1065,1073` prefers zoom while the `clickMode` log at `:1055` prefers pan | `T:103` "Mutually exclusive with zoom on click."; `WCM:216` comment "Mutually exclusive with zoomOnResultClick." |
| pointZoomBufferFeet | `min`/`max`/`step` props on the control; handler writes the number unchanged | `??` then `\|\|` defaults; no bound | whether values outside 50..5000 can be typed depends on `jimu-ui` `NumericInput`, not read; a stored `0` becomes `300` at `zoom-utils.ts:385` while a stored negative passes through to `expandZeroAreaExtent` | `T:105` "Default: 300." |
| zoomExpansionFactor | `min={1.0}` and `step` props; no `max`; handler writes the number unchanged | `??` defaults; no bound | a stored value below `1.0` shrinks the extent at `zoom-utils.ts:545-552`; a stored `0` yields a zero-size extent (`??` does not substitute for `0`) | `T:107` "1.0 = tight fit, 1.5 = 50% padding, 2.0 = double. Default: 1.2 (20% padding)." |
| flashOnMapIdentify | Switch boolean; control hidden when `addResultsAsMapLayer !== true` | `!== false` | the key stays in config when `addResultsAsMapLayer` is later turned off; the event it gates is only dispatched from the Path 3 popup (`RT/result-feature-layer-popup.ts:203`) | `T:111` "When a result feature is clicked on the map, scroll the matching result card into view and briefly highlight it." |
| mobilePopupCollapsed | Switch boolean | `=== true` plus width check | none between boolean write and read | `T:132` |
| mobilePopupDockPosition | three fixed options | falsy check only | a string other than the two non-empty options would reach JSAPI `dockOptions.position` unchanged (`MPB:43`) | `C:257` type `'' \| 'top-center' \| 'bottom-center'`; `T:134` |
| mobilePopupHideDockButton | Switch boolean; control hidden when no dock position | `=== true`, applied only with a dock position | key persists when the dock position is later cleared; read side ignores it in that state (`MPB:40`) | `T:139` "Prevent users from undocking the popup." |
| mobilePopupHideActionBar | Switch boolean | `=== true` plus width check | none between boolean write and read | `T:141` |

## Config that travels

None recorded for this doc in plan section 4 (no X or R row names a CFG-10 key). One runtime effect leaves the widget's own DOM: `applyMobilePopupBehavior` mutates `mapView.popup.dockEnabled`, `dockOptions`, and `visibleElements` on the map widget's shared `MapView` (`MPB:41-53,57-66`), and the desktop branch resets those to fixed values (`:48-52,62-65`) on every card-click popup open regardless of what another widget set. That is a shared-object mutation, not a config write, and is recorded here so the map-side reviewer can find it.

## Files on this path

- `widgets/query-simple/src/setting/setting.tsx`
- `widgets/query-simple/src/setting/arrangement.tsx`
- `widgets/query-simple/src/setting/setting-config.ts`
- `widgets/query-simple/src/setting/translations/default.ts`
- `widgets/query-simple/src/config.ts`
- `widgets/query-simple/config.json`
- `widgets/shared-code/mapsimple-common/widget-config-manager.ts`
- `widgets/shared-code/mapsimple-common/mobile-popup-behavior.ts`
- `widgets/shared-code/mapsimple-common.ts` (re-export of the two `MPB` functions, `:22`)
- `widgets/shared-code/mapsimple-common/debug-logger.ts`
- `widgets/query-simple/src/runtime/widget.tsx`
- `widgets/query-simple/src/runtime/query-task-list-inline.tsx`
- `widgets/query-simple/src/runtime/query-task-list-popper-wrapper.tsx` (receives `sizeMap` props on the Popper and Inline branches, `:23`; those keys have no write site, config-writes rows 43, 44)
- `widgets/query-simple/src/runtime/query-result.tsx`
- `widgets/query-simple/src/runtime/query-result-item.tsx`
- `widgets/query-simple/src/runtime/simple-list.tsx`
- `widgets/query-simple/src/runtime/query-task.tsx`
- `widgets/query-simple/src/runtime/query-execution-handler.ts`
- `widgets/query-simple/src/runtime/managers/use-zoom-to-records.ts`
- `widgets/query-simple/src/runtime/zoom-utils.ts`
- `widgets/query-simple/src/runtime/result-feature-layer-popup.ts`
- `widgets/query-simple/src/runtime/managers/event-manager.ts` (`QUERYSIMPLE_POPUP_FEATURE_IDENTIFIED` constant, `:12`)
- `widgets/query-simple/src/runtime/selection-utils.ts` (opened to check for the flash gate; no match)

Framework components on the path but outside the repo and not read: `Switch`, `Select`, `NumericInput` (`jimu-ui`), `DirectionSelector` (`jimu-ui/advanced/setting-components`), JSAPI `Popup.dockOptions` and `visibleElements`.

## Debug tags on this path

All registered in the QuerySimple factory at `widgets/shared-code/mapsimple-common/debug-logger.ts:188-196`.

| Tag | Event | Where | What it carries from this doc's keys |
|---|---|---|---|
| `SETTINGS` | `singletonConfigRead` (source `widget`) | `RT/widget.tsx:1534-1541` | `showHeader` |
| `SETTINGS` | `singletonConfigRead` (source `query-result`) | `RT/query-result.tsx:303-316` | `resultPagingStyle`, `resultListDirection`, the four mobile keys, `zoomOnResultClick`, `panOnResultClick`, `flashOnMapIdentify` |
| `SETTINGS` | `singletonConfigRead` (source `query-result-item`) | `RT/query-result-item.tsx:466-475` | `resultListDirection`, `isVerticalAlign`, `zoomOnResultClick`, `panOnResultClick` |
| `SETTINGS` | `singletonConfigRead` (source `use-zoom-to-records`) | `RT/managers/use-zoom-to-records.ts:48-54` | resolved `pointZoomBufferFeet`, `zoomExpansionFactor` |
| `ZOOM` | `zoom-start`, `zero-area-extent-expanded`, `extent-expanded-by-factor` | `RT/zoom-utils.ts:390-397`, `:511-534`, `:554-575` | `expansionFactor`, `zeroAreaBufferFeet`, `bufferDistance`, before and after extents |
| `POPUP` | `result-clicked` (with `clickMode`), `result-clicked-NO-navigation` | `RT/query-result.tsx:1057-1063`, `:1083-1087` | which click branch ran |
| `POPUP` | `map-to-card-flash` | `RT/query-result.tsx:271-276` | fires only after the `flashOnMapIdentify` gate passes |
| `POPUP` | `popup-opened-shared-render`, `popup-opened` | `RT/query-result.tsx:990-997`, `:1009-1018` | `collapsed` as applied |

No log records `arrangeType` or `arrangeWrap` at the point of use (`RT/widget.tsx:1547,1586,1592`); the `SETTINGS` log at `:1534` does not include them.

## Related flows

- FLOW-01 Initialization: singleton registration at `RT/widget.tsx:120,443,583` and the render branch that `arrangeType` selects.
- FLOW-04 Zoom: `zoomToRecords` arithmetic the two numbers enter; its Constants table lists the `1.2` and `300` fallbacks.
- FLOW-18 Pan To: `panToRecords`, the branch `panOnResultClick` selects; carries neither number.
- FLOW-05 Selection: the map-to-card flash listener that `flashOnMapIdentify` gates (FLOW-05 lines 225-262).
- FLOW-13 Popup Rendering: `openPopupForRecord`, where the four mobile keys are applied (FLOW-13 line 250).
- FLOW-07 Settings: the shared write plumbing and the drift note on the three direct `onSettingChange` handlers.
- CFG-01: owner of the `updateConfigForOptions` description.
- CFG-09: owner of `addResultsAsMapLayer`, which gates the B46 control.
