# Process Flow Documentation

End-to-end reference for the 15 major functions of the QuerySimple and
HelperSimple widgets. Each document includes ASCII flow diagrams, file:line
references, decision points, and test coverage notes.

## Flow Index

| Flow | Document | Summary |
|------|----------|---------|
| 01 | [FLOW-01-INITIALIZATION](FLOW-01-INITIALIZATION.md) | Widget startup sequence, manager pattern, component hierarchy |
| 02 | [FLOW-02-QUERY-EXECUTION](FLOW-02-QUERY-EXECUTION.md) | Query pipeline: form submit, Field Shredder, text case step (textCaseMode), direct vs ExB path |
| 03 | [FLOW-03-RESULTS-ACCUMULATION](FLOW-03-RESULTS-ACCUMULATION.md) | Results modes (New/Add/Remove), merge/dedup, LayerList vs highlight-only paths |
| 04 | [FLOW-04-ZOOM](FLOW-04-ZOOM.md) | Zoom-to-results: extent calculation, SR validation, zero-area buffering |
| 05 | [FLOW-05-SELECTION](FLOW-05-SELECTION.md) | Selection propagation: origin/output DS, graphics layer, message publishing |
| 06 | [FLOW-06-URL-HASH](FLOW-06-URL-HASH.md) | Deep linking: HelperSimple hash monitoring, widget opening, re-execution prevention |
| 07 | [FLOW-07-SETTINGS](FLOW-07-SETTINGS.md) | Settings panel: multi-stage wizard, config options, data source configuration, text case of the data |
| 08 | [FLOW-08-DATA-SOURCES](FLOW-08-DATA-SOURCES.md) | DS lifecycle: input/output/origin chain, LayerList vs highlight-only paths |
| 09 | [FLOW-09-BUFFER-PREVIEW](FLOW-09-BUFFER-PREVIEW.md) | Spatial tab real-time buffer preview: layer lifecycle, SR-aware operator selection, client-side geometry for spatial queries |
| 10 | [FLOW-10-SPATIAL-QUERY-EXECUTION](FLOW-10-SPATIAL-QUERY-EXECUTION.md) | Spatial query pipeline: two input modes (Operations/Draw), buffer decision, per-layer JSAPI execution, results mode merge |
| 11 | [FLOW-11-SPATIAL-DRAW-MODE](FLOW-11-SPATIAL-DRAW-MODE.md) | Spatial tab Draw mode: JimuDraw integration, module lazy loading, multi-shape geometry accumulation, mode switching, smart defaults |
| 12 | [FLOW-12-DATA-SOURCE-REBINDING](FLOW-12-DATA-SOURCE-REBINDING.md) | Rebind tool workflow for remapping query items when a layer is replaced in the web map. Covers broken DS detection, auto-heal vs field mapping, and orphan cleanup |
| 13 | [FLOW-13-POPUP-RENDERING](FLOW-13-POPUP-RENDERING.md) | Shared popup rendering across on-screen click, result-list click, and Results Panel card. ConfigId fallback fix, rendering mode detection |
| 14 | [FLOW-14-TYPEAHEAD-SUGGEST](FLOW-14-TYPEAHEAD-SUGGEST.md) | Typeahead dropdown: useSuggest state machine, suggest-utils fetch/cache, dual-path rendering (desktop fixed, mobile Popper) |
| 15 | [FLOW-15-HOVER-PREVIEW](FLOW-15-HOVER-PREVIEW.md) | Hover preview on result rows: animated CIM pin + path-independent geometry highlight on mapView.graphics, debounce, per-cue toggles/colors, bulk-hide on leave/scroll |
| 16 | [FLOW-16-VIEW-IN-TABLE](FLOW-16-VIEW-IN-TABLE.md) | View in Table: data-action tab delivery to the ExB Table widget (dedup/reuse, MutableStore choreography) + the r028.157 reveal walker (per-size-mode chain, collapseSide check, sidebar/controller/section legs) |
| 17 | [FLOW-17-EXPORT](FLOW-17-EXPORT.md) | Export: results-menu CSV/GeoJSON/JSON via local conversion and download; re-fetch by ObjectID, zip for multiple sources; Esri export DataActions not used |
| 18 | [FLOW-18-PAN-TO](FLOW-18-PAN-TO.md) | Pan To: results-menu item using the cached results extent, and the usePanToRecords hook via zoom-utils; pan-to-action.tsx is deprecated and unreachable |
| 19 | [FLOW-19-QUERY-TAB-SPATIAL-FILTER](FLOW-19-QUERY-TAB-SPATIAL-FILTER.md) | Query-tab spatial filter: draw, from data source, from map extent, through query-task-spatial-form and the geometry-from-* components into generateQueryParams; added for the 2026-09 AI code review coverage gap |


## Configuration Flow Index

Builder-in-settings operations, walked entry point to runtime consumer. Written 2026-09-12 for the AI code review (assessment mode) from the config inventories under `.review/2026-09-12/config/`. Each doc carries a Trace 1 table (config value to sink or query) and a Trace 2 table (validation in versus out).

