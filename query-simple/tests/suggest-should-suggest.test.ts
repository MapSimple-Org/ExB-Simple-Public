/**
 * Acceptance tests for shouldSuggestForInput(typedValue, minChars) in suggest-utils.ts.
 *
 * Source of truth: docs/bugs/BUG-SUGGEST-WHITESPACE-001.md, "The rule (the promise)", S1 to S3.
 * Pure function, no DOM, no JSAPI, no mocks needed.
 *
 * The export may not exist yet, so it is loaded with require. A missing export
 * makes each test fail cleanly instead of failing the whole file at import time.
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires
const suggestUtils = require('../src/runtime/suggest-utils')

const call = (typedValue: unknown, minChars: number): boolean =>
  suggestUtils.shouldSuggestForInput(typedValue, minChars)

// ── S1: empty or whitespace-only is always false ─────────────────

describe('shouldSuggestForInput S1: empty or whitespace-only returns false', () => {
  it('SW-01: empty string is false at minChars 0', () => {
    expect(call('', 0)).toBe(false)
  })

  it('SW-02: empty string is false at minChars 1', () => {
    expect(call('', 1)).toBe(false)
  })

  it('SW-03: empty string is false at minChars 2', () => {
    expect(call('', 2)).toBe(false)
  })

  it('SW-04: a single space is false at minChars 0', () => {
    expect(call(' ', 0)).toBe(false)
  })

  it('SW-05: a single space is false at minChars 1', () => {
    expect(call(' ', 1)).toBe(false)
  })

  it('SW-06: two spaces are false at minChars 2 (length meets the minimum, still false)', () => {
    expect(call('  ', 2)).toBe(false)
  })

  it('SW-07: three spaces are false at minChars 2', () => {
    expect(call('   ', 2)).toBe(false)
  })

  it('SW-08: many spaces are false at minChars 3', () => {
    expect(call('          ', 3)).toBe(false)
  })

  it('SW-09: two spaces are false at minChars 0', () => {
    expect(call('  ', 0)).toBe(false)
  })

  it('SW-10: a single tab is false at minChars 1', () => {
    expect(call('\t', 1)).toBe(false)
  })

  it('SW-11: several tabs are false at minChars 2', () => {
    expect(call('\t\t\t', 2)).toBe(false)
  })

  it('SW-12: a line feed is false at minChars 1', () => {
    expect(call('\n', 1)).toBe(false)
  })

  it('SW-13: a carriage return is false at minChars 1', () => {
    expect(call('\r', 1)).toBe(false)
  })

  it('SW-14: a CRLF pair is false at minChars 2', () => {
    expect(call('\r\n', 2)).toBe(false)
  })

  it('SW-15: a non-breaking space is false at minChars 1', () => {
    expect(call(' ', 1)).toBe(false)
  })

  it('SW-16: several non-breaking spaces are false at minChars 2', () => {
    expect(call('   ', 2)).toBe(false)
  })

  it('SW-17: a mix of space, tab, line break and non-breaking space is false at minChars 2', () => {
    expect(call(' \t\n\r  ', 2)).toBe(false)
  })

  it('SW-18: a mix of whitespace kinds is false at minChars 0', () => {
    expect(call(' \t\n ', 0)).toBe(false)
  })
})

// ── S2: one real character, length as typed against minChars ─────

describe('shouldSuggestForInput S2: a real character decides by typed length', () => {
  it('SW-19: the promise example " c" is true at minChars 2', () => {
    expect(call(' c', 2)).toBe(true)
  })

  it('SW-20: the promise example "c " is true at minChars 2', () => {
    expect(call('c ', 2)).toBe(true)
  })

  it('SW-21: the promise example "c" is false at minChars 2', () => {
    expect(call('c', 2)).toBe(false)
  })

  it('SW-22: the promise example "ch" is true at minChars 2', () => {
    expect(call('ch', 2)).toBe(true)
  })

  it('SW-23: one character is true at minChars 0', () => {
    expect(call('c', 0)).toBe(true)
  })

  it('SW-24: one character is true at minChars 1', () => {
    expect(call('c', 1)).toBe(true)
  })

  it('SW-25: one character is false at minChars 2', () => {
    expect(call('c', 2)).toBe(false)
  })

  it('SW-26: one character is false at minChars 3', () => {
    expect(call('c', 3)).toBe(false)
  })

  it('SW-27: two characters are true at minChars 0', () => {
    expect(call('ch', 0)).toBe(true)
  })

  it('SW-28: two characters are true at minChars 1', () => {
    expect(call('ch', 1)).toBe(true)
  })

  it('SW-29: two characters are true at minChars 2', () => {
    expect(call('ch', 2)).toBe(true)
  })

  it('SW-30: two characters are false at minChars 3', () => {
    expect(call('ch', 3)).toBe(false)
  })

  it('SW-31: three characters are true at minChars 3', () => {
    expect(call('chu', 3)).toBe(true)
  })

  it('SW-32: three characters are true at minChars 2', () => {
    expect(call('chu', 2)).toBe(true)
  })

  it('SW-33: space plus one character is false at minChars 3 (length 2, spaces counted, nothing trimmed)', () => {
    expect(call(' c', 3)).toBe(false)
  })

  it('SW-34: two spaces plus one character is true at minChars 3 (length 3 as typed)', () => {
    expect(call('  c', 3)).toBe(true)
  })

  it('SW-35: one character plus two trailing spaces is true at minChars 3', () => {
    expect(call('c  ', 3)).toBe(true)
  })

  it('SW-36: space, character, space is true at minChars 3', () => {
    expect(call(' c ', 3)).toBe(true)
  })

  it('SW-37: a leading space plus one character is true at minChars 1', () => {
    expect(call(' c', 1)).toBe(true)
  })

  it('SW-38: a leading space plus one character is true at minChars 0', () => {
    expect(call(' c', 0)).toBe(true)
  })

  it('SW-39: a leading tab plus one character is true at minChars 2', () => {
    expect(call('\tc', 2)).toBe(true)
  })

  it('SW-40: a trailing tab after one character is true at minChars 2', () => {
    expect(call('c\t', 2)).toBe(true)
  })

  it('SW-41: a leading line feed plus one character is true at minChars 2', () => {
    expect(call('\nc', 2)).toBe(true)
  })

  it('SW-42: a trailing carriage return after one character is true at minChars 2', () => {
    expect(call('c\r', 2)).toBe(true)
  })

  it('SW-43: a leading non-breaking space plus one character is true at minChars 2', () => {
    expect(call(' c', 2)).toBe(true)
  })

  it('SW-44: a trailing non-breaking space after one character is true at minChars 2', () => {
    expect(call('c ', 2)).toBe(true)
  })

  it('SW-45: mixed whitespace around one character is true when typed length meets minChars 4', () => {
    expect(call(' \tc ', 4)).toBe(true)
  })

  it('SW-46: mixed whitespace around one character is false when typed length is below minChars 5', () => {
    expect(call(' \tc ', 5)).toBe(false)
  })

  it('SW-47: an inner space between characters counts toward length (a b is true at minChars 3)', () => {
    expect(call('a b', 3)).toBe(true)
  })

  it('SW-48: a digit counts as a real character', () => {
    expect(call('7', 1)).toBe(true)
  })

  it('SW-49: a punctuation character counts as a real character', () => {
    expect(call('-', 1)).toBe(true)
  })
})

// ── S3: non-strings return false and never throw ─────────────────

describe('shouldSuggestForInput S3: non-string input returns false, never throws', () => {
  it('SW-50: null is false', () => {
    expect(call(null, 2)).toBe(false)
  })

  it('SW-51: undefined is false', () => {
    expect(call(undefined, 2)).toBe(false)
  })

  it('SW-52: a number is false', () => {
    expect(call(42, 2)).toBe(false)
  })

  it('SW-53: a number is false even at minChars 0', () => {
    expect(call(12345, 0)).toBe(false)
  })

  it('SW-54: zero is false', () => {
    expect(call(0, 0)).toBe(false)
  })

  it('SW-55: a plain object is false', () => {
    expect(call({ value: 'chu' }, 2)).toBe(false)
  })

  it('SW-56: an empty object is false', () => {
    expect(call({}, 0)).toBe(false)
  })

  it('SW-57: an array is false', () => {
    expect(call(['c', 'h'], 2)).toBe(false)
  })

  it('SW-58: a boolean is false', () => {
    expect(call(true, 0)).toBe(false)
  })

  it('SW-59: non-string inputs never throw', () => {
    const inputs: unknown[] = [null, undefined, 0, 42, NaN, {}, { a: 1 }, [], ['x'], true, false]
    for (const input of inputs) {
      expect(() => call(input, 2)).not.toThrow()
      expect(() => call(input, 0)).not.toThrow()
    }
  })

  it('SW-60: string inputs never throw, including empty and whitespace-only', () => {
    const inputs = ['', ' ', '  ', '\t', '\n', ' ', 'c', ' c', 'chu']
    for (const input of inputs) {
      expect(() => call(input, 0)).not.toThrow()
      expect(() => call(input, 2)).not.toThrow()
    }
  })

  it('SW-61: the return value is always a boolean', () => {
    const inputs: unknown[] = ['', ' ', 'c', 'ch', null, undefined, 5, {}]
    for (const input of inputs) {
      expect(typeof call(input, 2)).toBe('boolean')
    }
  })
})
