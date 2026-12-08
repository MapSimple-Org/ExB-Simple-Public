# CFG-09: Highlight symbology, hover, and the results map layer

Configuration flow, written for the 2026-09-12 AI code review (assessment mode). Repo
`/Users/adamcabrera/Dev/mapsimple-widgets`, pinned head `c9ab15d`. At writing time the checked-out
head was `a3bc131`; `git diff --stat c9ab15d -- widgets/` returned no output, so every `widgets/`
anchor below is against the pinned commit. Every line number comes from reading the file in this
pass. This document records facts and carries no verdict on the code.

Path prefixes follow the plan: `S/` = `widgets/query-simple/src/setting/`,
`RT/` = `widgets/query-simple/src/runtime/`, `C` = `widgets/query-simple/src/config.ts`,
`J` = `widgets/query-simple/config.json`,
`WCM` = `widgets/shared-code/mapsimple-common/widget-config-manager.ts`.

## Purpose

Walk the fifteen builder operations in the Highlight options, Graphics symbology, Hover pin, and
Hover highlight sections of the QuerySimple settings panel (`S/setting.tsx:378-582`) from the
control the builder touches to the runtime object the value lands in. Every walk ends at the
consumer: a JSAPI symbol property, a `GroupLayer` title, a `JimuMapViewComponent` prop, or a
boolean gate that selects the Path 1 (GraphicsLayer) or Path 3 (FeatureLayer) branch.

## Entry points

All fifteen handlers are inline arrow functions that call `updateConfigForOptions`
(`S/setting.tsx:97-116`), which folds each `[key, value]` pair into `this.props.config` with
`config.set(key, value)` (`:103`) and hands the result to `this.props.onSettingChange` through
`updateWidgetJson` (`:91-95`, `:114`). None of the fifteen keys is `queryItems`, so the
`getAllDataSources` branch at `:100-102` is never entered on this path. The four sections render
only when `this.props.config.queryItems.length > 0` (`:378`, `:407`, `:533`, `:558`).

| Op | Control | Key | Handler line | Event value written |
|---|---|---|---|---|
| B16 | `MapWidgetSelector` `S/setting.tsx:382-390` | `highlightMapWidgetId` | `:383-386` | `mapWidgetIds[0]` or `null` (`:384`) |
| B17 | `Switch` `:410-416` | `addResultsAsMapLayer` | `:412-414` | `e.target.checked` (`:413`) |
| B18 | `TextInput` `:423-430` (rendered only when `config.addResultsAsMapLayer` is truthy, `:421`) | `resultsLayerTitle` | `:426-428` | `e.target.value` on `onChange`, per keystroke (`:427`) |
| B19 | `ThemeColorPicker` `:438-444` | `highlightFillColor` | `:441-443` | `color: string` from the picker (`:441`) |
| B20 | `NumericInput` `:448-456` | `highlightFillOpacity` | `:453-455` | `value: number`; props `min={0} max={1} step={0.05}` (`:450-452`) |
| B21 | `ThemeColorPicker` `:460-466` | `highlightOutlineColor` | `:463-465` | `color: string` |
| B22 | `NumericInput` `:470-478` | `highlightOutlineOpacity` | `:475-477` | `value`; `min={0} max={1} step={0.05}` (`:472-474`) |
| B23 | `NumericInput` `:482-490` | `highlightOutlineWidth` | `:487-489` | `value`; `min={1} max={10} step={1}` (`:484-486`) |
| B24 | `NumericInput` `:494-502` | `highlightPointSize` | `:499-501` | `value`; `min={8} max={32} step={2}` (`:496-498`) |
| B25 | `NumericInput` `:506-514` | `highlightPointOutlineWidth` | `:511-513` | `value`; `min={1} max={6} step={1}` (`:508-510`) |
| B26 | `Select` `:518-529` | `highlightPointStyle` | `:520-522` | `e.target.value`; five `<option>` values `circle`, `square`, `cross`, `x`, `diamond` (`:524-528`) |
| B27 | `Switch` `:536-542` | `hoverPinEnabled` | `:538-540` | `e.target.checked` |
| B28 | `ThemeColorPicker` `:545-551` | `hoverPinColor` | `:548-550` | `color: string` |
| B29 | `Switch` `:561-567` | `hoverHighlightFeature` | `:563-565` | `e.target.checked` |
| B30 | `ThemeColorPicker` `:570-576` | `hoverHighlightColor` | `:573-575` | `color: string` |

