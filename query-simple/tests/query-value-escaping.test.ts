import { sanitizeQueryInput, sanitizeSqlExpression } from '../src/runtime/query-utils'
import { applyTextCaseMode } from '../src/runtime/text-case'
import { detectFreeFormInput } from '../src/runtime/suggest-utils'
import { dataSourceUtils, Immutable } from 'jimu-core'

// Cold-room acceptance tests for docs/specs/TEXT_CASE_BRIEF.md (Q2: apostrophes, TC-60 to TC-69).
// Authored from the brief only. Do not edit to make them pass.
// jimu-core is NOT mocked here: the real dataSourceUtils.getArcGISSQL builds the clause.

const FIELD = (name: string): any => ({ jimuName: name, name, alias: name, type: 'STRING', esriType: 'esriFieldTypeString' })
const URL = 'https://example.com/arcgis/rest/services/X/MapServer/0'

const fakeDs = (caseSensitive: boolean): any => ({
  isSqlCaseSensitive: caseSensitive,
  id: 'ds1',
  type: 'FEATURE_LAYER',
  url: URL,
  getSchema: () => ({ fields: { NAME: FIELD('NAME'), OWNER: FIELD('OWNER') } }),
  getLayerDefinition: () => ({
    currentVersion: 11.5,
    useStandardizedQueries: true,
    fields: [{ name: 'NAME', type: 'esriFieldTypeString' }, { name: 'OWNER', type: 'esriFieldTypeString' }]
  }),
  getDataSourceJson: () => ({ url: URL }),
  getMainDataSource: function () { return this },
  getRootDataSource: () => null,
  getIdField: () => 'OBJECTID',
  getTimezone: () => null
})

type Op = 'STRING_OPERATOR_IS' | 'STRING_OPERATOR_IS_NOT' | 'STRING_OPERATOR_CONTAINS' | 'STRING_OPERATOR_STARTS_WITH' | 'STRING_OPERATOR_ENDS_WITH' | 'STRING_OPERATOR_IS_ANY_OF'

function clause (op: Op, values: string | string[], field = 'NAME', fixed = false): any {
  const list = Array.isArray(values) ? values : [values]
  const isMulti = op === 'STRING_OPERATOR_IS_ANY_OF'
  return {
    type: 'SINGLE',
    jimuFieldName: field,
    operator: op,
    valueOptions: {
      isValid: true,
      sourceType: isMulti ? 'MULTIPLE' : (fixed ? 'FIXED' : 'USER_INPUT'),
      inputEditor: isMulti ? 'MULTIPLE_SELECT' : 'TEXT_BOX',
      value: list.map(v => ({ value: v, label: v }))
    },
    displayType: fixed ? 'NONE' : 'USE_ASK_FOR_VALUE',
    caseSensitive: false
  }
}

const expr = (...parts: any[]): any => Immutable({ logicalOperator: 'AND', parts })

/** prepared by the widget, then built by the real ExB builder (the clause before the mode is applied) */
function built (e: any, caseSensitive = true): string {
  const prepared = sanitizeSqlExpression(e)
  return (dataSourceUtils as any).getArcGISSQL(prepared, fakeDs(caseSensitive)).sql
}

/** the full chain: what reaches the service */
function sent (e: any, mode: 'upper' | 'lower' | 'mixed', caseSensitive = true): string {
  return applyTextCaseMode(built(e, caseSensitive), mode)
}

/**
 * Proves the clause holds its value as exactly one quoted literal (or one literal per list item),
 * without assuming how many times a quote was doubled. Returns '' when it holds, else the reason.
 * Walk: start at the first single quote; two consecutive quotes are one escaped quote; the literal
 * closes at a quote followed only by end of string, or by closing parentheses and whitespace
 * (for a list, a comma and the next quoted item). The text before the opening quote must be an
 * expected prefix.
 */
