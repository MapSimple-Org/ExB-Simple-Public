// Cold-room acceptance tests for docs/specs/TEXT_CASE_DETECTION_BRIEF.md, component promises C1 to C17.
// Authored from the brief only. Do not edit to make them pass.
// jimu-core is NOT mocked: real React, Immutable, IntlProvider. DataSourceManager.getInstance is spied.

import { React, Immutable, IntlProvider, DataSourceManager } from 'jimu-core'
import { render, fireEvent, act, waitFor, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'

const mockLogs: any[][] = []

jest.mock('widgets/shared-code/mapsimple-common', () => ({
  ...jest.requireActual('widgets/shared-code/mapsimple-common'),
  createQuerySimpleDebugLogger: () => ({
    log: (...args: any[]) => { mockLogs.push(args) }
  })
}))
jest.mock('jimu-ui', () => {
  const React = require('react')
  return {
    ...jest.requireActual('jimu-ui'),
    Button: ({ children, onClick, disabled, 'aria-label': ariaLabel }: any) =>
      React.createElement('button', { onClick, disabled, 'aria-label': ariaLabel }, children)
  }
})
jest.mock('jimu-ui/advanced/setting-components', () => {
  const React = require('react')
  return {
    SettingRow: ({ title, children }: any) => React.createElement('div', null, title, children),
    SettingSection: ({ title, children }: any) => React.createElement('section', null, title, children)
  }
})

import { TextCaseAdvice } from '../src/setting/text-case-advice'
import { TextCaseCheckAll } from '../src/setting/text-case-check-all'

// ---------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------

let seq = 0
const nextId = (): string => `ds-ts-${++seq}`

const registry = new Map<string, any>()
const throwFor = new Set<string>()
let managerSpy: jest.SpyInstance | null = null
let createMock: jest.Mock

const MSG_COULD_NOT = 'Could not check the data. The setting above is unchanged.'

async function settle (): Promise<void> {
  for (let round = 0; round < 3; round++) {
    await act(async () => {
      for (let i = 0; i < 30; i++) await Promise.resolve()
      await new Promise(resolve => setTimeout(resolve, 0))
    })
  }
}

type Table = Record<string, [number, number, number?]>

function lookup (table: Table, where: string): number {
  for (const f of Object.keys(table)) {
    if (where === `${f} <> UPPER(${f})`) return table[f][0]
    if (where === `${f} <> LOWER(${f})`) return table[f][1]
    if (where === `${f} IS NOT NULL`) return table[f][2] ?? 100
  }
  throw new Error('unexpected where: ' + where)
}

interface DsOpts {
  id?: string
  table?: Table
  caseSensitive?: boolean | undefined
  fail?: boolean
  defer?: (where: string) => boolean
  register?: boolean
}

function makeDs (opts: DsOpts = {}): any {
  const id = opts.id ?? nextId()
  const table = opts.table ?? { RANGE_NAME: [15, 15, 15] }
  const pending: Array<() => void> = []
  const ds: any = {
    id,
    isSqlCaseSensitive: 'caseSensitive' in opts ? opts.caseSensitive : true,
    __pending: pending,
    getMainDataSource () { return this },
    getSchema: () => ({
      fields: {
        F1: { name: 'RANGE_NAME', type: 'STRING' },
        F2: { name: 'OTHER_NAME', type: 'STRING' },
        FA: { name: 'FIELD_A', type: 'STRING' },
        FB: { name: 'FIELD_B', type: 'STRING' }
      }
    }),
    queryCount: jest.fn((query: any, _options?: any) => {
      const where: string = query?.where
      if (opts.fail === true) return Promise.reject(new Error('boom'))
      let count: number
      try { count = lookup(table, where) } catch (e) { return Promise.reject(e) }
      if (opts.defer?.(where) === true) {
        return new Promise(resolve => { pending.push(() => resolve({ count })) })
      }
      return Promise.resolve({ count })
    })
  }
  if (opts.register !== false) registry.set(id, ds)
  return ds
}

async function release (ds: any): Promise<void> {
  for (let i = 0; i < 5; i++) {
    const todo = ds.__pending.splice(0)
    todo.forEach((f: () => void) => f())
    await settle()
  }
}

function makeQuery (dsId: string, over: any = {}): any {
  const { jimuField = 'F1', operator = 'STRING_OPERATOR_IS', ...rest } = over
  return {
    configId: `cfg-${dsId}`,
    name: `Query ${dsId}`,
    useAttributeFilter: true,
    useDataSource: { dataSourceId: dsId, mainDataSourceId: dsId },
    sqlExprObj: {
      logicalOperator: 'AND',
      sql: 'x',
      displaySQL: 'x',
      parts: [{
        type: 'SINGLE',
        jimuFieldName: jimuField,
        operator,
        caseSensitive: false,
        valueOptions: { isValid: true, sourceType: 'USER_INPUT', inputEditor: 'TEXT_BOX', value: [{ value: 'x', label: 'x' }] }
      }]
    },
    ...rest
  }
}

const noFilterQuery = (dsId: string): any => ({
  configId: `cfg-${dsId}`,
  name: `Query ${dsId}`,
  useAttributeFilter: true,
  useDataSource: { dataSourceId: dsId, mainDataSourceId: dsId },
  sqlExprObj: { logicalOperator: 'AND', sql: '', displaySQL: '', parts: [] }
})

const wrap = (el: any): any => <IntlProvider locale='en' messages={{}}>{el}</IntlProvider>

function mountAdvice (queryItem: any, over: any = {}): any {
  const onSwitch = jest.fn()
  const props = { queryItem, effectiveMode: 'upper', enabled: true, onSwitch, ...over }
  const r = render(wrap(<TextCaseAdvice {...(props as any)} />))
  return {
    r,
    onSwitch,
    props,
    rerenderWith: (more: any) => r.rerender(wrap(<TextCaseAdvice {...({ ...props, ...more } as any)} />))
  }
}

function mountCheckAll (items: any[], widgetId = 'w-ts'): any {
  const updateConfigForOptions = jest.fn()
  const props = { widgetId, queryItems: Immutable(items), updateConfigForOptions }
  const r = render(wrap(<TextCaseCheckAll {...(props as any)} />))
  return {
    r,
    updateConfigForOptions,
    rerenderWith: (nextItems: any[]) =>
      r.rerender(wrap(<TextCaseCheckAll {...({ ...props, queryItems: Immutable(nextItems) } as any)} />))
  }
}

function eventsNamed (name: string): Array<{ tag: any, data: any }> {
  return mockLogs
    .filter(args => args.some(x => x === name || (x !== null && typeof x === 'object' && (x.event === name || x.name === name || x.message === name))))
    .map(args => {
      const merged: any = Object.assign({}, ...args.filter(x => x !== null && typeof x === 'object'))
      if (merged.data !== null && typeof merged.data === 'object') Object.assign(merged, merged.data)
      return { tag: args[0], data: merged }
    })
}

const statusWithText = (needle: string): HTMLElement | undefined =>
  screen.queryAllByRole('status').find(el => (el.textContent ?? '').includes(needle))

// Buttons are found by their visible text (the brief gives the text); a button may carry a longer aria-label.
const buttonsWithText = (text: string): HTMLElement[] =>
  screen.getAllByRole('button').filter(b => (b.textContent ?? '').trim() === text)

const plain = (x: any): any => JSON.parse(JSON.stringify(x))

const FINISHED = /^Checked \d+\. Nothing is changed until you press a switch button\.$/

async function runCheckAll (items: any[], widgetId = 'w-ts'): Promise<any> {
  const m = mountCheckAll(items, widgetId)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Check all queries' })) })
  await waitFor(() => expect(screen.getByText(FINISHED)).toBeInTheDocument())
  await settle()
  return m
}

beforeEach(() => {
  mockLogs.length = 0
  registry.clear()
  throwFor.clear()
  createMock = jest.fn(async () => { throw new Error('cannot create') })
  managerSpy = jest.spyOn(DataSourceManager, 'getInstance').mockReturnValue({
    getDataSource: (id: string) => {
      if (throwFor.has(id)) throw new Error('gone')
      return registry.get(id)
    },
    createDataSourceByUseDataSource: createMock
  } as any)
})

afterEach(() => {
  managerSpy?.mockRestore()
  managerSpy = null
})

// ---------------------------------------------------------------------
// TextCaseAdvice
// ---------------------------------------------------------------------

describe('TS-01 the check runs once on mount, with no click (C1)', () => {
  it('TS-01 logs text-case-detect-start with trigger open and queries the whole layer', async () => {
    const ds = makeDs()
    const q = makeQuery(ds.id)
    const { onSwitch } = mountAdvice(q)
    await settle()
    const starts = eventsNamed('text-case-detect-start')
    expect(starts.length).toBe(1)
    expect(starts[0].data.trigger).toBe('open')
    expect(starts[0].data.configId).toBe(q.configId)
    expect(ds.queryCount).toHaveBeenCalledWith(
      { where: 'RANGE_NAME <> UPPER(RANGE_NAME)' },
      expect.objectContaining({ scope: 'IN_ALL_DATA' })
    )
    expect(ds.queryCount).toHaveBeenCalledWith(
      { where: 'RANGE_NAME <> LOWER(RANGE_NAME)' },
      expect.objectContaining({ scope: 'IN_ALL_DATA' })
    )
    expect(onSwitch).not.toHaveBeenCalled()
  })

  it('TS-01 re-rendering with the same query does not run the check again', async () => {
    const ds = makeDs()
    const q = makeQuery(ds.id)
    const { rerenderWith, onSwitch } = mountAdvice(q)
    await settle()
    const calls = ds.queryCount.mock.calls.length
    rerenderWith({ queryItem: plain(q) })
    await settle()
    expect(ds.queryCount.mock.calls.length).toBe(calls)
    expect(eventsNamed('text-case-detect-start').length).toBe(1)
    expect(onSwitch).not.toHaveBeenCalled()
  })
})

describe('TS-02 nothing runs when the attribute filter is off (C2)', () => {
  it('TS-02 enabled false makes no queryCount call and logs no detect event', async () => {
    const ds = makeDs()
    mountAdvice(makeQuery(ds.id), { enabled: false })
    await settle()
    expect(ds.queryCount).not.toHaveBeenCalled()
    expect(eventsNamed('text-case-detect-start').length).toBe(0)
    expect(eventsNamed('text-case-detect-result').length).toBe(0)
  })
})

describe('TS-03 a mode that misses values gets a warning offering Mixed (C3)', () => {
  it('TS-03 upper on mixed-case data shows an alert naming the field and one Mixed button', async () => {
    const ds = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const { onSwitch } = mountAdvice(makeQuery(ds.id), { effectiveMode: 'upper' })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Searches in All uppercase will miss values. Not every value is stored that way in: RANGE_NAME.')
    const btn = screen.getByRole('button', { name: 'Switch to Mixed case' })
    expect(onSwitch).not.toHaveBeenCalled()
    fireEvent.click(btn)
    expect(onSwitch).toHaveBeenCalledTimes(1)
    expect(onSwitch).toHaveBeenCalledWith('mixed')
  })

  it('TS-03 lower on data only uppercase fits still offers Mixed', async () => {
    const ds = makeDs({ table: { RANGE_NAME: [0, 7, 15] } })
    const { onSwitch } = mountAdvice(makeQuery(ds.id), { effectiveMode: 'lower' })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Searches in All lowercase will miss values. Not every value is stored that way in: RANGE_NAME.')
    expect(onSwitch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Mixed case' }))
    expect(onSwitch).toHaveBeenCalledTimes(1)
    expect(onSwitch).toHaveBeenCalledWith('mixed')
  })
})

describe('TS-04 Mixed on data a fast mode finds gets a suggestion (C4)', () => {
  it('TS-04 shows the suggestion as a status, with an uppercase button and no alert', async () => {
    const ds = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    const { onSwitch } = mountAdvice(makeQuery(ds.id), { effectiveMode: 'mixed' })
    const phrase = 'Searches in All uppercase will find every value.'
    await waitFor(() => expect(statusWithText(phrase)).toBeDefined())
    expect(statusWithText(phrase)?.textContent?.trim()).toBe(phrase)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(onSwitch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Switch to All uppercase' }))
    expect(onSwitch).toHaveBeenCalledTimes(1)
    expect(onSwitch).toHaveBeenCalledWith('upper')
  })
})

describe('TS-05 the case flag (C5)', () => {
  it('TS-05 isSqlCaseSensitive false: Nothing to check, no request, no switch button', async () => {
    const ds = makeDs({ caseSensitive: false })
    mountAdvice(makeQuery(ds.id), { effectiveMode: 'upper' })
    await waitFor(() => expect(screen.queryAllByRole('status').some(el => (el.textContent ?? '').startsWith('Nothing to check'))).toBe(true))
    expect(statusWithText('Nothing to check. This layer is not case sensitive, so the setting has no effect.')).toBeDefined()
    expect(ds.queryCount).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /^Switch to/ })).toBeNull()
  })

  it('TS-05 isSqlCaseSensitive undefined: the check runs', async () => {
    const ds = makeDs({ caseSensitive: undefined })
    mountAdvice(makeQuery(ds.id), { effectiveMode: 'upper' })
    await waitFor(() => expect(ds.queryCount).toHaveBeenCalled())
  })

  it('TS-05 a filter with no text search the mode affects says so and makes no request', async () => {
    const ds = makeDs()
    mountAdvice(makeQuery(ds.id, { operator: 'STRING_OPERATOR_IS_ANY_OF' }), { effectiveMode: 'upper' })
    await waitFor(() => expect(statusWithText('Nothing to check. This filter has no text search the setting affects.')).toBeDefined())
    expect(ds.queryCount).not.toHaveBeenCalled()
  })

  it('TS-05 fields that hold no values say so', async () => {
    const ds = makeDs({ table: { RANGE_NAME: [0, 0, 0] } })
    mountAdvice(makeQuery(ds.id), { effectiveMode: 'upper' })
    await waitFor(() => expect(statusWithText('Nothing to check. The searched fields hold no values.')).toBeDefined())
    expect(screen.queryByRole('button', { name: /^Switch to/ })).toBeNull()
  })
})