| Flow | Document | Summary |
|------|----------|---------|
| CFG-01 | [CFG-01-DATA-SOURCE-BINDING](CFG-01-DATA-SOURCE-BINDING.md) | Widget load, data source binding, rebind, and output data source ids |
| CFG-02 | [CFG-02-QUERY-ITEM-LIFECYCLE](CFG-02-QUERY-ITEM-LIFECYCLE.md) | Query item lifecycle: new, duplicate, remove, reorder, open |
| CFG-03 | [CFG-03-QUERY-ITEM-IDENTITY](CFG-03-QUERY-ITEM-IDENTITY.md) | Query item identity: label, icon, short id, group, search alias, order |
| CFG-04 | [CFG-04-ATTRIBUTE-FILTER](CFG-04-ATTRIBUTE-FILTER.md) | Attribute filter and SQL expression, from the jimu builder through getArcGISSQL to query.where; suggest keys to the LIKE builders |
| CFG-05 | [CFG-05-SPATIAL-FILTER](CFG-05-SPATIAL-FILTER.md) | Spatial filter section, map and data stages, buffer keys, spatial tab relationships and colors |
| CFG-06 | [CFG-06-RESULTS-DISPLAY](CFG-06-RESULTS-DISPLAY.md) | Results display: label, modes, display fields, aliases, sort; aliases reach the field tables through escapeMarkdownCell |
| CFG-07 | [CFG-07-RESULT-TEMPLATES](CFG-07-RESULT-TEMPLATES.md) | Result title and content templates: builder-authored Markdown to the four HTML sinks; values escaped at substitution |
| CFG-08 | [CFG-08-TAB-HELP](CFG-08-TAB-HELP.md) | Tab help texts and popover color: five Markdown keys to tab-help.tsx:189 |
| CFG-09 | [CFG-09-SYMBOLOGY-AND-MAP-LAYER](CFG-09-SYMBOLOGY-AND-MAP-LAYER.md) | Highlight symbology, hover pin and highlight, results map layer toggle and title |
| CFG-10 | [CFG-10-BEHAVIOR-FLAGS](CFG-10-BEHAVIOR-FLAGS.md) | Layout and behavior flags: arrangement, header, list direction, click behavior, zoom numbers, flash on identify, mobile popup |
| CFG-11 | [CFG-11-COPY-AND-TOOLS](CFG-11-COPY-AND-TOOLS.md) | Copy to widget and the two manifest extension points under tools/; where config travels between widgets |
| CFG-12 | [CFG-12-HELPER-SIMPLE](CFG-12-HELPER-SIMPLE.md) | HelperSimple managed widget: its one setting and the QuerySimple config it reads |

## Key Architectural Patterns

- **Manager & Shell**: Widget class delegates complex logic to 7 manager classes
- **Direct Query Bypass**: `USE_DIRECT_QUERY = true` skips ExB's DataSource.load() for memory efficiency
- **Field Shredder**: Only request minimum required fields from the service
- **SR Validation Guard**: Detects mixed spatial references before extent union operations
- **Event-Driven Orchestration**: HelperSimple and QuerySimple coordinate via window CustomEvents

## Two Parallel Visualization Paths

Results accumulation supports two visualization paths (documented in FLOW-03 and FLOW-08).
The old Path 2 (empty-FL-proxy GroupLayer) was removed in r028.096; the LayerList path is
now Path 3 (real FeatureLayers in a GroupLayer container, with popup/identify and native legend):

| Path | Config | Layer | LayerList | Persistence |
|------|--------|-------|-----------|-------------|
| LayerList (Path 3) | `addResultsAsMapLayer = true` | FeatureLayers in a GroupLayer | Visible | Persistent |
| Highlight-only (Path 1) | `addResultsAsMapLayer = false` | GraphicsLayer | Hidden | Temporary |

Both paths share: accumulation logic, selection propagation, zoom behavior, and export.

## Maintenance Rules

These flow documents are **living documentation**. They MUST be kept in sync with the code.

### When to Update Existing Flows

- **Code changes**: If a change affects any documented flow, update the corresponding
  FLOW-XX document. This includes new logic, removed logic, renamed functions, or
  changed file locations.
- **Line number shifts**: After refactors that move code, update file:line references
  in the affected flow doc so they stay accurate.
- **Test changes**: When adding or removing tests, update the flow doc's test coverage
  section and this README's test summary table.

### When to Create New Flows

If a new feature introduces a distinct end-to-end flow that doesn't fit into an
existing document, create a new FLOW-XX document following this format:

1. **Overview** with key files list
2. **Flow diagram** using ASCII art with file:line references
3. **Decision points** and configuration options
4. **Test coverage** section listing relevant test files
5. **Last updated** footer with version and date

Add the new flow to the Flow Index table above.

### Document Format Convention

- Use `file.ts:LINE` format for line references (e.g., `query-task.tsx:1419`)
- Use ASCII flow diagrams with `|`, `+--`, `v`, and `-->` connectors
- Keep diagrams readable at 80 columns
- Include the version tag (`rXXX.YYY`) when referencing when behavior was introduced

---

## Test Coverage Summary

