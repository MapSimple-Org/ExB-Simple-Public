import {
  doesShortIdMatch,
  findShortIdParamKeys,
  isDuplicateShortId
} from '../short-id-utils'

// Cold-room acceptance tests for the shortId case-insensitive match helpers.
// Written from docs/specs/SHORTID_CASE_BRIEF.md (P1, P6, P8) and the packet signatures only.

describe('doesShortIdMatch (P6)', () => {
  it('matches identical strings', () => {
    expect(doesShortIdMatch('pin', 'pin')).toBe(true)
  })

  it('matches across letter case in both directions', () => {
    expect(doesShortIdMatch('pin', 'PIN')).toBe(true)
    expect(doesShortIdMatch('PIN', 'pin')).toBe(true)
    expect(doesShortIdMatch('Pin', 'pIN')).toBe(true)
  })

  it('matches the guide example PIN_SEARCH vs pin_search', () => {
    expect(doesShortIdMatch('PIN_SEARCH', 'pin_search')).toBe(true)
  })

  it('does not match different strings', () => {
    expect(doesShortIdMatch('pin', 'pins')).toBe(false)
    expect(doesShortIdMatch('pin', 'addr')).toBe(false)
  })

  it('treats whitespace as significant (no trimming)', () => {
    expect(doesShortIdMatch(' pin', 'pin')).toBe(false)
    expect(doesShortIdMatch('pin ', 'pin')).toBe(false)
    expect(doesShortIdMatch('pin', ' PIN')).toBe(false)
    expect(doesShortIdMatch(' pin', ' PIN')).toBe(true)
  })

  it('is false when either side is empty, including both empty', () => {
    expect(doesShortIdMatch('', 'pin')).toBe(false)
    expect(doesShortIdMatch('pin', '')).toBe(false)
    expect(doesShortIdMatch('', '')).toBe(false)
  })

  it('is false for null and undefined without throwing', () => {
    expect(() => doesShortIdMatch(null, 'pin')).not.toThrow()
    expect(doesShortIdMatch(null, 'pin')).toBe(false)
    expect(doesShortIdMatch('pin', null)).toBe(false)
    expect(doesShortIdMatch(undefined, 'pin')).toBe(false)
    expect(doesShortIdMatch('pin', undefined)).toBe(false)
    expect(doesShortIdMatch(null, null)).toBe(false)
    expect(doesShortIdMatch(undefined, undefined)).toBe(false)
    expect(doesShortIdMatch(null, undefined)).toBe(false)
  })

  it('is false for non-string input without throwing', () => {
    expect(() => doesShortIdMatch(1, 1)).not.toThrow()
    expect(doesShortIdMatch(1, 1)).toBe(false)
    expect(doesShortIdMatch(123, '123')).toBe(false)
    expect(doesShortIdMatch('123', 123)).toBe(false)
    expect(doesShortIdMatch({}, {})).toBe(false)
    expect(doesShortIdMatch([], [])).toBe(false)
    expect(doesShortIdMatch(true, true)).toBe(false)
    expect(doesShortIdMatch(['pin'], 'pin')).toBe(false)
  })

  it('never throws and gives no false match for non-ASCII letters', () => {
    expect(() => doesShortIdMatch('İ', 'i')).not.toThrow()
    expect(doesShortIdMatch('İ', 'i')).toBe(false)
    expect(doesShortIdMatch('i', 'İ')).toBe(false)
    expect(doesShortIdMatch('ı', 'I')).toBe(false)
    expect(doesShortIdMatch('ß', 'SS')).toBe(false)
  })

  it('matches identical non-ASCII strings and plain-lowercase pairs', () => {
    expect(doesShortIdMatch('İ', 'İ')).toBe(true)
    expect(doesShortIdMatch('É', 'é')).toBe(true)
    expect(doesShortIdMatch('straße', 'STRAßE')).toBe(true)
  })
})