describe('TS-06 a failed check is honest and contained (C6)', () => {
  it('TS-06 queryCount rejects: Could not check, no switch button, nothing thrown', async () => {
    const ds = makeDs({ fail: true })
    mountAdvice(makeQuery(ds.id))
    await waitFor(() => expect(statusWithText(MSG_COULD_NOT)).toBeDefined())
    expect(screen.queryByRole('button', { name: /^Switch to/ })).toBeNull()
  })

  it('TS-06 getDataSource returns undefined and createDataSourceByUseDataSource rejects', async () => {
    const q = makeQuery('ds-ts-never-registered-6b')
    mountAdvice(q)
    await waitFor(() => expect(statusWithText(MSG_COULD_NOT)).toBeDefined())
    expect(screen.queryByRole('button', { name: /^Switch to/ })).toBeNull()
  })

  it('TS-06 getDataSource throws', async () => {
    const ds = makeDs()
    throwFor.add(ds.id)
    mountAdvice(makeQuery(ds.id))
    await waitFor(() => expect(statusWithText(MSG_COULD_NOT)).toBeDefined())
    expect(screen.queryByRole('button', { name: /^Switch to/ })).toBeNull()
  })
})

describe('TS-07 results are remembered, and Detect forces a fresh check (C7)', () => {
  it('TS-07 a Detect button is present', async () => {
    const ds = makeDs()
    mountAdvice(makeQuery(ds.id))
    expect(buttonsWithText('Detect').length).toBe(1)
    await settle()
  })

  it('TS-07 remounting on the same layer and field makes no new request', async () => {
    const ds = makeDs()
    const q = makeQuery(ds.id)
    const first = mountAdvice(q)
    await screen.findByRole('alert')
    const calls = ds.queryCount.mock.calls.length
    expect(calls).toBeGreaterThan(0)
    first.r.unmount()
    mountAdvice(q)
    await screen.findByRole('alert')
    await settle()
    expect(ds.queryCount.mock.calls.length).toBe(calls)
  })

  it('TS-07 pressing Detect asks again and logs trigger detect-button', async () => {
    const ds = makeDs()
    mountAdvice(makeQuery(ds.id))
    await screen.findByRole('alert')
    await settle()
    const calls = ds.queryCount.mock.calls.length
    await act(async () => { fireEvent.click(buttonsWithText('Detect')[0]) })
    await waitFor(() => expect(ds.queryCount.mock.calls.length).toBeGreaterThan(calls))
    await waitFor(() => expect(eventsNamed('text-case-detect-start').some(e => e.data.trigger === 'detect-button')).toBe(true))
  })
})

