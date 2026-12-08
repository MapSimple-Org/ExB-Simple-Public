/**
 * shortId matching: the single place that decides whether two shortIds, or a URL
 * parameter key and a configured shortId, are the same.
 *
 * shortIds are compared ignoring letter case. Both sides are forced to the same shape
 * (lowercase) and then compared, so everything downstream keeps working with the
 * configured spelling. Only the comparison ignores case; values are never touched.
 *
 * Used by QuerySimple (URL consumption, hash removal, query selection) and HelperSimple
 * (URL monitoring). Do not compare shortIds with === or URLSearchParams.has/get; use
 * these functions.
 *
 * @since 1.20.0-r028.169
 */

/**
 * Force a shortId into the comparison shape. toLowerCase, not toLocaleLowerCase, so the
 * result does not depend on the browser locale (the Turkish dotless i).
 */
function toComparisonShape (value: string): string {
  return value.toLowerCase()
}

/**
 * True when both values are non-empty strings that are equal ignoring letter case.
 * Whitespace is significant (settings trims on save). Never throws.
 */
export function doesShortIdMatch (a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  if (a === '' || b === '') return false
  return toComparisonShape(a) === toComparisonShape(b)
}

/**
 * The keys of `params`, exactly as written in the URL, that match `shortId` ignoring
 * case. URL order, no repeats. URLSearchParams has no case-insensitive lookup, so callers
 * that need the value or need to delete the parameter use the key returned here.
 */
export function findShortIdParamKeys (params: URLSearchParams, shortId: string): string[] {
  const keys: string[] = []
  if (!params || typeof shortId !== 'string' || shortId === '') return keys

  params.forEach((_value, key) => {
    if (doesShortIdMatch(key, shortId) && !keys.includes(key)) {
      keys.push(key)
    }
  })

  return keys
}

/**
 * True when `value` is a non-empty shortId that matches, ignoring case, any entry of
 * `otherShortIds`. Backs the settings warning for a duplicate Short ID.
 */
export function isDuplicateShortId (value: unknown, otherShortIds: Array<string | null | undefined>): boolean {
  if (typeof value !== 'string' || value === '') return false
  if (!otherShortIds?.length) return false
  return otherShortIds.some(other => doesShortIdMatch(value, other))
}
