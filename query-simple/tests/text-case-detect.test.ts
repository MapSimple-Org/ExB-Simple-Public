// Cold-room acceptance tests for docs/specs/TEXT_CASE_DETECTION_BRIEF.md.
// Authored from the brief only. Do not edit to make them pass.

import { Immutable } from 'jimu-core'
import {
  buildCaseCheckWheres,
  classifyFieldCase,
  fittingModes,
  fieldsToCheck,
  detectTextCase,
  adviseTextCase,
  makeCheckKey,
  createCountCache,
  countQueriesWithoutSavedMode,
  selectQueriesToSwitch,
  applyModesToQueries
} from '../src/runtime/text-case-detect'
import type { DetectResult, FieldCaseResult, Advice } from '../src/runtime/text-case-detect'

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------

const notUpperOf = (f: string): string => `${f} <> UPPER(${f})`
const notLowerOf = (f: string): string => `${f} <> LOWER(${f})`
const hasValuesOf = (f: string): string => `${f} IS NOT NULL`

/**
 * A fake count function answering from a table of [notUpper, notLower, hasValues?] per field.
 * hasValues defaults to 100. Clause text is written out here, not taken from the module.
 */
function tableCount (rows: Record<string, [number, number, number?]>): jest.Mock<Promise<number>, [string]> {
  return jest.fn(async (where: string): Promise<number> => {
    for (const f of Object.keys(rows)) {
      if (where === notUpperOf(f)) return rows[f][0]
      if (where === notLowerOf(f)) return rows[f][1]
      if (where === hasValuesOf(f)) return rows[f][2] ?? 100
    }
    throw new Error('unexpected where: ' + where)
  })
}

const fr = (field: string, upperFits: boolean | null, lowerFits: boolean | null): FieldCaseResult =>
  ({ field, upperFits, lowerFits })

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

// ExB SqlExpression helpers
const single = (jimuFieldName: string, operator: string, extra: any = {}): any => ({
  type: 'SINGLE',
  operator,
  jimuFieldName,
  valueOptions: { value: 'x' },
  ...extra
})
const set = (...parts: any[]): any => ({ type: 'SET', parts })
const expr = (...parts: any[]): any => ({ sql: 'x', parts })

const STR = (name: string): any => ({ name, type: 'STRING' })

// ---------------------------------------------------------------------
// D1
// ---------------------------------------------------------------------

describe('TD-01 buildCaseCheckWheres builds the three exact clauses (D1)', () => {
  it('TD-01 RANGE_NAME gives the exact clause text', () => {
    expect(buildCaseCheckWheres('RANGE_NAME')).toEqual({
      notUpper: 'RANGE_NAME <> UPPER(RANGE_NAME)',
      notLower: 'RANGE_NAME <> LOWER(RANGE_NAME)',
      hasValues: 'RANGE_NAME IS NOT NULL'
    })
  })

  it('TD-01 a dotted name is used as given', () => {
    expect(buildCaseCheckWheres('owner.NAME')).toEqual({
      notUpper: 'owner.NAME <> UPPER(owner.NAME)',
      notLower: 'owner.NAME <> LOWER(owner.NAME)',
      hasValues: 'owner.NAME IS NOT NULL'
    })
  })

  it('TD-01 hasValues is "is not null", not "is not empty"', () => {
    const w = buildCaseCheckWheres('F')
    expect(w?.hasValues).toBe('F IS NOT NULL')
  })
})

describe('TD-02 buildCaseCheckWheres returns null for an invalid name (D1, D2)', () => {
  const invalid: any[] = ['', null, undefined, '1X', 'a-b', 'a b', "a'b", 'a;b', 'a(b)', 'a--b', 'É']
  it.each(invalid.map((v) => [v]))('TD-02 %p gives null', (name) => {
    expect(buildCaseCheckWheres(name)).toBeNull()
  })
})

// ---------------------------------------------------------------------
// D3
// ---------------------------------------------------------------------

describe('TD-03 classifyFieldCase: a count above 0 makes that fit false (D3)', () => {
  it('TD-03 mixed data (both counts above 0) gives both false', () => {
    expect(classifyFieldCase('RANGE_NAME', { notUpper: 15, notLower: 15 })).toMatchObject({
      field: 'RANGE_NAME',
      upperFits: false,
      lowerFits: false
    })
  })

  it('TD-03 hasValues is ignored when a count is above 0', () => {
    expect(classifyFieldCase('F', { notUpper: 1, notLower: 1, hasValues: 0 })).toMatchObject({
      upperFits: false,
      lowerFits: false
    })
  })

  it('TD-03 notUpper above 0 alone makes upperFits false and leaves lowerFits true', () => {
    expect(classifyFieldCase('F', { notUpper: 4, notLower: 0 })).toMatchObject({
      upperFits: false,
      lowerFits: true
    })
  })
})

describe('TD-04 classifyFieldCase: both counts 0 depends on hasValues (D3)', () => {
  it('TD-04 hasValues above 0 gives both true', () => {
    expect(classifyFieldCase('F', { notUpper: 0, notLower: 0, hasValues: 637000 })).toMatchObject({
      upperFits: true,
      lowerFits: true
    })
  })

  it('TD-04 hasValues 0 gives both null', () => {
    expect(classifyFieldCase('F', { notUpper: 0, notLower: 0, hasValues: 0 })).toMatchObject({
      upperFits: null,
      lowerFits: null
    })
  })

  it('TD-04 hasValues missing gives both true', () => {
    expect(classifyFieldCase('F', { notUpper: 0, notLower: 0 })).toMatchObject({
      upperFits: true,
      lowerFits: true
    })
  })
})

describe('TD-05 classifyFieldCase: one-sided data (D3)', () => {
  it('TD-05 uppercase-only data (notUpper 0, notLower above 0) gives upper true, lower false', () => {
    expect(classifyFieldCase('F', { notUpper: 0, notLower: 12 })).toMatchObject({
      upperFits: true,
      lowerFits: false
    })
  })

  it('TD-05 lowercase-only data (notUpper above 0, notLower 0) gives upper false, lower true', () => {
    expect(classifyFieldCase('F', { notUpper: 12, notLower: 0 })).toMatchObject({
      upperFits: false,
      lowerFits: true
    })
  })

  it('TD-05 the field name is carried into the verdict', () => {
    expect(classifyFieldCase('PROP_NAME', { notUpper: 0, notLower: 1 }).field).toBe('PROP_NAME')
  })
})

// ---------------------------------------------------------------------
// D4
// ---------------------------------------------------------------------

describe('TD-06 fittingModes: no evidence (D4)', () => {
  it('TD-06 no fields gives no-evidence and empty fits', () => {
    expect(fittingModes([])).toEqual({ status: 'no-evidence', fits: [] })
  })

  it('TD-06 one all-null field gives no-evidence and empty fits', () => {
    expect(fittingModes([fr('A', null, null)])).toEqual({ status: 'no-evidence', fits: [] })
  })

  it('TD-06 several all-null fields give no-evidence and empty fits', () => {
    expect(fittingModes([fr('A', null, null), fr('B', null, null)])).toEqual({
      status: 'no-evidence',
      fits: []
    })
  })
})

describe('TD-07 fittingModes: fits for combinations, in order mixed, upper, lower (D4)', () => {
  it('TD-07 one field, both fit', () => {
    expect(fittingModes([fr('A', true, true)])).toEqual({ status: 'checked', fits: ['mixed', 'upper', 'lower'] })
  })

  it('TD-07 one field, only upper fits', () => {
    expect(fittingModes([fr('A', true, false)])).toEqual({ status: 'checked', fits: ['mixed', 'upper'] })
  })

  it('TD-07 one field, only lower fits', () => {
    expect(fittingModes([fr('A', false, true)])).toEqual({ status: 'checked', fits: ['mixed', 'lower'] })
  })

  it('TD-07 one field, neither fits', () => {
    expect(fittingModes([fr('A', false, false)])).toEqual({ status: 'checked', fits: ['mixed'] })
  })

  it('TD-07 two fields that both fit both', () => {
    expect(fittingModes([fr('A', true, true), fr('B', true, true)])).toEqual({
      status: 'checked',
      fits: ['mixed', 'upper', 'lower']
    })
  })

  it('TD-07 two fields, one rules out lower', () => {
    expect(fittingModes([fr('A', true, true), fr('B', true, false)])).toEqual({
      status: 'checked',
      fits: ['mixed', 'upper']
    })
  })

  it('TD-07 two fields, one rules out upper', () => {
    expect(fittingModes([fr('A', true, true), fr('B', false, true)])).toEqual({
      status: 'checked',
      fits: ['mixed', 'lower']
    })
  })

  it('TD-07 two fields that rule out different modes leave only mixed', () => {
    expect(fittingModes([fr('A', true, false), fr('B', false, true)])).toEqual({
      status: 'checked',
      fits: ['mixed']
    })
  })

  it('TD-07 a null-fit field rules nothing out', () => {
    expect(fittingModes([fr('A', null, null), fr('B', true, true)])).toEqual({
      status: 'checked',
      fits: ['mixed', 'upper', 'lower']
    })
    expect(fittingModes([fr('A', null, null), fr('B', false, true)])).toEqual({
      status: 'checked',
      fits: ['mixed', 'lower']
    })
  })

  it('TD-07 the order of fields does not change the order of fits', () => {
    const a = fittingModes([fr('A', true, false), fr('B', true, true)])
    const b = fittingModes([fr('B', true, true), fr('A', true, false)])
    expect(a).toEqual(b)
    expect(a.fits).toEqual(['mixed', 'upper'])
  })
})