describe('TS-08 a stale result is never shown (C8)', () => {
  it('TS-08 changing the filter to another field while a check is pending discards the old result', async () => {
    const ds = makeDs({
      table: { FIELD_A: [10, 10, 10], FIELD_B: [4, 4, 10] },
      defer: where => where.includes('FIELD_A')
    })
    const qA = makeQuery(ds.id, { jimuField: 'FA' })
    const qB = makeQuery(ds.id, { jimuField: 'FB' })
    const { rerenderWith } = mountAdvice(qA, { effectiveMode: 'upper' })
    await settle()
    rerenderWith({ queryItem: qB })
    await settle()
    await release(ds)
    await waitFor(() => expect(eventsNamed('text-case-detect-discarded').length).toBeGreaterThan(0))
    expect(eventsNamed('text-case-detect-discarded')[0].data.reason).toBe('stale')
    expect(eventsNamed('text-case-detect-discarded')[0].data.configId).toBe(qA.configId)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('FIELD_B')
    expect(document.body.textContent).not.toContain('FIELD_A')
  })

  it('TS-08 unmounting while a check is pending throws nothing', async () => {
    const ds = makeDs({ defer: () => true })
    const { r } = mountAdvice(makeQuery(ds.id))
    await settle()
    r.unmount()
    await release(ds)
    await settle()
  })
})

