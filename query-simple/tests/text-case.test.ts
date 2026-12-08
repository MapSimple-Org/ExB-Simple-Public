import {
  TEXT_CASE_MODES,
  resolveTextCaseMode,
  applyTextCaseMode,
  haveQueryFieldsChanged
} from '../src/runtime/text-case'

// Cold-room acceptance tests for docs/specs/TEXT_CASE_BRIEF.md.
// Authored from the brief only. Do not edit to make them pass.

type Mode = 'upper' | 'lower' | 'mixed'
const ALL_MODES: Mode[] = ['upper', 'lower', 'mixed']

describe('TC-05 TEXT_CASE_MODES is exactly the three modes', () => {
  it('TC-05 equals [upper, lower, mixed] in that order', () => {
    expect([...TEXT_CASE_MODES]).toEqual(['upper', 'lower', 'mixed'])
  })
})

describe('TC-01 resolveTextCaseMode: no saved mode is Uppercase', () => {
  it('TC-01 undefined gives upper/default', () => {
    expect(resolveTextCaseMode(undefined)).toEqual({ mode: 'upper', source: 'default' })
  })
  it('TC-01 null gives upper/default', () => {
    expect(resolveTextCaseMode(null)).toEqual({ mode: 'upper', source: 'default' })
  })
})

describe('TC-02 resolveTextCaseMode: a saved mode is used as saved', () => {
  it.each(ALL_MODES)('TC-02 %s gives that mode with source saved', (m) => {
    expect(resolveTextCaseMode(m)).toEqual({ mode: m, source: 'saved' })
  })
})

describe('TC-03 resolveTextCaseMode never throws on wrong types', () => {
  const weird: any[] = [42, 0, NaN, true, false, {}, { mode: 'upper' }, [], ['upper'], () => 'upper', Symbol('x')]
  it('TC-03 does not throw and reports invalid', () => {
    for (const v of weird) {
      expect(() => resolveTextCaseMode(v)).not.toThrow()
      expect(resolveTextCaseMode(v)).toEqual({ mode: 'upper', source: 'invalid' })
    }
  })
})

describe('TC-04 resolveTextCaseMode: anything else is upper/invalid', () => {
  const bad: any[] = ['', 'UPPER', 'Upper', 'Mixed', 'auto', 0, {}]
  it.each(bad.map((b) => [b]))('TC-04 %p gives upper/invalid', (v) => {
    expect(resolveTextCaseMode(v)).toEqual({ mode: 'upper', source: 'invalid' })
  })
})

// ---------------------------------------------------------------------
// applyTextCaseMode
// ---------------------------------------------------------------------

// Fixtures shared by TC-10 (Mixed unchanged) and used across TC-11 to TC-17.
const FIXTURES: string[] = [
  "LOWER(F) = 'v'",
  "LOWER(NAME) = 'aBc'",
  "lower(F) = 'v'",
  "LOWER(F) LIKE '%v%'",
  "LOWER(F) LIKE 'v%'",
  "LOWER(F) LIKE '%v'",
  "LOWER(F) like '%v%'",
  "LOWER(NAME) = 'o''brien'",
  "LOWER(NAME) LIKE '%o''b%'",
  "(LOWER(A) = 'x') AND (A2 = 'it''s lower(q) = ''z''')",
  "LOWER(F) IN ('a','b')",
  "LOWER(F) NOT IN ('a','b')",
  "LOWER(F) <> 'x'",
  "LOWER(F) NOT LIKE '%x%'",
  "LOWER(F) = N'x'",
  "F = 'x'",
  "LOWER (F) = 'x'",
  "LOWER(UPPER(A)) = 'x'",
  'LOWER("A)B") = \'x\'',
  '1=1',
  "(LOWER(A) = 'Foo') AND (LOWER(B) LIKE '%Bar%') OR (C = 'Keep' AND D > 3)",
  "LOWER(F) = ''",
  "LOWER(F) = '123'",
  "LOWER(F) LIKE '%a_b%'",
  "LOWER(F) = 'a (b)'"
]

describe('TC-10 Mixed returns the input unchanged', () => {
  it.each(FIXTURES.map((f) => [f]))('TC-10 %s', (where) => {
    expect(applyTextCaseMode(where, 'mixed')).toBe(where)
  })
})