// ---------------------------------------------------------------------
// D5
// ---------------------------------------------------------------------

describe('TD-08 fieldsToCheck: which operators count (D5)', () => {
  const schema = {
    JN: STR('SVC_N'),
    JNUM: { name: 'SVC_NUM', type: 'NUMBER' },
    JDATE: { name: 'SVC_DATE', type: 'DATE' }
  }

  it.each([
    ['STRING_OPERATOR_IS'],
    ['STRING_OPERATOR_STARTS_WITH'],
    ['STRING_OPERATOR_ENDS_WITH'],
    ['STRING_OPERATOR_CONTAINS']
  ])('TD-08 %s is included', (op) => {
    expect(fieldsToCheck(expr(single('JN', op)), schema)).toEqual(['SVC_N'])
  })

  it.each([
    ['STRING_OPERATOR_IS_ANY_OF'],
    ['STRING_OPERATOR_IS_NOT'],
    ['STRING_OPERATOR_DOES_NOT_CONTAIN']
  ])('TD-08 %s is not included', (op) => {
    expect(fieldsToCheck(expr(single('JN', op)), schema)).toEqual([])
  })

  it('TD-08 a number clause is not included', () => {
    expect(fieldsToCheck(expr(single('JNUM', 'NUMBER_OPERATOR_IS')), schema)).toEqual([])
  })

  it('TD-08 a date clause is not included', () => {
    expect(fieldsToCheck(expr(single('JDATE', 'DATE_OPERATOR_IS_ON')), schema)).toEqual([])
  })

  it('TD-08 a string operator on a field whose schema type is not STRING is not included', () => {
    expect(fieldsToCheck(expr(single('JNUM', 'STRING_OPERATOR_IS')), schema)).toEqual([])
  })

  it('TD-08 only the included clauses contribute in a mixed expression', () => {
    const e = expr(
      single('JN', 'STRING_OPERATOR_IS_ANY_OF'),
      single('JNUM', 'NUMBER_OPERATOR_IS'),
      single('JDATE', 'DATE_OPERATOR_IS_ON'),
      single('JN', 'STRING_OPERATOR_CONTAINS')
    )
    expect(fieldsToCheck(e, schema)).toEqual(['SVC_N'])
  })
})

describe('TD-09 fieldsToCheck: case sensitive clauses (D5)', () => {
  const schema = { A: STR('SVC_A'), B: STR('SVC_B') }

  it('TD-09 a caseSensitive: true clause is left out', () => {
    expect(fieldsToCheck(expr(single('A', 'STRING_OPERATOR_IS', { caseSensitive: true })), schema)).toEqual([])
  })

  it('TD-09 caseSensitive: false and absent are included', () => {
    const e = expr(
      single('A', 'STRING_OPERATOR_IS', { caseSensitive: false }),
      single('B', 'STRING_OPERATOR_CONTAINS')
    )
    expect(fieldsToCheck(e, schema)).toEqual(['SVC_A', 'SVC_B'])
  })

  it('TD-09 the same field in another, not case sensitive, clause still counts', () => {
    const e = expr(
      single('A', 'STRING_OPERATOR_IS', { caseSensitive: true }),
      single('A', 'STRING_OPERATOR_STARTS_WITH')
    )
    expect(fieldsToCheck(e, schema)).toEqual(['SVC_A'])
  })

  it('TD-09 a field with only case sensitive clauses is absent while another field is present', () => {
    const e = expr(
      single('A', 'STRING_OPERATOR_IS', { caseSensitive: true }),
      single('B', 'STRING_OPERATOR_IS')
    )
    expect(fieldsToCheck(e, schema)).toEqual(['SVC_B'])
  })
})

describe('TD-10 fieldsToCheck: service names come from the schema (D5)', () => {
  it('TD-10 returns schemaFields[jimu].name, not the jimu name', () => {
    const e = expr(single('jimu_range_name', 'STRING_OPERATOR_IS'))
    expect(fieldsToCheck(e, { jimu_range_name: STR('RANGE_NAME') })).toEqual(['RANGE_NAME'])
  })

  it('TD-10 a field missing from the schema is left out', () => {
    const e = expr(single('GONE', 'STRING_OPERATOR_IS'), single('A', 'STRING_OPERATOR_IS'))
    expect(fieldsToCheck(e, { A: STR('SVC_A') })).toEqual(['SVC_A'])
  })

  it('TD-10 a schema entry with no name is left out', () => {
    const e = expr(single('NONAME', 'STRING_OPERATOR_IS'), single('A', 'STRING_OPERATOR_IS'))
    expect(fieldsToCheck(e, { NONAME: { type: 'STRING' }, A: STR('SVC_A') })).toEqual(['SVC_A'])
  })

  it('TD-10 a schema entry with no type is left out', () => {
    const e = expr(single('NOTYPE', 'STRING_OPERATOR_IS'), single('A', 'STRING_OPERATOR_IS'))
    expect(fieldsToCheck(e, { NOTYPE: { name: 'SVC_NOTYPE' }, A: STR('SVC_A') })).toEqual(['SVC_A'])
  })
})

describe('TD-11 fieldsToCheck: nested sets, once each, first-seen order (D5)', () => {
  const schema = { A: STR('SVC_A'), B: STR('SVC_B'), C: STR('SVC_C') }

  it('TD-11 clauses inside a set are read', () => {
    const e = expr(set(single('A', 'STRING_OPERATOR_IS')))
    expect(fieldsToCheck(e, schema)).toEqual(['SVC_A'])
  })

  it('TD-11 clauses inside a set inside a set are read', () => {
    const e = expr(set(set(single('C', 'STRING_OPERATOR_CONTAINS'))))
    expect(fieldsToCheck(e, schema)).toEqual(['SVC_C'])
  })

  it('TD-11 each name appears once, in first-seen order', () => {
    const e = expr(
      single('B', 'STRING_OPERATOR_IS'),
      set(single('A', 'STRING_OPERATOR_STARTS_WITH'), single('B', 'STRING_OPERATOR_ENDS_WITH')),
      single('C', 'STRING_OPERATOR_CONTAINS'),
      set(set(single('A', 'STRING_OPERATOR_IS')))
    )
    expect(fieldsToCheck(e, schema)).toEqual(['SVC_B', 'SVC_A', 'SVC_C'])
  })

  it('TD-11 two jimu names for one service name appear once', () => {
    const e = expr(single('X1', 'STRING_OPERATOR_IS'), single('X2', 'STRING_OPERATOR_IS'))
    expect(fieldsToCheck(e, { X1: STR('SAME'), X2: STR('SAME') })).toEqual(['SAME'])
  })
})