Component sources: `NumericInput`, `Select`, `Switch`, `TextInput` from `jimu-ui`
(`S/setting.tsx:22`); `ThemeColorPicker` from `jimu-ui/basic/color-picker` (`:23`);
`MapWidgetSelector` from `jimu-ui/advanced/setting-components` (`:24`).

### How the runtime sees a write

The runtime reads twelve of the fifteen keys through the `widgetConfigManager` singleton. The
widget registers its config into the singleton at construction (`RT/widget.tsx:120`), on mount
(`:443`), and on every `prevProps.config !== this.props.config` (`:583`); it unregisters on
unmount (`:493`). `registerConfig` and `unregisterConfig` are at `WCM:58` and `WCM:66`. The other
three keys (`highlightMapWidgetId`, `addResultsAsMapLayer` in `widget.tsx`, and the
`deps.config` reads in the restoration manager) are read from `props.config` directly.

## Walk

### B16: highlight map widget

- Control: `MapWidgetSelector` (`S/setting.tsx:382-390`). `useMapWidgetIds` is rebuilt from the
  stored id as a one-element `Immutable` array (`:387-389`).
- Transformation on write: `const selectedMapWidgetId = mapWidgetIds && mapWidgetIds.length > 0 ? mapWidgetIds[0] : null`
  (`:384`). The first id wins; clearing the selector writes `null`.
- Config write: `updateConfigForOptions(['highlightMapWidgetId', selectedMapWidgetId])` (`:385`).
  Type `string` at `C:217`. No shipped default in `J` (`J:1-9` lists seven keys, none of them
  this one). When unset the panel shows the `mapWidgetRequired` message (`:392-403`).
- Runtime read: `props.config` only. `grep -rn "highlightMapWidgetId" widgets/query-simple/src widgets/shared-code/mapsimple-common --include='*.ts' --include='*.tsx'`
  returned `C:217`, `RT/widget.tsx:1611`, `:1613`, and the four panel lines; positive control:
  `grep -c getResultsLayerTitle` on `WCM` returned 1. I did not find a singleton getter for
  this key.
- Consumer: `{config.highlightMapWidgetId && (<JimuMapViewComponent useMapWidgetId={config.highlightMapWidgetId} onActiveViewChange={this.handleJimuMapViewChanged} />)}`
  (`RT/widget.tsx:1611-1615`; component imported from `jimu-arcgis` at `:7`). The truthy gate
  at `:1611` means an unset id mounts no map view component, so nothing downstream of
  `handleJimuMapViewChanged` (`:878-917`) runs: no `mapViewRef` (`:891`), no Path 1 graphics
  layer init (`:898-908`), no Path 3 `initResultFeatureLayers` (`:911-913`). The id itself is
  resolved by the framework component; that lookup is outside the repo.

### B17: results as a map layer (the Path 1 / Path 3 gate)

- Control: `Switch` (`:410-416`); `checked={config.addResultsAsMapLayer === true}` (`:411`).
- Transformation on write: none. `e.target.checked` is written as received (`:413`).
- Defaults, both anchors as the plan asked: shipped `"addResultsAsMapLayer": true` (`J:3`); the
  singleton getter returns `config?.addResultsAsMapLayer === true` (`WCM:170-173`), so a config
  without the key reads `false`. The `C:247` comment says "Default false."
- Runtime reads: getter `getAddResultsAsMapLayer` is called only for logging (`RT/widget.tsx:1065`,
  `:1539`). Every behavioral read is `props.config?.addResultsAsMapLayer === true` or `!== true`:
  toggle detection `:586-589` and `:635-637`, symbology re-render gate `:653`, popup query-config
  refresh gate `:668`, Path 1 init gate `:898`, Path 3 init gate `:911`, sync gate `:1355`;
  `(deps.config as any)?.addResultsAsMapLayer === true` in
  `RT/managers/selection-restoration-manager.ts:257` and `:529`.