describe('TC-11 Uppercase: LOWER(F) = literal', () => {
  const cases: Array<[string, string]> = [
    ["LOWER(F) = 'v'", "F = 'V'"],
    ["LOWER(NAME) = 'aBc'", "NAME = 'ABC'"],
    ["lower(F) = 'v'", "F = 'V'"],
    ["Lower(F) = 'v'", "F = 'V'"],
    ["LOWER(MYFIELD) = 'abc'", "MYFIELD = 'ABC'"],
    ["LOWER(PIN) = 'aBc123D'", "PIN = 'ABC123D'"]
  ]
  it.each(cases)('TC-11 %s -> %s', (input, expected) => {
    expect(applyTextCaseMode(input, 'upper')).toBe(expected)
  })
  // Narrowest reading of P4: bare field, ONE space, operator, ONE space.
  it('TC-11a odd spacing is normalised to one space each side of the operator', () => {
    expect(applyTextCaseMode("LOWER(F)  =  'v'", 'upper')).toBe("F = 'V'")
  })
})

describe('TC-12 Uppercase: LOWER(F) LIKE literal', () => {
  const cases: Array<[string, string]> = [
    ["LOWER(F) LIKE '%v%'", "F LIKE '%V%'"],
    ["LOWER(F) LIKE 'v%'", "F LIKE 'V%'"],
    ["LOWER(F) LIKE '%v'", "F LIKE '%V'"],
    ["LOWER(F) like '%v%'", "F like '%V%'"],
    ["LOWER(NAME) LIKE '%john%'", "NAME LIKE '%JOHN%'"]
  ]
  it.each(cases)('TC-12 %s -> %s', (input, expected) => {
    expect(applyTextCaseMode(input, 'upper')).toBe(expected)
  })
})

describe('TC-13 Lowercase: bare field with the value lowercased', () => {
  const cases: Array<[string, string]> = [
    ["LOWER(F) = 'v'", "F = 'v'"],
    ["LOWER(NAME) = 'aBc'", "NAME = 'abc'"],
    ["LOWER(F) = 'ABC'", "F = 'abc'"],
    ["lower(F) = 'V'", "F = 'v'"],
    ["LOWER(F) LIKE '%v%'", "F LIKE '%v%'"],
    ["LOWER(F) LIKE 'V%'", "F LIKE 'v%'"],
    ["LOWER(F) LIKE '%V'", "F LIKE '%v'"],
    ["LOWER(F) like '%V%'", "F like '%v%'"],
    ["LOWER(PIN) = 'aBc123D'", "PIN = 'abc123d'"]
  ]
  it.each(cases)('TC-13 %s -> %s', (input, expected) => {
    expect(applyTextCaseMode(input, 'lower')).toBe(expected)
  })
})

describe('TC-14 apostrophe: the value is cased whole', () => {
  it("TC-14 Uppercase = 'o''brien' gives 'O''BRIEN'", () => {
    expect(applyTextCaseMode("LOWER(NAME) = 'o''brien'", 'upper')).toBe("NAME = 'O''BRIEN'")
  })
  it("TC-14 Lowercase = 'o''brien' gives 'o''brien'", () => {
    expect(applyTextCaseMode("LOWER(NAME) = 'o''brien'", 'lower')).toBe("NAME = 'o''brien'")
  })
  it("TC-14 Lowercase lowers an uppercase value with an apostrophe", () => {
    expect(applyTextCaseMode("LOWER(NAME) = 'O''BRIEN'", 'lower')).toBe("NAME = 'o''brien'")
  })
  it("TC-14 Uppercase LIKE '%o''b%' gives '%O''B%'", () => {
    expect(applyTextCaseMode("LOWER(NAME) LIKE '%o''b%'", 'upper')).toBe("NAME LIKE '%O''B%'")
  })
  it("TC-14 Lowercase LIKE '%O''B%' gives '%o''b%'", () => {
    expect(applyTextCaseMode("LOWER(NAME) LIKE '%O''B%'", 'lower')).toBe("NAME LIKE '%o''b%'")
  })
})