describe('TD-12 fieldsToCheck: bad input gives [] and never throws (D5)', () => {
  const schema = { A: STR('SVC_A') }
  const goodExpr = expr(single('A', 'STRING_OPERATOR_IS'))

  const badExprs: Array<[string, any]> = [
    ['null', null],
    ['undefined', undefined],
    ['an empty object', {}],
    ['empty parts', { parts: [] }],
    ['parts not an array', { parts: 'x' }],
    ['a number', 42],
    ['a string', 'x'],
    ['an array', []],
    ['a part that is null', { parts: [null] }],
    ['a part that is a number', { parts: [7] }],
    ['a set with no parts', { parts: [{ type: 'SET' }] }]
  ]
  it.each(badExprs)('TD-12 expression %s gives []', (_label, e) => {
    expect(() => fieldsToCheck(e, schema)).not.toThrow()
    expect(fieldsToCheck(e, schema)).toEqual([])
  })

  const badSchemas: Array<[string, any]> = [
    ['null', null],
    ['undefined', undefined],
    ['a number', 5],
    ['a string', 'x'],
    ['an empty object', {}],
    ['entries that are null', { A: null }],
    ['entries that are strings', { A: 'x' }]
  ]
  it.each(badSchemas)('TD-12 schema %s gives []', (_label, s) => {
    expect(() => fieldsToCheck(goodExpr, s)).not.toThrow()
    expect(fieldsToCheck(goodExpr, s)).toEqual([])
  })

  it('TD-12 an Immutable expression and an Immutable schema work', () => {
    expect(fieldsToCheck(Immutable(goodExpr), Immutable(schema) as any)).toEqual(['SVC_A'])
  })

  it('TD-12 an Immutable expression with a plain schema works', () => {
    expect(fieldsToCheck(Immutable(goodExpr), schema)).toEqual(['SVC_A'])
  })

  it('TD-12 a plain expression with an Immutable schema works', () => {
    expect(fieldsToCheck(goodExpr, Immutable(schema) as any)).toEqual(['SVC_A'])
  })

  it('TD-12 an Immutable nested set is read', () => {
    const nested = Immutable(expr(set(single('A', 'STRING_OPERATOR_CONTAINS'))))
    expect(fieldsToCheck(nested, Immutable(schema) as any)).toEqual(['SVC_A'])
  })
})

// ---------------------------------------------------------------------
// D6
// ---------------------------------------------------------------------

describe('TD-13 detectTextCase: a layer that is not case sensitive (D6)', () => {
  it('TD-13 caseSensitive false gives not-applicable / not-case-sensitive with no request', async () => {
    const count = jest.fn()
    const r = await detectTextCase(['RANGE_NAME'], count, { caseSensitive: false })
    expect(r.status).toBe('not-applicable')
    expect(r.reason).toBe('not-case-sensitive')
    expect(r.fits).toEqual([])
    expect(count).not.toHaveBeenCalled()
  })

  it('TD-13 it wins even with no fields', async () => {
    const count = jest.fn()
    const r = await detectTextCase([], count, { caseSensitive: false })
    expect(r.status).toBe('not-applicable')
    expect(r.reason).toBe('not-case-sensitive')
    expect(count).not.toHaveBeenCalled()
  })

  it('TD-13 it wins even with an invalid field name', async () => {
    const count = jest.fn()
    const r = await detectTextCase(['bad-name'], count, { caseSensitive: false })
    expect(r.status).toBe('not-applicable')
    expect(r.reason).toBe('not-case-sensitive')
    expect(count).not.toHaveBeenCalled()
  })
})

describe('TD-14 detectTextCase: undefined and true both check (D6, F6)', () => {
  it('TD-14 caseSensitive undefined checks', async () => {
    const count = tableCount({ RANGE_NAME: [15, 15] })
    const r = await detectTextCase(['RANGE_NAME'], count, { caseSensitive: undefined })
    expect(r.status).toBe('checked')
    expect(count).toHaveBeenCalled()
  })

  it('TD-14 no options at all checks', async () => {
    const count = tableCount({ RANGE_NAME: [15, 15] })
    const r = await detectTextCase(['RANGE_NAME'], count)
    expect(r.status).toBe('checked')
    expect(count).toHaveBeenCalled()
  })

  it('TD-14 caseSensitive true checks', async () => {
    const count = tableCount({ RANGE_NAME: [15, 15] })
    const r = await detectTextCase(['RANGE_NAME'], count, { caseSensitive: true })
    expect(r.status).toBe('checked')
    expect(count).toHaveBeenCalled()
  })
})

describe('TD-15 detectTextCase: no fields (D6)', () => {
  it('TD-15 gives not-applicable / no-text-fields with no request', async () => {
    const count = jest.fn()
    const r = await detectTextCase([], count)
    expect(r.status).toBe('not-applicable')
    expect(r.reason).toBe('no-text-fields')
    expect(r.fits).toEqual([])
    expect(count).not.toHaveBeenCalled()
  })
})

describe('TD-16 detectTextCase: an invalid field name (D6)', () => {
  it('TD-16 gives failed / invalid-field with no request', async () => {
    const count = jest.fn()
    const r = await detectTextCase(['a-b'], count)
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('invalid-field')
    expect(r.fits).toEqual([])
    expect(count).not.toHaveBeenCalled()
  })

  it('TD-16 no request at all, even for valid fields beside it, in either order', async () => {
    const count1 = tableCount({ GOOD: [1, 1] })
    const r1 = await detectTextCase(['GOOD', "a'b"], count1)
    expect(r1.status).toBe('failed')
    expect(r1.reason).toBe('invalid-field')
    expect(count1).not.toHaveBeenCalled()

    const count2 = tableCount({ GOOD: [1, 1] })
    const r2 = await detectTextCase(["a'b", 'GOOD'], count2)
    expect(r2.status).toBe('failed')
    expect(r2.reason).toBe('invalid-field')
    expect(count2).not.toHaveBeenCalled()
  })

  it('TD-16 an empty string name is invalid', async () => {
    const count = jest.fn()
    const r = await detectTextCase([''], count)
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('invalid-field')
    expect(count).not.toHaveBeenCalled()
  })
})

describe('TD-17 detectTextCase: how many requests (D6, F7)', () => {
  it('TD-17 mixed data takes exactly two requests for the field', async () => {
    const count = tableCount({ RANGE_NAME: [15, 15] })
    await detectTextCase(['RANGE_NAME'], count)
    expect(count).toHaveBeenCalledTimes(2)
    const wheres = count.mock.calls.map((c) => c[0]).sort()
    expect(wheres).toEqual([notLowerOf('RANGE_NAME'), notUpperOf('RANGE_NAME')].sort())
  })

  it('TD-17 one-sided data takes two requests', async () => {
    const count = tableCount({ F: [0, 7] })
    await detectTextCase(['F'], count)
    expect(count).toHaveBeenCalledTimes(2)
  })

  it('TD-17 uniform data asks hasValues as a third request', async () => {
    const count = tableCount({ PROP_NAME: [0, 0, 50] })
    await detectTextCase(['PROP_NAME'], count)
    expect(count).toHaveBeenCalledTimes(3)
    const wheres = count.mock.calls.map((c) => c[0])
    expect(wheres).toContain(hasValuesOf('PROP_NAME'))
    expect(wheres[2]).toBe(hasValuesOf('PROP_NAME'))
  })

  it('TD-17 two fields, one mixed and one uniform, take five requests', async () => {
    const count = tableCount({ A: [3, 3], B: [0, 0, 9] })
    await detectTextCase(['A', 'B'], count)
    expect(count).toHaveBeenCalledTimes(5)
    const wheres = count.mock.calls.map((c) => c[0])
    expect(wheres).not.toContain(hasValuesOf('A'))
    expect(wheres).toContain(hasValuesOf('B'))
  })
})

describe('TD-18 detectTextCase: duplicate field names are checked once (D6)', () => {
  it('TD-18 the same name twice asks two requests and returns one verdict', async () => {
    const count = tableCount({ NAME: [4, 4] })
    const r = await detectTextCase(['NAME', 'NAME'], count)
    expect(count).toHaveBeenCalledTimes(2)
    expect(r.fields).toHaveLength(1)
    expect(r.fields[0].field).toBe('NAME')
  })

  it('TD-18 the same name three times with uniform data asks three requests', async () => {
    const count = tableCount({ NAME: [0, 0, 5] })
    await detectTextCase(['NAME', 'NAME', 'NAME'], count)
    expect(count).toHaveBeenCalledTimes(3)
  })
})