- Consumers and effect:
  - Toggle change (`:589-627`): `graphicsLayerManager.cleanup` (`:604`); when now `false` and a
    map view exists, Path 1 `graphicsLayerManager.initialize` (`:608-615`); when now `true`,
    `destroyResultLayers` then counter resets then `initResultFeatureLayers` (`:618-626`). A second
    detector at `:635-649` runs `initResultFeatureLayers` on toggle-on (`:639-640`) and on
    toggle-off runs `destroyResultLayers`, `clearRecordRegistry`, `clearQueryConfigs`,
    `resetObjectIdCounter`, `resetKeyTracking`, and nulls `resultGroupLayerRef` (`:641-648`). The
    comment at `:634` records a TODO to collapse the two blocks.
  - Map view arrival (`:898-913`): `false` enters `graphicsLayerManager.initialize`; `true` enters
    `initResultFeatureLayers`, which calls `createResultGroupLayer` (`:924`) and `setQueryConfigs`
    (`:928`).
  - Accumulated-records change (`:1354-1357`): `true` calls `syncResultFeatureLayers`, serialized
    at `:1365-1372`, body `doSyncResultFeatureLayers` `:1378-1442`, which diffs composite keys
    and calls `clearResultFeatures` (`:1389`), `removeResultFeatures` (`:1412`), or
    `addResultFeatures` (`:1424`).

### B18: results layer title

- Control: `TextInput` (`:423-430`), `value={config.resultsLayerTitle || ''}` (`:424`),
  placeholder `resultsLayerTitlePlaceholder` = `'QuerySimple Results'`
  (`S/translations/default.ts:113`).
- Transformation on write: none. `updateConfigForOptions(['resultsLayerTitle', e.target.value])`
  on `onChange` (`:426-428`), so every keystroke is a config write. Probe over the panel range:
  `sed -n 382,576p S/setting.tsx | grep -n -iE "trim|test\(|match\(|regex|valid|sanitize|clamp|Math\.(min|max)|parseInt|parseFloat|isNaN|Number\("`
  returned nothing (exit 1); positive control: the same file matches `.trim()` at `:260`.
- Config write: key `resultsLayerTitle`, type `string` (`C:249`). No shipped default in `J`.
- Runtime read: `getResultsLayerTitle` (`WCM:178-182`):
  `return (typeof title === 'string' && title.trim() !== '') ? title.trim() : 'QuerySimple Results'`
  (`:181`). Coercion on the chain: trim. Guard: non-string or blank substitutes the default.
- Consumer: `const title = widgetConfigManager.getResultsLayerTitle(widgetId)`
  (`RT/result-feature-layer-factory.ts:254`) into `new _GroupLayerCtor({ id: layerId, title, listMode: 'show', ... })`
  (`:256-263`), then `mapView.map.add(groupLayer)` (`:265`), the `__exb_layer_from_runtime = false`
  flag (`:272`), and `mapView.map.reorder` (`:275-278`). The same string is logged at `:302`.
  Reuse path: when a layer with the same id already exists the factory returns it at `:244-252`
  and the title is not re-read.
- Where the string is placed: `GroupLayer.title` only. The per-geometry `FeatureLayer` title is
  the literal `` `Results (${geometryType})` `` (`:199`) with `listMode: 'hide'` (`:208`), so the
  config string does not reach a `FeatureLayer.title`.
- HTML sink: `grep -rn "resultsLayerTitle" widgets/ --include='*.ts' --include='*.tsx'`
  (tests excluded by path) returned `WCM:180`, `C:249`, `RT/widget.tsx:1540` (log), and the
  panel and translation lines. I did not find an in-repo component that renders a layer title:
  `widgets/lazy-layer/` is an empty directory (`ls -la` shows only `.` and `..`), and
  `grep -rn "LayerList\b" widgets/query-simple/src widgets/shared-code` returned only a comment
  (`RT/managers/selection-restoration-manager.ts:539`) and two translation strings
  (`S/translations/default.ts:108-109`). The value stops, for this repo, at the JSAPI `GroupLayer`
  constructor; the Map Layers widget that displays it is framework code and was not read.
- Change while running: `resultsLayerTitle` is not in the `symbologyFields` list at
  `RT/widget.tsx:654-658`, and the toggle detectors at `:586-649` key on `addResultsAsMapLayer`
  only, so I did not find a code path that re-titles an existing `GroupLayer` after a title edit.
  A new title takes effect on the next `createResultGroupLayer` that misses the reuse check.