describe('TS-09 changing only the mode changes the advice, not the requests (C9)', () => {
  it('TS-09 upper warns, mixed then shows nothing, with no new queryCount call', async () => {
    const ds = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const { rerenderWith } = mountAdvice(makeQuery(ds.id), { effectiveMode: 'upper' })
    await screen.findByRole('alert')
    await settle()
    const calls = ds.queryCount.mock.calls.length
    rerenderWith({ effectiveMode: 'mixed' })
    await settle()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Switch to/ })).toBeNull()
    expect(ds.queryCount.mock.calls.length).toBe(calls)
    rerenderWith({ effectiveMode: 'lower' })
    await screen.findByRole('alert')
    expect(ds.queryCount.mock.calls.length).toBe(calls)
  })
})

// ---------------------------------------------------------------------
// TextCaseCheckAll
// ---------------------------------------------------------------------

describe('TS-10 the count line (C10)', () => {
  it('TS-10 plural: N queries with a filter and no saved mode', async () => {
    const items = [
      makeQuery('a10'),
      makeQuery('b10'),
      makeQuery('c10', { textCaseMode: 'lower' }),
      makeQuery('d10'),
      noFilterQuery('e10')
    ]
    mountCheckAll(items)
    expect(screen.getByText('3 of your queries have no saved text case mode and run as All uppercase.')).toBeInTheDocument()
  })

  it('TS-10 singular for one query', async () => {
    mountCheckAll([makeQuery('a10s'), makeQuery('b10s', { textCaseMode: 'mixed' })])
    expect(screen.getByText('1 of your queries has no saved text case mode and runs as All uppercase.')).toBeInTheDocument()
  })

  it('TS-10 no count line when every filtered query has a saved mode', async () => {
    mountCheckAll([makeQuery('a10z', { textCaseMode: 'upper' }), makeQuery('b10z', { textCaseMode: 'mixed' })])
    expect(screen.queryByText(/no saved text case mode/)).toBeNull()
  })

  it('TS-10 with no query that has a filter it renders nothing', async () => {
    const { r } = mountCheckAll([noFilterQuery('a10n'), noFilterQuery('b10n')])
    expect(r.container.textContent).toBe('')
    expect(screen.queryAllByRole('button').length).toBe(0)
  })
})

