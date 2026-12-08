# FLOW-16: View in Table (data delivery + reveal)

The results-menu "View in Table" action delivers the current result set to ExB's Table widget as a
data-action tab AND reveals the table's pane (r028.157, TODO #44 - before that, data loaded into a
collapsed sidebar and nothing visibly happened; Esri KB 000038171 documents that the framework only
auto-opens Widget-Controller placements, which our apps do not use).

## Entry Points

| Trigger | Location | Description |
|---------|----------|-------------|
| Results menu "View in Table" | `runtime/results-menu.tsx:158` | `handleViewInTableClick` → `handleViewInTable(widgetId, dataSets)` |
| (gate) | `results-menu.tsx:74` | menu item only renders when `isTableWidgetAvailable()` (app config has a `widgets/common/table/` widget) |

## Flow Diagram

```
 User clicks "View in Table"            <- results-menu.tsx:158
      |
      v
 handleViewInTable(widgetId, dataSets)  <- data-actions/view-in-table-action.tsx:423
      |
      +-- findTableWidgetId()           first widgets/common/table/ instance in app config
      |
      +-- Reuse check per dataSet (r024.114): matching existing tab?
      |     |
      |     +-- ALL reusable -> activate last reused tab
      |     |        (widgetStatePropChange 'dataActionActiveObj')
      |     |     -> revealTableWidget(tableWidgetId)        <- r028.157, P2: reused path reveals too
      |     |     -> return
      |     |
      |     +-- else: build JSAPI FeatureLayer per dataSet
      |            (createJSAPIFeatureLayerByRecords), runtime DataSource,
      |            LayersConfig tab; then one of two delivery branches
      |            (view-in-table-action.tsx:605):
      |            existing tabs OR more than one new tab -> bulk write to
      |              MutableStoreManager 'viewInTableObj' + widgetStatePropChange
      |              tab choreography ('settingChangeTab'/'activeTabId',
      |              r024.113 switch trick: last, pivot, last)
      |            single new tab, no existing tabs -> priming path
      |              (view-in-table-action.tsx:662-716): write the tab with
      |              records: [], dispatch 'dataActionActiveObj', wait, delete
      |              the priming tab, re-add under a fresh DaTable-{uuid} id
      |              with the full records
      |
      +-- Final 'dataActionActiveObj' dispatch
      |
      +-- revealTableWidget(tableWidgetId)                   <- r028.157, AFTER data delivery
      |     |                                                   (ordering gate-verified r028.156)
      |     +-- resolveRevealSteps(appConfig, tableId)       <- runtime/table-reveal-utils.ts, PURE
      |     |     walks widget/section/view layout maps per browser size mode
      |     |     (LARGE/MEDIUM/SMALL); emits steps:
      |     |       sidebar-expand   ONLY if the table's chain enters through that
      |     |                        sidebar's collapseSide (P9 - app 7's toolbox/nav
      |     |                        sidebars are non-concealing and get NOTHING)
      |     |       controller-open  ancestor is a Widget Controller
      |     |       section-nav      chain crosses a section view (r028.140 pattern)
      |     |     unknown/absent placements -> [] (honest no-op, never a throw)
      |     |
      |     +-- executeRevealSteps(steps, tableWidgetId)     <- tableWidgetId carried into the log
      |           sidebar-expand   -> widgetStatePropChange(id, 'collapse', true)
      |                               (NOTE: collapse:true means EXPANDED - the same
      |                               dispatch the sidebar's own toggle makes)
      |           controller-open  -> appActions.openWidget(id)
      |           section-nav      -> click Navigator tab [aria-controls="{sec}_{view}"]
      |                               (visible instance; skips already-selected)
      |
      +-- debugLogger VIEW-TABLE 'table-reveal': steps, per-step outcomes,
          or 'no-op-nothing-conceals-the-table'
```

## Notes

- **No config toggle by ruling** (Adam, 2026-08-14): the reveal is a bug fix - the behavior users
  always expected. r028.137 no-config precedent. A toggle can be added later backward-compatibly.
- **The side check is the load-bearing subtlety.** A sidebar ancestor whose collapse side does NOT
  hold the table chain must get no dispatch: expanding it would reopen unrelated panes (app 7's
  toolbox/nav) that a user may have deliberately closed. The r028.156 probe blasted all 9 sidebar
  ancestors and looked fine only because those panes default open; the walker dispatches exactly 3
  (live-verified from the `table-reveal` log).