### B19 to B26: highlight symbol numbers and colors

Eight keys, two consumers that read the same eight getters in the same order.

**Write side.** Four `ThemeColorPicker` and `NumericInput` pairs plus one `Select`, all inline
(`:438-529`). No transformation in the panel (probe above, exit 1). Range constraints exist only
as `min`/`max`/`step` props on `NumericInput` (`:450-452`, `:472-474`, `:484-486`, `:496-498`,
`:508-510`); whether the component clamps typed values was not read (framework). The picker's
`onChange` prop is typed `(color: string) => void` in the 1.20 install
(`client/jimu-ui/basic/lib/color-picker/theme-color-picker/index.d.ts:41`, outside this repo);
whether it accepts typed text and in what formats was not read. `Select` options are the five
literals at `:524-528`, matching the union at `C:226`.

**Read side, singleton.** `getFillColor` `WCM:102-106`, `getFillOpacity` `:111-114`,
`getOutlineColor` `:119-123`, `getOutlineOpacity` `:128-131`, `getOutlineWidth` `:136-139`,
`getPointSize` `:144-147`, `getPointOutlineWidth` `:152-155`, `getPointStyle` `:160-163`.
Defaults: `'#DF00FF'` (`:104`, `:121`), `0.25` (`:113`), `1.0` (`:130`), `2` (`:138`), `12`
(`:146`), `2` (`:154`), `'circle'` (`:162`). Colors go through the private `hexToRgb`
(`:454-464`): regex `/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i` (`:455`), no match returns
`[223, 0, 255]` (`:457`), otherwise three `parseInt(..., 16)` channels (`:459-463`). Numbers and
the style string are returned as stored after the `??` or `||` default.

**Consumer A, Path 1 graphics (`RT/graphics-layer-utils.ts`).** `getDefaultHighlightSymbol`
(`:34-137`) reads the eight getters (`:39-46`), builds
`fillColorWithAlpha = [...fillColorRGB, fillOpacity]` (`:65`),
`outlineColorWithAlpha = [...outlineColorRGB, outlineOpacity]` (`:66`), and
`lineColorWithAlpha` (`:67`), then returns per geometry type:

| geometry | symbol type | fill color key lands in | opacity keys | outline color lands in | width keys | size / style |
|---|---|---|---|---|---|---|
| `point`, `multipoint` | `simple-marker` (`:110-119`) | `color` (`:113`) | alpha index 3 of both arrays (`:65-66`) | `outline.color` (`:115`) | `outline.width` = `highlightPointOutlineWidth` (`:116`) | `size` = `highlightPointSize` (`:118`); `style` = `highlightPointStyle` (`:112`) |
| `polyline` | `simple-line` (`:122-126`) | not used | outline opacity in `lineColorWithAlpha` (`:67`) | `color` (`:124`) | `width` = `highlightOutlineWidth` (`:125`) | n/a |
| `polygon`, `multipolygon`, default | `simple-fill` (`:130-137`) | `color` (`:132`) | both | `outline.color` (`:134`) | `outline.width` = `highlightOutlineWidth` (`:135`) | n/a |

The function is called at `:399` inside `addHighlightGraphics` (`:304`), which derives
`widgetId` from the layer id (`:371`, `gl.id.replace(/^querysimple-highlight-/, '')`) and adds a
`Graphic` with that symbol to the GraphicsLayer (`:405-418`). Callers of `addHighlightGraphics`:
`RT/selection-utils.ts:147` (imported as `addGraphicsLayerGraphics`, `:12`) and
`RT/managers/selection-restoration-manager.ts:465`.

One recorded difference between the diagnostic log and the symbol: the `GRAPHICS-LAYER`
`symbology-calculation` entry describes the marker as `color: outlineColorWithAlpha` (`:96-102`),
while the marker actually built uses `color: fillColorWithAlpha` (`:113`).

**Consumer B, Path 3 renderer (`RT/result-feature-layer-factory.ts`).**
`buildRendererForGeometryType` (`:108-173`) reads the same eight getters (`:112-119`), builds
`fillColor = [...fillRGB, fillOpacity]` (`:139`) and `outlineColor = [...outlineRGB, outlineOpacity]`
(`:140`), and returns `{ type: 'simple', symbol }` (`:172`):

