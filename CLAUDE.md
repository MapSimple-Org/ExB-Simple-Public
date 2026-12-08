# Claude Code Instructions for MapSimple ExB Widgets

## Project Context

This project contains custom ArcGIS Experience Builder (ExB) widgets:

- **query-simple/** - Search and query widget with multi-mode results (New, Add, Remove), map highlighting, spatial operations, typeahead/suggest, markdown templates, and deep linking via URL hash parameters
- **helper-simple/** - URL monitoring orchestrator that detects hash parameters and coordinates widget opening/query execution
- **feed-simple/** - XML feed consumer widget with markdown card templates, color coding, map layer sync, and responsive mobile support. Requires `shared-code/`
- **shared-code/** - Common utilities, components, template engine, and debug logging shared between all widgets

**Stack:** Experience Builder 1.20, ArcGIS Maps SDK for JavaScript 5.0.4, Calcite 5.0.2, React 19, TypeScript

## Key Documentation

Read these files for context before making changes:

1. **Architecture Guide**: `docs/query-simple/` and `docs/feed-simple/`
   - Widget architecture patterns (Hook & Shell, lifecycle, component hierarchy)
   - Tab architecture (Query tab, Spatial tab, shared components)
   - Handler extraction pattern (typed context interfaces)
   - Spatial query architecture (Operations + Draw modes, buffer preview, multi-layer execution)
   - Typeahead/suggest architecture (companion hook pattern, capture-phase listeners)
   - Shared code patterns and import conventions

2. **Process Flows**: `docs/query-simple/process-flows/README.md` and `docs/feed-simple/process-flows/README.md`
   - End-to-end flow documents describing how the widgets work
   - When changing code that affects a documented flow, update the corresponding FLOW document

3. **Changelog**: `docs/query-simple/CHANGELOG.md` and `docs/feed-simple/CHANGELOG.md`
   - Detailed version history

4. **Release Notes**: `docs/releases/`
   - Per-release summaries

5. **Unit Tests**: `query-simple/tests/README.md`
   - How to run the 39 Jest suites (856 tests) inside an Experience Builder 1.20 install: copy the
     widgets into `client/your-extensions/widgets/`, then from `client/` run
     `npx jest --config your-extensions/widgets/query-simple/tests/jest.config.js your-extensions/widgets`
     (that config extends Esri's own jest.config.js; no edits to Esri files)
   - FeedSimple-only installs: same config at `feed-simple/tests/jest.config.js`, see
     `feed-simple/tests/README.md`

---

## Working Rules

These exist to prevent drift during updates, refactors, and framework upgrades. They cost a little
speed and save a great deal of rework.

### The Scalpel Rule

Be precise in everything: code, debugging, language, documentation, and execution. Surgical edits,
not sweeping changes. Surgical runs, not sweeping reruns. Take the smallest action that answers the
question: probe before sweep, one test file before the full suite, one widget before all of them,
grep the known file before the whole repo, amend before regenerate.

A sweep is not thoroughness when a probe would have told you how big the sweep needed to be.
Evidence, not assumptions. Say exactly what you mean.

### Make only the change that was asked for

Do not make changes nobody requested. Do not "improve" adjacent code, clean up unrelated
formatting, rename things, or optimize what you were not asked to touch. If you notice something
that should be fixed but is outside the current task, note it and leave it alone.

If you believe a pattern or approach should change, say so and wait for a decision. Do not act on
the belief.

### Debugging discipline

Never guess at root causes. Add debug collection points, build, test, read the logs, then fix. A fix
must trace back to evidence. If you only have a hypothesis, say so.

When in doubt, add more instrumentation, not more code changes. One failed attempt at a visual or
behavioral fix is the signal to stop and measure rather than try a second variation.

### Precision in language

Distinguish data from inference. Use "the logs show" for evidence and "I believe" for
interpretation. Never say "this fixes the bug" until it has been tested; say "this should address
the cause identified in the logs." State exactly what a change does and why, not what you hope it
does.

### Pattern preservation

This codebase uses established patterns for logging, state management, SQL queries, widget
communication, and component structure. Do not refactor, rename, restructure, or modernize them
without a reason and a decision.

When updating code for a new framework version, match the existing style. New code should look like
it was written by the same person who wrote the rest of the project.

### Diff awareness

After any change, summarize what was modified and why. Flag anything that touches code outside the
scope of the task. If a change alters behavior rather than just syntax or formatting, call that out
explicitly.

### Dependency discipline

Do not add packages without a clear reason. If a task can be done with existing dependencies or
native code, do that. If a new dependency is genuinely warranted, state why and what alternatives
were considered.

### Safety

Never run destructive git or filesystem commands (`git reset --hard`, force-clean, force-push, and
similar) that can destroy local configuration or uncommitted work unless explicitly directed. Commit
a stable, tested baseline before starting a high-risk refactor, so there is something to return to.

Development belongs on feature branches, not on the integration or production branch.

---

## Test Gate

- Run the test suite after any code change. Do not consider a task complete until it passes.
- If a test fails, determine whether the test is wrong or the code is wrong. Do not silently change
  a test to make it pass without understanding why it failed.
- **Tests must validate what the code should do, not what it does.** If the same author writes both
  the code and the tests, the tests become a mirror rather than a validator. Write tests from the
  requirement, the flow document, or the config contract, not by reading the implementation back.
- **Do not weaken assertions to get green.** A failing assertion is either a real defect or an
  ambiguous specification. Both deserve investigation, not deletion.
- **Absence tests ship with the feature.** Every dependency a surface consumes (a map data source, a
  `JimuMapView`, a config value, the graphics layer, a cross-widget event, a shared utility) gets a
  test for what happens when it is missing, proving the failure is contained rather than cascading.
  A missing dependency should degrade visibly and locally, never take the page down.
- **Any test that passed before a change and fails after it is a regression until proven otherwise.**
  Do not assume a broken test was outdated. Investigate first.

---

## Cold-Room Practices

Two habits that cost a little coordination and repeatedly catch things nothing else catches. They
are worth adopting whatever assistant or workflow you use.

### Cold-room test authorship

This is the mechanism that enforces "tests must validate what the code should do." Simply stating
"do not mirror the implementation" has never been enough on its own, because the session that wrote
the code has perfect recall of it and will unconsciously encode what the code does rather than what
it should do.

So: **a separate session or agent drafts the acceptance tests. Never the one that implemented.**

- It works from the **promises**: the task or bug brief, the relevant `FLOW-XX.md`, the `config.ts`
  and `IMConfig` types, the settings reference, exported function signatures and component props,
  and the test conventions it needs to produce runnable tests (framework, how a widget gets mounted,
  existing helpers and mocks, one example spec for shape).
- It never sees the implementation body or the implementing session's accumulated context.
- **The packet is as complete as a real test author's would be. Withhold the implementation, not the
  information.** Cold room means uncontaminated, not under-informed. If a competent engineer who had
  never seen the code could not write the tests from the packet, the packet is the defect, not the
  output.
- Keep the packet **specification-shaped, not design-shaped**. Describing how the thing will be
  built leaks mechanism and re-contaminates the room.
- The author **reports ambiguity as ambiguity** instead of inventing an interpretation. "The brief
  does not say" is a useful result. A confidently wrong assumption costs an investigation cycle.
- The implementer then **runs them unmodified**. A failure is either a real defect or a specification
  ambiguity. Both get investigated. Neither gets edited quiet. Assertions are not removed or
  weakened without a recorded reason.

**Scope.** This works for the deterministic layer, where the promise surface is strong: SQL
building, URL and hash parsing, selection and zoom utilities, the template engine, config
resolution. It does not work for layout and visual behavior, which need a real browser and a human
looking at the screen. A unit assertion that goes green while the widget visibly breaks is worse
than no test at all.

### Cold-room review, and what to do with findings

Before building something non-trivial, have a separate session review the brief or the design
against the actual source. It reads what you are about to rely on and reports what is wrong.

**Findings are presented, never auto-applied.** This matters more than it sounds. Review output
arrives as a mix of hard factual corrections and debatable judgment calls, wearing the same
confident voice. Fold in only what the owner approves, and read the reasoning rather than just
taking the edits, because the reasoning is usually worth more than the diff.

### Prove feasibility before building

When an approach depends on an assumption about the framework, verify it with a throwaway probe
first: minimal code, heavy logging, no cleanup, no tests. Read the logs, then decide. A probe that
disproves the approach in twenty minutes has saved a day. Delete it before the real implementation
starts, so probe scaffolding never ships.

---

## Technical Standards

### Imports

- Import React from `jimu-core`, never from `'react'` directly.
- Prefer `jimu-ui` components.
- Never add a Calcite package import. Rendering the framework-provided Calcite web components as JSX
  intrinsics (for example `<calcite-popover>`) is the established pattern here.

### Logging

- Never use `console.log()`. Use `debugLogger` from `widgets/shared-code/mapsimple-common`.
- Log against a feature tag, for example `debugLogger.log('HASH', ...)`, and register every new tag
  in `shared-code/mapsimple-common/debug-logger.ts`. Unregistered tags are silently dropped, so an
  unregistered tag looks exactly like code that never ran.
- **Logging ships with the feature.** A change that adds a stage, branch, or handler without
  instrumentation is incomplete. Observability is built in from the first commit, not retrofitted
  when something breaks.
- Runtime logging is exposed through the `?debug=` URL parameter. See the debug logger guide in
  `docs/user-guide/`.

### Versioning

Increment `MINOR_VERSION` in `version.ts` for every code change. `query-simple/src/version.ts` and
`feed-simple/src/version.ts` are the two version files; HelperSimple ships alongside QuerySimple and
carries no separate version. When `shared-code/` changes, bump both, because both consume it.

The version is rendered in the widget UI, so it is how a running build is identified in the field.
If a change alters what ships, it gets a version, even when the change looks trivial.

### SQL performance

- **SARGable queries**: wrapping a database field in a function such as `LOWER()` stops the
  database from using that field's index (measured: about 80 ms per search on an indexed field,
  count-only queries, 637,000-row non-hosted layer; a lower bound). Avoid the wrap where the data
  allows. Do not strip it unconditionally.
- **Text case mode** (r028.170): case-insensitive text search is decided per query by
  `textCaseMode`, never by a blanket rewrite. "mixed" sends Experience Builder's
  `LOWER(field) = 'value'` clause untouched and is always correct. "upper" and "lower" send the
  bare field with the value cased, and are correct only when the stored values are in that case.
  No saved mode runs as "upper"; new queries are written as "mixed". An unconditional uppercase
  rewrite returns nothing on mixed-case data: do not re-introduce one. Settings checks the data and
  advises (r028.171) but never saves a mode without a click.
- **Quote escaping** (r028.170): escape a value exactly once. Values that go through Experience
  Builder's SQL builder are escaped by that builder, so `sanitizeQueryInput` and
  `sanitizeSqlExpression` must not escape quotes. A path that builds its own clause without that
  builder, such as the typeahead lookups, must escape quotes itself. The text case check's count
  requests (r028.171) also build their own clause: they place a field name and no value, and the name
  must pass `isValidFieldName` first. Twice breaks every search
  with an apostrophe; zero times allows SQL injection. After any Experience Builder upgrade, run
  the injection suite (TC-64 and TC-64a) before anything else.
- **Attribute stripping**: request only the fields needed for display, to keep payloads small.
- **Geometry generalization**: removed as of r028.158. Display queries do not set
  `maxAllowableOffset`; geometry returns at full service precision. Do not reintroduce a blanket
  default. If payload size is ever measured to be a problem, pass `maxAllowableOffset` per call (the
  option is still plumbed through `direct-query.ts`).

### State management

- **The persistence trap**: React reuses component instances across query and item transitions, so
  local `useState` can leak values from the previous context into the new one. Reset with a unique
  React `key` (for example `key={configId}`) or an effect keyed to the identity.
- **Atomic updates**: group related state changes into a single update to avoid races and redundant
  renders.

### URL parameters

- **Hash fragments** (`#shortId=value`) are the default: snappy and interactive, no page reload.
- **Query strings** (`?shortId=value`) are for external linking and CRM integration.
- Both formats resolve to the same underlying search logic through the configured `shortId`.
- **Consume parameters** (clear them) when moving into interactive modes, to prevent re-execution
  loops.

---

## Architectural Patterns

### Shared code is the single source of truth

Never recreate a utility or component that already exists in `shared-code/`. Selection logic lives
in `selection-utils.ts`, zoom in `zoom-utils.ts`, graphics in `graphics-layer-utils.ts`. Extend the
shared utility rather than inlining a second copy. If code is used by more than one widget, it
belongs in `shared-code/`.

### Config access goes through the singleton

All runtime config reads go through `widgetConfigManager`
(`shared-code/mapsimple-common/widget-config-manager.ts`), a singleton that caches each widget's
config by `widgetId`. Add a typed getter for each new config property.

**Why, since this is the pattern most often "corrected" by mistake:** config is authored at
configuration time and read at initialization. It does not mutate reactively during a runtime
session. Redux selectors and threaded props exist to propagate change, so for a value that never
changes at runtime they add a subscription or a prop chain that buys nothing. A getter at the point
of consumption is the simpler correct thing, and `widgetId` preserves per-widget isolation. This is
not an anti-pattern here. Do not modernize it back to Redux or props.

**The boundary:** the rule is not "singleton everything." Where the full data really is needed at
every level (QuerySimple's `queryItems` array, for instance), a prop is correct and was chosen
deliberately. Singleton for config reads where reactivity is dead weight; props where data is
genuinely threaded.

Module-level code outside the React tree (popup creators, sync modules, manager classes) has no
access to React state or Redux. The singleton is what bridges that gap.

### Compose around the framework, never fork what you do not own

Do not modify Esri's components. Build around them. The typeahead attaches capture-phase listeners
to a container ref rather than touching `SqlExpressionRuntime`. Reach for composition even when a
fork looks shorter, because a fork is owned forever.

### Widget communication

Widgets talk through a standard event bus (`querysimple-selection-changed`,
`querysimple-widget-state-changed`, and similar). Selections must survive interaction with external
tools such as the map's identify.

### Component hierarchy

Keep `widget.tsx` a clean shell. Move complex logic into focused custom hooks and handler modules
with typed parameter objects, so each piece is independently testable. Thin orchestrators,
extracted testable units.

### Config and runtime stay separate

Esri's Hook and Shell split: `setting.tsx` writes configuration, runtime reads it through the
singleton and never modifies it, and settings code never handles runtime logic. One recorded exception (r028.171): QuerySimple's settings
may make read-only count requests against a query's layer, for the text case check only. No other data
request from settings, and nothing in the live app.

### Documentation ships with the work

When a change affects a documented flow, update the corresponding `FLOW-XX.md` in the same change,
not later. A new distinct flow gets a new document added to the index. Documentation written at the
end, when the context that made it cheap is gone, comes out thin or does not get written at all.

---

## Engineering Priors

When a decision comes up that no rule above settles, these are the leanings that produced the rules.
Lean this way.

- **Judge by the runtime, not the textbook.** The construct that fits how the application actually
  behaves beats the one that is generically correct.
- **When in doubt, fall through to the proven path.** Zero regression beats clever. Return null and
  take the known-good path rather than risk a wrong result.
- **One source of truth.** Logic lives in a single tested place, never a second inline copy.
- **Pragmatism over purity.** Apply a rule where it fits, keep the justified exception, and write
  down why.
- **Smallest step that ships, tests green at each.** Increment and verify. No large unverified
  leaps.
- **Observability is not optional.** Every subsystem stays traceable through a debug tag.

---

## Widget Structure

```
query-simple/
  src/
    config.ts              # TypeScript config interfaces
    version.ts             # Widget version number
    runtime/
      widget.tsx           # Main widget shell (class component)
      query-task.tsx        # Query orchestrator + spatial query handler
      query-task-form.tsx   # Query form UI + suggest integration
      query-result.tsx      # Results display and record management
      query-utils.ts        # SQL Optimizer, field resolution
      selection-utils.ts    # Selection propagation across data sources
      zoom-utils.ts         # Zoom-to-results with SR validation
      graphics-layer-utils.ts  # Map highlight graphics management
      execute-spatial-query.ts # Multi-layer spatial query engine
      suggest-utils.ts      # Typeahead detection, fetch, inject
      useSuggest.ts         # Suggest hook with state machine
      SuggestPopover.tsx    # Suggest dropdown component
      tabs/                 # Tab components (Query, Spatial)
      components/           # Shared UI components (ResultsModeControl)
      managers/             # Manager classes, hooks (buffer preview, etc.)
    setting/
      setting.tsx           # Widget configuration UI
      ds-conflict-guard.tsx # Output DS conflict detection + one-click fix
  tests/                    # Jest unit tests + launch config (see tests/README.md)
helper-simple/
  src/
    runtime/widget.tsx      # URL hash monitoring and widget orchestration
feed-simple/
  src/
    runtime/widget.tsx      # Feed consumer, card rendering, map sync
    setting/setting.tsx     # Feed configuration UI
    utils/                  # Feed pipeline, map interaction, layer management
  tests/                    # Jest unit tests + launch config (see tests/README.md)
shared-code/
  mapsimple-common/        # Shared components, utilities, debug logger
    token-renderer.ts       # {{field | filter}} substitution engine
    markdown-template-utils.ts  # Markdown to HTML converter, table support
    widget-config-manager.ts    # Singleton config manager
    debug-logger.ts             # Tagged logging, ?debug= parameter
```