- **Repeat click re-reveals** (P10): the collapse state prop is stateless-dispatch friendly - a
  fresh `collapse: true` always wins over a user's manual collapse.
- **Resolver is pure and cold-room tested** (20 tests, `tests/table-reveal-utils.test.ts`) against
  structural projections of two real app configs, shipped at `tests/fixtures/table-reveal/`
  (r028.159; originally read the full app configs, which exist only in the private repo). App 7 is
  the discriminating one.
- Accepted limitations: first table-uri widget wins if an app has several tables; every QS widget
  reveals the same shared table.
- Debug: `?debug=VIEW-TABLE` (tag registered in shared-code debug-logger). On the delivery side
  only four events use it: `viewInTable-reusingTab`, `viewInTable-removingDuplicateByName`,
  `viewInTable-tabSwitch-complete`, `viewInTable-scenario2-complete`. The menu click
  (`resultsMenu-viewInTable-clicked`) and the rest of the delivery path log under `DATA-ACTION`,
  so a full trace needs both tags.

## Test Coverage

| File | Tests | Covers |
|------|-------|--------|
| `query-simple/tests/table-reveal-utils.test.ts` | 20 | chain resolution both real apps, P9 exclusions by id, absence/degenerate configs, sizeModes dedupe, determinism, totality |

---
*Last updated: r028.157 (2026-08-14) - created with the reveal feature (TODO #44). Drift corrections 2026-09-12 (review), no code change.*

## Corrections applied 2026-09-12 (flow drift verification)

Anchors are path:line at c8a281d; the three path files have no diff between c8a281d and the working tree at edit time (`git diff --stat c8a281d HEAD -- <the three files>` printed nothing).

- Handler anchor. Doc said `handleViewInTable` is at `view-in-table-action.tsx:422`. The declaration `export async function handleViewInTable(` is at `widgets/query-simple/src/data-actions/view-in-table-action.tsx:423`; line 422 closes the JSDoc. Drift report section 1, row L21.
- Delivery branch. Doc described one delivery path (bulk `viewInTableObj` write plus the `settingChangeTab`/`activeTabId` switch trick). The code branches at `widgets/query-simple/src/data-actions/view-in-table-action.tsx:605` on `hasExistingTabs || createdTabs.length > 1`; the switch trick runs only in that branch. The single-new-tab, no-existing-tabs case takes a priming path at `view-in-table-action.tsx:662-716`: tab written with `records: []` (675-678), `dataActionActiveObj` dispatch (684-689), 100 ms wait (691), store re-read (694-695), priming tab deleted (698), re-added under a fresh `DaTable-{uuid}` id with the full records (700-702). Drift report section 1, row L32-36, and section 2, item 21.
- `executeRevealSteps` signature. Doc said `executeRevealSteps(steps)`. The function takes a second parameter: `export function executeRevealSteps (steps: RevealStep[], tableWidgetId: string): void` at `widgets/query-simple/src/runtime/table-reveal-utils.ts:191`, and `tableWidgetId` appears in the `table-reveal` log at 222 and 227; the call site passes it at 239. Drift report section 1, row L52.
- Debug tag scope. Doc said `?debug=VIEW-TABLE` also carries the tab delivery events. Only four delivery events log under `VIEW-TABLE`: `view-in-table-action.tsx:504` (`viewInTable-reusingTab`), 514 (`viewInTable-removingDuplicateByName`), 653 (`viewInTable-tabSwitch-complete`), 710 (`viewInTable-scenario2-complete`). The click logs `resultsMenu-viewInTable-clicked` under `DATA-ACTION` at `widgets/query-simple/src/runtime/results-menu.tsx:160`, and `grep -c "'DATA-ACTION'"` on `view-in-table-action.tsx` returns 13 sites on the delivery path. Drift report section 2, items 8 and 10.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-16.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/data-actions/view-in-table-action.tsx` | 756 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-utils.ts` | 764 |
| `widgets/query-simple/src/runtime/results-menu.tsx` | 248 |
| `widgets/query-simple/src/runtime/table-reveal-utils.ts` | 243 |
| `widgets/query-simple/src/version.ts` | 18 |
| `widgets/query-simple/tests/table-reveal-utils.test.ts` | 319 |
| `widgets/shared-code/mapsimple-common.ts` | 23 |
| `widgets/shared-code/mapsimple-common/debug-logger.ts` | 245 |