describe('TD-19 detectTextCase: results for known data (D6, F7)', () => {
  it('TD-19 Ontario RANGE_NAME (mixed case): only mixed fits', async () => {
    const count = tableCount({ RANGE_NAME: [15, 15, 15] })
    const r = await detectTextCase(['RANGE_NAME'], count)
    expect(r.status).toBe('checked')
    expect(r.fits).toEqual(['mixed'])
    expect(r.fields).toHaveLength(1)
    expect(r.fields[0]).toMatchObject({ field: 'RANGE_NAME', upperFits: false, lowerFits: false })
    expect(r.reason).toBeUndefined()
  })

  it('TD-19 King County PROP_NAME (server ignores case: 0, 0, values): every mode fits', async () => {
    const count = tableCount({ PROP_NAME: [0, 0, 637000] })
    const r = await detectTextCase(['PROP_NAME'], count)
    expect(r.status).toBe('checked')
    expect(r.fits).toEqual(['mixed', 'upper', 'lower'])
    expect(r.fields[0]).toMatchObject({ field: 'PROP_NAME', upperFits: true, lowerFits: true })
  })

  it('TD-19 Ontario RANGE_IDENT (digits: 0, 0, values): every mode fits', async () => {
    const count = tableCount({ RANGE_IDENT: [0, 0, 15] })
    const r = await detectTextCase(['RANGE_IDENT'], count)
    expect(r.status).toBe('checked')
    expect(r.fits).toEqual(['mixed', 'upper', 'lower'])
  })

  it('TD-19 an empty field (0, 0, 0) is no-evidence / no-values', async () => {
    const count = tableCount({ EMPTY: [0, 0, 0] })
    const r = await detectTextCase(['EMPTY'], count)
    expect(r.status).toBe('no-evidence')
    expect(r.reason).toBe('no-values')
    expect(r.fits).toEqual([])
    expect(r.fields[0]).toMatchObject({ field: 'EMPTY', upperFits: null, lowerFits: null })
  })

  it('TD-19 an empty field beside a mixed one does not rule anything out and does not hide the mixed one', async () => {
    const count = tableCount({ EMPTY: [0, 0, 0], RANGE_NAME: [15, 15] })
    const r = await detectTextCase(['EMPTY', 'RANGE_NAME'], count)
    expect(r.status).toBe('checked')
    expect(r.fits).toEqual(['mixed'])
  })

  it('TD-19 uppercase-only data: mixed and upper fit', async () => {
    const count = tableCount({ CODE: [0, 30] })
    const r = await detectTextCase(['CODE'], count)
    expect(r.status).toBe('checked')
    expect(r.fits).toEqual(['mixed', 'upper'])
  })

  it('TD-19 the fits array only contains mixed when status is checked', async () => {
    const results: DetectResult[] = [
      await detectTextCase([], jest.fn()),
      await detectTextCase(['a-b'], jest.fn()),
      await detectTextCase(['X'], tableCount({ X: [0, 0, 0] })),
      await detectTextCase(['X'], jest.fn(async () => await Promise.reject(new Error('x'))))
    ]
    for (const r of results) {
      expect(r.status).not.toBe('checked')
      expect(r.fits).toEqual([])
    }
  })
})

// ---------------------------------------------------------------------
// D7
// ---------------------------------------------------------------------

describe('TD-20 detectTextCase: one failed field fails the whole run (D7, F5)', () => {
  it('TD-20 one field rejects while another succeeds: failed / request-failed, fits empty', async () => {
    const count = jest.fn(async (where: string): Promise<number> => {
      if (where.startsWith('BAD')) throw new Error('503')
      if (where === notUpperOf('GOOD')) return 4
      if (where === notLowerOf('GOOD')) return 4
      return 1
    })
    const r = await detectTextCase(['GOOD', 'BAD'], count)
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('request-failed')
    expect(r.fits).toEqual([])
  })

  it('TD-20 the failing field listed first gives the same answer', async () => {
    const count = jest.fn(async (where: string): Promise<number> => {
      if (where.startsWith('BAD')) throw new Error('503')
      return 4
    })
    const r = await detectTextCase(['BAD', 'GOOD'], count)
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('request-failed')
    expect(r.fits).toEqual([])
  })

  it('TD-20 a failure of the third (hasValues) request also fails the run', async () => {
    const count = jest.fn(async (where: string): Promise<number> => {
      if (where.endsWith('IS NOT NULL')) throw new Error('boom')
      return 0
    })
    const r = await detectTextCase(['F'], count)
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('request-failed')
    expect(r.fits).toEqual([])
  })

  it('TD-20 every count rejecting fails the run', async () => {
    const r = await detectTextCase(['F'], jest.fn().mockRejectedValue(new Error('down')))
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('request-failed')
    expect(r.fits).toEqual([])
  })
})

describe('TD-21 detectTextCase: a count that is not a usable number (D7)', () => {
  const bad: Array<[string, any]> = [
    ['NaN', NaN],
    ['a negative number', -1],
    ['a string', '5'],
    ['null', null],
    ['undefined', undefined],
    ['Infinity', Infinity],
    ['an object', { count: 5 }]
  ]
  it.each(bad)('TD-21 %s gives failed / request-failed', async (_label, value) => {
    const count = jest.fn(async () => value as number)
    const r = await detectTextCase(['F'], count)
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('request-failed')
    expect(r.fits).toEqual([])
  })

  it('TD-21 a bad value on only one of the requests still fails the run', async () => {
    const count = jest.fn(async (where: string) => (where === notLowerOf('F') ? NaN : 5))
    const r = await detectTextCase(['F'], count)
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('request-failed')
  })

  it('TD-21 0 is a usable count', async () => {
    const count = jest.fn(async () => 0)
    const r = await detectTextCase(['F'], count)
    expect(r.status).not.toBe('failed')
  })
})

describe('TD-22 detectTextCase: it does not hang (D7)', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  it('TD-22 a count that never resolves gives failed / timeout after a small timeoutMs', async () => {
    const count = jest.fn(() => new Promise<number>(() => {}))
    const r = await detectTextCase(['F'], count, { timeoutMs: 40 })
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('timeout')
    expect(r.fits).toEqual([])
    expect(r.ms).toBeGreaterThanOrEqual(0)
  })

  it('TD-22 the default timeout is 10000 ms', async () => {
    jest.useFakeTimers()
    const count = jest.fn(() => new Promise<number>(() => {}))
    let result: DetectResult | undefined
    const p = detectTextCase(['F'], count).then((r) => { result = r })
    await flush()

    jest.advanceTimersByTime(9000)
    await flush()
    expect(result).toBeUndefined()

    jest.advanceTimersByTime(2000)
    await flush()
    await p
    expect(result?.status).toBe('failed')
    expect(result?.reason).toBe('timeout')
    expect(result?.fits).toEqual([])
  })

  it('TD-22 a run that finishes in time is not turned into a timeout', async () => {
    const count = tableCount({ F: [3, 3] })
    const r = await detectTextCase(['F'], count, { timeoutMs: 5000 })
    expect(r.status).toBe('checked')
  })

  it('TD-22 a slow field among fast ones still times out the whole run', async () => {
    const count = jest.fn((where: string) =>
      where.startsWith('SLOW') ? new Promise<number>(() => {}) : Promise.resolve(3)
    )
    const r = await detectTextCase(['FAST', 'SLOW'], count, { timeoutMs: 40 })
    expect(r.status).toBe('failed')
    expect(r.reason).toBe('timeout')
    expect(r.fits).toEqual([])
  })
})

describe('TD-23 detectTextCase: never rejects, ms is a number at or above 0 (D7)', () => {
  const cases: Array<[string, () => Promise<DetectResult>]> = [
    ['caseSensitive false', async () => await detectTextCase(['F'], jest.fn(), { caseSensitive: false })],
    ['no fields', async () => await detectTextCase([], jest.fn())],
    ['invalid field', async () => await detectTextCase(['a b'], jest.fn())],
    ['checked, mixed data', async () => await detectTextCase(['F'], tableCount({ F: [2, 2] }))],
    ['checked, uniform data', async () => await detectTextCase(['F'], tableCount({ F: [0, 0, 4] }))],
    ['no values', async () => await detectTextCase(['F'], tableCount({ F: [0, 0, 0] }))],
    ['count rejects', async () => await detectTextCase(['F'], jest.fn().mockRejectedValue(new Error('x')))],
    ['count resolves NaN', async () => await detectTextCase(['F'], jest.fn().mockResolvedValue(NaN))],
    ['count resolves a negative', async () => await detectTextCase(['F'], jest.fn().mockResolvedValue(-5))],
    ['count resolves a string', async () => await detectTextCase(['F'], jest.fn().mockResolvedValue('3'))],
    ['count never resolves', async () => await detectTextCase(['F'], jest.fn(() => new Promise<number>(() => {})), { timeoutMs: 30 })]
  ]
  it.each(cases)('TD-23 %s resolves with a numeric ms', async (_label, run) => {
    const r = await run()
    expect(typeof r.ms).toBe('number')
    expect(Number.isFinite(r.ms)).toBe(true)
    expect(r.ms).toBeGreaterThanOrEqual(0)
    expect(Array.isArray(r.fits)).toBe(true)
    expect(Array.isArray(r.fields)).toBe(true)
  })

  it('TD-23 non-checked statuses carry a reason; checked carries none', async () => {
    const notChecked = [
      await detectTextCase(['F'], jest.fn(), { caseSensitive: false }),
      await detectTextCase([], jest.fn()),
      await detectTextCase(['a b'], jest.fn()),
      await detectTextCase(['F'], tableCount({ F: [0, 0, 0] })),
      await detectTextCase(['F'], jest.fn().mockRejectedValue(new Error('x')))
    ]
    for (const r of notChecked) {
      expect(r.status).not.toBe('checked')
      expect(typeof r.reason).toBe('string')
    }
    const checked = await detectTextCase(['F'], tableCount({ F: [1, 1] }))
    expect(checked.status).toBe('checked')
    expect(checked.reason).toBeUndefined()
  })
})

