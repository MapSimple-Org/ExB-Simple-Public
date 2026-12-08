// Polyfill ResizeObserver for jsdom
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
} as any

// Barrel mock: logger is a jest mock, short-id functions are REAL
const mockDebugLogger = { log: jest.fn() }
jest.mock('widgets/shared-code/mapsimple-common', () => ({
  ...jest.requireActual('widgets/shared-code/mapsimple-common/short-id-utils'),
  createHelperSimpleDebugLogger: () => mockDebugLogger
}))

const mockGetState = jest.fn()
const mockDispatch = jest.fn()
const mockGetAppStore = jest.fn().mockReturnValue({
  getState: mockGetState,
  dispatch: mockDispatch
})

jest.mock('jimu-core', () => {
  const React = require('react')
  class BaseVersionManager {
    versions = []
  }
  return {
    React,
    jsx: React.createElement,
    css: () => '',
    getAppStore: () => mockGetAppStore(),
    appActions: {
      openWidget: jest.fn().mockReturnValue({ type: 'OPEN_WIDGET' })
    },
    WidgetManager: {
      getInstance: jest.fn().mockReturnValue({
        loadWidgetClass: jest.fn().mockResolvedValue(null),
        getWidgetClass: jest.fn().mockReturnValue(null)
      })
    },
    DataSourceManager: {
      getInstance: jest.fn().mockReturnValue({
        getDataSource: jest.fn()
      })
    },
    Immutable: (obj: any) => obj,
    BaseVersionManager
  }
})

import { cleanup } from '@testing-library/react'
import Widget from '../src/runtime/widget'

// Cold-room acceptance tests for HelperSimple case-insensitive shortId matching.
// Written from docs/specs/SHORTID_CASE_BRIEF.md (P1 to P4, P9, P10, absence cases) and the packet only.

const setUrl = (url: string) => window.history.replaceState(null, '', url)

const makeWidget = (shortIds: string[] | any, managedWidgetId: any = 'widget_12') => {
  const props = { id: 'widget_15', config: { managedWidgetId } }
  const w: any = new (Widget as any)(props)
  w.props = props
  w.getWidgetShortIds = jest.fn().mockReturnValue(shortIds)
  w.revealManagedWidget = jest.fn()
  w.lastExecutedHash = null
  return w
}

const findLog = () =>
  mockDebugLogger.log.mock.calls.find(
    (c) => c[0] === 'HASH-EXEC' && c[1] && c[1].event === 'helpersimple-checkurl-shortid-match-detected'
  )

