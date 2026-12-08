import { generateQueryParams } from '../src/runtime/query-utils'
import { resolveTextCaseMode } from '../src/runtime/text-case'
import { DEFAULT_QUERY_ITEM } from '../src/default-query-item'
import { FieldsType } from '../src/config'
import { Immutable } from 'jimu-core'

// Cold-room acceptance tests for docs/specs/TEXT_CASE_BRIEF.md (generateQueryParams).
// Authored from the brief only. Do not edit to make them pass.

const mockLog = jest.fn()
jest.mock('widgets/shared-code/mapsimple-common', () => ({
  ...jest.requireActual('widgets/shared-code/mapsimple-common'),
  createQuerySimpleDebugLogger: () => ({ log: (...args: any[]) => mockLog(...args) })
}))

jest.mock('jimu-core', () => {
  return {
    ...jest.requireActual('jimu-core'),
    dataSourceUtils: {
      getArcGISSQL: jest.fn().mockImplementation((sqlExpr) => ({ sql: sqlExpr.sql })),
      changeJSAPIGeometryTypeToRestAPIGeometryType: jest.fn().mockReturnValue('esriGeometryPoint')
    }
  }
})

type Mode = 'upper' | 'lower' | 'mixed'
const ALL_MODES: Mode[] = ['upper', 'lower', 'mixed']

function makeDS (): any {
  return {
    getDataSourceJson: jest.fn().mockReturnValue({}),
    getOriginDataSources: jest.fn().mockReturnValue([{
      getCurrentQueryParams: jest.fn().mockReturnValue({}),
      getSchema: jest.fn().mockReturnValue({ fields: {} }),
      getPopupInfo: jest.fn().mockReturnValue({ fieldInfos: [] })
    }]),
    getIdField: jest.fn().mockReturnValue('OBJECTID'),
    mergeQueryParams: jest.fn().mockImplementation((base, extra) => ({ ...base, ...extra })),
    setSourceRecords: jest.fn()
  }
}

function baseItem (extra: any = {}): any {
  return {
    configId: 'q-1',
    useAttributeFilter: true,
    useSpatialFilter: false,
    resultFieldsType: FieldsType.SelectAttributes,
    resultDisplayFields: ['FIELD1'],
    resultTitleExpression: '{{FIELD2}}',
    ...extra
  }
}

function run (sql: string, itemExtra: any = {}, immutable = true): any {
  const raw = baseItem(itemExtra)
  const item = immutable ? Immutable(raw) : raw
  return generateQueryParams(makeDS(), { sql } as any, null, item as any, 1, 10)
}

function callsFor (tag: string, event?: string): any[] {
  return mockLog.mock.calls.filter((c) => c[0] === tag && (event === undefined || c[1]?.event === event))
}

beforeEach(() => {
  mockLog.mockClear()
})

describe('TC-30 no textCaseMode: existing behavior is unchanged', () => {
  const cases: Array<[string, string]> = [
    ["LOWER(MYFIELD) = 'abc'", "MYFIELD = 'ABC'"],
    ["LOWER(NAME) LIKE '%john%'", "NAME LIKE '%JOHN%'"],
    ["LOWER(FIELD1) = 'abc' AND LOWER(FIELD2) LIKE '%xyz%'", "FIELD1 = 'ABC' AND FIELD2 LIKE '%XYZ%'"],
    ["LOWER(PIN) = 'aBc123D'", "PIN = 'ABC123D'"],
    ["MYFIELD = 'NORMAL'", "MYFIELD = 'NORMAL'"]
  ]
  it.each(cases)('TC-30 Immutable item: %s', (sql, expected) => {
    expect(run(sql).where).toBe(expected)
  })
  it.each(cases)('TC-30 plain item: %s', (sql, expected) => {
    expect(run(sql, {}, false).where).toBe(expected)
  })
  it('TC-30 IN, <> and NOT LIKE stay wrapped as r028.169 sent them', () => {
    expect(run("LOWER(RANGE_NAME) IN ('churchill')").where).toBe("LOWER(RANGE_NAME) IN ('churchill')")
    expect(run("LOWER(F) <> 'x'").where).toBe("LOWER(F) <> 'x'")
    expect(run("LOWER(F) NOT LIKE '%x%'").where).toBe("LOWER(F) NOT LIKE '%x%'")
  })
})