| geometry | symbol | landing properties |
|---|---|---|
| `point` | `simple-marker` (`:146-152`) | `style` = pointStyle (`:148`), `color` = fillColor (`:149`), `outline: { color: outlineColor, width: pointOutlineWidth }` (`:150`), `size` = pointSize (`:151`) |
| `polyline` | `simple-line` (`:156-160`) | `color` = outlineColor (`:158`), `width` = outlineWidth (`:159`) |
| `polygon` | `simple-fill` (`:164-168`) | `color` = fillColor (`:166`), `outline: { color: outlineColor, width: outlineWidth }` (`:167`) |

Two call sites: `createResultFeatureLayer` sets it as the `renderer` of the new client-side
`FeatureLayer` (`:193`, `:205`), reached through `getOrCreateFeatureLayer` (`:321-368`) from
`RT/result-feature-layer-sync.ts:233`; and `updateFeatureLayerRenderer` (`:378-391`) assigns a
fresh renderer to an existing layer (`:384`). The latter is called from
`RT/widget.tsx:956` inside `updateResultFeatureLayerRenderers` (`:948-965`), which runs when
`addResultsAsMapLayer === true` and any of the eight `symbologyFields` differs between
`prevProps.config` and `this.props.config` (`:653-664`). Path 1 has no equivalent re-symbolize
step in this range; its graphics receive the symbol at creation (`graphics-layer-utils.ts:399`).

### B27 to B30: hover pin and hover highlight

- Controls: `Switch` `:536-542` (`hoverPinEnabled`, `checked={... !== false}` `:537`),
  `ThemeColorPicker` `:545-551` (`hoverPinColor`, UI fallback `'#EA4335'` `:547`), `Switch`
  `:561-567` (`hoverHighlightFeature`, `:562`), `ThemeColorPicker` `:570-576`
  (`hoverHighlightColor`, `:572`). No transformation on write (probe above).
- Getters: `getHoverPinColor` `WCM:228-231` (`|| '#EA4335'`), `getHoverHighlightColor`
  `:236-239` (`|| '#EA4335'`), `getHoverPinEnabled` `:244-247` (`!== false`),
  `getHoverHighlightFeature` `:252-255` (`!== false`). The two color getters return the stored
  string; they do not call the singleton's `hexToRgb`.
- Runtime reads: `RT/query-result-item.tsx:453` (`hoverPinColor`), `:455` (`hoverHighlightColor`),
  `:457` (`hoverPinEnabled`), `:458` (`hoverHighlightEnabled`), logged at `:466-475`.
- Coercion on the chain: a second, file-local `hexToRgb(hex, alpha = 230)` (`:407-417`):
  `hex.replace('#', '')` (`:409`), then `parseInt(cleanHex.substring(0, 2), 16)` and the two
  following pairs (`:412-414`), returned with the alpha (`:416`). No regex and no `NaN` check in
  the function body; the `WCM:455` regex is not on this chain. Repo-wide,
  `grep -rn "function hexToRgb" widgets/query-simple/src widgets/shared-code/mapsimple-common`
  finds exactly these two definitions (`RT/query-result-item.tsx:407`, `WCM:454`).
- Pin consumer: `memoizedSymbolData` (`:479-488`) calls `hexToRgb(hoverPinColor || '#EA4335', 230)`
  (`:480`), derives `lighterColor` by `Math.min(255, Math.round(channel * 1.2))` per channel with
  alpha 255 (`:481-486`), and passes both to `createCIMPinSymbolData` (`:52-...`, call at `:487`).
  On hover, when `hoverPinEnabled` is true (`:708-710` returns early when false), the CIM JSON is
  deep-copied (`:732`), wrapped as `{ type: 'cim', data }` (`:739-742`), placed on a `Graphic`
  (`:744-749`) and added to `mapView.graphics` (`:753`). The raw hex is also logged at `:760`.