describe('HelperSimple checkUrlParameters (shortId case)', () => {
  beforeEach(() => {
    mockDebugLogger.log.mockClear()
    mockGetState.mockReturnValue({ appConfig: { widgets: {} }, widgetsRuntimeInfo: {} })
    setUrl('/page')
  })

  afterEach(() => {
    cleanup()
    setUrl('/page')
  })

  describe('P1: case-insensitive match opens the managed widget', () => {
    it.each([
      ['#pin=1'],
      ['#PIN=1'],
      ['#Pin=1'],
      ['?pin=1'],
      ['?PIN=1'],
      ['?Pin=1']
    ])('URL %s reveals the managed widget', (suffix) => {
      setUrl(`/page${suffix}`)
      const w = makeWidget(['pin'])
      w.checkUrlParameters()
      expect(w.revealManagedWidget).toHaveBeenCalledTimes(1)
      expect(w.revealManagedWidget).toHaveBeenCalledWith('widget_12')
    })

    it('matches PIN_SEARCH config against #pin_search=1', () => {
      setUrl('/page#pin_search=1')
      const w = makeWidget(['PIN_SEARCH'])
      w.checkUrlParameters()
      expect(w.revealManagedWidget).toHaveBeenCalledWith('widget_12')
    })

    it('matches any configured shortId in a case-variant URL', () => {
      setUrl('/page#ADDR=main')
      const w = makeWidget(['pin', 'addr'])
      w.checkUrlParameters()
      expect(w.revealManagedWidget).toHaveBeenCalledWith('widget_12')
    })

    it('does not reveal when the URL key only contains the shortId', () => {
      setUrl('/page#pins=1')
      const w = makeWidget(['pin'])
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })
  })

  describe('P2 / P4: dedupe against lastExecutedHash uses the configured spelling', () => {
    it('does not reveal when pin=1 was already executed and URL is #PIN=1', () => {
      setUrl('/page#PIN=1')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=1'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('does not reveal for a query string case variant of an executed hash', () => {
      setUrl('/page?Pin=1')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=1'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('reveals when the value differs from lastExecutedHash', () => {
      setUrl('/page#PIN=2')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=1'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).toHaveBeenCalledTimes(1)
    })

    it('value case matters for the comparison (P3): PIN=ABC differs from pin=abc', () => {
      setUrl('/page#PIN=ABC')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=abc'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).toHaveBeenCalledTimes(1)
    })

    it('value case preserved: #PIN=abc equals lastExecutedHash pin=abc', () => {
      setUrl('/page#PIN=abc')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=abc'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('uses the configured spelling, not the URL spelling, in the comparison', () => {
      setUrl('/page#pin=1')
      const w = makeWidget(['PIN'])
      w.lastExecutedHash = 'PIN=1'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('reveals when lastExecutedHash is for another shortId', () => {
      setUrl('/page#PIN=1')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'addr=1'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).toHaveBeenCalledTimes(1)
    })
  })

  describe('P2: hash vs query priority', () => {
    it('prefers the hash value over the query value, differing in case', () => {
      setUrl('/page?pin=q#PIN=h')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=h'
      w.checkUrlParameters()
      // hash value h equals the executed value, so no reveal even though the query value differs
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('prefers the hash value over the query value (reveals when hash differs from executed)', () => {
      setUrl('/page?PIN=q#pin=h')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=q'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).toHaveBeenCalledTimes(1)
    })

    it('uses the query value when the hash has no matching key', () => {
      setUrl('/page?PIN=q#other=1')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=q'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('uses the query value when the hash key has an empty value', () => {
      setUrl('/page?pin=7#PIN=')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=7'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
      const w2 = makeWidget(['pin'])
      w2.lastExecutedHash = 'pin=other'
      w2.checkUrlParameters()
      expect(w2.revealManagedWidget).toHaveBeenCalledTimes(1)
    })

    it('first in URL order wins inside the hash (#pin=1&PIN=2)', () => {
      setUrl('/page#pin=1&PIN=2')
      const w = makeWidget(['pin'])
      w.lastExecutedHash = 'pin=1'
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
      const w2 = makeWidget(['pin'])
      w2.lastExecutedHash = 'pin=2'
      w2.checkUrlParameters()
      expect(w2.revealManagedWidget).toHaveBeenCalledTimes(1)
    })
  })

  describe('P10: logging', () => {
    it('logs configured shortId, URL key as written, hashValue and currentHash (hash match)', () => {
      setUrl('/page#PIN=abc')
      const w = makeWidget(['pin'])
      w.checkUrlParameters()
      const call = findLog()
      expect(call).toBeDefined()
      expect(call[1]).toEqual(expect.objectContaining({
        event: 'helpersimple-checkurl-shortid-match-detected',
        shortId: 'pin',
        urlKey: 'PIN',
        hashValue: 'abc',
        currentHash: 'pin=abc'
      }))
    })

    it('logs the configured spelling in currentHash for a query string match', () => {
      setUrl('/page?Pin=7')
      const w = makeWidget(['PIN'])
      w.checkUrlParameters()
      const call = findLog()
      expect(call).toBeDefined()
      expect(call[1]).toEqual(expect.objectContaining({
        shortId: 'PIN',
        urlKey: 'Pin',
        currentHash: 'PIN=7'
      }))
    })

    it('logs identical shortId and urlKey for an exact-case match', () => {
      setUrl('/page#pin=1')
      makeWidget(['pin']).checkUrlParameters()
      expect(findLog()[1]).toEqual(expect.objectContaining({ shortId: 'pin', urlKey: 'pin' }))
    })

    it('does not log a match when no key matches', () => {
      setUrl('/page#other=1')
      makeWidget(['pin']).checkUrlParameters()
      expect(findLog()).toBeUndefined()
    })
  })

  describe('P9: unchanged behavior', () => {
    it('exact-case #pin=1 still reveals', () => {
      setUrl('/page#pin=1')
      const w = makeWidget(['pin'])
      w.checkUrlParameters()
      expect(w.revealManagedWidget).toHaveBeenCalledWith('widget_12')
    })

    it('an empty URL does not reveal', () => {
      setUrl('/page')
      const w = makeWidget(['pin'])
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('an unrelated hash does not reveal', () => {
      setUrl('/page#debug=all&x=1')
      const w = makeWidget(['pin'])
      w.checkUrlParameters()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })
  })

  describe('absence cases', () => {
    it('getWidgetShortIds returning [] does not reveal and does not throw', () => {
      setUrl('/page#pin=1')
      const w = makeWidget([])
      expect(() => w.checkUrlParameters()).not.toThrow()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    // Repaired 2026-11-14 (Adam's ruling). As first written this passed `undefined` to
    // makeWidget, whose default parameter turned it into 'widget_12', so the missing case
    // was never tested. The widget is now built with the managed widget ID truly absent
    // from config, and "does not reveal" is restored on this test and its '' twin.
    it('missing managedWidgetId does not reveal and does not throw', () => {
      setUrl('/page#pin=1')
      const w = makeWidget(['pin'])
      delete w.props.config.managedWidgetId
      expect('managedWidgetId' in w.props.config).toBe(false)
      expect(() => w.checkUrlParameters()).not.toThrow()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('empty managedWidgetId does not reveal and does not throw', () => {
      setUrl('/page#pin=1')
      const w = makeWidget(['pin'], '')
      expect(w.props.config.managedWidgetId).toBe('')
      expect(() => w.checkUrlParameters()).not.toThrow()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('managed widget config missing in the store (real getWidgetShortIds) does not throw or reveal', () => {
      setUrl('/page#pin=1')
      mockGetState.mockReturnValue({ appConfig: { widgets: {} }, widgetsRuntimeInfo: {} })
      const props = { id: 'widget_15', config: { managedWidgetId: 'widget_12' } }
      const w: any = new (Widget as any)(props)
      w.props = props
      w.revealManagedWidget = jest.fn()
      expect(() => w.checkUrlParameters()).not.toThrow()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('empty hash and empty search do not reveal and do not throw', () => {
      setUrl('/page')
      const w = makeWidget(['pin'])
      expect(() => w.checkUrlParameters()).not.toThrow()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('#PIN with no = does not throw', () => {
      setUrl('/page#PIN')
      const w = makeWidget(['pin'])
      expect(() => w.checkUrlParameters()).not.toThrow()
    })

    it('#PIN= with an empty value and no query does not throw', () => {
      setUrl('/page#PIN=')
      const w = makeWidget(['pin'])
      expect(() => w.checkUrlParameters()).not.toThrow()
    })

    it('a shortId literally named qsopen does not throw', () => {
      setUrl('/page#QSOPEN=true')
      const w = makeWidget(['qsopen'])
      expect(() => w.checkUrlParameters()).not.toThrow()
      setUrl('/page?qsopen=true')
      const w2 = makeWidget(['qsopen'])
      expect(() => w2.checkUrlParameters()).not.toThrow()
    })

    it('non-ASCII: a dotted capital I in the URL does not falsely match shortId i', () => {
      setUrl('/page#İ=1')
      const w = makeWidget(['i'])
      expect(() => w.checkUrlParameters()).not.toThrow()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })

    it('empty, null shortIds in the list never match an empty-key URL', () => {
      setUrl('/page#=1')
      const w = makeWidget(['', null as any])
      expect(() => w.checkUrlParameters()).not.toThrow()
      expect(w.revealManagedWidget).not.toHaveBeenCalled()
    })
  })
})
