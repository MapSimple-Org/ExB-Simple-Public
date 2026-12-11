import { React, Immutable, IntlProvider } from 'jimu-core'
import { render, fireEvent, act, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'

// Cold-room acceptance tests for docs/specs/QUERY_REQUIRED_MARKER_BRIEF.md (RH-10 to RH-22). Authored from the brief only. Do not edit to make them pass.
// jimu-core is NOT mocked. Esri's SqlExpressionRuntime is replaced by a typing mock (see below).

const mockGetQueryItem = jest.fn()
const mockLogs: any[][] = []
jest.mock('widgets/shared-code/mapsimple-common', () => ({
  ...jest.requireActual('widgets/shared-code/mapsimple-common'),
  createQuerySimpleDebugLogger: () => ({ log: (...a: any[]) => { mockLogs.push(a) } }),
  widgetConfigManager: { getQueryItemByConfigId: (...a: any[]) => mockGetQueryItem(...a) }
}))
jest.mock('jimu-ui', () => {
  const React = require('react')
  return {
    Button: React.forwardRef(({ children, onClick, disabled }: any, ref: any) =>
      React.createElement('button', { onClick, ref, disabled }, children)),
    Tooltip: ({ children }: any) => children,
    Checkbox: (p: any) => React.createElement('input', { type: 'checkbox', checked: !!p.checked, onChange: p.onChange || (() => {}) })
  }
})
jest.mock('jimu-arcgis', () => ({ loadArcGISJSAPIModules: jest.fn() }))
// One text input per top-level part. Typing calls onChange with a new expression whose part value is
// [{ value, label }] for non-empty text and null for empty text.
jest.mock('jimu-ui/basic/sql-expression-runtime', () => {
  const React = require('react')
  const { Immutable: Imm } = require('jimu-core')
  const SqlExpressionRuntime = ({ expression, onChange }: any) => {
    const parts = (expression && expression.parts) || []
    return React.createElement('div', { 'data-testid': 'sql-mock' },
      parts.map((p: any, i: number) => React.createElement('input', {
        key: i,
        type: 'text',
        'data-testid': `sql-mock-input-${i}`,
        defaultValue: (p && p.valueOptions && p.valueOptions.value && p.valueOptions.value[0] && p.valueOptions.value[0].value) || '',
        onChange: (e: any) => {
          const text: string = e.target.value
          const plain = JSON.parse(JSON.stringify(expression))
          plain.parts[i].valueOptions.value = text ? [{ value: text, label: text }] : null
          if (onChange) onChange(Imm(plain))
        }
      })))
  }
  return { SqlExpressionRuntime, getShownClauseNumberByExpression: () => 1 }
})
jest.mock('jimu-icons/outlined/suggested/info', () => ({ InfoOutlined: () => null }))
jest.mock('../src/runtime/query-task-spatial-form', () => ({ QueryTaskSpatialForm: () => null }))
jest.mock('../src/runtime/useSuggest', () => ({ useSuggest: () => ({ suggestProps: { isOpen: false, activeIndex: -1 }, resetSuggest: jest.fn() }) }))
jest.mock('../src/runtime/SuggestPopover', () => ({ SuggestPopover: () => null }))
jest.mock('../src/runtime/selection-utils', () => ({ clearSelectionInDataSources: jest.fn() }))
jest.mock('../src/runtime/useAutoHeight', () => ({ useAutoHeight: () => false }))

import { QueryTaskForm } from '../src/runtime/query-task-form'
import defaultMessages from '../src/runtime/translations/default'
import { requiredMarkDeclarations } from '../src/runtime/required-marker-style'

const ONE = 'Enter a value to search'
const MANY = 'Enter at least one value to search'
const LOADING = 'The data source is still loading. Try again in a moment.'
const LINE = 'query-blocked-line'

const typedPart = (value: any = null): any => ({
  type: 'SINGLE',
  jimuFieldName: 'NAME',
  operator: 'STRING_OPERATOR_IS',
  valueOptions: { isValid: true, sourceType: 'USER_INPUT', inputEditor: 'TEXT_BOX', value },
  displayType: 'USE_ASK_FOR_VALUE',
  caseSensitive: false
})
const filled = (): any => typedPart([{ value: 'x', label: 'x' }])
const listPart = (): any => ({
  type: 'SINGLE',
  jimuFieldName: 'NAME',
  operator: 'STRING_OPERATOR_IS_ANY_OF',
  valueOptions: { isValid: true, sourceType: 'MULTIPLE', inputEditor: 'MULTIPLE_SELECT', value: null },
  displayType: 'USE_ASK_FOR_VALUE'
})
const fixedEmptyPart = (): any => ({ ...typedPart(null), displayType: 'USE_FIXED_VALUE' })

let current: any = null
const outputDS: any = { id: 'out', getOriginDataSources: () => [{ getDataViewConfig: () => null, id: 'o' }], getDataSourceJson: () => Immutable({}) }

interface Mount {
  utils: any
  onFormSubmit: jest.Mock
  onAnnounce: jest.Mock
  rerenderWith: (p: any) => void
}

function mount (parts: any[], props: any = {}): Mount {
  mockGetQueryItem.mockReturnValue(Immutable({
    configId: 'c1',
    useAttributeFilter: true,
    useSpatialFilter: false,
    sqlExprObj: { logicalOperator: 'AND', sql: '', displaySQL: '', parts }
  }))
  const onFormSubmit = jest.fn()
  const onAnnounce = jest.fn()
  const ui = (p: any): any => (
    <IntlProvider locale='en' messages={defaultMessages as any}>
      <QueryTaskForm
        widgetId='w1'
        configId='c1'
        spatialFilterEnabled={false}
        datasourceReady={true}
        outputDS={outputDS}
        onFormSubmit={onFormSubmit}
        onAnnounce={onAnnounce}
        {...p}
      />
    </IntlProvider>
  )
  const utils = render(ui(props))
  current = utils
  return { utils, onFormSubmit, onAnnounce, rerenderWith: (p: any) => utils.rerender(ui({ ...props, ...p })) }
}

const line = (): HTMLElement | null => document.querySelector(`[data-testid="${LINE}"]`)
const group = (): HTMLElement => current.getByRole('group')
const searchButton = (): HTMLButtonElement =>
  current.getAllByRole('button').find((b: any) => /^search$/i.test((b.textContent || '').trim()))
const input = (i: number): HTMLInputElement => current.getByTestId(`sql-mock-input-${i}`)
const type = (i: number, text: string): void => { act(() => { fireEvent.change(input(i), { target: { value: text } }) }) }
const pressSearch = (): void => { act(() => { fireEvent.click(searchButton()) }) }
const pressEnter = (i = 0): void => { act(() => { fireEvent.keyDown(input(i), { key: 'Enter', code: 'Enter', keyCode: 13 }) }) }

beforeEach(() => {
  mockGetQueryItem.mockReset()
  mockLogs.length = 0
})
afterEach(() => {
  if (current) { current.unmount(); current = null }
})

describe('RH-10 one blocked typed box shows its sentence from first render (R6)', () => {
  it('RH-10 the line is in the document at first render with no press, and says Enter a value to search', () => {
    mount([typedPart()])
    const el = line()
    expect(el).not.toBeNull()
    expect(el).toHaveTextContent(ONE)
    expect(el!.textContent!.trim()).toBe(ONE)
  })
  it('RH-10 the line has the stable id query-blocked-line-{widgetId}', () => {
    mount([typedPart()])
    expect(line()!.id).toBe('query-blocked-line-w1')
  })
  // Revised 2026-12-10 after cold-room review, approved by Adam: the brief first said "first child of the group"; the title row is the first child and the line follows it.
  it('RH-10 the line is inside the group, after the title row and before the Esri component', () => {
    mount([typedPart()])
    const g = group()
    expect(g.contains(line())).toBe(true)
    const title = g.firstElementChild as HTMLElement
    expect(title).not.toBe(line())
    expect(title.compareDocumentPosition(line()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const esri = current.getByTestId('sql-mock')
    expect(line()!.compareDocumentPosition(esri) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('RH-10 the string key holds the sentence', () => {
    expect((defaultMessages as any).searchBlockedNoValue).toBe(ONE)
  })
  it('RH-10 a blocked-line event is logged on mount on the FORM tag with configId and the key', () => {
    mount([typedPart()])
    const hit = mockLogs.find(a => a[0] === 'FORM' && JSON.stringify(a).includes('blocked-line'))
    expect(hit).toBeDefined()
    const s = JSON.stringify(hit)
    expect(s).toContain('c1')
    expect(s).toContain('searchBlockedNoValue')
  })
  it('RH-10 a filter whose only clause is an empty fixed-value clause shows the single sentence (known and not changed)', () => {
    mount([fixedEmptyPart()])
    expect(line()).toHaveTextContent(ONE)
  })
})

describe('RH-11 several blocked typed boxes show the at-least-one sentence (R6)', () => {
  it('RH-11 two empty typed boxes show Enter at least one value to search from first render', () => {
    mount([typedPart(), typedPart()])
    expect(line()).not.toBeNull()
    expect(line()!.textContent!.trim()).toBe(MANY)
  })
  it('RH-11 three empty typed boxes show the same sentence', () => {
    mount([typedPart(), typedPart(), typedPart()])
    expect(line()!.textContent!.trim()).toBe(MANY)
  })
  it('RH-11 there is one line only, not one per box', () => {
    mount([typedPart(), typedPart()])
    expect(document.querySelectorAll(`[data-testid="${LINE}"]`)).toHaveLength(1)
  })
  it('RH-11 the string key holds the sentence', () => {
    expect((defaultMessages as any).qsEnterAtLeastOneValue).toBe(MANY)
  })
  it('RH-11 two typed boxes plus a fixed-value clause still count as several', () => {
    mount([typedPart(), fixedEmptyPart(), typedPart()])
    expect(line()!.textContent!.trim()).toBe(MANY)
  })
  it('RH-11 the logged blocked-line carries the qsEnterAtLeastOneValue key', () => {
    mount([typedPart(), typedPart()])
    const hit = mockLogs.find(a => a[0] === 'FORM' && JSON.stringify(a).includes('blocked-line'))
    expect(hit).toBeDefined()
    expect(JSON.stringify(hit)).toContain('qsEnterAtLeastOneValue')
  })
})

describe('RH-12 a valid form has no line (R7)', () => {
  it('RH-12 one filled box: no line element', () => {
    mount([filled()])
    expect(line()).toBeNull()
    expect(document.getElementById('query-blocked-line-w1')).toBeNull()
  })
  it('RH-12 two boxes, one filled: no line element', () => {
    mount([filled(), typedPart()])
    expect(line()).toBeNull()
  })
  it('RH-12 a filter containing a list clause is never blocked: no line even when empty', () => {
    mount([listPart()])
    expect(line()).toBeNull()
  })
  it('RH-12 a filter with no clauses is valid: no line', () => {
    mount([])
    expect(line()).toBeNull()
  })
  it('RH-12 the line is not drawn for a ready, valid form and no stray sentence text exists', () => {
    mount([filled()])
    expect(current.queryByText(ONE)).toBeNull()
    expect(current.queryByText(MANY)).toBeNull()
  })
})

describe('RH-13 no Required marker on the Query tab (R8)', () => {
  const noAfterWithMarker = (): void => {
    const chunks: string[] = Array.from(document.head.querySelectorAll('style')).map(s => s.textContent || '')
    chunks.push(current.container.innerHTML)
    for (const c of chunks) {
      expect(c.includes('::after') && c.includes('Required')).toBe(false)
    }
  }
  it('RH-13 blocked single box: no ::after rule carrying Required, and no Required text', () => {
    mount([typedPart()])
    noAfterWithMarker()
    expect(current.container.textContent).not.toMatch(/required/i)
  })
  it('RH-13 blocked several boxes: no ::after rule carrying Required, and no Required text', () => {
    mount([typedPart(), typedPart()])
    noAfterWithMarker()
    expect(current.container.textContent).not.toMatch(/required/i)
  })
  it('RH-13 valid form: no ::after rule carrying Required', () => {
    mount([filled()])
    noAfterWithMarker()
  })
  it('RH-13 data source not ready: no ::after rule carrying Required', () => {
    mount([typedPart()], { datasourceReady: false })
    noAfterWithMarker()
  })
})

describe('RH-14 the line is real, sentence-case text at 13px amber (R9)', () => {
  const rulesFor = (el: Element): string => {
    let out = ''
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList
      try { rules = (sheet as CSSStyleSheet).cssRules } catch (e) { continue }
      for (const r of Array.from(rules)) {
        const sel = (r as CSSStyleRule).selectorText
        if (!sel) continue
        let hit = false
        try { hit = el.matches(sel) } catch (e) { hit = false }
        if (hit) out += r.cssText + '\n'
      }
    }
    return out
  }
  it('RH-14 the line text is the real sentence, not an uppercase transform of it', () => {
    mount([typedPart()])
    const t = line()!.textContent!
    expect(t).toBe(ONE)
    expect(t).not.toBe(t.toUpperCase())
    expect(line()!.querySelector('[style*="uppercase"]')).toBeNull()
  })
  it('RH-14 no text-transform: uppercase applies to the line', () => {
    mount([typedPart()])
    const el = line()!
    expect(getComputedStyle(el).textTransform).not.toBe('uppercase')
    expect(rulesFor(el)).not.toMatch(/text-transform:\s*uppercase/i)
  })
  it('RH-14 font size is 13px (computed, or the injected rules for the line)', () => {
    mount([typedPart()])
    const el = line()!
    const computed = getComputedStyle(el).fontSize
    const sheet = rulesFor(el)
    expect(computed === '13px' || /font-size:\s*13px/.test(sheet)).toBe(true)
  })
  it('RH-14 color is #b45309 (computed, or the injected rules for the line)', () => {
    mount([typedPart()])
    const el = line()!
    const computed = getComputedStyle(el).color.replace(/\s/g, '').toLowerCase()
    const sheet = rulesFor(el).replace(/\s/g, '').toLowerCase()
    expect(computed === 'rgb(180,83,9)' || computed === '#b45309' || sheet.includes('#b45309') || sheet.includes('rgb(180,83,9)')).toBe(true)
  })
})

describe('RH-15 the group is described by the line while it shows (R10)', () => {
  it('RH-15 blocked: group has aria-describedby equal to the line id', () => {
    mount([typedPart()])
    expect(group()).toHaveAttribute('aria-describedby', 'query-blocked-line-w1')
    expect(line()!.id).toBe(group().getAttribute('aria-describedby'))
  })
  it('RH-15 valid: group has no aria-describedby', () => {
    mount([filled()])
    expect(group().hasAttribute('aria-describedby')).toBe(false)
  })
  it('RH-15 the group role and name are the same blocked and valid', () => {
    mount([typedPart()])
    const blockedName = group().getAttribute('aria-label')
    expect(group()).toHaveAttribute('role', 'group')
    current.unmount()
    mount([filled()])
    expect(group()).toHaveAttribute('role', 'group')
    expect(group().getAttribute('aria-label')).toBe(blockedName)
  })
  it('RH-15 the description comes and goes as the form changes', () => {
    mount([typedPart(), typedPart()])
    expect(group()).toHaveAttribute('aria-describedby', 'query-blocked-line-w1')
    type(0, 'abc')
    expect(group().hasAttribute('aria-describedby')).toBe(false)
    type(0, '')
    expect(group()).toHaveAttribute('aria-describedby', 'query-blocked-line-w1')
  })
})

describe('RH-16 no aria-required is set (R11)', () => {
  it('RH-16 no aria-required anywhere in a blocked single-box form', () => {
    mount([typedPart()])
    expect(current.container.querySelector('[aria-required]')).toBeNull()
  })
  it('RH-16 no aria-required anywhere in a blocked several-box form', () => {
    mount([typedPart(), typedPart()])
    expect(current.container.querySelector('[aria-required]')).toBeNull()
  })
  it('RH-16 no aria-required on the group, the line or the boxes after typing and clearing', () => {
    mount([typedPart(), typedPart()])
    type(0, 'a')
    type(0, '')
    expect(current.container.querySelector('[aria-required]')).toBeNull()
  })
})

describe('RH-17 pressing Search while blocked for empty input (R12, click)', () => {
  it('RH-17 announces the line sentence once (single box)', () => {
    const m = mount([typedPart()])
    pressSearch()
    expect(m.onAnnounce).toHaveBeenCalledTimes(1)
    expect(m.onAnnounce).toHaveBeenCalledWith(ONE)
  })
  it('RH-17 announces the at-least-one sentence once (several boxes)', () => {
    const m = mount([typedPart(), typedPart()])
    pressSearch()
    expect(m.onAnnounce).toHaveBeenCalledTimes(1)
    expect(m.onAnnounce).toHaveBeenCalledWith(MANY)
  })
  it('RH-17 logs search-refused on the FORM tag with the hint', () => {
    mount([typedPart(), typedPart()])
    pressSearch()
    const hit = mockLogs.find(a => a[0] === 'FORM' && JSON.stringify(a).includes('search-refused'))
    expect(hit).toBeDefined()
    expect(JSON.stringify(hit)).toContain('multiple')
  })
  it('RH-17 logs hint single for one box', () => {
    mount([typedPart()])
    pressSearch()
    const hit = mockLogs.find(a => a[0] === 'FORM' && JSON.stringify(a).includes('search-refused'))
    expect(hit).toBeDefined()
    expect(JSON.stringify(hit)).toContain('single')
  })
  it('RH-17 renders no calcite-popover and does not submit', () => {
    const m = mount([typedPart()])
    pressSearch()
    expect(document.querySelector('calcite-popover')).toBeNull()
    expect(m.onFormSubmit).not.toHaveBeenCalled()
  })
  it('RH-17 focus stays where it was', () => {
    mount([typedPart()])
    input(0).focus()
    const before = document.activeElement
    expect(before).toBe(input(0))
    pressSearch()
    expect(document.activeElement).toBe(before)
  })
  it('RH-17 a missing onAnnounce does not throw on press', () => {
    mount([typedPart()], { onAnnounce: undefined })
    expect(() => pressSearch()).not.toThrow()
  })
})

describe('RH-18 pressing Enter while blocked for empty input (R12, Enter)', () => {
  it('RH-18 announces the line sentence once (single box)', () => {
    const m = mount([typedPart()])
    pressEnter()
    expect(m.onAnnounce).toHaveBeenCalledTimes(1)
    expect(m.onAnnounce).toHaveBeenCalledWith(ONE)
  })
  it('RH-18 announces the at-least-one sentence once (several boxes)', () => {
    const m = mount([typedPart(), typedPart()])
    pressEnter(1)
    expect(m.onAnnounce).toHaveBeenCalledTimes(1)
    expect(m.onAnnounce).toHaveBeenCalledWith(MANY)
  })
  it('RH-18 logs search-refused on the FORM tag', () => {
    mount([typedPart()])
    pressEnter()
    expect(mockLogs.some(a => a[0] === 'FORM' && JSON.stringify(a).includes('search-refused'))).toBe(true)
  })
  it('RH-18 renders no calcite-popover and does not submit', () => {
    const m = mount([typedPart()])
    pressEnter()
    expect(document.querySelector('calcite-popover')).toBeNull()
    expect(m.onFormSubmit).not.toHaveBeenCalled()
  })
  it('RH-18 focus stays in the box', () => {
    mount([typedPart()])
    input(0).focus()
    pressEnter()
    expect(document.activeElement).toBe(input(0))
  })
  it('RH-18 a missing onAnnounce does not throw on Enter', () => {
    mount([typedPart()], { onAnnounce: undefined })
    expect(() => pressEnter()).not.toThrow()
  })
})

describe('RH-19 data source not ready (R13, W9)', () => {
  it('RH-19 before any press the line is not drawn while the data source is loading', () => {
    mount([typedPart()], { datasourceReady: false })
    expect(line()).toBeNull()
  })
  it('RH-19 pressing Search while loading shows the loading sentence in the line and announces it once', () => {
    const m = mount([typedPart()], { datasourceReady: false })
    pressSearch()
    expect(line()).not.toBeNull()
    expect(line()!.textContent!.trim()).toBe(LOADING)
    expect((defaultMessages as any).searchBlockedLoading).toBe(LOADING)
    expect(m.onAnnounce).toHaveBeenCalledTimes(1)
    expect(m.onAnnounce).toHaveBeenCalledWith(LOADING)
    expect(document.querySelector('calcite-popover')).toBeNull()
  })
  it('RH-19 pressing Enter while loading shows the loading sentence in the line', () => {
    mount([typedPart()], { datasourceReady: false })
    pressEnter()
    expect(line()!.textContent!.trim()).toBe(LOADING)
  })
  it('RH-19 loading wins over empty input even with several boxes', () => {
    mount([typedPart(), typedPart()], { datasourceReady: false })
    pressSearch()
    expect(line()!.textContent!.trim()).toBe(LOADING)
  })
  it('RH-19 when the data source becomes ready the line shows the sentence for the form as it is (empty single)', () => {
    const m = mount([typedPart()], { datasourceReady: false })
    pressSearch()
    expect(line()!.textContent!.trim()).toBe(LOADING)
    m.rerenderWith({ datasourceReady: true })
    expect(line()!.textContent!.trim()).toBe(ONE)
  })
  it('RH-19 when the data source becomes ready the line shows the sentence for several empty boxes', () => {
    const m = mount([typedPart(), typedPart()], { datasourceReady: false })
    pressSearch()
    m.rerenderWith({ datasourceReady: true })
    expect(line()!.textContent!.trim()).toBe(MANY)
  })
  it('RH-19 when the data source becomes ready and a box now has a value the line is gone', () => {
    const m = mount([typedPart()], { datasourceReady: false })
    pressSearch()
    type(0, 'abc')
    m.rerenderWith({ datasourceReady: true })
    expect(line()).toBeNull()
  })
  it('RH-19 a data source that never becomes ready keeps the loading sentence and does not throw', () => {
    mount([typedPart()], { datasourceReady: false })
    expect(() => { pressSearch(); pressSearch(); pressEnter() }).not.toThrow()
    expect(line()!.textContent!.trim()).toBe(LOADING)
  })
  it('RH-19 a valid form with a data source not ready shows the loading sentence only after a press', () => {
    mount([filled()], { datasourceReady: false })
    expect(line()).toBeNull()
    pressSearch()
    expect(line()!.textContent!.trim()).toBe(LOADING)
  })
})

describe('RH-20 the Search button stays aria-disabled, never natively disabled (R14, W4)', () => {
  it('RH-20 blocked for empty input: aria-disabled true and not natively disabled', async () => {
    mount([typedPart()])
    await waitFor(() => expect(searchButton()).toHaveAttribute('aria-disabled', 'true'))
    expect(searchButton().disabled).toBe(false)
    expect(searchButton().hasAttribute('disabled')).toBe(false)
  })
  it('RH-20 valid: aria-disabled false and not natively disabled', async () => {
    mount([filled()])
    await waitFor(() => expect(searchButton()).toHaveAttribute('aria-disabled', 'false'))
    expect(searchButton().disabled).toBe(false)
  })
  it('RH-20 data source not ready: aria-disabled true and not natively disabled', async () => {
    mount([filled()], { datasourceReady: false })
    await waitFor(() => expect(searchButton()).toHaveAttribute('aria-disabled', 'true'))
    expect(searchButton().disabled).toBe(false)
  })
  it('RH-20 the button flips to false once a value is typed and back to true when cleared', async () => {
    mount([typedPart()])
    await waitFor(() => expect(searchButton()).toHaveAttribute('aria-disabled', 'true'))
    type(0, 'abc')
    await waitFor(() => expect(searchButton()).toHaveAttribute('aria-disabled', 'false'))
    type(0, '')
    await waitFor(() => expect(searchButton()).toHaveAttribute('aria-disabled', 'true'))
  })
  it('RH-20 the blocked button is still focusable', () => {
    mount([typedPart()])
    searchButton().focus()
    expect(document.activeElement).toBe(searchButton())
  })
})

describe('RH-21 typing removes the line, clearing every box restores it (R16)', () => {
  it('RH-21 one box: first character removes the line, clearing brings it back', () => {
    mount([typedPart()])
    expect(line()).not.toBeNull()
    type(0, 'a')
    expect(line()).toBeNull()
    type(0, '')
    expect(line()).not.toBeNull()
    expect(line()!.textContent!.trim()).toBe(ONE)
  })
  it('RH-21 two boxes: typing in the first removes the line', () => {
    mount([typedPart(), typedPart()])
    type(0, 'a')
    expect(line()).toBeNull()
  })
  it('RH-21 two boxes: typing in the second removes the line', () => {
    mount([typedPart(), typedPart()])
    type(1, 'b')
    expect(line()).toBeNull()
  })
  it('RH-21 two boxes both filled: clearing one leaves no line, clearing both brings it back', () => {
    mount([typedPart(), typedPart()])
    type(0, 'a')
    type(1, 'b')
    expect(line()).toBeNull()
    type(0, '')
    expect(line()).toBeNull()
    type(1, '')
    expect(line()).not.toBeNull()
    expect(line()!.textContent!.trim()).toBe(MANY)
  })
  it('RH-21 the group description follows the line', () => {
    mount([typedPart()])
    type(0, 'a')
    expect(group().hasAttribute('aria-describedby')).toBe(false)
    type(0, '')
    expect(group()).toHaveAttribute('aria-describedby', 'query-blocked-line-w1')
  })
  it('RH-21 blocked-line is logged again when the key changes (null after typing)', () => {
    mount([typedPart()])
    const before = mockLogs.filter(a => a[0] === 'FORM' && JSON.stringify(a).includes('blocked-line')).length
    type(0, 'a')
    const after = mockLogs.filter(a => a[0] === 'FORM' && JSON.stringify(a).includes('blocked-line'))
    expect(after.length).toBeGreaterThan(before)
    expect(JSON.stringify(after[after.length - 1])).toMatch(/"line":\s*null/)
  })
})

describe('RH-22 the shared marker style is sentence case and the marker text is still Required (R17, W8)', () => {
  it('RH-22 requiredMarkDeclarations has no text-transform declaration', () => {
    expect(typeof requiredMarkDeclarations).toBe('string')
    expect(requiredMarkDeclarations).not.toMatch(/text-transform/i)
    expect(requiredMarkDeclarations).not.toMatch(/uppercase/i)
  })
  it('RH-22 requiredMarkDeclarations still carries color, font size, weight, margin and letter spacing', () => {
    expect(requiredMarkDeclarations).toMatch(/color\s*:/)
    // Revised 2026-12-10 after cold-room review, approved by Adam: R17 now states 0.6875rem; the 11px literal was the test author's guess.
    expect(requiredMarkDeclarations).toMatch(/font-size\s*:\s*0\.6875rem/)
    expect(requiredMarkDeclarations).toMatch(/font-weight\s*:/)
    expect(requiredMarkDeclarations).toMatch(/margin[a-z-]*\s*:/)
    expect(requiredMarkDeclarations).toMatch(/letter-spacing\s*:/)
  })
  it('RH-22 qsRequiredMarker is still Required', () => {
    expect((defaultMessages as any).qsRequiredMarker).toBe('Required')
  })
})
