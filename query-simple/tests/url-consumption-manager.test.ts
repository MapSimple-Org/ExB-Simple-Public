const mockDebugLogger = { log: jest.fn() }
jest.mock('widgets/shared-code/mapsimple-common', () => ({
  ...jest.requireActual('widgets/shared-code/mapsimple-common/short-id-utils'),
  createQuerySimpleDebugLogger: () => mockDebugLogger
}))

import { UrlConsumptionManager } from '../src/runtime/managers/url-consumption-manager'
import { SelectionType } from '../src/config'

// Cold-room acceptance tests for QS URL matching (P1 to P4, P9, P10, absence cases).
// Written from docs/specs/SHORTID_CASE_BRIEF.md and the packet only.

const setUrl = (url: string) => window.history.replaceState(null, '', url)

const makeProps = (shortIds: any[] | undefined, extra: any = {}) => ({
  id: 'widget_1',
  config: {
    queryItems: shortIds === undefined
      ? undefined
      : shortIds.map((s) => ({ shortId: s, name: `q-${String(s)}` })),
    ...extra
  }
}) as any

const run = (
  props: any,
  mode: SelectionType = SelectionType.NewSelection,
  manager: UrlConsumptionManager = new (UrlConsumptionManager as any)()
) => {
  const onInitialValueFound = jest.fn()
  const onModeResetNeeded = jest.fn()
  manager.checkUrlParameters(props, mode, { onInitialValueFound, onModeResetNeeded } as any)
  return { onInitialValueFound, onModeResetNeeded, manager }
}