// ---------------------------------------------------------------------
// D8
// ---------------------------------------------------------------------

const result = (over: Partial<DetectResult>): DetectResult => ({
  status: 'checked',
  fits: ['mixed'],
  fields: [],
  ms: 1,
  ...over
})

describe('TD-24 adviseTextCase: status to advice kind (D8)', () => {
  it.each([['upper'], ['lower'], ['mixed']] as const)('TD-24 failed carries its reason (mode %s)', (mode) => {
    const reasons = ['invalid-field', 'request-failed', 'timeout', 'no-data-source'] as const
    for (const reason of reasons) {
      expect(adviseTextCase(mode, result({ status: 'failed', fits: [], reason }))).toEqual({
        kind: 'could-not-check',
        reason
      })
    }
  })

  it.each([['upper'], ['lower'], ['mixed']] as const)('TD-24 not-applicable carries its reason (mode %s)', (mode) => {
    expect(
      adviseTextCase(mode, result({ status: 'not-applicable', fits: [], reason: 'not-case-sensitive' }))
    ).toEqual({ kind: 'nothing-to-check', reason: 'not-case-sensitive' })
    expect(
      adviseTextCase(mode, result({ status: 'not-applicable', fits: [], reason: 'no-text-fields' }))
    ).toEqual({ kind: 'nothing-to-check', reason: 'no-text-fields' })
  })

  it.each([['upper'], ['lower'], ['mixed']] as const)('TD-24 no-evidence carries its reason (mode %s)', (mode) => {
    expect(adviseTextCase(mode, result({ status: 'no-evidence', fits: [], reason: 'no-values' }))).toEqual({
      kind: 'nothing-to-check',
      reason: 'no-values'
    })
  })
})

describe('TD-25 adviseTextCase: a mode that misses values gets a warning to Mixed (D8, F4)', () => {
  const fields = [fr('A', false, true), fr('B', true, false), fr('C', false, false), fr('D', true, true), fr('E', null, null)]

  it('TD-25 upper names the fields whose upperFits is false, in order', () => {
    const r = result({ fits: ['mixed'], fields: fields.slice(0, 3) })
    expect(adviseTextCase('upper', r)).toEqual({ kind: 'warning', switchTo: 'mixed', fields: ['A', 'C'] })
  })

  it('TD-25 lower names the fields whose lowerFits is false, in order', () => {
    const r = result({ fits: ['mixed'], fields: fields.slice(0, 3) })
    expect(adviseTextCase('lower', r)).toEqual({ kind: 'warning', switchTo: 'mixed', fields: ['B', 'C'] })
  })

  it('TD-25 Lowercase on data where only Uppercase fits is still a warning to Mixed', () => {
    const r = result({ fits: ['mixed', 'upper'], fields: [fr('RANGE_NAME', true, false)] })
    expect(adviseTextCase('lower', r)).toEqual({ kind: 'warning', switchTo: 'mixed', fields: ['RANGE_NAME'] })
  })

  it('TD-25 Uppercase on data where only Lowercase fits is still a warning to Mixed', () => {
    const r = result({ fits: ['mixed', 'lower'], fields: [fr('X', false, true)] })
    expect(adviseTextCase('upper', r)).toEqual({ kind: 'warning', switchTo: 'mixed', fields: ['X'] })
  })

  it('TD-25 fields with a null fit or a true fit are not named', () => {
    const r = result({ fits: ['mixed'], fields: [fr('E', null, null), fr('D', true, true), fr('A', false, true)] })
    expect(adviseTextCase('upper', r)).toEqual({ kind: 'warning', switchTo: 'mixed', fields: ['A'] })
  })

  it('TD-25 end to end on Ontario RANGE_NAME in Uppercase', async () => {
    const r = await detectTextCase(['RANGE_NAME'], tableCount({ RANGE_NAME: [15, 15] }))
    expect(adviseTextCase('upper', r)).toEqual({ kind: 'warning', switchTo: 'mixed', fields: ['RANGE_NAME'] })
  })
})

describe('TD-26 adviseTextCase: Mixed suggests a faster mode when one is safe (D8, F2)', () => {
  it('TD-26 mixed with upper in fits suggests upper', () => {
    expect(adviseTextCase('mixed', result({ fits: ['mixed', 'upper'] }))).toEqual({ kind: 'suggestion', switchTo: 'upper' })
  })

  it('TD-26 mixed with both fast modes in fits suggests upper', () => {
    expect(adviseTextCase('mixed', result({ fits: ['mixed', 'upper', 'lower'] }))).toEqual({
      kind: 'suggestion',
      switchTo: 'upper'
    })
  })

  it('TD-26 mixed with only lower in fits suggests lower', () => {
    expect(adviseTextCase('mixed', result({ fits: ['mixed', 'lower'] }))).toEqual({ kind: 'suggestion', switchTo: 'lower' })
  })

  it('TD-26 mixed with neither fast mode gives none', () => {
    expect(adviseTextCase('mixed', result({ fits: ['mixed'] }))).toEqual({ kind: 'none' })
  })

  it('TD-26 end to end: King County PROP_NAME in Mixed suggests upper', async () => {
    const r = await detectTextCase(['PROP_NAME'], tableCount({ PROP_NAME: [0, 0, 637000] }))
    expect(adviseTextCase('mixed', r)).toEqual({ kind: 'suggestion', switchTo: 'upper' })
  })

  it('TD-26 end to end: Ontario RANGE_NAME in Mixed gives none', async () => {
    const r = await detectTextCase(['RANGE_NAME'], tableCount({ RANGE_NAME: [15, 15] }))
    expect(adviseTextCase('mixed', r)).toEqual({ kind: 'none' })
  })
})

describe('TD-27 adviseTextCase: a fast mode that fits gives none (D8)', () => {
  it('TD-27 upper with upper in fits gives none', () => {
    expect(adviseTextCase('upper', result({ fits: ['mixed', 'upper'] }))).toEqual({ kind: 'none' })
  })

  it('TD-27 upper with every mode in fits gives none', () => {
    expect(adviseTextCase('upper', result({ fits: ['mixed', 'upper', 'lower'] }))).toEqual({ kind: 'none' })
  })

  it('TD-27 lower with lower in fits gives none', () => {
    expect(adviseTextCase('lower', result({ fits: ['mixed', 'lower'] }))).toEqual({ kind: 'none' })
  })

  it('TD-27 lower with every mode in fits gives none', () => {
    expect(adviseTextCase('lower', result({ fits: ['mixed', 'upper', 'lower'] }))).toEqual({ kind: 'none' })
  })

  it('TD-27 end to end: Ontario RANGE_IDENT in Uppercase gives none', async () => {
    const r = await detectTextCase(['RANGE_IDENT'], tableCount({ RANGE_IDENT: [0, 0, 15] }))
    expect(adviseTextCase('upper', r)).toEqual({ kind: 'none' })
  })
})

// ---------------------------------------------------------------------
// D9
// ---------------------------------------------------------------------

describe('TD-30 makeCheckKey (D9)', () => {
  const base = { configId: 'q1', dataSourceId: 'ds1', fields: ['A', 'B'] }

  it('TD-30 returns a string', () => {
    expect(typeof makeCheckKey(base)).toBe('string')
  })

  it('TD-30 is the same for the same inputs', () => {
    expect(makeCheckKey(base)).toBe(makeCheckKey({ ...base }))
  })

  it('TD-30 ignores the order of fields', () => {
    expect(makeCheckKey({ ...base, fields: ['B', 'A'] })).toBe(makeCheckKey(base))
  })

  it('TD-30 ignores repeats in fields', () => {
    expect(makeCheckKey({ ...base, fields: ['A', 'B', 'A', 'B', 'B'] })).toBe(makeCheckKey(base))
  })

  it('TD-30 changes with the query id', () => {
    expect(makeCheckKey({ ...base, configId: 'q2' })).not.toBe(makeCheckKey(base))
  })

  it('TD-30 changes with the data source id', () => {
    expect(makeCheckKey({ ...base, dataSourceId: 'ds2' })).not.toBe(makeCheckKey(base))
  })

  it('TD-30 changes with the field set', () => {
    expect(makeCheckKey({ ...base, fields: ['A'] })).not.toBe(makeCheckKey(base))
    expect(makeCheckKey({ ...base, fields: ['A', 'B', 'C'] })).not.toBe(makeCheckKey(base))
    expect(makeCheckKey({ ...base, fields: ['A', 'C'] })).not.toBe(makeCheckKey(base))
  })

  it('TD-30 accepts a null and an undefined data source id', () => {
    expect(() => makeCheckKey({ ...base, dataSourceId: null })).not.toThrow()
    expect(() => makeCheckKey({ ...base, dataSourceId: undefined })).not.toThrow()
    expect(typeof makeCheckKey({ ...base, dataSourceId: null })).toBe('string')
  })

  it('TD-30 a null data source id differs from a real one', () => {
    expect(makeCheckKey({ ...base, dataSourceId: null })).not.toBe(makeCheckKey(base))
  })

  it('TD-30 an empty field set gives a key that differs from a non-empty one', () => {
    expect(makeCheckKey({ ...base, fields: [] })).not.toBe(makeCheckKey(base))
  })

  it('TD-30 id and field boundaries cannot collide', () => {
    const a = makeCheckKey({ configId: 'q1', dataSourceId: 'ds1', fields: ['A'] })
    const b = makeCheckKey({ configId: 'q1ds1', dataSourceId: 'A', fields: [] })
    expect(a).not.toBe(b)
  })
})