- Highlight consumer: `hoverHighlightRgb` (`:491-494`) calls `hexToRgb(hoverHighlightColor || '#EA4335', 255)`
  and keeps the RGB triple. When `hoverHighlightEnabled` is true (`:682`),
  `buildHoverHighlightSymbol(geometry.type, hoverHighlightRgb)` (`:31-41`) supplies the symbol for
  a new `Graphic` (`:688-692`, added at `:693`) or is re-applied to the existing one (`:701`).
  The triple lands in: `simple-line` `color: [...rgb, 1]` (`:34`); `simple-fill`
  `color: [...rgb, 0.15]` and `outline.color: [...rgb, 1]` (`:37`); `simple-marker`
  `color: [...rgb, 0]` and `outline.color: [...rgb, 1]` (`:39`). Widths and sizes in this builder
  are literals (`4`, `3`, `16`) and are not config-driven.
- The hover effect's dependency list includes all four values (`:899`), so a config change that
  re-renders the item rebuilds the handlers.

## Trace 1: config to layer or graphics

| key | written at | validation on write | read via | terminal use and line | coercion on the chain | runtime guard (default substituted) |
|---|---|---|---|---|---|---|
| highlightMapWidgetId | `S/setting.tsx:385` MapWidgetSelector | first id or `null` (`:384`) | `props.config` `RT/widget.tsx:1611,1613` | `JimuMapViewComponent useMapWidgetId` (`:1613`) | none | falsy skips the component (`:1611`); no default |
| addResultsAsMapLayer | `:413` Switch | none found | `props.config` `=== true` (`RT/widget.tsx:586-587,635-636,653,668,898,911,1355`; `selection-restoration-manager.ts:257,529`); getter `WCM:170` for logs (`RT/widget.tsx:1065,1539`) | Path 3 `createResultGroupLayer` (`RT/widget.tsx:924`) and `syncResultFeatureLayers` (`:1356`), or Path 1 `graphicsLayerManager.initialize` (`:609`, `:900`) | none | shipped `true` (`J:3`); absent key reads `false` (`WCM:172`, `=== true` at every site) |
| resultsLayerTitle | `:427` TextInput `onChange` | none found | `getResultsLayerTitle` `WCM:178` | `GroupLayer.title` (`RT/result-feature-layer-factory.ts:254,258`) | `trim()` (`WCM:181`) | non-string or blank reads `'QuerySimple Results'` (`WCM:181`) |
| highlightFillColor | `:442` ThemeColorPicker | none found | `getFillColor` `WCM:102` | `simple-marker.color`, `simple-fill.color` (`graphics-layer-utils.ts:113,132`; factory `:149,166`) | `hexToRgb` regex (`WCM:455`) | `\|\| '#DF00FF'` (`WCM:104`); regex miss returns `[223, 0, 255]` (`:457`) |
| highlightFillOpacity | `:454` NumericInput | `min={0} max={1}` props (`:450-451`) | `getFillOpacity` `WCM:111` | alpha of fill arrays (`graphics-layer-utils.ts:65`; factory `:139`) | none | `?? 0.25` (`WCM:113`); no range check found (control: the four read lines) |
| highlightOutlineColor | `:464` ThemeColorPicker | none found | `getOutlineColor` `WCM:119` | `outline.color`, `simple-line.color` (`graphics-layer-utils.ts:115,124,134`; factory `:150,158,167`) | `hexToRgb` regex | `\|\| '#DF00FF'` (`WCM:121`); fallback triple |
| highlightOutlineOpacity | `:476` NumericInput | `min={0} max={1}` (`:472-473`) | `getOutlineOpacity` `WCM:128` | alpha of outline and line arrays (`graphics-layer-utils.ts:66-67`; factory `:140`) | none | `?? 1.0` (`WCM:130`) |
| highlightOutlineWidth | `:488` NumericInput | `min={1} max={10}` (`:484-485`) | `getOutlineWidth` `WCM:136` | `simple-line.width`, `simple-fill.outline.width` (`graphics-layer-utils.ts:125,135`; factory `:159,167`) | none | `?? 2` (`WCM:138`) |
| highlightPointSize | `:500` NumericInput | `min={8} max={32}` (`:496-497`) | `getPointSize` `WCM:144` | `simple-marker.size` (`graphics-layer-utils.ts:118`; factory `:151`) | none | `?? 12` (`WCM:146`) |
| highlightPointOutlineWidth | `:512` NumericInput | `min={1} max={6}` (`:508-509`) | `getPointOutlineWidth` `WCM:152` | `simple-marker.outline.width` (`graphics-layer-utils.ts:116`; factory `:150`) | none | `?? 2` (`WCM:154`) |
| highlightPointStyle | `:521` Select | five fixed options (`:524-528`) | `getPointStyle` `WCM:160` | `simple-marker.style` (`graphics-layer-utils.ts:112`; factory `:148`) | none | `\|\| 'circle'` (`WCM:162`); no membership check on read (`grep -rn "'circle'"` over `RT/` and `WCM` shows only the default at `WCM:162` and unrelated literals) |
| hoverPinEnabled | `:539` Switch | none found | `getHoverPinEnabled` `WCM:244` | early return before pin creation (`RT/query-result-item.tsx:708-710`) | none | `!== false` (`WCM:246`) |
| hoverPinColor | `:549` ThemeColorPicker | none found | `getHoverPinColor` `WCM:228` | CIM pin `baseColor` and `lighterColor` (`RT/query-result-item.tsx:480-487`), symbol on `Graphic` (`:744-746`) | local `hexToRgb` (`:407-417`), `* 1.2` lighten (`:481-486`) | `\|\| '#EA4335'` twice (`WCM:230`, `:480`); no format check in the local parser |
| hoverHighlightFeature | `:564` Switch | none found | `getHoverHighlightFeature` `WCM:252` | gate around highlight graphic (`RT/query-result-item.tsx:682`) | none | `!== false` (`WCM:254`) |
| hoverHighlightColor | `:574` ThemeColorPicker | none found | `getHoverHighlightColor` `WCM:236` | `buildHoverHighlightSymbol` color arrays (`RT/query-result-item.tsx:34,37,39`) via `:690,701` | local `hexToRgb` (`:492`) | `\|\| '#EA4335'` twice (`WCM:238`, `:492`) |

