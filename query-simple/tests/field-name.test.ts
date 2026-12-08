// Cold-room acceptance tests for docs/specs/TEXT_CASE_DETECTION_BRIEF.md.
// Authored from the brief only. Do not edit to make them pass.

import { isValidFieldName } from '../src/runtime/field-name'
import { isValidFieldName as isValidFieldNameFromSuggest } from '../src/runtime/suggest-utils'

describe('TD-60 isValidFieldName (D2)', () => {
  const valid = ['NAME', '_x', 'a1', 'owner.NAME']
  const invalid: any[] = ['', null, undefined, '1X', 'a-b', 'a b', "a'b", 'a;b', 'a(b)', 'a--b', 'É']

  it.each(valid.map((v) => [v]))('TD-60 %p is valid', (name) => {
    expect(isValidFieldName(name)).toBe(true)
  })

  it.each(invalid.map((v) => [v]))('TD-60 %p is not valid', (name) => {
    expect(isValidFieldName(name)).toBe(false)
  })
})

describe('TD-61 suggest-utils still exports the same function (D2)', () => {
  it('TD-61 the export from suggest-utils is the identical function', () => {
    expect(typeof isValidFieldNameFromSuggest).toBe('function')
    expect(isValidFieldNameFromSuggest).toBe(isValidFieldName)
  })
})