describe('TC-31 an explicit mode on the query item is applied', () => {
  const expectations: Record<Mode, Array<[string, string]>> = {
    upper: [
      ["LOWER(MYFIELD) = 'abc'", "MYFIELD = 'ABC'"],
      ["LOWER(NAME) LIKE '%john%'", "NAME LIKE '%JOHN%'"],
      ["LOWER(FIELD1) = 'abc' AND LOWER(FIELD2) LIKE '%xyz%'", "FIELD1 = 'ABC' AND FIELD2 LIKE '%XYZ%'"],
      ["LOWER(PIN) = 'aBc123D'", "PIN = 'ABC123D'"]
    ],
    lower: [
      ["LOWER(MYFIELD) = 'abc'", "MYFIELD = 'abc'"],
      ["LOWER(NAME) LIKE '%john%'", "NAME LIKE '%john%'"],
      ["LOWER(FIELD1) = 'abc' AND LOWER(FIELD2) LIKE '%xyz%'", "FIELD1 = 'abc' AND FIELD2 LIKE '%xyz%'"],
      ["LOWER(PIN) = 'aBc123D'", "PIN = 'abc123d'"]
    ],
    mixed: [
      ["LOWER(MYFIELD) = 'abc'", "LOWER(MYFIELD) = 'abc'"],
      ["LOWER(NAME) LIKE '%john%'", "LOWER(NAME) LIKE '%john%'"],
      ["LOWER(FIELD1) = 'abc' AND LOWER(FIELD2) LIKE '%xyz%'", "LOWER(FIELD1) = 'abc' AND LOWER(FIELD2) LIKE '%xyz%'"],
      ["LOWER(PIN) = 'aBc123D'", "LOWER(PIN) = 'aBc123D'"]
    ]
  }
  for (const mode of ALL_MODES) {
    it.each(expectations[mode])(`TC-31 ${mode}, Immutable item: %s`, (sql, expected) => {
      expect(run(sql, { textCaseMode: mode }, true).where).toBe(expected)
    })
    it.each(expectations[mode])(`TC-31 ${mode}, plain item: %s`, (sql, expected) => {
      expect(run(sql, { textCaseMode: mode }, false).where).toBe(expected)
    })
  }
  it('TC-31 IN is untouched in every mode', () => {
    for (const mode of ALL_MODES) {
      expect(run("LOWER(RANGE_NAME) IN ('churchill')", { textCaseMode: mode }).where)
        .toBe("LOWER(RANGE_NAME) IN ('churchill')")
    }
  })
})

describe('TC-32 1=1 and attribute filter off are unaffected', () => {
  it.each(ALL_MODES)('TC-32 1=1 in %s', (mode) => {
    expect(run('1=1', { textCaseMode: mode }).where).toBe('1=1')
    expect(run('1=1', { textCaseMode: mode }, false).where).toBe('1=1')
  })
  // The brief does not say what where is when the filter is off, only that it is
  // unaffected by the mode. So: the result must not depend on the mode.
  it('TC-32 attribute filter off gives the same where in every mode', () => {
    const sql = "LOWER(MYFIELD) = 'abc'"
    const wheres = ALL_MODES.map((m) => run(sql, { useAttributeFilter: false, textCaseMode: m }).where)
    expect(wheres[1]).toBe(wheres[0])
    expect(wheres[2]).toBe(wheres[0])
    const noMode = run(sql, { useAttributeFilter: false }).where
    expect(noMode).toBe(wheres[0])
  })
})

describe('TC-33 no textCaseMode, apostrophe value', () => {
  it("TC-33 LOWER(NAME) = 'o''brien' gives NAME = 'O''BRIEN'", () => {
    expect(run("LOWER(NAME) = 'o''brien'").where).toBe("NAME = 'O''BRIEN'")
  })
  it("TC-33 plain item gives the same", () => {
    expect(run("LOWER(NAME) = 'o''brien'", {}, false).where).toBe("NAME = 'O''BRIEN'")
  })
})