describe('TC-15 quoted text is never read as a clause', () => {
  const real = "(LOWER(A) = 'x') AND (A2 = 'it''s lower(q) = ''z''')"
  it('TC-15 Uppercase rewrites the real clause only', () => {
    expect(applyTextCaseMode(real, 'upper')).toBe("(A = 'X') AND (A2 = 'it''s lower(q) = ''z''')")
  })
  it('TC-15 Lowercase rewrites the real clause only', () => {
    expect(applyTextCaseMode(real, 'lower')).toBe("(A = 'x') AND (A2 = 'it''s lower(q) = ''z''')")
  })
  it('TC-15 Mixed leaves everything', () => {
    expect(applyTextCaseMode(real, 'mixed')).toBe(real)
  })
  const onlyLiteral = "A2 = 'lower(x) = ''y'''"
  it.each(ALL_MODES)('TC-15 a clause-shaped literal with no real clause is untouched in %s', (m) => {
    expect(applyTextCaseMode(onlyLiteral, m)).toBe(onlyLiteral)
  })
  // P6 applied to a literal that holds clause-shaped text inside a REAL clause value.
  it("TC-15a a real clause whose value contains lower(x) = '' text is cased as one literal", () => {
    expect(applyTextCaseMode("LOWER(F) = 'a lower(x) = ''b'", 'upper')).toBe("F = 'A LOWER(X) = ''B'")
    expect(applyTextCaseMode("LOWER(F) = 'a lower(x) = ''b'", 'lower')).toBe("F = 'a lower(x) = ''b'")
  })
})

describe('TC-16 left alone in Uppercase and Lowercase', () => {
  const alone: string[] = [
    "LOWER(F) IN ('a','b')",
    "LOWER(F) NOT IN ('a','b')",
    "LOWER(F) <> 'x'",
    "LOWER(F) NOT LIKE '%x%'",
    "LOWER(F) = N'x'",
    "F = 'x'",
    "LOWER (F) = 'x'",
    "LOWER(UPPER(A)) = 'x'",
    'LOWER("A)B") = \'x\'',
    "LOWER(\"A'B\") = 'x'",
    '1=1',
    'POP > 5',
    'ID = 5'
  ]
  const combos: Array<[string, Mode]> = []
  for (const w of alone) {
    combos.push([w, 'upper'])
    combos.push([w, 'lower'])
  }
  it.each(combos)('TC-16 %s in %s', (where, mode) => {
    expect(applyTextCaseMode(where, mode)).toBe(where)
  })
})

describe('TC-17 several clauses in one where', () => {
  const where = "(LOWER(A) = 'Foo') AND (LOWER(B) LIKE '%Bar%') OR (C = 'Keep' AND D > 3)"
  it('TC-17 Uppercase handles each clause, the rest is unchanged', () => {
    expect(applyTextCaseMode(where, 'upper')).toBe("(A = 'FOO') AND (B LIKE '%BAR%') OR (C = 'Keep' AND D > 3)")
  })
  it('TC-17 Lowercase handles each clause, the rest is unchanged', () => {
    expect(applyTextCaseMode(where, 'lower')).toBe("(A = 'foo') AND (B LIKE '%bar%') OR (C = 'Keep' AND D > 3)")
  })
  it('TC-17 two clauses on one field', () => {
    expect(applyTextCaseMode("LOWER(A) = 'x' OR LOWER(A) = 'y'", 'upper')).toBe("A = 'X' OR A = 'Y'")
  })
  it('TC-17 the existing multi-clause shape', () => {
    expect(applyTextCaseMode("LOWER(FIELD1) = 'abc' AND LOWER(FIELD2) LIKE '%xyz%'", 'upper'))
      .toBe("FIELD1 = 'ABC' AND FIELD2 LIKE '%XYZ%'")
  })
  it('TC-17 a rewritable clause beside an IN clause: only the first changes', () => {
    expect(applyTextCaseMode("LOWER(A) = 'x' AND LOWER(B) IN ('p','q')", 'upper'))
      .toBe("A = 'X' AND LOWER(B) IN ('p','q')")
  })
  it('TC-17 Mixed leaves the whole thing', () => {
    expect(applyTextCaseMode(where, 'mixed')).toBe(where)
  })
})

describe('TC-18 applyTextCaseMode returns its input when it cannot read it', () => {
  const inputs: any[] = ['', null, undefined, 42, "LOWER(F) = 'abc", "LOWER(F) = 'a''b"]
  const combos: Array<[any, Mode]> = []
  for (const i of inputs) for (const m of ALL_MODES) combos.push([i, m])
  it.each(combos)('TC-18 %p in %s', (input, mode) => {
    expect(() => applyTextCaseMode(input, mode)).not.toThrow()
    expect(applyTextCaseMode(input, mode)).toBe(input)
  })
})