describe('TS-11 Check all checks the filtered queries and writes nothing (C11)', () => {
  it('TS-11 start log, one row per checked query, finished text, done log, no config write', async () => {
    const warn = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const sugg = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    const fine = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    const none = makeDs()
    const items = [
      makeQuery(warn.id),
      makeQuery(sugg.id, { textCaseMode: 'mixed' }),
      makeQuery(fine.id, { textCaseMode: 'upper' }),
      noFilterQuery(none.id)
    ]
    const { updateConfigForOptions } = await runCheckAll(items, 'w-ts-11')
    const starts = eventsNamed('text-case-check-all-start')
    expect(starts.length).toBe(1)
    expect(starts[0].data.widgetId).toBe('w-ts-11')
    expect(starts[0].data.total).toBe(3)
    expect(screen.getAllByRole('listitem').length).toBe(3)
    expect(screen.getByText('Checked 3. Nothing is changed until you press a switch button.')).toBeInTheDocument()
    expect(screen.getByText('No change needed.')).toBeInTheDocument()
    expect(none.queryCount).not.toHaveBeenCalled()
    const done = eventsNamed('text-case-check-all-done')
    expect(done.length).toBe(1)
    expect(done[0].data).toEqual(expect.objectContaining({
      widgetId: 'w-ts-11', checked: 3, warnings: 1, suggestions: 1, couldNotCheck: 0, cancelled: false
    }))
    expect(updateConfigForOptions).not.toHaveBeenCalled()
  })
})