// ---------------------------------------------------------------------
// D10
// ---------------------------------------------------------------------

describe('TD-31 count cache: remembered per clause per layer (D10)', () => {
  it('TD-31 calls the underlying count once per clause, and onHit on later calls', async () => {
    const underlying = jest.fn(async () => 11)
    const onHit = jest.fn()
    const cache = createCountCache()
    const fn = cache.wrap('layer-1', underlying, onHit)

    await expect(fn('X <> UPPER(X)')).resolves.toBe(11)
    expect(underlying).toHaveBeenCalledTimes(1)
    expect(onHit).not.toHaveBeenCalled()

    await expect(fn('X <> UPPER(X)')).resolves.toBe(11)
    expect(underlying).toHaveBeenCalledTimes(1)
    expect(onHit).toHaveBeenCalledTimes(1)
    expect(onHit).toHaveBeenCalledWith('X <> UPPER(X)')

    await expect(fn('X <> UPPER(X)')).resolves.toBe(11)
    expect(underlying).toHaveBeenCalledTimes(1)
    expect(onHit).toHaveBeenCalledTimes(2)
  })

  it('TD-31 different clauses on one layer are different entries', async () => {
    const underlying = jest.fn(async (where: string) => (where.includes('UPPER') ? 1 : 2))
    const cache = createCountCache()
    const fn = cache.wrap('layer-1', underlying)
    await expect(fn('X <> UPPER(X)')).resolves.toBe(1)
    await expect(fn('X <> LOWER(X)')).resolves.toBe(2)
    expect(underlying).toHaveBeenCalledTimes(2)
    await fn('X <> UPPER(X)')
    await fn('X <> LOWER(X)')
    expect(underlying).toHaveBeenCalledTimes(2)
  })

  it('TD-31 a remembered 0 is answered from memory', async () => {
    const underlying = jest.fn(async () => 0)
    const cache = createCountCache()
    const fn = cache.wrap('layer-1', underlying)
    await expect(fn('W')).resolves.toBe(0)
    await expect(fn('W')).resolves.toBe(0)
    expect(underlying).toHaveBeenCalledTimes(1)
  })

  it('TD-31 the wrapped function passes the where clause to the underlying count unchanged', async () => {
    const underlying = jest.fn(async () => 1)
    const fn = createCountCache().wrap('layer-1', underlying)
    await fn('SOME <> UPPER(SOME)')
    expect(underlying).toHaveBeenCalledWith('SOME <> UPPER(SOME)')
  })

  it('TD-31 wrap works without an onHit', async () => {
    const underlying = jest.fn(async () => 1)
    const fn = createCountCache().wrap('layer-1', underlying)
    await fn('W')
    await expect(fn('W')).resolves.toBe(1)
  })
})

describe('TD-32 count cache: calls in flight share one request (D10)', () => {
  it('TD-32 two calls made before the first resolves make one request', async () => {
    let resolveIt: (n: number) => void = () => {}
    const underlying = jest.fn(() => new Promise<number>((resolve) => { resolveIt = resolve }))
    const fn = createCountCache().wrap('layer-1', underlying)

    const p1 = fn('W')
    const p2 = fn('W')
    expect(underlying).toHaveBeenCalledTimes(1)

    resolveIt(42)
    await expect(p1).resolves.toBe(42)
    await expect(p2).resolves.toBe(42)
    expect(underlying).toHaveBeenCalledTimes(1)
  })

  it('TD-32 a different clause in flight is its own request', async () => {
    const underlying = jest.fn(() => new Promise<number>(() => {}))
    const fn = createCountCache().wrap('layer-1', underlying)
    void fn('W1')
    void fn('W2')
    expect(underlying).toHaveBeenCalledTimes(2)
  })

  it('TD-32 two wrapped functions on the same layer share an in-flight request', async () => {
    let resolveIt: (n: number) => void = () => {}
    const underlying = jest.fn(() => new Promise<number>((resolve) => { resolveIt = resolve }))
    const cache = createCountCache()
    const f1 = cache.wrap('layer-1', underlying)
    const f2 = cache.wrap('layer-1', underlying)
    const p1 = f1('W')
    const p2 = f2('W')
    expect(underlying).toHaveBeenCalledTimes(1)
    resolveIt(8)
    await expect(p1).resolves.toBe(8)
    await expect(p2).resolves.toBe(8)
  })
})

describe('TD-33 count cache: a rejection is not remembered (D10)', () => {
  it('TD-33 the next call asks again after a rejection', async () => {
    const underlying = jest.fn()
      .mockRejectedValueOnce(new Error('503'))
      .mockResolvedValueOnce(5)
    const fn = createCountCache().wrap('layer-1', underlying)

    await expect(fn('W')).rejects.toThrow('503')
    expect(underlying).toHaveBeenCalledTimes(1)

    await expect(fn('W')).resolves.toBe(5)
    expect(underlying).toHaveBeenCalledTimes(2)

    await expect(fn('W')).resolves.toBe(5)
    expect(underlying).toHaveBeenCalledTimes(2)
  })

  it('TD-33 onHit is not called for a call that had to ask again', async () => {
    const underlying = jest.fn()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValueOnce(5)
    const onHit = jest.fn()
    const fn = createCountCache().wrap('layer-1', underlying, onHit)
    await expect(fn('W')).rejects.toBeDefined()
    await fn('W')
    expect(onHit).not.toHaveBeenCalled()
  })
})

describe('TD-34 count cache: layers and clear (D10)', () => {
  it('TD-34 different layer keys do not share', async () => {
    const underlying = jest.fn(async () => 1)
    const cache = createCountCache()
    const a = cache.wrap('layer-A', underlying)
    const b = cache.wrap('layer-B', underlying)
    await a('W')
    await b('W')
    expect(underlying).toHaveBeenCalledTimes(2)
  })

  it('TD-34 clear(layerKey) forgets that layer only', async () => {
    const underA = jest.fn(async () => 1)
    const underB = jest.fn(async () => 2)
    const cache = createCountCache()
    const a = cache.wrap('layer-A', underA)
    const b = cache.wrap('layer-B', underB)
    await a('W')
    await b('W')

    cache.clear('layer-A')

    await a('W')
    await b('W')
    expect(underA).toHaveBeenCalledTimes(2)
    expect(underB).toHaveBeenCalledTimes(1)
  })

  it('TD-34 clear() forgets everything', async () => {
    const underA = jest.fn(async () => 1)
    const underB = jest.fn(async () => 2)
    const cache = createCountCache()
    const a = cache.wrap('layer-A', underA)
    const b = cache.wrap('layer-B', underB)
    await a('W')
    await b('W')

    cache.clear()

    await a('W')
    await b('W')
    expect(underA).toHaveBeenCalledTimes(2)
    expect(underB).toHaveBeenCalledTimes(2)
  })

  it('TD-34 after clear(layerKey) a check asks the service again (F9, Detect)', async () => {
    const count = tableCount({ RANGE_NAME: [15, 15] })
    const cache = createCountCache()
    const fn = cache.wrap('layer-1', count)

    await detectTextCase(['RANGE_NAME'], fn)
    expect(count).toHaveBeenCalledTimes(2)

    await detectTextCase(['RANGE_NAME'], fn)
    expect(count).toHaveBeenCalledTimes(2)

    cache.clear('layer-1')
    await detectTextCase(['RANGE_NAME'], fn)
    expect(count).toHaveBeenCalledTimes(4)
  })

  it('TD-34 clearing a layer that was never used does not throw', () => {
    const cache = createCountCache()
    expect(() => cache.clear('never-used')).not.toThrow()
    expect(() => cache.clear()).not.toThrow()
  })
})