describe('TC-19 awkward values stay one literal', () => {
  const cases: Array<[string, Mode, string]> = [
    ["LOWER(F) = ''", 'upper', "F = ''"],
    ["LOWER(F) = ''", 'lower', "F = ''"],
    ["LOWER(F) = '123'", 'upper', "F = '123'"],
    ["LOWER(F) = '123'", 'lower', "F = '123'"],
    ["LOWER(F) LIKE '%a_b%'", 'upper', "F LIKE '%A_B%'"],
    ["LOWER(F) LIKE '%A_B%'", 'lower', "F LIKE '%a_b%'"],
    ["LOWER(F) = 'a (b)'", 'upper', "F = 'A (B)'"],
    ["LOWER(F) = 'A (B)'", 'lower', "F = 'a (b)'"],
    ["LOWER(F) = 'a' AND LOWER(G) = 'b)'", 'upper', "F = 'A' AND G = 'B)'"]
  ]
  it.each(cases)('TC-19 %s in %s -> %s', (input, mode, expected) => {
    expect(applyTextCaseMode(input, mode)).toBe(expected)
  })
})

// ---------------------------------------------------------------------
// haveQueryFieldsChanged
// ---------------------------------------------------------------------

describe('TC-20 haveQueryFieldsChanged: same set is not a change', () => {
  it('TC-20 same order', () => {
    expect(haveQueryFieldsChanged(['A', 'B'], ['A', 'B'])).toBe(false)
  })
  it('TC-20 another order', () => {
    expect(haveQueryFieldsChanged(['A', 'B'], ['B', 'A'])).toBe(false)
  })
  it('TC-20 duplicates ignored', () => {
    expect(haveQueryFieldsChanged(['A', 'B', 'A'], ['B', 'A'])).toBe(false)
    expect(haveQueryFieldsChanged(['A'], ['A', 'A', 'A'])).toBe(false)
  })
  it('TC-20 null, undefined and [] are equal to each other', () => {
    const empties: any[] = [null, undefined, []]
    for (const a of empties) for (const b of empties) {
      expect(haveQueryFieldsChanged(a, b)).toBe(false)
    }
  })
})

describe('TC-21 haveQueryFieldsChanged: different set is a change', () => {
  it('TC-21 added', () => {
    expect(haveQueryFieldsChanged(['A'], ['A', 'B'])).toBe(true)
  })
  it('TC-21 removed', () => {
    expect(haveQueryFieldsChanged(['A', 'B'], ['A'])).toBe(true)
  })
  it('TC-21 replaced', () => {
    expect(haveQueryFieldsChanged(['A', 'B'], ['A', 'C'])).toBe(true)
  })
  it('TC-21 empty to non-empty and back', () => {
    expect(haveQueryFieldsChanged(null, ['A'])).toBe(true)
    expect(haveQueryFieldsChanged(undefined, ['A'])).toBe(true)
    expect(haveQueryFieldsChanged([], ['A'])).toBe(true)
    expect(haveQueryFieldsChanged(['A'], null)).toBe(true)
    expect(haveQueryFieldsChanged(['A'], undefined)).toBe(true)
    expect(haveQueryFieldsChanged(['A'], [])).toBe(true)
  })
  it('TC-21 names differing only by letter case are different', () => {
    expect(haveQueryFieldsChanged(['name'], ['NAME'])).toBe(true)
  })
})

describe('TC-22 haveQueryFieldsChanged does not throw on wrong types', () => {
  const weird: any[] = ['ABC', 42, true, {}, { 0: 'A' }, () => 1, [1, 2], [null], [undefined]]
  it('TC-22 any pairing of wrong types returns a boolean without throwing', () => {
    for (const a of weird) for (const b of weird) {
      expect(() => haveQueryFieldsChanged(a, b)).not.toThrow()
      expect(typeof haveQueryFieldsChanged(a, b)).toBe('boolean')
    }
  })
})

describe('TC-23 haveQueryFieldsChanged: every field counts', () => {
  it('TC-23 adding OBJECTID is a change', () => {
    expect(haveQueryFieldsChanged(['NAME'], ['NAME', 'OBJECTID'])).toBe(true)
  })
  it('TC-23 swapping a text field for a numeric-looking one is a change', () => {
    expect(haveQueryFieldsChanged(['NAME'], ['POP_2020'])).toBe(true)
  })
})
