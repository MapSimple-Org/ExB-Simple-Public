const mockDebugLogger = { log: jest.fn() }
jest.mock('widgets/shared-code/mapsimple-common', () => ({
  ...jest.requireActual('widgets/shared-code/mapsimple-common/short-id-utils'),
  createQuerySimpleDebugLogger: () => mockDebugLogger
}))

import {
  removeShortIdHashParam,
  removeHashParam,
  removeRecordIdFromHashParams
} from '../src/runtime/hash-utils'

// Cold-room acceptance tests for the shortId-aware hash removers.
// Written from docs/specs/SHORTID_CASE_BRIEF.md (P5, P7, P10, absence cases) and the packet only.

const setUrl = (url: string) => window.history.replaceState(null, '', url)
const hashParams = () => new URLSearchParams(window.location.hash.replace(/^#/, ''))

describe('hash-utils shortId removers', () => {
  beforeEach(() => {
    mockDebugLogger.log.mockClear()
    setUrl('/page')
  })

  afterEach(() => {
    setUrl('/page')
  })

  describe('removeShortIdHashParam (P5)', () => {
    it('removes an exact-case key and returns true', () => {
      setUrl('/page#pin=1')
      expect(removeShortIdHashParam('pin')).toBe(true)
      expect(hashParams().has('pin')).toBe(false)
      expect(window.location.hash).toBe('')
    })

    it.each(['PIN', 'Pin', 'pIn'])('removes the case variant %s', (variant) => {
      setUrl(`/page#${variant}=1`)
      expect(removeShortIdHashParam('pin')).toBe(true)
      expect(window.location.hash).toBe('')
    })

    it('removes a variant when the configured shortId is uppercase', () => {
      setUrl('/page#pin=1')
      expect(removeShortIdHashParam('PIN')).toBe(true)
      expect(window.location.hash).toBe('')
    })

    it('removes EVERY case variant of the key (#pin=1&PIN=2)', () => {
      setUrl('/page#pin=1&PIN=2')
      expect(removeShortIdHashParam('pin')).toBe(true)
      expect(window.location.hash).toBe('')
    })

    it('removes every variant and leaves other keys untouched, in order', () => {
      setUrl('/page#a=1&pin=1&b=2&PIN=2&c=3&Pin=9')
      expect(removeShortIdHashParam('pin')).toBe(true)
      const p = hashParams()
      expect(Array.from(p.keys())).toEqual(['a', 'b', 'c'])
      expect(p.get('a')).toBe('1')
      expect(p.get('b')).toBe('2')
      expect(p.get('c')).toBe('3')
    })

    it('leaves DEBUG untouched when only debug differs by case from a non-shortId key', () => {
      setUrl('/page#DEBUG=all&PIN=1')
      expect(removeShortIdHashParam('pin')).toBe(true)
      const p = hashParams()
      expect(p.get('DEBUG')).toBe('all')
      expect(p.has('PIN')).toBe(false)
    })

    it('leaves debug and DEBUG alone when the shortId is something else entirely', () => {
      setUrl('/page#debug=all&DEBUG=x&pin=1')
      expect(removeShortIdHashParam('pin')).toBe(true)
      const p = hashParams()
      expect(p.get('debug')).toBe('all')
      expect(p.get('DEBUG')).toBe('x')
    })

    it('preserves the pathname and the query string', () => {
      setUrl('/some/path?x=1&PIN=q#PIN=1&keep=2')
      expect(removeShortIdHashParam('pin')).toBe(true)
      expect(window.location.pathname).toBe('/some/path')
      expect(window.location.search).toBe('?x=1&PIN=q')
      expect(hashParams().get('keep')).toBe('2')
      expect(hashParams().has('PIN')).toBe(false)
    })

    it('does not touch the query string parameter (hash only)', () => {
      setUrl('/page?PIN=1#PIN=1')
      removeShortIdHashParam('pin')
      expect(window.location.search).toBe('?PIN=1')
    })

    it('returns false and leaves the URL alone when no key matches in any case', () => {
      setUrl('/page?x=1#other=1&debug=all')
      expect(removeShortIdHashParam('pin')).toBe(false)
      expect(window.location.hash).toBe('#other=1&debug=all')
      expect(window.location.search).toBe('?x=1')
    })

    it('returns false for an empty hash', () => {
      setUrl('/page')
      expect(removeShortIdHashParam('pin')).toBe(false)
    })

    it('returns false for an empty shortId and does not modify the hash', () => {
      setUrl('/page#pin=1&=2')
      expect(removeShortIdHashParam('')).toBe(false)
      expect(window.location.hash).toBe('#pin=1&=2')
    })

    it('does not throw for null or undefined shortId', () => {
      setUrl('/page#pin=1')
      expect(() => removeShortIdHashParam(null as any)).not.toThrow()
      expect(() => removeShortIdHashParam(undefined as any)).not.toThrow()
      expect(removeShortIdHashParam(null as any)).toBe(false)
      expect(removeShortIdHashParam(undefined as any)).toBe(false)
      expect(window.location.hash).toBe('#pin=1')
    })

    it('does not treat a whitespace-only shortId as matching anything', () => {
      setUrl('/page#pin=1')
      expect(removeShortIdHashParam('   ')).toBe(false)
      expect(window.location.hash).toBe('#pin=1')
    })

    it('removes a key with no value (#PIN)', () => {
      setUrl('/page#PIN&keep=1')
      expect(removeShortIdHashParam('pin')).toBe(true)
      const p = hashParams()
      expect(p.has('PIN')).toBe(false)
      expect(p.get('keep')).toBe('1')
    })

    it('removes a key with an empty value (#PIN=)', () => {
      setUrl('/page#PIN=&keep=1')
      expect(removeShortIdHashParam('pin')).toBe(true)
      expect(hashParams().has('PIN')).toBe(false)
      expect(hashParams().get('keep')).toBe('1')
    })

    it('does not throw or falsely match on non-ASCII keys', () => {
      setUrl('/page#İ=1&pin=2')
      expect(() => removeShortIdHashParam('i')).not.toThrow()
      expect(removeShortIdHashParam('i')).toBe(false)
      expect(hashParams().get('İ')).toBe('1')
    })

    it('logs removedKeys with the URL spellings (P10)', () => {
      setUrl('/page#pin=1&PIN=2&x=3')
      removeShortIdHashParam('pin')
      const call = mockDebugLogger.log.mock.calls.find(
        (c) => c[0] === 'HASH' && c[1] && c[1].event === 'removeShortIdHashParam'
      )
      expect(call).toBeDefined()
      expect([...call[1].removedKeys].sort()).toEqual(['PIN', 'pin'])
    })

    it('logs removedKeys as the key as written for a single case variant (P10)', () => {
      setUrl('/page#Pin=1')
      removeShortIdHashParam('pin')
      const call = mockDebugLogger.log.mock.calls.find(
        (c) => c[0] === 'HASH' && c[1] && c[1].event === 'removeShortIdHashParam'
      )
      expect(call).toBeDefined()
      expect(call[1].removedKeys).toEqual(['Pin'])
    })
  })

  describe('removeHashParam (unchanged, exact case)', () => {
    it('removes the exact key', () => {
      setUrl('/page#debug=all&x=1')
      expect(removeHashParam('debug')).toBe(true)
      expect(hashParams().has('debug')).toBe(false)
      expect(hashParams().get('x')).toBe('1')
    })

    it('does not remove a case variant', () => {
      setUrl('/page#DEBUG=all')
      expect(removeHashParam('debug')).toBe(false)
      expect(hashParams().get('DEBUG')).toBe('all')
    })

    it('returns false when the key is absent', () => {
      setUrl('/page#x=1')
      expect(removeHashParam('pin')).toBe(false)
    })
  })

  describe('removeRecordIdFromHashParams (P7)', () => {
    it('removes the entry and keeps the key spelling (#PIN=111,222, remove 222)', () => {
      setUrl('/page#PIN=111,222')
      expect(removeRecordIdFromHashParams('222', ['pin'])).toBe(true)
      expect(window.location.hash).toBe('#PIN=111')
    })

    it('works for a shortId that was not one of the old fixed names', () => {
      setUrl('/page#ADDR=a1,a2,a3')
      expect(removeRecordIdFromHashParams('a2', ['addr'])).toBe(true)
      expect(hashParams().get('ADDR')).toBe('a1,a3')
    })

    it('works for exact-case keys', () => {
      setUrl('/page#pin=111,222')
      expect(removeRecordIdFromHashParams('111', ['pin'])).toBe(true)
      expect(hashParams().get('pin')).toBe('222')
    })

    it('keeps remaining entries in order', () => {
      setUrl('/page#pin=1,2,3,4,5')
      expect(removeRecordIdFromHashParams('3', ['pin'])).toBe(true)
      expect(hashParams().get('pin')).toBe('1,2,4,5')
    })

    it('deletes the key when no entries remain', () => {
      setUrl('/page#PIN=222&keep=1')
      expect(removeRecordIdFromHashParams('222', ['pin'])).toBe(true)
      expect(hashParams().has('PIN')).toBe(false)
      expect(hashParams().get('keep')).toBe('1')
    })

    it('trims entries when splitting', () => {
      setUrl('/page#pin=111, 222 ,333')
      expect(removeRecordIdFromHashParams('222', ['pin'])).toBe(true)
      expect(hashParams().get('pin')).toBe('111,333')
    })

    it('compares entries exactly, case-sensitive', () => {
      setUrl('/page#pin=abc,ABC')
      expect(removeRecordIdFromHashParams('abc', ['pin'])).toBe(true)
      expect(hashParams().get('pin')).toBe('ABC')
    })

    it('does not remove a partial match', () => {
      setUrl('/page#pin=1111,2222')
      expect(removeRecordIdFromHashParams('111', ['pin'])).toBe(false)
      expect(hashParams().get('pin')).toBe('1111,2222')
    })

    it('returns false and leaves the hash when the id is not present', () => {
      setUrl('/page#pin=111,222')
      expect(removeRecordIdFromHashParams('999', ['pin'])).toBe(false)
      expect(window.location.hash).toBe('#pin=111,222')
    })

    it('cleans every configured shortId that holds the id', () => {
      setUrl('/page#PIN=1,2&Addr=2,3&other=2')
      expect(removeRecordIdFromHashParams('2', ['pin', 'addr'])).toBe(true)
      const p = hashParams()
      expect(p.get('PIN')).toBe('1')
      expect(p.get('Addr')).toBe('3')
      expect(p.get('other')).toBe('2')
    })

    it('does not touch id, parcel, or shortId when they are not configured', () => {
      setUrl('/page#id=222&parcel=222&shortId=222&major=222&pin=222')
      expect(removeRecordIdFromHashParams('222', ['pin'])).toBe(true)
      const p = hashParams()
      expect(p.get('id')).toBe('222')
      expect(p.get('parcel')).toBe('222')
      expect(p.get('shortId')).toBe('222')
      expect(p.get('major')).toBe('222')
      expect(p.has('pin')).toBe(false)
    })

    it('does not touch the old fixed names even when none of the shortIds match', () => {
      setUrl('/page#id=222&pin=222')
      expect(removeRecordIdFromHashParams('222', ['addr'])).toBe(false)
      expect(window.location.hash).toBe('#id=222&pin=222')
    })

    it('does clean id or parcel when those ARE configured shortIds', () => {
      setUrl('/page#parcel=1,222')
      expect(removeRecordIdFromHashParams('222', ['parcel'])).toBe(true)
      expect(hashParams().get('parcel')).toBe('1')
    })

    it('cleans both case variants when two keys match one shortId', () => {
      setUrl('/page#pin=1,2&PIN=2,3')
      expect(removeRecordIdFromHashParams('2', ['pin'])).toBe(true)
      const p = hashParams()
      expect(p.get('pin')).toBe('1')
      expect(p.get('PIN')).toBe('3')
    })

    it('preserves the pathname and the query string', () => {
      setUrl('/some/path?x=1#PIN=111,222')
      expect(removeRecordIdFromHashParams('222', ['pin'])).toBe(true)
      expect(window.location.pathname).toBe('/some/path')
      expect(window.location.search).toBe('?x=1')
      expect(window.location.hash).toBe('#PIN=111')
    })

    it('returns false with empty shortIds and changes nothing', () => {
      setUrl('/page#pin=222')
      expect(removeRecordIdFromHashParams('222', [])).toBe(false)
      expect(window.location.hash).toBe('#pin=222')
    })

    it('returns false without throwing for missing shortIds', () => {
      setUrl('/page#pin=222')
      expect(() => removeRecordIdFromHashParams('222', undefined as any)).not.toThrow()
      expect(removeRecordIdFromHashParams('222', undefined as any)).toBe(false)
      expect(() => removeRecordIdFromHashParams('222', null as any)).not.toThrow()
      expect(removeRecordIdFromHashParams('222', null as any)).toBe(false)
      expect(window.location.hash).toBe('#pin=222')
    })

    it('returns false for an empty hash', () => {
      setUrl('/page')
      expect(removeRecordIdFromHashParams('222', ['pin'])).toBe(false)
    })

    it('ignores empty-string entries in shortIds', () => {
      setUrl('/page#pin=222')
      expect(removeRecordIdFromHashParams('222', ['', 'pin'])).toBe(true)
      expect(window.location.hash).toBe('')
    })

    it('returns false when the key is present with no value', () => {
      setUrl('/page#PIN')
      expect(() => removeRecordIdFromHashParams('222', ['pin'])).not.toThrow()
      expect(removeRecordIdFromHashParams('222', ['pin'])).toBe(false)
    })

    it('logs removedKeys with the URL spellings that were edited (P10)', () => {
      setUrl('/page#PIN=111,222&x=1')
      removeRecordIdFromHashParams('222', ['pin'])
      const call = mockDebugLogger.log.mock.calls.find(
        (c) => c[0] === 'HASH' && c[1] && c[1].event === 'removeRecordIdFromHashParams'
      )
      expect(call).toBeDefined()
      expect(call[1].removedKeys).toEqual(['PIN'])
    })
  })
})