function checkLiterals (clauseText: string, kind: 'single' | 'list'): string {
  const q = clauseText.indexOf("'")
  if (q < 0) return 'no quote in: ' + clauseText
  const prefix = clauseText.slice(0, q)
  const re = kind === 'single'
    ? /^\(?\s*(LOWER\(NAME\)|NAME)\s+(=|<>|LIKE|NOT LIKE)\s*$/i
    : /^\(?\s*(LOWER\(NAME\)|NAME)\s+(IN|NOT IN)\s*\(\s*$/i
  if (!re.test(prefix)) return 'unexpected prefix: [' + prefix + '] in: ' + clauseText
  let pos = q
  while (true) {
    let i = pos + 1
    while (i < clauseText.length) {
      if (clauseText[i] === "'") {
        if (clauseText[i + 1] === "'") { i += 2; continue }
        break
      }
      i++
    }
    if (i >= clauseText.length) return 'unterminated literal in: ' + clauseText
    const rest = clauseText.slice(i + 1)
    if (kind === 'list' && rest.startsWith(',')) {
      pos = i + 2
      while (clauseText[pos] === ' ') pos++
      if (clauseText[pos] !== "'") return 'list item not quoted in: ' + clauseText
      continue
    }
    return /^[\s)]*$/.test(rest) ? '' : 'text outside the literal: [' + rest + '] in: ' + clauseText
  }
}

const plain = (x: any): any => JSON.parse(JSON.stringify(x))

// ---------------------------------------------------------------------------------------------

describe('TC-60 typed value: one doubling, on each operator (P24)', () => {
  it("TC-60 is: o'brien", () => {
    expect(built(expr(clause('STRING_OPERATOR_IS', "o'brien")))).toBe("LOWER(NAME) = 'o''brien'")
  })
  it("TC-60 contains: o'b", () => {
    expect(built(expr(clause('STRING_OPERATOR_CONTAINS', "o'b")))).toBe("LOWER(NAME) LIKE '%o''b%'")
  })
  it("TC-60 starts with: o'b", () => {
    expect(built(expr(clause('STRING_OPERATOR_STARTS_WITH', "o'b")))).toBe("LOWER(NAME) LIKE 'o''b%'")
  })
  it("TC-60 is not: o'brien", () => {
    expect(built(expr(clause('STRING_OPERATOR_IS_NOT', "o'brien")))).toBe("LOWER(NAME) <> 'o''brien'")
  })
  // TC-60a: ends with is not in the brief's table; by the same rule as starts with (the % goes on the other side)
  it("TC-60a ends with: o'b has the apostrophe doubled once", () => {
    const sql = built(expr(clause('STRING_OPERATOR_ENDS_WITH', "o'b")))
    expect(sql).toContain("'%o''b'")
    expect(sql).not.toContain("o''''b")
  })
  // path 6: a fixed value goes through the same call
  it("TC-60b fixed value (displayType NONE): one doubling", () => {
    const sql = built(expr(clause('STRING_OPERATOR_IS', "o'brien", 'NAME', true)))
    expect(sql).toContain("'o''brien'")
    expect(sql).not.toContain("o''''brien")
  })
})

describe('TC-61 "is any of" list item: one doubling (P24)', () => {
  it("TC-61 O'Brien and Smith", () => {
    expect(built(expr(clause('STRING_OPERATOR_IS_ANY_OF', ["O'Brien", 'Smith'])))).toBe("LOWER(NAME) IN ('o''brien','smith')")
  })
  it("TC-61a a single apostrophe item", () => {
    const sql = built(expr(clause('STRING_OPERATOR_IS_ANY_OF', ["o'brien"])))
    expect(sql).toContain("('o''brien')")
    expect(sql).not.toContain("o''''brien")
  })
})

describe('TC-62 plain string value, deep link form: sanitizeSqlExpression leaves the apostrophe single (P24)', () => {
  it("TC-62 string value o'brien stays o'brien", () => {
    const e: any = Immutable({
      logicalOperator: 'AND',
      parts: [{
        type: 'SINGLE', jimuFieldName: 'NAME', operator: 'STRING_OPERATOR_IS',
        valueOptions: { isValid: true, sourceType: 'USER_INPUT', inputEditor: 'TEXT_BOX', value: "o'brien" },
        displayType: 'USE_ASK_FOR_VALUE', caseSensitive: false
      }]
    })
    const out: any = sanitizeSqlExpression(e)
    expect(out.parts[0].valueOptions.value).toBe("o'brien")
  })
  it("TC-62a string value with several apostrophes stays as typed", () => {
    const e: any = Immutable({
      logicalOperator: 'AND',
      parts: [{
        type: 'SINGLE', jimuFieldName: 'NAME', operator: 'STRING_OPERATOR_IS',
        valueOptions: { isValid: true, sourceType: 'USER_INPUT', inputEditor: 'TEXT_BOX', value: "d'a'rcy" },
        displayType: 'USE_ASK_FOR_VALUE', caseSensitive: false
      }]
    })
    const out: any = sanitizeSqlExpression(e)
    expect(out.parts[0].valueOptions.value).toBe("d'a'rcy")
  })
})

describe("TC-63 o'brien in each mode (P25)", () => {
  const e = (): any => expr(clause('STRING_OPERATOR_IS', "o'brien"))
  it('TC-63 Uppercase on a case sensitive data source', () => {
    expect(sent(e(), 'upper', true)).toBe("NAME = 'O''BRIEN'")
  })
  it('TC-63 Lowercase on a case sensitive data source', () => {
    expect(sent(e(), 'lower', true)).toBe("NAME = 'o''brien'")
  })
  it('TC-63 Mixed on a case sensitive data source', () => {
    expect(sent(e(), 'mixed', true)).toBe("LOWER(NAME) = 'o''brien'")
  })
  it.each([['upper'], ['lower'], ['mixed']] as any)('TC-63 %s on a data source that is not case sensitive', (mode: any) => {
    expect(sent(e(), mode, false)).toBe("NAME = 'o''brien'")
  })
})

describe('TC-64 injection values stay one literal (P26): must pass before and after the fix', () => {
  const values = ["x' OR '1'='1", "a'; DROP TABLE x", "x' --", "a') OR (1=1"]
  const singleOps: Op[] = ['STRING_OPERATOR_IS', 'STRING_OPERATOR_IS_NOT', 'STRING_OPERATOR_CONTAINS', 'STRING_OPERATOR_STARTS_WITH', 'STRING_OPERATOR_ENDS_WITH']
  const modes = ['upper', 'lower', 'mixed'] as const
  const kinds = [true, false]

  for (const v of values) {
    for (const op of singleOps) {
      for (const m of modes) {
        for (const cs of kinds) {
          it(`TC-64 ${op} ${JSON.stringify(v)} mode ${m} caseSensitiveDS ${String(cs)}`, () => {
            const out = sent(expr(clause(op, v)), m, cs)
            expect(checkLiterals(out, 'single')).toBe('')
          })
        }
      }
    }
    for (const m of modes) {
      for (const cs of kinds) {
        it(`TC-64 IS_ANY_OF ${JSON.stringify(v)} mode ${m} caseSensitiveDS ${String(cs)}`, () => {
          const out = sent(expr(clause('STRING_OPERATOR_IS_ANY_OF', [v])), m, cs)
          expect(checkLiterals(out, 'list')).toBe('')
        })
        it(`TC-64 IS_ANY_OF two items ${JSON.stringify(v)} mode ${m} caseSensitiveDS ${String(cs)}`, () => {
          const out = sent(expr(clause('STRING_OPERATOR_IS_ANY_OF', [v, 'Smith'])), m, cs)
          expect(checkLiterals(out, 'list')).toBe('')
        })
      }
    }
  }

  // the checker itself: it must accept one doubling and two doublings, and reject a broken-out value
  it('TC-64a checker accepts a value doubled once', () => {
    expect(checkLiterals("LOWER(NAME) = 'o''brien'", 'single')).toBe('')
  })
  it('TC-64a checker accepts a value doubled twice', () => {
    expect(checkLiterals("LOWER(NAME) = 'o''''brien'", 'single')).toBe('')
  })
  it('TC-64a checker rejects text outside the literal', () => {
    expect(checkLiterals("NAME = 'x' OR '1'='1'", 'single')).not.toBe('')
  })
})

describe('TC-65 sanitizeQueryInput keeps behaviors 1, 2, 3, 5 (P27)', () => {
  it.each([[undefined], [null], [5], [{}], [['a']], [true]] as any)('TC-65 non-string %p gives null', (v: any) => {
    expect(sanitizeQueryInput(v)).toBeNull()
  })
  it('TC-65 empty string gives null', () => {
    expect(sanitizeQueryInput('')).toBeNull()
  })
  it('TC-65 whitespace only gives null', () => {
    expect(sanitizeQueryInput('   \t ')).toBeNull()
  })
  it('TC-65 trims leading and trailing whitespace', () => {
    expect(sanitizeQueryInput('  smith  ')).toBe('smith')
  })
  it('TC-65 keeps inner spaces', () => {
    expect(sanitizeQueryInput('van  der berg')).toBe('van  der berg')
  })
  it.each([['50%'], ['a_b'], ['x;y'], ['x--y'], ['a(b)'], ['a) OR (b'], ['%_;-- ()']])('TC-65 keeps %s as it is', (s: string) => {
    expect(sanitizeQueryInput(s)).toBe(s)
  })
})

describe('TC-66 sanitizeQueryInput no longer doubles an apostrophe (P27)', () => {
  it("TC-66 O'Malley comes back as O'Malley", () => {
    expect(sanitizeQueryInput("O'Malley")).toBe("O'Malley")
  })
  it("TC-66 several apostrophes are left single", () => {
    expect(sanitizeQueryInput("d'a'rcy")).toBe("d'a'rcy")
  })
  it("TC-66 trimmed and apostrophe single together", () => {
    expect(sanitizeQueryInput("  o'brien ")).toBe("o'brien")
  })
  it("TC-66 an apostrophe alone stays one", () => {
    expect(sanitizeQueryInput("'")).toBe("'")
  })
})

describe('TC-67 sanitizeSqlExpression keeps behaviors 1 to 4 (P28)', () => {
  const single = (value: any): any => ({
    type: 'SINGLE', jimuFieldName: 'NAME', operator: 'STRING_OPERATOR_IS',
    valueOptions: { isValid: true, sourceType: 'USER_INPUT', inputEditor: 'TEXT_BOX', value },
    displayType: 'USE_ASK_FOR_VALUE', caseSensitive: false
  })
  const mk = (...parts: any[]): any => Immutable({ logicalOperator: 'AND', parts })

  it('TC-67 (1) null comes back as null', () => {
    expect(sanitizeSqlExpression(null as any)).toBeNull()
  })
  it('TC-67 (1) undefined comes back as undefined', () => {
    expect(sanitizeSqlExpression(undefined as any)).toBeUndefined()
  })
  it('TC-67 (1) an expression with no parts comes back as the same object', () => {
    const e: any = Immutable({ logicalOperator: 'AND' })
    expect(sanitizeSqlExpression(e)).toBe(e)
  })
  it('TC-67 (2) a string value is trimmed', () => {
    const out: any = sanitizeSqlExpression(mk(single('  smith  ')))
    expect(out.parts[0].valueOptions.value).toBe('smith')
  })
  it('TC-67 (2) array items: a string value is trimmed, the label and other keys are kept', () => {
    const e = mk(single([{ value: '  smith ', label: '  smith ', extra: 'k' }]))
    const out: any = sanitizeSqlExpression(e)
    expect(plain(out.parts[0].valueOptions.value)).toEqual([{ value: 'smith', label: '  smith ', extra: 'k' }])
  })
  it('TC-67 (2) array items that are not objects with a string value are left alone', () => {
    const items = ['bare', 5, null, { value: 7, label: 'seven' }, { label: 'no value' }]
    const out: any = sanitizeSqlExpression(mk(single(items)))
    expect(plain(out.parts[0].valueOptions.value)).toEqual(items)
  })
  it('TC-67 (3) a part that is not a single clause is left alone', () => {
    const set = { type: 'SET', logicalOperator: 'OR', parts: [single('  inner  ')] }
    const e = mk(set)
    const out: any = sanitizeSqlExpression(e)
    expect(plain(out.parts[0])).toEqual(plain(set))
  })
  it('TC-67 (3) number and null values are left alone', () => {
    const e = mk(single(42), single(null))
    const out: any = sanitizeSqlExpression(e)
    expect(out.parts[0].valueOptions.value).toBe(42)
    expect(out.parts[1].valueOptions.value).toBeNull()
  })
  it('TC-67 (2) a clause without a value is left alone', () => {
    const p: any = single('x')
    delete p.valueOptions.value
    const e = mk(p)
    expect(sanitizeSqlExpression(e)).toBe(e)
  })
  it('TC-67 (4) returns the same object when nothing changed (string)', () => {
    const e = mk(single('smith'))
    expect(sanitizeSqlExpression(e)).toBe(e)
  })
  it('TC-67 (4) returns the same object when nothing changed (array)', () => {
    const e = mk(single([{ value: 'smith', label: 'smith' }, { value: 'jones', label: 'jones' }]))
    expect(sanitizeSqlExpression(e)).toBe(e)
  })
  it('TC-67b (4) returns the same object for an apostrophe value once the widget stops doubling it (fails until the fix)', () => {
    const e = mk(single("o'brien"))
    expect(sanitizeSqlExpression(e)).toBe(e)
  })
  it('TC-67 only the parts that need it change; the others keep their values', () => {
    const e = mk(single(' a '), single('b'), single(7))
    const out: any = sanitizeSqlExpression(e)
    expect(out.parts[0].valueOptions.value).toBe('a')
    expect(out.parts[1].valueOptions.value).toBe('b')
    expect(out.parts[2].valueOptions.value).toBe(7)
  })
  it("TC-67c string value with whitespace and an apostrophe is trimmed, apostrophe single", () => {
    const out: any = sanitizeSqlExpression(mk(single("  O'Reilly  ")))
    expect(out.parts[0].valueOptions.value).toBe("O'Reilly")
  })
  it('TC-67d every item of a list is trimmed, labels kept', () => {
    const out: any = sanitizeSqlExpression(mk(single([
      { value: '  Reilly  ', label: 'Reilly' },
      { value: '  Smith  ', label: 'Smith' }
    ])))
    expect(plain(out.parts[0].valueOptions.value)).toEqual([
      { value: 'Reilly', label: 'Reilly' },
      { value: 'Smith', label: 'Smith' }
    ])
  })
  it('TC-67d three items, only the middle needs trimming: the others are kept as they were', () => {
    const out: any = sanitizeSqlExpression(mk(single([
      { value: 'Jones', label: 'Jones label' },
      { value: '  Reilly  ', label: 'Reilly label' },
      { value: 'Smith', label: 'Smith label' }
    ])))
    expect(plain(out.parts[0].valueOptions.value)).toEqual([
      { value: 'Jones', label: 'Jones label' },
      { value: 'Reilly', label: 'Reilly label' },
      { value: 'Smith', label: 'Smith label' }
    ])
  })
  it("TC-67e list items with whitespace and an apostrophe: trimmed, apostrophe single, labels untouched", () => {
    const out: any = sanitizeSqlExpression(mk(single([
      { value: "  O'Reilly  ", label: "O'Reilly" },
      { value: '  Smith  ', label: 'Smith' }
    ])))
    expect(plain(out.parts[0].valueOptions.value)).toEqual([
      { value: "O'Reilly", label: "O'Reilly" },
      { value: 'Smith', label: 'Smith' }
    ])
  })
  it('TC-67 does not mutate its input', () => {
    const e = mk(single('  a  '))
    sanitizeSqlExpression(e)
    expect((e as any).parts[0].valueOptions.value).toBe('  a  ')
  })
  // TC-67a: whitespace only is null from sanitizeQueryInput; the list says the result is written back when it differs.
  it('TC-67a a whitespace-only string value is written back as null (inferred from behaviors 2 and sanitizeQueryInput 3)', () => {
    const out: any = sanitizeSqlExpression(mk(single('   ')))
    expect(out.parts[0].valueOptions.value).toBeNull()
  })
})

describe('TC-68 detectFreeFormInput escapes a fixed clause apostrophe once (P29, path 9)', () => {
  const free = {
    type: 'SINGLE', jimuFieldName: 'NAME', operator: 'STRING_OPERATOR_CONTAINS',
    valueOptions: { isValid: true, sourceType: 'USER_INPUT', inputEditor: 'TEXT_BOX', value: [] },
    displayType: 'USE_ASK_FOR_VALUE', caseSensitive: false
  }
  const fixed = {
    type: 'SINGLE', jimuFieldName: 'OWNER', operator: 'STRING_OPERATOR_IS',
    valueOptions: { isValid: true, sourceType: 'FIXED', inputEditor: 'TEXT_BOX', value: [{ value: "O'Brien", label: "O'Brien" }] },
    displayType: 'NONE', caseSensitive: false
  }
  it("TC-68 additionalWhere holds O'Brien with the apostrophe doubled once", () => {
    const out = detectFreeFormInput(Immutable({ logicalOperator: 'AND', parts: [free, fixed] }) as any)
    expect(out.additionalWhere).not.toBeNull()
    expect(out.additionalWhere as string).toContain("'O''Brien'")
    expect(out.additionalWhere as string).not.toContain("O''''Brien")
  })
  it('TC-68a the free-form field is reported', () => {
    const out = detectFreeFormInput(Immutable({ logicalOperator: 'AND', parts: [free, fixed] }) as any)
    expect(out.isFreeForm).toBe(true)
    expect(out.fieldName).toBe('NAME')
  })
})

describe('TC-69 end to end: prepared expression, real ExB builder, then applyTextCaseMode (P24, P25)', () => {
  const two = (): any => expr(
    clause('STRING_OPERATOR_IS', "o'brien", 'NAME'),
    clause('STRING_OPERATOR_CONTAINS', "d'arcy", 'OWNER')
  )
  it('TC-69 the built clause carries each apostrophe once', () => {
    const b = built(two())
    expect(b).toContain("LOWER(NAME) = 'o''brien'")
    expect(b).toContain("LOWER(OWNER) LIKE '%d''arcy%'")
    expect(b).not.toContain("''''")
  })
  it('TC-69 Uppercase', () => {
    const s = sent(two(), 'upper')
    expect(s).toContain("NAME = 'O''BRIEN'")
    expect(s).toContain("OWNER LIKE '%D''ARCY%'")
    expect(s).not.toContain('LOWER(')
    expect(s).not.toContain("''''")
  })
  it('TC-69 Lowercase', () => {
    const s = sent(two(), 'lower')
    expect(s).toContain("NAME = 'o''brien'")
    expect(s).toContain("OWNER LIKE '%d''arcy%'")
    expect(s).not.toContain('LOWER(')
    expect(s).not.toContain("''''")
  })
  it('TC-69 Mixed is ExB clause untouched', () => {
    const s = sent(two(), 'mixed')
    expect(s).toBe(built(two()))
    expect(s).toContain("LOWER(NAME) = 'o''brien'")
    expect(s).toContain("LOWER(OWNER) LIKE '%d''arcy%'")
  })
})