describe('TC-34 text-case-applied is logged on TASK', () => {
  it('TC-34 saved mode upper', () => {
    const sql = "LOWER(MYFIELD) = 'abc'"
    run(sql, { textCaseMode: 'upper' })
    const calls = callsFor('TASK', 'text-case-applied')
    expect(calls).toHaveLength(1)
    expect(calls[0][1]).toEqual(expect.objectContaining({
      event: 'text-case-applied',
      configId: 'q-1',
      mode: 'upper',
      source: 'saved',
      original: sql,
      sent: "MYFIELD = 'ABC'",
      changed: true
    }))
  })
  it('TC-34 saved mode lower', () => {
    run("LOWER(MYFIELD) = 'ABC'", { textCaseMode: 'lower' })
    const calls = callsFor('TASK', 'text-case-applied')
    expect(calls).toHaveLength(1)
    expect(calls[0][1]).toEqual(expect.objectContaining({
      mode: 'lower', source: 'saved', sent: "MYFIELD = 'abc'", changed: true
    }))
  })
  it('TC-34 saved mode mixed: sent equals original, changed false', () => {
    const sql = "LOWER(MYFIELD) = 'abc'"
    run(sql, { textCaseMode: 'mixed' })
    const calls = callsFor('TASK', 'text-case-applied')
    expect(calls).toHaveLength(1)
    expect(calls[0][1]).toEqual(expect.objectContaining({
      configId: 'q-1', mode: 'mixed', source: 'saved', original: sql, sent: sql, changed: false
    }))
  })
  it('TC-34 no mode: upper/default', () => {
    const sql = "LOWER(MYFIELD) = 'abc'"
    run(sql)
    const calls = callsFor('TASK', 'text-case-applied')
    expect(calls).toHaveLength(1)
    expect(calls[0][1]).toEqual(expect.objectContaining({
      configId: 'q-1', mode: 'upper', source: 'default', original: sql, sent: "MYFIELD = 'ABC'", changed: true
    }))
  })
  it('TC-34 no mode, clause with nothing to rewrite: changed false', () => {
    const sql = "MYFIELD = 'NORMAL'"
    run(sql)
    const calls = callsFor('TASK', 'text-case-applied')
    expect(calls).toHaveLength(1)
    expect(calls[0][1]).toEqual(expect.objectContaining({ original: sql, sent: sql, changed: false }))
  })
  it('TC-34 invalid saved value reports source invalid', () => {
    run("LOWER(MYFIELD) = 'abc'", { textCaseMode: 'Upper' })
    const calls = callsFor('TASK', 'text-case-applied')
    expect(calls).toHaveLength(1)
    expect(calls[0][1]).toEqual(expect.objectContaining({ mode: 'upper', source: 'invalid' }))
  })
  it('TC-34 logs on every call', () => {
    run("LOWER(A) = 'x'")
    run("LOWER(A) = 'x'")
    expect(callsFor('TASK', 'text-case-applied')).toHaveLength(2)
  })
})

describe('TC-35 sql-optimized is kept alongside text-case-applied', () => {
  it('TC-35 logged with original and optimized when the clause changed', () => {
    const sql = "LOWER(MYFIELD) = 'abc'"
    run(sql, { textCaseMode: 'upper' })
    const calls = callsFor('TASK', 'sql-optimized')
    expect(calls).toHaveLength(1)
    expect(calls[0][1]).toEqual(expect.objectContaining({ original: sql, optimized: "MYFIELD = 'ABC'" }))
    expect(callsFor('TASK', 'text-case-applied')).toHaveLength(1)
  })
  it('TC-35 logged for a query with no saved mode', () => {
    run("LOWER(MYFIELD) = 'abc'")
    expect(callsFor('TASK', 'sql-optimized')).toHaveLength(1)
  })
  it('TC-35 logged in lower mode', () => {
    run("LOWER(MYFIELD) = 'ABC'", { textCaseMode: 'lower' })
    const calls = callsFor('TASK', 'sql-optimized')
    expect(calls).toHaveLength(1)
    expect(calls[0][1]).toEqual(expect.objectContaining({ optimized: "MYFIELD = 'abc'" }))
  })
  it('TC-35 not logged in Mixed', () => {
    run("LOWER(MYFIELD) = 'abc'", { textCaseMode: 'mixed' })
    expect(callsFor('TASK', 'sql-optimized')).toHaveLength(0)
  })
  it('TC-35 not logged when nothing changed in Uppercase', () => {
    run("MYFIELD = 'NORMAL'", { textCaseMode: 'upper' })
    run("LOWER(RANGE_NAME) IN ('churchill')", { textCaseMode: 'upper' })
    expect(callsFor('TASK', 'sql-optimized')).toHaveLength(0)
  })
})