## Trace 2: validation in versus out

The P_TRUST pattern from config-writes (`grep -n -iE 'builder|admin|trusted|config-time|author'`)
over `S/setting.tsx` returns `:16` (a `jimu-for-builder` import), `:27` (a comment about tab-help
placeholders, CFG-08), and `:29` (a comment about the builder settings context). None of the three
is inside the CFG-09 range `:378-582`, so the trust column below is empty apart from the `C`
comments already noted by config-writes.

| key | validation in | validation out | gap | trust statement in panel code |
|---|---|---|---|---|
| highlightMapWidgetId | first element of the selector's array, else `null` | truthy gate | the id is passed to the framework component without an in-repo existence check | none |
| addResultsAsMapLayer | boolean from Switch | `=== true` everywhere | shipped `true` and read-side `false` for an absent key are two different defaults for the same switch | none; `C:247` comment says "Default false" |
| resultsLayerTitle | none | trim and blank-to-default | written raw per keystroke, trimmed on read, placed in a JSAPI layer title with no length or character check found | none; `C:248` "Custom title for the results layer in LayerList" |
| highlightFillColor, highlightOutlineColor | none in panel; picker output format unverified | regex with fixed magenta fallback | a non-matching string silently becomes `[223, 0, 255]` rather than the configured intent | `C:219,221` "Hex color" |
| highlightFillOpacity, highlightOutlineOpacity | `min`/`max` props only | `??` default | no numeric range or type check on read; a stored out-of-range number reaches the alpha slot as-is | none |
| highlightOutlineWidth, highlightPointSize, highlightPointOutlineWidth | `min`/`max` props only | `??` default | no range or type check on read; the number reaches `width` / `size` as stored | none |
| highlightPointStyle | five fixed options | `\|\|` default | any non-empty stored string reaches `style:` | none |
| hoverPinEnabled, hoverHighlightFeature | boolean from Switch | `!== false` | any non-`false` value (including non-booleans) reads as enabled | none |
| hoverPinColor, hoverHighlightColor | none in panel | `\|\|` default then the local parser | the local `hexToRgb` has no regex and no `NaN` check, so a short, three-digit, or non-hex string yields `NaN` channels that are then placed in CIM and symbol color arrays; this chain does not share the `WCM:455` regex used by the other four colors | `C:228,231` "Hex color" |

## Config that travels