describe('TD-35 count cache with detectTextCase: shared across queries (D10, D6, F1)', () => {
  it('TD-35 two queries on the same layer and field cause the requests once', async () => {
    const count = tableCount({ RANGE_NAME: [15, 15] })
    const cache = createCountCache()
    const onHit = jest.fn()

    const first = await detectTextCase(['RANGE_NAME'], cache.wrap('layer-1', count, onHit))
    expect(count).toHaveBeenCalledTimes(2)
    expect(onHit).not.toHaveBeenCalled()

    const second = await detectTextCase(['RANGE_NAME'], cache.wrap('layer-1', count, onHit))
    expect(count).toHaveBeenCalledTimes(2)
    expect(onHit).toHaveBeenCalledTimes(2)

    expect(second.status).toBe(first.status)
    expect(second.fits).toEqual(first.fits)
  })

  it('TD-35 uniform data shares all three requests', async () => {
    const count = tableCount({ PROP_NAME: [0, 0, 9] })
    const cache = createCountCache()
    await detectTextCase(['PROP_NAME'], cache.wrap('layer-1', count))
    await detectTextCase(['PROP_NAME'], cache.wrap('layer-1', count))
    expect(count).toHaveBeenCalledTimes(3)
  })

  it('TD-35 a second query adding a new field only asks for the new field', async () => {
    const count = tableCount({ A: [3, 3], B: [4, 4] })
    const cache = createCountCache()
    await detectTextCase(['A'], cache.wrap('layer-1', count))
    expect(count).toHaveBeenCalledTimes(2)
    await detectTextCase(['A', 'B'], cache.wrap('layer-1', count))
    expect(count).toHaveBeenCalledTimes(4)
  })

  it('TD-35 queries on different layers ask separately', async () => {
    const count = tableCount({ RANGE_NAME: [15, 15] })
    const cache = createCountCache()
    await detectTextCase(['RANGE_NAME'], cache.wrap('layer-1', count))
    await detectTextCase(['RANGE_NAME'], cache.wrap('layer-2', count))
    expect(count).toHaveBeenCalledTimes(4)
  })

  it('TD-35 two checks run at the same time on one layer share the in-flight requests', async () => {
    const count = tableCount({ RANGE_NAME: [15, 15] })
    const cache = createCountCache()
    const fn = cache.wrap('layer-1', count)
    await Promise.all([detectTextCase(['RANGE_NAME'], fn), detectTextCase(['RANGE_NAME'], fn)])
    expect(count).toHaveBeenCalledTimes(2)
  })

  it('TD-35 a failed check does not poison the next one', async () => {
    let fail = true
    const count = jest.fn(async (_where: string) => {
      if (fail) throw new Error('503')
      return 4
    })
    const cache = createCountCache()
    const fn = cache.wrap('layer-1', count)
    const bad = await detectTextCase(['F'], fn)
    expect(bad.status).toBe('failed')
    fail = false
    const good = await detectTextCase(['F'], fn)
    expect(good.status).toBe('checked')
  })
})

// ---------------------------------------------------------------------
// D12
// ---------------------------------------------------------------------

describe('TD-40 countQueriesWithoutSavedMode (D12)', () => {
  const withFilter = (configId: string, extra: any = {}): any => ({
    configId,
    useAttributeFilter: true,
    sqlExprObj: { parts: [single('A', 'STRING_OPERATOR_IS')] },
    ...extra
  })

  it('TD-40 returns 0 for null, undefined and an empty list', () => {
    expect(countQueriesWithoutSavedMode(null)).toBe(0)
    expect(countQueriesWithoutSavedMode(undefined)).toBe(0)
    expect(countQueriesWithoutSavedMode([])).toBe(0)
  })

  it('TD-40 counts queries with a filter and no saved mode', () => {
    expect(countQueriesWithoutSavedMode([withFilter('a'), withFilter('b')])).toBe(2)
  })

  it('TD-40 does not count queries with a saved upper, lower or mixed', () => {
    const items = [
      withFilter('a', { textCaseMode: 'upper' }),
      withFilter('b', { textCaseMode: 'lower' }),
      withFilter('c', { textCaseMode: 'mixed' }),
      withFilter('d')
    ]
    expect(countQueriesWithoutSavedMode(items)).toBe(1)
  })

  it('TD-40 a textCaseMode that is not exactly upper, lower or mixed counts as unsaved', () => {
    const items = [
      withFilter('a', { textCaseMode: 'UPPER' }),
      withFilter('b', { textCaseMode: '' }),
      withFilter('c', { textCaseMode: 'auto' }),
      withFilter('d', { textCaseMode: null }),
      withFilter('e', { textCaseMode: 7 })
    ]
    expect(countQueriesWithoutSavedMode(items)).toBe(5)
  })

  it('TD-40 a query with the filter off is not counted', () => {
    expect(countQueriesWithoutSavedMode([withFilter('a', { useAttributeFilter: false })])).toBe(0)
  })

  it('TD-40 a query with useAttributeFilter undefined is counted when it has parts', () => {
    const q: any = { configId: 'a', sqlExprObj: { parts: [single('A', 'STRING_OPERATOR_IS')] } }
    expect(countQueriesWithoutSavedMode([q])).toBe(1)
  })

  it('TD-40 a query with no expression, or an expression with no parts, is not counted', () => {
    const items: any[] = [
      { configId: 'a', useAttributeFilter: true },
      { configId: 'b', useAttributeFilter: true, sqlExprObj: null },
      { configId: 'c', useAttributeFilter: true, sqlExprObj: {} },
      { configId: 'd', useAttributeFilter: true, sqlExprObj: { parts: [] } }
    ]
    expect(countQueriesWithoutSavedMode(items)).toBe(0)
  })

  it('TD-40 a mixed list counts only the right ones', () => {
    const items: any[] = [
      withFilter('a'),
      withFilter('b', { textCaseMode: 'mixed' }),
      withFilter('c', { useAttributeFilter: false }),
      { configId: 'd', useAttributeFilter: true, sqlExprObj: { parts: [] } },
      withFilter('e', { textCaseMode: 'bogus' }),
      withFilter('f')
    ]
    expect(countQueriesWithoutSavedMode(items)).toBe(3)
  })
})

// ---------------------------------------------------------------------
// D13, D14
// ---------------------------------------------------------------------

describe('TD-41 selectQueriesToSwitch (D13)', () => {
  it('TD-41 only warning rows are selected, in order', () => {
    const rows: Array<{ configId: string, advice: Advice }> = [
      { configId: 'q1', advice: { kind: 'warning', switchTo: 'mixed', fields: ['A'] } },
      { configId: 'q2', advice: { kind: 'suggestion', switchTo: 'upper' } },
      { configId: 'q3', advice: { kind: 'none' } },
      { configId: 'q4', advice: { kind: 'could-not-check', reason: 'timeout' } },
      { configId: 'q5', advice: { kind: 'nothing-to-check', reason: 'no-values' } },
      { configId: 'q6', advice: { kind: 'warning', switchTo: 'mixed', fields: ['B', 'C'] } }
    ]
    expect(selectQueriesToSwitch(rows)).toEqual(['q1', 'q6'])
  })

  it('TD-41 an empty list gives an empty list', () => {
    expect(selectQueriesToSwitch([])).toEqual([])
  })

  it('TD-41 no warnings gives an empty list', () => {
    expect(
      selectQueriesToSwitch([
        { configId: 'a', advice: { kind: 'none' } },
        { configId: 'b', advice: { kind: 'suggestion', switchTo: 'lower' } }
      ])
    ).toEqual([])
  })

  it('TD-41 the order follows the rows, not the ids', () => {
    expect(
      selectQueriesToSwitch([
        { configId: 'z', advice: { kind: 'warning', switchTo: 'mixed', fields: ['A'] } },
        { configId: 'a', advice: { kind: 'warning', switchTo: 'mixed', fields: ['A'] } }
      ])
    ).toEqual(['z', 'a'])
  })
})

interface Q { configId: string, sig: string, textCaseMode?: 'upper' | 'lower' | 'mixed', name?: string }
const keyOfQ = (q: Q): string | null => q.sig