describe('findShortIdParamKeys (P1, P2, P5 support)', () => {
  it('returns the matching key exactly as written', () => {
    expect(findShortIdParamKeys(new URLSearchParams('PIN=1'), 'pin')).toEqual(['PIN'])
    expect(findShortIdParamKeys(new URLSearchParams('Pin=1'), 'pin')).toEqual(['Pin'])
    expect(findShortIdParamKeys(new URLSearchParams('pin=1'), 'PIN')).toEqual(['pin'])
  })

  it('returns an exact-case match as written', () => {
    expect(findShortIdParamKeys(new URLSearchParams('pin=1'), 'pin')).toEqual(['pin'])
  })

  it('returns all case variants in URL order', () => {
    expect(findShortIdParamKeys(new URLSearchParams('pin=1&PIN=2'), 'pin')).toEqual(['pin', 'PIN'])
    expect(findShortIdParamKeys(new URLSearchParams('PIN=2&pin=1&Pin=3'), 'pin')).toEqual(['PIN', 'pin', 'Pin'])
  })

  it('does not repeat a key that appears more than once', () => {
    expect(findShortIdParamKeys(new URLSearchParams('pin=1&pin=2'), 'pin')).toEqual(['pin'])
    expect(findShortIdParamKeys(new URLSearchParams('pin=1&PIN=2&pin=3'), 'pin')).toEqual(['pin', 'PIN'])
  })

  it('ignores keys that do not match and keeps URL order around them', () => {
    expect(findShortIdParamKeys(new URLSearchParams('x=1&PIN=2&debug=1&pin=3'), 'pin')).toEqual(['PIN', 'pin'])
  })

  it('returns [] when nothing matches', () => {
    expect(findShortIdParamKeys(new URLSearchParams('x=1&debug=1'), 'pin')).toEqual([])
    expect(findShortIdParamKeys(new URLSearchParams('pins=1'), 'pin')).toEqual([])
  })

  it('returns [] for empty params', () => {
    expect(findShortIdParamKeys(new URLSearchParams(''), 'pin')).toEqual([])
  })

  it('returns [] when shortId is empty, null, or undefined', () => {
    const params = new URLSearchParams('pin=1&=2')
    expect(findShortIdParamKeys(params, '')).toEqual([])
    expect(findShortIdParamKeys(params, null as any)).toEqual([])
    expect(findShortIdParamKeys(params, undefined as any)).toEqual([])
  })

  it('does not trim the shortId', () => {
    expect(findShortIdParamKeys(new URLSearchParams('pin=1'), ' pin')).toEqual([])
  })

  it('finds keys with an empty value (#PIN= and #PIN)', () => {
    expect(findShortIdParamKeys(new URLSearchParams('PIN='), 'pin')).toEqual(['PIN'])
    expect(findShortIdParamKeys(new URLSearchParams('PIN'), 'pin')).toEqual(['PIN'])
  })

  it('does not throw or falsely match non-ASCII keys', () => {
    const params = new URLSearchParams('İ=1')
    expect(() => findShortIdParamKeys(params, 'i')).not.toThrow()
    expect(findShortIdParamKeys(params, 'i')).toEqual([])
    expect(findShortIdParamKeys(params, 'İ')).toEqual(['İ'])
  })
})

describe('isDuplicateShortId (P8 rule)', () => {
  it('is true for an exact duplicate', () => {
    expect(isDuplicateShortId('pin', ['pin'])).toBe(true)
  })

  it('is true for a case-variant duplicate', () => {
    expect(isDuplicateShortId('PIN', ['pin'])).toBe(true)
    expect(isDuplicateShortId('pin_search', ['PIN_SEARCH'])).toBe(true)
  })

  it('is true when the match is anywhere in the list', () => {
    expect(isDuplicateShortId('PIN', ['addr', 'parcel', 'pin'])).toBe(true)
    expect(isDuplicateShortId('PIN', ['addr', null, undefined, '', 'Pin'])).toBe(true)
  })

  it('is false for a unique value', () => {
    expect(isDuplicateShortId('addr', ['pin', 'parcel'])).toBe(false)
    expect(isDuplicateShortId('pin', ['pins'])).toBe(false)
  })

  it('is false for an empty, null, or undefined value', () => {
    expect(isDuplicateShortId('', ['pin', ''])).toBe(false)
    expect(isDuplicateShortId(null, ['pin', null])).toBe(false)
    expect(isDuplicateShortId(undefined, ['pin'])).toBe(false)
  })

  it('is false for a non-string value without throwing', () => {
    expect(() => isDuplicateShortId(5, ['5'])).not.toThrow()
    expect(isDuplicateShortId(5, ['5'])).toBe(false)
  })

  it('is false for an empty list', () => {
    expect(isDuplicateShortId('pin', [])).toBe(false)
  })

  it('is false for a list of only empty or null entries', () => {
    expect(isDuplicateShortId('pin', ['', null, undefined])).toBe(false)
  })

  it('does not treat an empty value as duplicating an empty entry', () => {
    expect(isDuplicateShortId('', [''])).toBe(false)
  })

  it('does not throw on non-ASCII values and gives no false match', () => {
    expect(() => isDuplicateShortId('İ', ['i'])).not.toThrow()
    expect(isDuplicateShortId('İ', ['i'])).toBe(false)
    expect(isDuplicateShortId('İ', ['İ'])).toBe(true)
  })
})
