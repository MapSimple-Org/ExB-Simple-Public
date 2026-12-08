/**
 * field-name.ts - the one test for "is this a plain SQL field name".
 *
 * r028.171 (docs/specs/TEXT_CASE_DETECTION_BRIEF.md, ruling F7): moved here from
 * suggest-utils.ts, which re-exports it, so the typeahead and the text case check
 * share one predicate. Pure, no imports.
 *
 * Any path that places a field name in a clause it builds itself (the typeahead
 * lookups, the text case check) must pass the name through this first.
 */
const RE_VALID_FIELD_NAME = /^[A-Za-z_][\w.]*$/

/** Returns true if the name is a valid SQL identifier (safe for interpolation). */
export function isValidFieldName (name: string | null | undefined): boolean {
  return !!name && RE_VALID_FIELD_NAME.test(name)
}