describe('TD-42 applyModesToQueries: a matching key is applied (D14)', () => {
  it('TD-42 sets the mode on a copy and leaves untouched items as the same objects', () => {
    const a: Q = { configId: 'a', sig: 'sa' }
    const b: Q = { configId: 'b', sig: 'sb', textCaseMode: 'upper' }
    const c: Q = { configId: 'c', sig: 'sc' }
    const input = [a, b, c]

    const out = applyModesToQueries(input, [{ configId: 'b', mode: 'mixed', key: 'sb' }], keyOfQ)

    expect(out.applied).toEqual(['b'])
    expect(out.skipped).toEqual([])
    expect(out.items).toHaveLength(3)
    expect(out.items[0]).toBe(a)
    expect(out.items[2]).toBe(c)
    expect(out.items[1]).not.toBe(b)
    expect(out.items[1]).toEqual({ configId: 'b', sig: 'sb', textCaseMode: 'mixed' })
    expect(out.items).not.toBe(input)
  })

  it('TD-42 the copy keeps every other property', () => {
    const q: Q = { configId: 'a', sig: 's', name: 'Caribou' }
    const out = applyModesToQueries([q], [{ configId: 'a', mode: 'mixed', key: 's' }], keyOfQ)
    expect(out.items[0]).toEqual({ configId: 'a', sig: 's', name: 'Caribou', textCaseMode: 'mixed' })
  })

  it('TD-42 several targets are all applied', () => {
    const items: Q[] = [
      { configId: 'a', sig: 'sa' },
      { configId: 'b', sig: 'sb' },
      { configId: 'c', sig: 'sc' }
    ]
    const out = applyModesToQueries(
      items,
      [
        { configId: 'c', mode: 'mixed', key: 'sc' },
        { configId: 'a', mode: 'upper', key: 'sa' }
      ],
      keyOfQ
    )
    expect(out.applied).toEqual(['c', 'a'])
    expect(out.items.map((i) => i.textCaseMode)).toEqual(['upper', undefined, 'mixed'])
    expect(out.items[1]).toBe(items[1])
  })

  it('TD-42 each mode value is written as given', () => {
    for (const mode of ['upper', 'lower', 'mixed'] as const) {
      const out = applyModesToQueries([{ configId: 'a', sig: 's' } as Q], [{ configId: 'a', mode, key: 's' }], keyOfQ)
      expect(out.items[0].textCaseMode).toBe(mode)
    }
  })

  it('TD-42 an empty target list returns the same item objects and nothing applied', () => {
    const items: Q[] = [{ configId: 'a', sig: 's' }]
    const out = applyModesToQueries(items, [], keyOfQ)
    expect(out.applied).toEqual([])
    expect(out.skipped).toEqual([])
    expect(out.items[0]).toBe(items[0])
  })
})

describe('TD-43 applyModesToQueries: skipped and untouched (D14)', () => {
  it('TD-43 a changed key is skipped and reported, the item is the same object', () => {
    const q: Q = { configId: 'a', sig: 'now' }
    const out = applyModesToQueries([q], [{ configId: 'a', mode: 'mixed', key: 'then' }], keyOfQ)
    expect(out.applied).toEqual([])
    expect(out.skipped).toEqual(['a'])
    expect(out.items[0]).toBe(q)
    expect(q.textCaseMode).toBeUndefined()
  })

  it('TD-43 a missing query is skipped and reported', () => {
    const q: Q = { configId: 'a', sig: 's' }
    const out = applyModesToQueries([q], [{ configId: 'gone', mode: 'mixed', key: 's' }], keyOfQ)
    expect(out.applied).toEqual([])
    expect(out.skipped).toEqual(['gone'])
    expect(out.items).toHaveLength(1)
    expect(out.items[0]).toBe(q)
  })

  it('TD-43 a keyOf that returns null does not match a string key', () => {
    const q: Q = { configId: 'a', sig: 's' }
    const out = applyModesToQueries([q], [{ configId: 'a', mode: 'mixed', key: 's' }], () => null)
    expect(out.applied).toEqual([])
    expect(out.skipped).toEqual(['a'])
    expect(out.items[0]).toBe(q)
  })

  it('TD-43 applied and skipped follow target order', () => {
    const items: Q[] = [
      { configId: 'a', sig: 'sa' },
      { configId: 'b', sig: 'CHANGED' },
      { configId: 'c', sig: 'sc' },
      { configId: 'd', sig: 'sd' }
    ]
    const out = applyModesToQueries(
      items,
      [
        { configId: 'd', mode: 'mixed', key: 'sd' },
        { configId: 'b', mode: 'mixed', key: 'sb' },
        { configId: 'zzz', mode: 'mixed', key: 'x' },
        { configId: 'a', mode: 'mixed', key: 'sa' }
      ],
      keyOfQ
    )
    expect(out.applied).toEqual(['d', 'a'])
    expect(out.skipped).toEqual(['b', 'zzz'])
  })

  it('TD-43 the order of items is kept', () => {
    const items: Q[] = [
      { configId: 'c', sig: 'sc' },
      { configId: 'a', sig: 'sa' },
      { configId: 'b', sig: 'sb' }
    ]
    const out = applyModesToQueries(items, [{ configId: 'a', mode: 'mixed', key: 'sa' }], keyOfQ)
    expect(out.items.map((i) => i.configId)).toEqual(['c', 'a', 'b'])
  })

  it('TD-43 the input list and its items are not mutated', () => {
    const items: Q[] = [
      { configId: 'a', sig: 'sa' },
      { configId: 'b', sig: 'sb', textCaseMode: 'upper' }
    ]
    const snapshot = JSON.parse(JSON.stringify(items))
    const refs = [...items]
    applyModesToQueries(
      items,
      [
        { configId: 'a', mode: 'mixed', key: 'sa' },
        { configId: 'b', mode: 'mixed', key: 'WRONG' }
      ],
      keyOfQ
    )
    expect(items).toEqual(snapshot)
    expect(items).toHaveLength(2)
    expect(items[0]).toBe(refs[0])
    expect(items[1]).toBe(refs[1])
  })

  it('TD-43 an empty query list skips every target', () => {
    const out = applyModesToQueries([] as Q[], [{ configId: 'a', mode: 'mixed', key: 's' }], keyOfQ)
    expect(out.items).toEqual([])
    expect(out.applied).toEqual([])
    expect(out.skipped).toEqual(['a'])
  })

  it('TD-43 keyOf is given the item', () => {
    const q: Q = { configId: 'a', sig: 's' }
    const keyOf = jest.fn((item: Q) => item.sig)
    applyModesToQueries([q], [{ configId: 'a', mode: 'mixed', key: 's' }], keyOf)
    expect(keyOf).toHaveBeenCalledWith(q)
  })
})

describe('TD-44 the bulk path end to end (D13, D14)', () => {
  it('TD-44 one warned, one suggested, one fine and one changed query', () => {
    const items: Q[] = [
      { configId: 'warned', sig: 'k1' },
      { configId: 'suggested', sig: 'k2', textCaseMode: 'mixed' },
      { configId: 'fine', sig: 'k3', textCaseMode: 'upper' },
      { configId: 'changed', sig: 'k4-edited' }
    ]
    const warning: Advice = { kind: 'warning', switchTo: 'mixed', fields: ['RANGE_NAME'] }
    // The checked keys. 'changed' was checked as k4, then edited to k4-edited.
    const checkedKeys: Record<string, string> = { warned: 'k1', suggested: 'k2', fine: 'k3', changed: 'k4' }
    const rows: Array<{ configId: string, advice: Advice }> = [
      { configId: 'warned', advice: warning },
      { configId: 'suggested', advice: { kind: 'suggestion', switchTo: 'upper' } },
      { configId: 'fine', advice: { kind: 'none' } },
      { configId: 'changed', advice: warning }
    ]

    const ids = selectQueriesToSwitch(rows)
    expect(ids).toEqual(['warned', 'changed'])

    const targets = ids.map((id) => ({ configId: id, mode: 'mixed' as const, key: checkedKeys[id] }))
    const out = applyModesToQueries(items, targets, keyOfQ)

    expect(out.applied).toEqual(['warned'])
    expect(out.skipped).toEqual(['changed'])
    expect(out.items.map((i) => i.configId)).toEqual(['warned', 'suggested', 'fine', 'changed'])
    expect(out.items[0].textCaseMode).toBe('mixed')
    expect(out.items[1]).toBe(items[1])
    expect(out.items[2]).toBe(items[2])
    expect(out.items[3]).toBe(items[3])
    expect(out.items[2].textCaseMode).toBe('upper')
    expect(out.items[3].textCaseMode).toBeUndefined()
  })

  it('TD-44 with no warned rows nothing is written', () => {
    const items: Q[] = [{ configId: 'a', sig: 's' }]
    const ids = selectQueriesToSwitch([{ configId: 'a', advice: { kind: 'none' } }])
    const out = applyModesToQueries(items, ids.map((id) => ({ configId: id, mode: 'mixed' as const, key: 's' })), keyOfQ)
    expect(out.applied).toEqual([])
    expect(out.skipped).toEqual([])
    expect(out.items[0]).toBe(items[0])
  })
})
