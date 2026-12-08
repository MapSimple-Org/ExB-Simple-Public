# FLOW-17: Export (CSV, GeoJSON, JSON)

Export delivers the current result set to the user's machine as a file. It is a results-menu
action, not an Experience Builder DataAction: the widget converts records locally in the browser
and triggers a download. Esri's built-in export DataActions are not used on this path.

## Entry point

| Trigger | Where | What |
|---|---|---|
| Results menu, Download submenu: CSV / GeoJSON / JSON | `runtime/results-menu.tsx` (handleExportCSVClick, handleExportGeoJSONClick, handleExportJSONClick) | each calls `handleExportFormat(dataSets, formatKey, closeMenus)` |
| Menu rendered by | `runtime/query-result.tsx` | supplies `dataSets` (one DataRecordSet per source layer) and the menu props |

## Call chain

```
User clicks CSV / GeoJSON / JSON            <- results-menu.tsx
  handleExportFormat(dataSets, key, onComplete)   <- utils/export-utils.ts
    EXPORT_FORMATS[key]                     format config: extension, zipName, returnGeometry, converter
    onComplete()                            closes both menus before the async work
    validDataSets = dataSets with records and a dataSource
    if ONE source:
      fetchFullRecords(ds.dataSource, ds.records, returnGeometry, KEY)
        objectIdField from layer definition, else layer.objectIdField, else OBJECTID
        where = "<objectIdField> IN (<ids joined by comma>)"     ids = feature.attributes[objectIdField], nulls dropped
        dataSource.query(where, returnGeometry, notAddFieldsToClient, outFields ['*'])
        on error: fall back to the in-memory records
        fieldSchema = dataSource.getSchema().fields
      getOrderedFieldsWithAliases(records, ds.fields, fieldSchema)   priority fields first, internal __ fields dropped
      converter(records, fieldMapping)      convertToCSV | convertToGeoJSON | convertToJSON -> Blob
      downloadBlob(blob, getQueryExportName(ds) + "." + extension)     name is "Query-" + sanitized label; object URL, anchor element, click, revoke URL
    if MANY sources:
      same per source, each file added to a JSZip, zip.generateAsync -> downloadBlob(zipName)
```

## Branches

- Format: `csv` (no geometry) | `geojson` (geometry re-fetched, converted by esriGeometryToGeoJSON) | `json` (no geometry).
- Source count: one source downloads a single file; several sources download one zip with a file per source.
- Re-fetch failure: `fetchFullRecords` logs the error and exports the records already in memory (fewer fields).
- Empty: no valid data sets logs `-skipped` and returns; converters return an empty document for zero records.

## Data boundaries on this path (for the review)

- **Feature attribute values enter exported text.** `escapeCSVValue` quotes commas, quotes and newlines only; it does not neutralize a leading `=`, `+`, `-` or `@`, which spreadsheet applications treat as a formula. GeoJSON and JSON go through `JSON.stringify`.
- **Record ids from attributes enter a WHERE clause** by string concatenation before being sent to the service. ObjectIDs are service-typed integers, but no runtime check is applied here.
- **`outFields: ['*']` on the re-fetch**: export deliberately ships every field of the layer, not only the displayed fields. This bypasses the attribute-stripping practice by design.
- **File name**: `Query-` prefix plus `searchAlias` / `queryName` / layer label through `sanitizeFilename`, which removes every character outside `[a-zA-Z0-9\s\-_]`, collapses whitespace runs to `_`, truncates to 50 characters, and falls back to `results` when nothing is left.

### CSV writer and re-query facts

| Item | What the code does | Anchor (c8a281d) |
|---|---|---|
| Quoting rule | A cell is wrapped in double quotes only when it contains `,`, `"`, `\n`, or `\r`; inner `"` is doubled. Other cells are written verbatim after `String(value)`; null and undefined become empty strings | `export-utils.ts:77-84` |
| Leading `=` `+` `-` `@` | No branch in `escapeCSVValue` inspects the first character; such cells are written verbatim unless they also contain one of the four quoted characters | `export-utils.ts:77-84` |
| Header cells | Aliases pass through the same `escapeCSVValue` | `export-utils.ts:216-218` |
| Trimming | `trimValue` trims string cells before escaping | `export-utils.ts:87-92`, `export-utils.ts:224` |
| Row separator and type | Header and rows joined with `\r\n`; Blob type `text/csv;charset=utf-8`; no BOM | `export-utils.ts:227-228` |
| Download trigger | `URL.createObjectURL(blob)`, anchor element with `href` and `download` set, appended to body, `click()`, removed, `URL.revokeObjectURL(url)` | `export-utils.ts:66-75` |
| `objectIdField` | `getLayerDefinition?.()?.objectIdField`, else `layer?.objectIdField`, else the literal `'OBJECTID'` | `export-utils.ts:162-165` |
| `recordIds` | `records.map(r => r.feature?.attributes?.[objectIdField]).filter(id => id != null)` | `export-utils.ts:167-170` |
| WHERE clause | `` `${objectIdField} IN (${recordIds.join(',')})` ``; values interpolated with no quoting or numeric coercion | `export-utils.ts:173` |
- **External dependency**: `jszip`, resolved from the Experience Builder client's `node_modules` (the widget has no package.json). Verify in Phase 2.2.