| # | key | leaves the widget as | from | to |
|---|---|---|---|---|
| R9 | `resultsLayerTitle` | `GroupLayer.title` on the shared map | `RT/result-feature-layer-factory.ts:254,258` | `mapView.map.add(groupLayer)` (`:265`); rendered by whatever layer list the app hosts (framework, not read) |
| R13 | `highlightMapWidgetId` | `useMapWidgetId` prop | `RT/widget.tsx:1613` | `JimuMapViewComponent` (jimu-arcgis) resolves the widget id against app config |

Also on this path but not config: the factory sets `__exb_layer_from_runtime = false` on the
GroupLayer after `map.add` (`:272`), with the stated purpose of hiding the framework LayerList
"Remove" action (`:267-271`).

## Files on this path

- `widgets/query-simple/src/setting/setting.tsx`
- `widgets/query-simple/src/setting/translations/default.ts`
- `widgets/query-simple/src/config.ts`
- `widgets/query-simple/config.json`
- `widgets/shared-code/mapsimple-common/widget-config-manager.ts`
- `widgets/query-simple/src/runtime/widget.tsx`
- `widgets/query-simple/src/runtime/graphics-layer-utils.ts`
- `widgets/query-simple/src/runtime/selection-utils.ts` (caller of `addHighlightGraphics`, `:147`)
- `widgets/query-simple/src/runtime/managers/selection-restoration-manager.ts` (`:257`, `:465`, `:529`)
- `widgets/query-simple/src/runtime/managers/graphics-layer-manager.ts` (`:70-77` comment on the `!== true` gate; `shouldInitialize` at `:386`)
- `widgets/query-simple/src/runtime/result-feature-layer-factory.ts`
- `widgets/query-simple/src/runtime/result-feature-layer-sync.ts` (`:233` `getOrCreateFeatureLayer`)
- `widgets/query-simple/src/runtime/query-result-item.tsx`
- `widgets/shared-code/mapsimple-common/debug-logger.ts`
- Outside the repo, read for one prop type only: `arcgis-experience-builder-1.20/client/jimu-ui/basic/lib/color-picker/theme-color-picker/index.d.ts:41`

## Debug tags on this path

All registered in the QuerySimple factory (`debug-logger.ts:189`, `:196`).

| Tag | Events on this path |
|---|---|
| `SETTINGS` | `singletonConfigRead` from `graphics-layer-utils.ts:49`, `result-feature-layer-factory.ts:124`, `query-result-item.tsx:466`, `widget.tsx:1534` (the last logs `addResultsAsMapLayer` and `resultsLayerTitle`) |
| `GRAPHICS-LAYER` | `symbology-calculation` (`graphics-layer-utils.ts:70`), `addHighlightGraphics-skipped` (`:312`), `addResultsAsMapLayer-toggle-changed` (`widget.tsx:593`), `clearGraphicsLayerRefs-recreated` (`:1061`) |
| `FEATURE-LAYER` | `createResultFeatureLayer` (factory `:213`), `createResultGroupLayer-reuse-existing` (`:246`), `createResultGroupLayer-created` with `title` (`:299-304`), `updateFeatureLayerRenderer` (`:386`), `initResultFeatureLayers` (`widget.tsx:930`), `updateResultFeatureLayerRenderers` (`:960`), `syncResultFeatureLayers*` (`:1390`, `:1427`, `:1436`) |
| `HOVER-PREVIEW` | `hover-skipped-no-geometry` (`query-result-item.tsx:673`), `hover-highlight-created` (`:694`), `hover-skipped-no-labelpoint` (`:720`), `hover-graphic-created` with the raw `hoverPinColor` (`:755-763`) |

## Related flows

- `FLOW-05-SELECTION.md`: the selection path that calls `addHighlightGraphics` (Path 1) and the
  Path 3 note; this doc supplies the symbol those graphics carry.
- `FLOW-08-DATA-SOURCES.md`, "Two Parallel Paths": the runtime shape of Path 1 versus Path 3
  that B17 selects.
- `FLOW-15-HOVER-PREVIEW.md`: the hover lifecycle that consumes B27 to B30; its "Config Gating and
  Colors" table cites the same four getters.
- `FLOW-09-BUFFER-PREVIEW.md`: `bufferColor` and `drawColor` share the `WCM:454` `hexToRgb` with
  B19 and B21 but are owned by CFG-05.
- `FLOW-07-SETTINGS.md`: the settings panel as a whole and the write plumbing described once in
  CFG-01.