describe('TS-12 Cancel stops the run before the next query (C12)', () => {
  it('TS-12 cancelling while the first query is pending', async () => {
    const d1 = makeDs({ defer: () => true })
    const d2 = makeDs()
    const d3 = makeDs()
    const items = [makeQuery(d1.id), makeQuery(d2.id), makeQuery(d3.id)]
    const { updateConfigForOptions } = mountCheckAll(items, 'w-ts-12')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Check all queries' })) })
    await settle()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Cancel' })) })
    await release(d1)
    await settle()
    expect(screen.getAllByRole('listitem').length).toBeLessThan(3)
    expect(screen.getByText(/^Cancelled\. Checked \d+ of 3\. Nothing was changed\.$/)).toBeInTheDocument()
    expect(d2.queryCount).not.toHaveBeenCalled()
    expect(d3.queryCount).not.toHaveBeenCalled()
    const done = eventsNamed('text-case-check-all-done')
    expect(done.length).toBe(1)
    expect(done[0].data.cancelled).toBe(true)
    expect(updateConfigForOptions).not.toHaveBeenCalled()
  })
})

describe('TS-13 a row switch writes one mode on one query (C13)', () => {
  const build = (): { items: any[], warnId: string, suggId: string } => {
    const warn = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const sugg = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    const fine = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    return {
      items: [
        makeQuery(warn.id),
        makeQuery(sugg.id, { textCaseMode: 'mixed' }),
        makeQuery(fine.id, { textCaseMode: 'upper' })
      ],
      warnId: `cfg-${warn.id}`,
      suggId: `cfg-${sugg.id}`
    }
  }

  it('TS-13 the warning row Switch to Mixed case changes only that query', async () => {
    const { items, warnId } = build()
    const { updateConfigForOptions } = await runCheckAll(items)
    expect(updateConfigForOptions).not.toHaveBeenCalled()
    const btns = buttonsWithText('Switch to Mixed case')
    expect(btns.length).toBe(1)
    await act(async () => { fireEvent.click(btns[0]) })
    expect(updateConfigForOptions).toHaveBeenCalledTimes(1)
    const call = updateConfigForOptions.mock.calls[0]
    expect(call.length).toBe(1)
    expect(call[0].length).toBe(2)
    expect(call[0][0]).toBe('queryItems')
    const expected = plain(items).map((i: any) => (i.configId === warnId ? { ...i, textCaseMode: 'mixed' } : i))
    expect(plain(call[0][1])).toEqual(expected)
    expect(eventsNamed('text-case-mode-set').some(e => e.data.reason === 'check-all')).toBe(true)
  })

  it('TS-13 the suggestion row button sets the suggested fast mode the same way', async () => {
    const { items, suggId } = build()
    const { updateConfigForOptions } = await runCheckAll(items)
    const btns = buttonsWithText('Switch to All uppercase')
    expect(btns.length).toBe(1)
    await act(async () => { fireEvent.click(btns[0]) })
    expect(updateConfigForOptions).toHaveBeenCalledTimes(1)
    const call = updateConfigForOptions.mock.calls[0]
    expect(call.length).toBe(1)
    expect(call[0].length).toBe(2)
    expect(call[0][0]).toBe('queryItems')
    const expected = plain(items).map((i: any) => (i.configId === suggId ? { ...i, textCaseMode: 'upper' } : i))
    expect(plain(call[0][1])).toEqual(expected)
    expect(eventsNamed('text-case-mode-set').some(e => e.data.reason === 'check-all')).toBe(true)
  })
})