describe('TC-36 an invalid saved value is Uppercase and is reported', () => {
  const bad: any[] = ['Upper', 'UPPER', 'Mixed', 'auto', '', 5]
  it.each(bad.map((b) => [b]))('TC-36 %p sends the Uppercase form', (v) => {
    expect(run("LOWER(MYFIELD) = 'abc'", { textCaseMode: v }).where).toBe("MYFIELD = 'ABC'")
  })
  it.each(bad.map((b) => [b]))('TC-36 %p makes a BUG call with the brief fields', (v) => {
    run("LOWER(MYFIELD) = 'abc'", { textCaseMode: v })
    const bugs = callsFor('BUG')
    expect(bugs).toHaveLength(1)
    expect(bugs[0][1]).toEqual(expect.objectContaining({
      bugId: 'BUG-TEXT-CASE-INVALID-MODE',
      category: 'QUERY-EXEC',
      description: expect.any(String),
      configId: 'q-1',
      value: v
    }))
  })
  it('TC-36 BUG is logged on every call', () => {
    run("LOWER(MYFIELD) = 'abc'", { textCaseMode: 'Upper' })
    run("LOWER(MYFIELD) = 'abc'", { textCaseMode: 'Upper' })
    run("LOWER(MYFIELD) = 'abc'", { textCaseMode: 'Upper' })
    expect(callsFor('BUG')).toHaveLength(3)
  })
  it('TC-36 BUG is logged for a plain object too', () => {
    run("LOWER(MYFIELD) = 'abc'", { textCaseMode: 'Upper' }, false)
    expect(callsFor('BUG')).toHaveLength(1)
  })
  it('TC-36 no BUG for a valid mode', () => {
    for (const m of ALL_MODES) run("LOWER(MYFIELD) = 'abc'", { textCaseMode: m })
    expect(callsFor('BUG')).toHaveLength(0)
  })
  it('TC-36 no BUG when the mode is absent', () => {
    run("LOWER(MYFIELD) = 'abc'")
    expect(callsFor('BUG')).toHaveLength(0)
  })
  it('TC-36 no BUG when the mode is null', () => {
    run("LOWER(MYFIELD) = 'abc'", { textCaseMode: null })
    expect(callsFor('BUG')).toHaveLength(0)
  })
})

describe('TC-37 DEFAULT_QUERY_ITEM does not carry a mode', () => {
  it('TC-37 has no textCaseMode key', () => {
    expect('textCaseMode' in (DEFAULT_QUERY_ITEM as any)).toBe(false)
    expect(Object.keys(DEFAULT_QUERY_ITEM as any)).not.toContain('textCaseMode')
  })
  it('TC-37 spreading the defaults over an item with no mode still resolves to upper/default', () => {
    const merged: any = Object.assign({}, DEFAULT_QUERY_ITEM, { configId: 'q-1' })
    expect(resolveTextCaseMode(merged.textCaseMode)).toEqual({ mode: 'upper', source: 'default' })
  })
  it('TC-37 an item merged over the defaults keeps its own saved mode', () => {
    const merged: any = Object.assign({}, DEFAULT_QUERY_ITEM, { configId: 'q-1', textCaseMode: 'mixed' })
    expect(resolveTextCaseMode(merged.textCaseMode)).toEqual({ mode: 'mixed', source: 'saved' })
  })
  it('TC-37 generateQueryParams on a defaults-merged item with no mode sends the Uppercase form', () => {
    const merged: any = Object.assign({}, DEFAULT_QUERY_ITEM, baseItem())
    const params = generateQueryParams(makeDS(), { sql: "LOWER(MYFIELD) = 'abc'" } as any, null, merged, 1, 10)
    expect(params.where).toBe("MYFIELD = 'ABC'")
  })
})

describe('TC-37a absence cases in generateQueryParams', () => {
  it('TC-37a a null textCaseMode is the same as none', () => {
    const r = run("LOWER(MYFIELD) = 'abc'", { textCaseMode: null })
    expect(r.where).toBe("MYFIELD = 'ABC'")
    const calls = callsFor('TASK', 'text-case-applied')
    expect(calls[0][1]).toEqual(expect.objectContaining({ mode: 'upper', source: 'default' }))
  })
  it('TC-37a an empty clause does not throw and logs no sql-optimized', () => {
    expect(() => run('')).not.toThrow()
    expect(callsFor('TASK', 'sql-optimized')).toHaveLength(0)
  })
  it('TC-37a a clause with no LOWER( is sent as is in every mode', () => {
    for (const m of ALL_MODES) {
      expect(run("MYFIELD = 'Mixed Case'", { textCaseMode: m }).where).toBe("MYFIELD = 'Mixed Case'")
    }
  })
  it('TC-37a an unterminated quote is sent as is in every mode', () => {
    for (const m of ALL_MODES) {
      expect(run("LOWER(MYFIELD) = 'abc", { textCaseMode: m }).where).toBe("LOWER(MYFIELD) = 'abc")
    }
  })
  it('TC-37a a typed value that looks like a clause is not altered', () => {
    const sql = "(LOWER(A) = 'x') AND (A2 = 'it''s lower(q) = ''z''')"
    expect(run(sql, { textCaseMode: 'upper' }).where).toBe("(A = 'X') AND (A2 = 'it''s lower(q) = ''z''')")
    expect(run(sql, { textCaseMode: 'mixed' }).where).toBe(sql)
  })
})