## Not on this path

`data-actions/export-action.tsx` wraps Esri's built-in export DataActions (ExportCSV, ExportGeoJson, ExportShp, ...). It has no importers and no callers; the results menu never reached it. Removed in r028.162.

## Debug

`?debug=DATA-ACTION`: `export-unknownFormat` (unrecognised format key, logged before `onComplete()` and the function returns); `resultsMenu-export<KEY>-clicked`, `-skipped`, `-addedToZip`, `-complete`, `-error`; `export<KEY>-fetchFullRecords-start`, `-success`, `-fallback`.

## Corrections applied 2026-09-12 (flow drift verification)

Drift corrections 2026-09-12 (review), no code change. Anchors re-read from the working tree, which `git diff --stat c8a281d` shows byte-identical to c8a281d for the files on this path.

- Call chain, `objectIdField`: the doc said "from layer definition (fallback OBJECTID)". The code tries `getLayerDefinition?.()?.objectIdField`, then `layer?.objectIdField`, then `'OBJECTID'`. `widgets/query-simple/src/utils/export-utils.ts:162-165`. Drift report section 1, doc line 24 row.
- Data boundaries, `sanitizeFilename`: the doc said "non-alphanumerics stripped, 50 chars". The code keeps `a-zA-Z0-9`, whitespace, `-` and `_`, collapses whitespace runs to `_`, truncates to 50, and falls back to `'results'` when the result is empty. `widgets/query-simple/src/utils/export-utils.ts:51-56`. Drift report section 1, doc line 48 row.
- Call chain and Data boundaries, file name prefix: the doc did not mention the fixed `Query-` prefix. `getQueryExportName` returns `` `Query-${sanitizeFilename(nameLabel)}` `` and the download name is `` `${getQueryExportName(ds)}.${format.extension}` ``. `widgets/query-simple/src/utils/export-utils.ts:58-64`, `widgets/query-simple/src/utils/export-utils.ts:395`. Drift report section 1, doc line 48 (implied by line 31) row.
- Debug: the doc's DATA-ACTION list omitted `export-unknownFormat`, logged when `EXPORT_FORMATS[formatKey]` is undefined. `widgets/query-simple/src/utils/export-utils.ts:359-366`. Drift report section 1, doc line 57 (omission) row.
- Added the "CSV writer and re-query facts" table (no first-character neutralization in `escapeCSVValue` at `export-utils.ts:77-84`; download via `createObjectURL` plus anchor click at `export-utils.ts:66-75`; `recordIds` from `feature.attributes[objectIdField]` at `export-utils.ts:167-170`; `objectIdField` chain at `export-utils.ts:162-165`). Drift report section 2, "CSV writer specifics" and "Re-query near EU:173" tables.

## Files on this path (review index, regenerated 2026-09-12 from flow-drift/FLOW-17.md section 5)

Regenerated for the 2026-09 AI code review from the files the drift-verification agent actually followed into while checking this document against head c9ab15d (its report, section 5, "followed into" and "reached that the index lacks" lists; entries the agent marked never reached are excluded). The earlier r028.161 index was built by an import-hop grep and over-named files. A file listed here was read on this path; it is not a claim that a walk sheet has covered it.

| File | Lines |
|---|---|
| `widgets/query-simple/src/config.ts` | 290 |
| `widgets/query-simple/src/data-actions/index.tsx` | 44 |
| `widgets/query-simple/src/runtime/query-result.tsx` | 1394 |
| `widgets/query-simple/src/runtime/query-task.tsx` | 1999 |
| `widgets/query-simple/src/runtime/results-menu.tsx` | 248 |
| `widgets/query-simple/src/utils/export-utils.ts` | 444 |
| `widgets/query-simple/src/version.ts` | 18 |
| `widgets/query-simple/tests/export-utils.test.ts` | 344 |
| `widgets/shared-code/mapsimple-common/debug-logger.ts` | 245 |

Names in the report not resolved to a scope file: `/Users/adamcabrera/Dev/arcgis-experience-builder-1.20/client/node_modules/jszip/package.json`, `widgets/query-simple/manifest.json`