| Test File | Tests | Module |
|-----------|-------|--------|
| `query-simple/tests/widget.test.tsx` | 5 | Widget lifecycle, rendering |
| `query-simple/tests/zoom-utils.test.ts` | 18 | Extent calc, expansion, SR validation |
| `query-simple/tests/direct-query.test.ts` | 10 | Query execution, SR propagation |
| `query-simple/tests/query-utils.test.ts` | 38 | Field shredding, SQL optimizer, sanitization, popup outFields, combineFields single-brace tokens |
| `query-simple/tests/results-management-utils.test.ts` | 17 | Merge, remove, dedup, record keys |
| `query-simple/tests/selection-utils.test.ts` | 21 | Origin DS, selection publish, hash cleanup |
| `query-simple/tests/export-utils.test.ts` | 34 | CSV/GeoJSON/JSON export, filename sanitization |
| `query-simple/tests/query-result.test.tsx` | 1 | Sticky expansion regression |
| `query-simple/tests/execute-spatial-query.test.ts` | 19 | Spatial query execution, buffer, multi-layer, multi-geometry dedupe (r028.101) |
| `query-simple/tests/suggest-utils.test.ts` | 19 | Typeahead suggest, debounce, field resolution |
| `query-simple/tests/rebind-utils.test.ts` | 49 | DS rebinding, field mapping, auto-heal, alias-map key remap (r028.117) |
| `query-simple/tests/result-feature-layer-factory.test.ts` | 37 | FeatureLayer factory, schema, GroupLayer |
| `query-simple/tests/value-formatter.test.ts` | 22 | Field-table value formatting: domain decode, date/number via Esri intl, meta mapping (r028.109) |
| `query-simple/tests/result-feature-layer-sync.test.ts` | 39 | applyEdits sync, batching, key tracking |
| `query-simple/tests/result-feature-layer-popup.test.ts` | 40 | Popup creator, title, configId fallback, registries, field-table aliases/formatting/escaping (r028.110) |
| `query-simple/tests/popup-render-utils.test.ts` | 11 | renderPopupContent/resolvePopupTitle: brace-style titles, alias labels, value formatting, cell escaping (r028.111), per-field alias override (r028.117) |
| `query-simple/tests/result-feature-layer-lifecycle.test.ts` | 29 | Layer lifecycle, cleanup, unmount |
| `query-simple/tests/results-mode-control.test.tsx` | 13 | Results mode switching, state transitions |
| `query-simple/tests/widget-visibility-manager.test.ts` | 3 | Observer self-disconnect, mount/unmount events |
| `query-simple/tests/block-reason-utils.test.ts` | 32 | Cold-room: Search refusal reasons - form order, U1 transient, Christie case, absence combinations, i18n maps (r028.143) |
| `query-simple/tests/table-reveal-utils.test.ts` | 20 | Cold-room: reveal chain resolution vs REAL apps/1+7 configs, P9 exclusions by id, absence/degenerate, sizeModes, determinism (r028.157) |
| `query-simple/tests/async-serializer.test.ts` | 5 | Async operation serializer, queue ordering |
| `query-simple/tests/query-task-reducer.test.ts` | 5 | Alert state machine; truncation alert set/clear, RESET_FOR_CLEAR (r028.114) |
| `helper-simple/tests/widget.test.tsx` | 20 | Hash parsing, lifecycle, event handlers |
| `helper-simple/tests/widget-placement.test.ts` | 10 | resolveWidgetSectionView (6) + clickSectionViewNavItem (4) (r028.140) |
| `shared-code/mapsimple-common/tests/utils.test.ts` | 6 | Toggle array, popup field extraction |
| `shared-code/mapsimple-common/tests/markdown-template-utils.test.ts` | 79 | Markdown to HTML, token rendering |
| `shared-code/mapsimple-common/tests/widget-config-manager.test.ts` | 62 | Config persistence, validation |
| `shared-code/mapsimple-common/tests/status-indicator.test.tsx` | 3 | Status component rendering |
| `shared-code/mapsimple-common/tests/data-source-tip.test.tsx` | 3 | Data source tip rendering |
| `feed-simple/tests/token-renderer.test.ts` | 50 | Feed token substitution |
| `feed-simple/tests/feed-pipeline.test.ts` | 37 | Feed fetch, parse, transform pipeline |
| `feed-simple/tests/custom-xml-parser.test.ts` | 22 | XML/RSS/Atom parsing |
| `feed-simple/tests/markdown-template-utils.test.ts` | 12 | Feed markdown rendering |
| **Total** | **739** | |

---

*Last updated: r028.170 (2026-12-07) -- FLOW-02 and FLOW-07 index lines updated for the text case step; the test table below was not reconciled and does not list the five r028.170 suites. Prior: r028.157 (2026-08-14) -- added FLOW-16 (View in Table + reveal) and the two cold-room suites from the DCE/reveal branch (block-reason 32, table-reveal 20). NOTE: the r028.140 caveat still stands - test files added across r028.126-139 were never rowed in here and the table lags the full suite (856 per CURRENT_STATUS); full reconciliation still pending.*