describe('UrlConsumptionManager.checkUrlParameters (shortId case)', () => {
  beforeEach(() => {
    mockDebugLogger.log.mockClear()
    setUrl('/page')
  })
  afterEach(() => {
    setUrl('/page')
  })

  describe('P1 / P4: case-insensitive key match, configured spelling downstream', () => {
    it.each([
      ['#pin=1'],
      ['#PIN=1'],
      ['#Pin=1'],
      ['?pin=1'],
      ['?PIN=1'],
      ['?Pin=1']
    ])('URL %s runs the pin query with value 1 and configured shortId', (suffix) => {
      setUrl(`/page${suffix}`)
      const { onInitialValueFound } = run(makeProps(['pin']))
      expect(onInitialValueFound).toHaveBeenCalledTimes(1)
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
    })

    it('hands over the configured uppercase spelling when the URL is lowercase', () => {
      setUrl('/page#pin_search=1')
      const { onInitialValueFound } = run(makeProps(['PIN_SEARCH']))
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'PIN_SEARCH', value: '1' })
    })

    it('exact-case URL is identical to a case-variant URL downstream', () => {
      setUrl('/page#pin=1')
      const a = run(makeProps(['pin'])).onInitialValueFound.mock.calls[0][0]
      setUrl('/page#PIN=1')
      const b = run(makeProps(['pin'])).onInitialValueFound.mock.calls[0][0]
      expect(b).toEqual(a)
    })

    it('matches the second configured shortId in a case-variant URL', () => {
      setUrl('/page#ADDR=main')
      const { onInitialValueFound } = run(makeProps(['pin', 'addr']))
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'addr', value: 'main' })
    })

    it('does not match a key that merely contains the shortId', () => {
      setUrl('/page#pins=1')
      const { onInitialValueFound } = run(makeProps(['pin']))
      expect(onInitialValueFound).toHaveBeenCalledTimes(1)
      expect(onInitialValueFound).toHaveBeenCalledWith(undefined)
    })
  })

  describe('P3: value passed exactly as typed', () => {
    it('keeps lowercase value (#PIN=abc stays abc)', () => {
      setUrl('/page#PIN=abc')
      const { onInitialValueFound } = run(makeProps(['pin']))
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: 'abc' })
    })

    it('keeps mixed-case value (#pin=AbC)', () => {
      setUrl('/page#pin=AbC')
      const { onInitialValueFound } = run(makeProps(['pin']))
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: 'AbC' })
    })

    it('keeps value case from the query string', () => {
      setUrl('/page?PIN=AbC')
      const { onInitialValueFound } = run(makeProps(['pin']))
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: 'AbC' })
    })
  })

  describe('P2: priority rules', () => {
    it('hash wins over query string, exact case', () => {
      setUrl('/page?pin=q#pin=h')
      const { onInitialValueFound } = run(makeProps(['pin']))
      expect(onInitialValueFound).toHaveBeenCalledTimes(1)
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: 'h' })
    })

    it('hash wins over query string when they differ in case', () => {
      setUrl('/page?pin=q#PIN=h')
      expect(run(makeProps(['pin'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: 'h' })
      setUrl('/page?PIN=q#pin=h')
      expect(run(makeProps(['pin'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: 'h' })
    })

    it('falls back to the query string when the hash has no matching key', () => {
      setUrl('/page?PIN=q#other=1')
      expect(run(makeProps(['pin'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: 'q' })
    })

    it('first in URL order wins inside the hash (#pin=1&PIN=2 gives 1)', () => {
      setUrl('/page#pin=1&PIN=2')
      expect(run(makeProps(['pin'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
    })

    it('first in URL order wins inside the hash (#PIN=2&pin=1 gives 2)', () => {
      setUrl('/page#PIN=2&pin=1')
      expect(run(makeProps(['pin'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '2' })
    })

    it('first in URL order wins inside the query string', () => {
      setUrl('/page?Pin=1&PIN=2')
      expect(run(makeProps(['pin'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
    })

    it('config order decides among shortIds, regardless of URL order', () => {
      setUrl('/page#addr=A&pin=P')
      expect(run(makeProps(['pin', 'addr'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: 'P' })
      expect(run(makeProps(['addr', 'pin'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'addr', value: 'A' })
    })

    it('config order decides with case-variant URL keys', () => {
      setUrl('/page#ADDR=A&PIN=P')
      expect(run(makeProps(['pin', 'addr'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: 'P' })
    })

    it('duplicate shortIds differing only by case: first in config order wins', () => {
      setUrl('/page#pin=1')
      const { onInitialValueFound } = run(makeProps(['PIN', 'pin']))
      expect(onInitialValueFound).toHaveBeenCalledTimes(1)
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'PIN', value: '1' })
    })
  })

  describe('P9: unchanged behavior', () => {
    it('no matching key calls onInitialValueFound(undefined)', () => {
      setUrl('/page?x=1#other=2')
      const { onInitialValueFound, onModeResetNeeded } = run(makeProps(['pin']))
      expect(onInitialValueFound).toHaveBeenCalledTimes(1)
      expect(onInitialValueFound).toHaveBeenCalledWith(undefined)
      expect(onModeResetNeeded).not.toHaveBeenCalled()
    })

    it('empty hash and empty search with queryItems calls onInitialValueFound(undefined)', () => {
      setUrl('/page')
      const { onInitialValueFound } = run(makeProps(['pin']))
      expect(onInitialValueFound).toHaveBeenCalledTimes(1)
      expect(onInitialValueFound).toHaveBeenCalledWith(undefined)
    })

    it('exact-case #pin=1 still works', () => {
      setUrl('/page#pin=1')
      expect(run(makeProps(['pin'])).onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
    })

    it('does not throw on an unrelated hash', () => {
      setUrl('/page#debug=all')
      expect(() => run(makeProps(['pin']))).not.toThrow()
    })
  })

  describe('onModeResetNeeded', () => {
    it('is not called for NewSelection on a match', () => {
      setUrl('/page#PIN=1')
      const { onModeResetNeeded } = run(makeProps(['pin']), SelectionType.NewSelection)
      expect(onModeResetNeeded).not.toHaveBeenCalled()
    })

    it.each([SelectionType.AddToSelection, SelectionType.RemoveFromSelection])(
      'is called on a case-variant match in mode %s',
      (mode) => {
        setUrl('/page#PIN=1')
        const { onModeResetNeeded, onInitialValueFound } = run(makeProps(['pin']), mode)
        expect(onModeResetNeeded).toHaveBeenCalled()
        expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
      }
    )

    it('is called on a case-variant query string match in Add mode', () => {
      setUrl('/page?PIN=1')
      const { onModeResetNeeded } = run(makeProps(['pin']), SelectionType.AddToSelection)
      expect(onModeResetNeeded).toHaveBeenCalled()
    })

    it('is not called when nothing matches, even in Add mode', () => {
      setUrl('/page#other=1')
      const { onModeResetNeeded } = run(makeProps(['pin']), SelectionType.AddToSelection)
      expect(onModeResetNeeded).not.toHaveBeenCalled()
    })

    it('works when the onModeResetNeeded callback is omitted', () => {
      setUrl('/page#PIN=1')
      const manager: any = new (UrlConsumptionManager as any)()
      const onInitialValueFound = jest.fn()
      expect(() =>
        manager.checkUrlParameters(makeProps(['pin']), SelectionType.AddToSelection, { onInitialValueFound })
      ).not.toThrow()
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
    })
  })

  describe('dedupe on the same instance', () => {
    it('same match twice calls onInitialValueFound once', () => {
      setUrl('/page#pin=1')
      const manager: any = new (UrlConsumptionManager as any)()
      const first = run(makeProps(['pin']), SelectionType.NewSelection, manager)
      const second = run(makeProps(['pin']), SelectionType.NewSelection, manager)
      expect(first.onInitialValueFound).toHaveBeenCalledTimes(1)
      expect(second.onInitialValueFound).not.toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
    })

    it('uses the configured spelling for the dedupe identity (#PIN=1 then #pin=1)', () => {
      const manager: any = new (UrlConsumptionManager as any)()
      setUrl('/page#PIN=1')
      const first = run(makeProps(['pin']), SelectionType.NewSelection, manager)
      setUrl('/page#pin=1')
      const second = run(makeProps(['pin']), SelectionType.NewSelection, manager)
      expect(first.onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
      expect(second.onInitialValueFound).not.toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
    })

    it('a different value on the same instance is not deduped', () => {
      const manager: any = new (UrlConsumptionManager as any)()
      setUrl('/page#pin=1')
      run(makeProps(['pin']), SelectionType.NewSelection, manager)
      setUrl('/page#PIN=2')
      const second = run(makeProps(['pin']), SelectionType.NewSelection, manager)
      expect(second.onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '2' })
    })
  })

  describe('P10: logging', () => {
    const findLog = () =>
      mockDebugLogger.log.mock.calls.find(
        (c) => c[0] === 'HASH' && c[1] && c[1].event === 'url-param-detected'
      )

    it('logs configured shortId and URL key as written for a hash match', () => {
      setUrl('/page#PIN=abc')
      run(makeProps(['pin']))
      const call = findLog()
      expect(call).toBeDefined()
      expect(call[1]).toEqual(expect.objectContaining({
        event: 'url-param-detected',
        shortId: 'pin',
        urlKey: 'PIN',
        value: 'abc',
        foundIn: 'hash'
      }))
    })

    it('logs foundIn query for a query string match', () => {
      setUrl('/page?Pin=7')
      run(makeProps(['pin']))
      const call = findLog()
      expect(call).toBeDefined()
      expect(call[1]).toEqual(expect.objectContaining({
        shortId: 'pin',
        urlKey: 'Pin',
        value: '7',
        foundIn: 'query'
      }))
    })

    it('logs identical shortId and urlKey for an exact-case match', () => {
      setUrl('/page#pin=1')
      run(makeProps(['pin']))
      expect(findLog()[1]).toEqual(expect.objectContaining({ shortId: 'pin', urlKey: 'pin' }))
    })

    it('does not log url-param-detected when nothing matches', () => {
      setUrl('/page#other=1')
      run(makeProps(['pin']))
      expect(findLog()).toBeUndefined()
    })
  })

  describe('removed dead code', () => {
    it('no longer has an instance method removeHashParameter', () => {
      const manager: any = new (UrlConsumptionManager as any)()
      expect(manager.removeHashParameter).toBeUndefined()
    })
  })

  describe('absence cases', () => {
    it('no queryItems: returns without calling onInitialValueFound', () => {
      setUrl('/page#pin=1')
      const { onInitialValueFound } = run(makeProps(undefined))
      expect(onInitialValueFound).not.toHaveBeenCalled()
    })

    it('empty queryItems array: returns without calling onInitialValueFound', () => {
      setUrl('/page#pin=1')
      const { onInitialValueFound } = run(makeProps([]))
      expect(onInitialValueFound).not.toHaveBeenCalled()
    })

    // Renamed 2026-11-14 (Adam's ruling). This passes an empty config ({}), not a missing
    // one. There is no guard for a missing config and none is wanted: QuerySimple ships a
    // default config.json (queryItems: []) that ExB loads into every new widget, so props
    // with no config do not occur. The props-with-no-config assertion was dropped on purpose.
    it('empty config does not throw', () => {
      setUrl('/page#pin=1')
      expect(() => run({ id: 'widget_1', config: {} } as any)).not.toThrow()
    })

    it.each([
      ['null', null],
      ['undefined', undefined],
      ['empty string', '']
    ])('only a %s shortId: returns without calling onInitialValueFound', (_label, sid) => {
      setUrl('/page#pin=1&=2&undefined=3&null=4')
      const { onInitialValueFound, onModeResetNeeded } = run(makeProps([sid]))
      expect(onInitialValueFound).not.toHaveBeenCalled()
      expect(onModeResetNeeded).not.toHaveBeenCalled()
    })

    it('null/undefined/empty shortIds mixed with a real one: the real one still matches', () => {
      setUrl('/page#PIN=1')
      const { onInitialValueFound } = run(makeProps([null, undefined, '', 'pin']))
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'pin', value: '1' })
    })

    it('whitespace-only shortId never produces a match and never throws', () => {
      setUrl('/page#pin=1&%20=2&%20%20=3')
      let result: any
      expect(() => { result = run(makeProps(['   '])) }).not.toThrow()
      const matched = result.onInitialValueFound.mock.calls.filter((c: any[]) => c[0] !== undefined)
      expect(matched).toEqual([])
    })

    it('shortId with surrounding whitespace is not trimmed into a match', () => {
      setUrl('/page#pin=1')
      const { onInitialValueFound } = run(makeProps([' pin']))
      const matched = onInitialValueFound.mock.calls.filter((c: any[]) => c[0] !== undefined)
      expect(matched).toEqual([])
    })

    it('empty hash and empty search with shortIds: no match, no throw', () => {
      setUrl('/page')
      expect(() => run(makeProps(['pin']))).not.toThrow()
    })

    it('#PIN with no = does not throw', () => {
      setUrl('/page#PIN')
      expect(() => run(makeProps(['pin']))).not.toThrow()
    })

    it('#PIN= with an empty value does not throw', () => {
      setUrl('/page#PIN=')
      expect(() => run(makeProps(['pin']))).not.toThrow()
    })

    it('a shortId literally named qsopen does not throw', () => {
      setUrl('/page#qsopen=true')
      expect(() => run(makeProps(['qsopen']))).not.toThrow()
      setUrl('/page?QSOPEN=true')
      expect(() => run(makeProps(['qsopen']))).not.toThrow()
    })

    it('non-ASCII: a dotted capital I in the URL does not falsely match shortId i and does not throw', () => {
      setUrl('/page#İ=1')
      let result: any
      expect(() => { result = run(makeProps(['i'])) }).not.toThrow()
      const matched = result.onInitialValueFound.mock.calls.filter((c: any[]) => c[0] !== undefined)
      expect(matched).toEqual([])
    })

    it('non-ASCII: identical non-ASCII key and shortId match, value preserved', () => {
      setUrl('/page#İ=Ab')
      const { onInitialValueFound } = run(makeProps(['İ']))
      expect(onInitialValueFound).toHaveBeenCalledWith({ shortId: 'İ', value: 'Ab' })
    })
  })
})