describe('TS-14 the bulk button switches exactly the warned queries (C14)', () => {
  it('TS-14 names the count and writes Mixed on the warned ones in one update', async () => {
    const w1 = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const w2 = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const s = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    const f = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    const c = makeDs({ fail: true })
    const items = [
      makeQuery(w1.id),
      makeQuery(w2.id, { textCaseMode: 'lower' }),
      makeQuery(s.id, { textCaseMode: 'mixed' }),
      makeQuery(f.id, { textCaseMode: 'upper' }),
      makeQuery(c.id)
    ]
    const { updateConfigForOptions } = await runCheckAll(items)
    expect(updateConfigForOptions).not.toHaveBeenCalled()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Switch 2 queries to Mixed case' })) })
    expect(updateConfigForOptions).toHaveBeenCalledTimes(1)
    const call = updateConfigForOptions.mock.calls[0]
    expect(call[0][0]).toBe('queryItems')
    const warned = new Set([`cfg-${w1.id}`, `cfg-${w2.id}`])
    const expected = plain(items).map((i: any) => (warned.has(i.configId) ? { ...i, textCaseMode: 'mixed' } : i))
    expect(plain(call[0][1])).toEqual(expected)
  })

  it('TS-14 singular wording for one warned query', async () => {
    const w = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const f = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    await runCheckAll([makeQuery(w.id), makeQuery(f.id, { textCaseMode: 'upper' })])
    expect(screen.getByRole('button', { name: 'Switch 1 query to Mixed case' })).toBeInTheDocument()
  })

  it('TS-14 it is not shown when no query has a warning', async () => {
    const s = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    const f = makeDs({ table: { RANGE_NAME: [0, 0, 10] } })
    await runCheckAll([makeQuery(s.id, { textCaseMode: 'mixed' }), makeQuery(f.id, { textCaseMode: 'upper' })])
    expect(screen.queryByRole('button', { name: /^Switch \d+ quer(y|ies) to Mixed case$/ })).toBeNull()
  })
})

describe('TS-15 a query changed since it was checked is skipped (C15)', () => {
  it('TS-15 the row says so, has no switch button, and the bulk count drops', async () => {
    const w1 = makeDs({ table: { RANGE_NAME: [15, 15, 15], OTHER_NAME: [15, 15, 15] } })
    const w2 = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const items = [makeQuery(w1.id), makeQuery(w2.id)]
    const { rerenderWith, updateConfigForOptions } = await runCheckAll(items)
    expect(screen.getByRole('button', { name: 'Switch 2 queries to Mixed case' })).toBeInTheDocument()
    const changed = [makeQuery(w1.id, { jimuField: 'F2' }), items[1]]
    rerenderWith(changed)
    await settle()
    const text = screen.getByText('Changed since it was checked. Check again.')
    const row = text.closest('li') as HTMLElement
    expect(row).not.toBeNull()
    expect(within(row).queryByRole('button')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Switch 2 queries to Mixed case' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Switch 1 query to Mixed case' })).toBeInTheDocument()
    expect(updateConfigForOptions).not.toHaveBeenCalled()
  })
})

describe('TS-16 an unreachable data source does not stop the run (C16)', () => {
  it('TS-16 that query gets a Could not check row and the next query is checked', async () => {
    const good = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const bad = makeQuery('ds-ts-never-registered-16')
    await runCheckAll([bad, makeQuery(good.id)])
    expect(screen.getByText(MSG_COULD_NOT)).toBeInTheDocument()
    expect(good.queryCount).toHaveBeenCalled()
    expect(screen.getAllByRole('listitem').length).toBe(2)
    const done = eventsNamed('text-case-check-all-done')
    expect(done[0].data.couldNotCheck).toBe(1)
    expect(done[0].data.cancelled).toBe(false)
  })
})

describe('TS-17 Check all and the per-query check share what they learned (C17)', () => {
  it('TS-17 mounting TextCaseAdvice after Check all makes no new queryCount call', async () => {
    const ds = makeDs({ table: { RANGE_NAME: [15, 15, 15] } })
    const q = makeQuery(ds.id)
    const first = await runCheckAll([q])
    first.r.unmount()
    const calls = ds.queryCount.mock.calls.length
    expect(calls).toBeGreaterThan(0)
    mountAdvice(q, { effectiveMode: 'upper' })
    await screen.findByRole('alert')
    await settle()
    expect(ds.queryCount.mock.calls.length).toBe(calls)
  })
})
