import { React, Immutable, IntlProvider } from 'jimu-core'
import { render, fireEvent, act } from '@testing-library/react'
import '@testing-library/jest-dom'

// Cold-room acceptance tests for docs/specs/QUERY_REQUIRED_MARKER_BRIEF.md, W14 (RH-30 to RH-39). Authored from the brief only. Do not edit to make them pass.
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

const ONE = 'Enter a value to search'
const MANY = 'Enter at least one value to search'
const LOADING = 'The data source is still loading. Try again in a moment.'
const LINE = 'query-blocked-line'
const ICON = 'query-blocked-line-icon'
const TEXT = 'query-blocked-line-text'

const typedPart = (value: any = null): any => ({
  type: 'SINGLE',
  jimuFieldName: 'NAME',
  operator: 'STRING_OPERATOR_IS',
  valueOptions: { isValid: true, sourceType: 'USER_INPUT', inputEditor: 'TEXT_BOX', value },
  displayType: 'USE_ASK_FOR_VALUE',
  caseSensitive: false
})
const filled = (): any => typedPart([{ value: 'x', label: 'x' }])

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

const q = (id: string): HTMLElement | null => document.querySelector(`[data-testid="${id}"]`)
const line = (): HTMLElement | null => q(LINE)
const icon = (): HTMLElement | null => q(ICON)
const textEl = (): HTMLElement | null => q(TEXT)
const group = (): HTMLElement => current.getByRole('group')
const searchButton = (): HTMLButtonElement =>
  current.getAllByRole('button').find((b: any) => /^search$/i.test((b.textContent || '').trim()))
const input = (i: number): HTMLInputElement => current.getByTestId(`sql-mock-input-${i}`)
const type = (i: number, text: string): void => { act(() => { fireEvent.change(input(i), { target: { value: text } }) }) }
const pressSearch = (): void => { act(() => { fireEvent.click(searchButton()) }) }
const pressEnter = (i = 0): void => { act(() => { fireEvent.keyDown(input(i), { key: 'Enter', code: 'Enter', keyCode: 13 }) }) }
const logsOf = (event: string): any[][] => mockLogs.filter(a => a[0] === 'FORM' && JSON.stringify(a).includes(event))

// Style helpers. Emotion injects real rules into document.styleSheets in jsdom.
interface Found { top: string[], media: Array<{ cond: string, css: string }> }
const collectRules = (el: Element): Found => {
  const found: Found = { top: [], media: [] }
  const walk = (rules: CSSRuleList, cond: string | null): void => {
    for (const r of Array.from(rules)) {
      const sel = (r as CSSStyleRule).selectorText
      const inner = (r as any).cssRules as CSSRuleList | undefined
      if (sel !== undefined && sel !== null && sel !== '') {
        let hit = false
        try { hit = el.matches(sel) } catch (e) { hit = false }
        if (hit) {
          if (cond === null) found.top.push(r.cssText)
          else found.media.push({ cond, css: r.cssText })
        }
      } else if (inner && (r as any).conditionText !== undefined) {
        const c = String((r as any).conditionText).replace(/\s+/g, ' ')
        walk(inner, cond === null ? c : `${cond} and ${c}`)
      }
    }
  }
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList
    try { rules = (sheet as CSSStyleSheet).cssRules } catch (e) { continue }
    walk(rules, null)
  }
  return found
}
const topRules = (el: Element): string => collectRules(el).top.join('\n')
const ANIM = /(^|[;{\s])animation(-name)?\s*:/i

const weightOf = (el: Element, fallbackEl: Element): string => {
  for (const e of [el, fallbackEl]) {
    const computed = getComputedStyle(e).fontWeight
    if (computed) return computed
    const m = topRules(e).match(/font-weight\s*:\s*([^;}\s]+)/i)
    if (m) return m[1]
  }
  return ''
}
const isBold = (w: string): boolean => w === 'bold' || w === '700'
const hasBorder = (el: Element): boolean => {
  const cs = getComputedStyle(el)
  if (cs.borderStyle && !/^(none|hidden)$/i.test(cs.borderStyle)) return true
  const re = /(^|[;{\s])border(-top|-right|-bottom|-left)?(-width|-style)?\s*:\s*([^;}]+)/gi
  const css = topRules(el)
  let m: RegExpExecArray | null
  while ((m = re.exec(css)) !== null) {
    if (!/^\s*(none|hidden|0|0px)\b/i.test(m[4])) return true
  }
  return false
}

beforeEach(() => {
  mockGetQueryItem.mockReset()
  mockLogs.length = 0
})
afterEach(() => {
  if (current) { current.unmount(); current = null }
})

describe('RH-30 blocked before any press is the notice state (R18)', () => {
  it('RH-30 one empty box: data-state is notice, no icon element, no data-press', () => {
    mount([typedPart()])
    const el = line()!
    expect(el).not.toBeNull()
    expect(el).toHaveAttribute('data-state', 'notice')
    expect(icon()).toBeNull()
    expect(el.hasAttribute('data-press')).toBe(false)
  })
  it('RH-30 two empty boxes: data-state is notice, no icon element, no data-press', () => {
    mount([typedPart(), typedPart()])
    const el = line()!
    expect(el).toHaveAttribute('data-state', 'notice')
    expect(icon()).toBeNull()
    expect(el.hasAttribute('data-press')).toBe(false)
  })
  it('RH-30 the sentence element exists in the notice state and holds exactly the sentence', () => {
    mount([typedPart()])
    expect(textEl()).not.toBeNull()
    expect(textEl()!.textContent).toBe(ONE)
  })
  it('RH-30 the sentence element holds exactly the at-least-one sentence for several boxes', () => {
    mount([typedPart(), typedPart()])
    expect(textEl()!.textContent).toBe(MANY)
  })
  it('RH-30 the line id is query-blocked-line-w1 in the notice state', () => {
    mount([typedPart()])
    expect(line()!.id).toBe('query-blocked-line-w1')
  })
  it('RH-30 a valid form has no line at all, so no state attribute exists', () => {
    mount([filled()])
    expect(line()).toBeNull()
    expect(document.querySelector('[data-state="notice"]')).toBeNull()
    expect(document.querySelector('[data-state="alert"]')).toBeNull()
  })
})

describe('RH-31 a blocked press turns the line into the alert (R19)', () => {
  // Revised 2026-12-10 (W15): the alert has no icon.
  it('RH-31 clicking Search on one empty box: alert state, press 1, no icon element', () => {
    mount([typedPart()])
    pressSearch()
    const el = line()!
    expect(el).toHaveAttribute('data-state', 'alert')
    expect(el).toHaveAttribute('data-press', '1')
    expect(icon()).toBeNull()
  })
  // Revised 2026-12-10 (W15): the alert has no icon.
  it('RH-31 pressing Enter on one empty box: alert state, press 1, no icon element', () => {
    mount([typedPart()])
    pressEnter()
    const el = line()!
    expect(el).toHaveAttribute('data-state', 'alert')
    expect(el).toHaveAttribute('data-press', '1')
    expect(icon()).toBeNull()
  })
  it('RH-31 clicking Search on several empty boxes: alert state, press 1', () => {
    mount([typedPart(), typedPart()])
    pressSearch()
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(line()).toHaveAttribute('data-press', '1')
  })
  it('RH-31 pressing Enter in the second of several empty boxes: alert state, press 1', () => {
    mount([typedPart(), typedPart()])
    pressEnter(1)
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(line()).toHaveAttribute('data-press', '1')
  })
  // Revised 2026-12-10 (W15): the alert has no icon.
  it('RH-31 the alert-state line contains neither the icon test id nor any calcite-icon element', () => {
    mount([typedPart()])
    pressSearch()
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(icon()).toBeNull()
    expect(line()!.querySelector('[data-testid="query-blocked-line-icon"]')).toBeNull()
    expect(line()!.querySelector('calcite-icon')).toBeNull()
  })
  it('RH-31 the sentence text is exactly the sentence in the alert state (single and several)', () => {
    mount([typedPart()])
    pressSearch()
    expect(textEl()!.textContent).toBe(ONE)
    current.unmount()
    mount([typedPart(), typedPart()])
    pressEnter()
    expect(textEl()!.textContent).toBe(MANY)
  })
  it('RH-31 the line id is unchanged by the press', () => {
    mount([typedPart()])
    pressSearch()
    expect(line()!.id).toBe('query-blocked-line-w1')
  })
  it('RH-31 the group aria-describedby is unchanged by the press', () => {
    mount([typedPart()])
    expect(group()).toHaveAttribute('aria-describedby', 'query-blocked-line-w1')
    pressSearch()
    expect(group()).toHaveAttribute('aria-describedby', 'query-blocked-line-w1')
    expect(line()!.id).toBe(group().getAttribute('aria-describedby'))
  })
  it('RH-31 the press does not submit', () => {
    const m = mount([typedPart()])
    pressSearch()
    pressEnter()
    expect(m.onFormSubmit).not.toHaveBeenCalled()
  })
})

describe('RH-32 repeated blocked presses count up and keep the alert (R20)', () => {
  it('RH-32 second click gives data-press 2 and stays alert; third gives 3', () => {
    mount([typedPart()])
    pressSearch()
    expect(line()).toHaveAttribute('data-press', '1')
    pressSearch()
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(line()).toHaveAttribute('data-press', '2')
    pressSearch()
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(line()).toHaveAttribute('data-press', '3')
  })
  it('RH-32 the counter is shared across Enter and click', () => {
    mount([typedPart()])
    pressEnter()
    pressSearch()
    expect(line()).toHaveAttribute('data-press', '2')
    pressEnter()
    expect(line()).toHaveAttribute('data-press', '3')
  })
  // Revised 2026-12-10 (W15): the alert has no icon.
  it('RH-32 the icon stays absent and the sentence stays the same across presses', () => {
    mount([typedPart(), typedPart()])
    pressSearch()
    pressSearch()
    expect(icon()).toBeNull()
    expect(textEl()!.textContent).toBe(MANY)
    expect(line()!.id).toBe('query-blocked-line-w1')
  })
})

describe('RH-33 filling removes the line, emptying restores the notice (R21)', () => {
  it('RH-33 after an alert, typing in a box removes the line', () => {
    mount([typedPart()])
    pressSearch()
    expect(line()).toHaveAttribute('data-state', 'alert')
    type(0, 'a')
    expect(line()).toBeNull()
    expect(icon()).toBeNull()
  })
  it('RH-33 after an alert, typing then clearing brings back the NOTICE state with no data-press and no icon', () => {
    mount([typedPart()])
    pressSearch()
    pressSearch()
    type(0, 'a')
    type(0, '')
    const el = line()!
    expect(el).not.toBeNull()
    expect(el).toHaveAttribute('data-state', 'notice')
    expect(el.hasAttribute('data-press')).toBe(false)
    expect(icon()).toBeNull()
    expect(textEl()!.textContent).toBe(ONE)
  })
  it('RH-33 several boxes: filling one then emptying it again restores the notice', () => {
    mount([typedPart(), typedPart()])
    pressEnter()
    type(1, 'b')
    expect(line()).toBeNull()
    type(1, '')
    expect(line()).toHaveAttribute('data-state', 'notice')
    expect(line()!.hasAttribute('data-press')).toBe(false)
    expect(textEl()!.textContent).toBe(MANY)
  })
  it('RH-33 the counter starts again at 1 for the first blocked press after the form was valid', () => {
    mount([typedPart()])
    pressSearch()
    pressSearch()
    expect(line()).toHaveAttribute('data-press', '2')
    type(0, 'a')
    type(0, '')
    pressSearch()
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(line()).toHaveAttribute('data-press', '1')
  })
  it('RH-33 the group description follows the line through alert, valid and notice', () => {
    mount([typedPart()])
    pressSearch()
    expect(group()).toHaveAttribute('aria-describedby', 'query-blocked-line-w1')
    type(0, 'a')
    expect(group().hasAttribute('aria-describedby')).toBe(false)
    type(0, '')
    expect(group()).toHaveAttribute('aria-describedby', 'query-blocked-line-w1')
  })
})

describe('RH-34 the loading sentence is an alert and carries on as the empty-input alert (R22)', () => {
  // Revised 2026-12-10 (W15): the alert has no icon.
  it('RH-34 pressing Search while the data source is not ready shows the loading sentence in the alert state with no icon', () => {
    mount([typedPart()], { datasourceReady: false })
    pressSearch()
    const el = line()!
    expect(el).not.toBeNull()
    expect(el).toHaveAttribute('data-state', 'alert')
    expect(icon()).toBeNull()
    expect(textEl()!.textContent).toBe(LOADING)
  })
  it('RH-34 pressing Enter while the data source is not ready shows the loading alert', () => {
    mount([typedPart()], { datasourceReady: false })
    pressEnter()
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(textEl()!.textContent).toBe(LOADING)
  })
  it('RH-34 the loading line keeps the line id', () => {
    mount([typedPart()], { datasourceReady: false })
    pressSearch()
    expect(line()!.id).toBe('query-blocked-line-w1')
  })
  it('RH-34 before any press while loading there is no line, so no notice state is shown for loading', () => {
    mount([typedPart()], { datasourceReady: false })
    expect(line()).toBeNull()
  })
  it('RH-34 when the data source becomes ready and the single form is still empty, the empty-input sentence shows in the alert state', () => {
    const m = mount([typedPart()], { datasourceReady: false })
    pressSearch()
    m.rerenderWith({ datasourceReady: true })
    expect(line()).toHaveAttribute('data-state', 'alert')
    // Revised 2026-12-10 (W15): the alert has no icon.
    expect(icon()).toBeNull()
    expect(textEl()!.textContent).toBe(ONE)
  })
  it('RH-34 when the data source becomes ready and several boxes are still empty, the at-least-one sentence shows in the alert state', () => {
    const m = mount([typedPart(), typedPart()], { datasourceReady: false })
    pressSearch()
    m.rerenderWith({ datasourceReady: true })
    expect(line()).toHaveAttribute('data-state', 'alert')
    // Revised 2026-12-10 (W15): the alert has no icon.
    expect(icon()).toBeNull()
    expect(textEl()!.textContent).toBe(MANY)
  })
  it('RH-34 when the data source becomes ready and a box now has a value, the line is gone', () => {
    const m = mount([typedPart()], { datasourceReady: false })
    pressSearch()
    type(0, 'abc')
    m.rerenderWith({ datasourceReady: true })
    expect(line()).toBeNull()
  })
  it('RH-34 a data source that never becomes ready stays in the alert with the loading sentence and does not throw', () => {
    mount([typedPart()], { datasourceReady: false })
    expect(() => { pressSearch(); pressSearch(); pressEnter() }).not.toThrow()
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(textEl()!.textContent).toBe(LOADING)
  })
})

describe('RH-35 the alert looks different without relying on color (R23)', () => {
  it('RH-35 alert: the sentence element is bold (700)', () => {
    mount([typedPart()])
    pressSearch()
    expect(isBold(weightOf(textEl()!, line()!))).toBe(true)
  })
  it('RH-35 notice: the sentence element weight is 500', () => {
    mount([typedPart()])
    expect(weightOf(textEl()!, line()!)).toBe('500')
  })
  it('RH-35 alert: the line has a border declaration', () => {
    mount([typedPart()])
    pressSearch()
    expect(hasBorder(line()!)).toBe(true)
  })
  it('RH-35 notice: the line has no border', () => {
    mount([typedPart()])
    expect(hasBorder(line()!)).toBe(false)
  })
  it('RH-35 several boxes: alert is bold with a border, notice is 500 with none', () => {
    mount([typedPart(), typedPart()])
    expect(weightOf(textEl()!, line()!)).toBe('500')
    expect(hasBorder(line()!)).toBe(false)
    pressEnter()
    expect(isBold(weightOf(textEl()!, line()!))).toBe(true)
    expect(hasBorder(line()!)).toBe(true)
  })
  it('RH-35 the alert styling goes away again when the form is emptied after being valid', () => {
    mount([typedPart()])
    pressSearch()
    type(0, 'a')
    type(0, '')
    expect(weightOf(textEl()!, line()!)).toBe('500')
    expect(hasBorder(line()!)).toBe(false)
  })
})

describe('RH-36 the shake is a CSS animation, alert only, reduced-motion safe (R24)', () => {
  const hasNoPrefAnim = (el: Element): boolean => {
    const found = collectRules(el)
    const viaWalk = found.media.some(m => /prefers-reduced-motion:\s*no-preference/i.test(m.cond) && ANIM.test(m.css))
    if (viaWalk) return true
    // Fallback: scan the text of the injected <style> elements.
    const classes = Array.from(el.classList)
    const styleText = Array.from(document.head.querySelectorAll('style')).map(s => s.textContent || '').join('\n')
    const mediaRe = /@media[^{]*prefers-reduced-motion:\s*no-preference[^{]*\{((?:[^{}]*\{[^}]*\})*[^}]*)\}/gi
    let m: RegExpExecArray | null
    while ((m = mediaRe.exec(styleText)) !== null) {
      const body = m[1]
      if (classes.some(c => body.includes(`.${c}`)) && ANIM.test(body)) return true
    }
    return false
  }
  const animationOutsideMedia = (el: Element): boolean => ANIM.test(collectRules(el).top.join('\n'))
  const anyAnimation = (el: Element): boolean => {
    const f = collectRules(el)
    return ANIM.test(f.top.join('\n')) || f.media.some(m => ANIM.test(m.css))
  }

  it('RH-36 alert: an animation declaration applies to the line inside a prefers-reduced-motion: no-preference media rule', () => {
    mount([typedPart()])
    pressSearch()
    expect(hasNoPrefAnim(line()!)).toBe(true)
  })
  it('RH-36 alert: no animation declaration applies to the line outside a media rule', () => {
    mount([typedPart()])
    pressSearch()
    expect(animationOutsideMedia(line()!)).toBe(false)
  })
  it('RH-36 alert: no animation is declared under a prefers-reduced-motion: reduce condition for the line', () => {
    mount([typedPart()])
    pressSearch()
    const found = collectRules(line()!)
    const bad = found.media.filter(m => /prefers-reduced-motion:\s*reduce/i.test(m.cond) && ANIM.test(m.css))
    expect(bad).toHaveLength(0)
  })
  it('RH-36 notice: no animation rule of any kind matches the line', () => {
    mount([typedPart()])
    expect(anyAnimation(line()!)).toBe(false)
  })
  it('RH-36 the line returns to having no animation after the form is valid and emptied again', () => {
    mount([typedPart()])
    pressSearch()
    type(0, 'a')
    type(0, '')
    expect(anyAnimation(line()!)).toBe(false)
  })
})

describe('RH-37 the sentence is announced once per press and the line is not a live region (R25)', () => {
  it('RH-37 onAnnounce is not called before any press', () => {
    const m = mount([typedPart()])
    expect(m.onAnnounce).not.toHaveBeenCalled()
  })
  it('RH-37 one click calls onAnnounce once with the sentence', () => {
    const m = mount([typedPart()])
    pressSearch()
    expect(m.onAnnounce).toHaveBeenCalledTimes(1)
    expect(m.onAnnounce).toHaveBeenCalledWith(ONE)
  })
  it('RH-37 one Enter calls onAnnounce once with the at-least-one sentence (several boxes)', () => {
    const m = mount([typedPart(), typedPart()])
    pressEnter(1)
    expect(m.onAnnounce).toHaveBeenCalledTimes(1)
    expect(m.onAnnounce).toHaveBeenCalledWith(MANY)
  })
  it('RH-37 three presses call onAnnounce three times in total', () => {
    const m = mount([typedPart()])
    pressSearch()
    pressEnter()
    pressSearch()
    expect(m.onAnnounce).toHaveBeenCalledTimes(3)
    for (const c of m.onAnnounce.mock.calls) expect(c[0]).toBe(ONE)
  })
  it('RH-37 a press while loading announces the loading sentence once', () => {
    const m = mount([typedPart()], { datasourceReady: false })
    pressSearch()
    expect(m.onAnnounce).toHaveBeenCalledTimes(1)
    expect(m.onAnnounce).toHaveBeenCalledWith(LOADING)
  })
  it('RH-37 the line has no role alert and no aria-live in the alert state', () => {
    mount([typedPart()])
    pressSearch()
    const el = line()!
    expect(el.getAttribute('role')).not.toBe('alert')
    expect(el.hasAttribute('aria-live')).toBe(false)
    expect(el.querySelector('[role="alert"], [aria-live]')).toBeNull()
  })
  it('RH-37 the line has no role alert and no aria-live in the notice state', () => {
    mount([typedPart()])
    const el = line()!
    expect(el.getAttribute('role')).not.toBe('alert')
    expect(el.hasAttribute('aria-live')).toBe(false)
    expect(el.querySelector('[role="alert"], [aria-live]')).toBeNull()
  })
  it('RH-37 the state change itself does not announce again (the call count stays one after a rerender)', () => {
    const m = mount([typedPart()])
    pressSearch()
    m.rerenderWith({})
    expect(m.onAnnounce).toHaveBeenCalledTimes(1)
  })
  it('RH-37 a missing onAnnounce does not throw and the alert still shows', () => {
    mount([typedPart()], { onAnnounce: undefined })
    expect(() => pressSearch()).not.toThrow()
    expect(line()).toHaveAttribute('data-state', 'alert')
  })
})

describe('RH-38 focus is unchanged and no popover appears in the alert state (R26)', () => {
  it('RH-38 click: focus stays on the box that had it, no calcite-popover', () => {
    mount([typedPart()])
    input(0).focus()
    pressSearch()
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(document.activeElement).toBe(input(0))
    expect(document.querySelector('calcite-popover')).toBeNull()
  })
  it('RH-38 Enter: focus stays on the box, no calcite-popover', () => {
    mount([typedPart(), typedPart()])
    input(1).focus()
    pressEnter(1)
    expect(line()).toHaveAttribute('data-state', 'alert')
    expect(document.activeElement).toBe(input(1))
    expect(document.querySelector('calcite-popover')).toBeNull()
  })
  it('RH-38 a repeated press in the alert state leaves focus where it was', () => {
    mount([typedPart()])
    input(0).focus()
    pressEnter()
    pressEnter()
    pressEnter()
    expect(line()).toHaveAttribute('data-press', '3')
    expect(document.activeElement).toBe(input(0))
    expect(document.querySelector('calcite-popover')).toBeNull()
  })
  it('RH-38 when the Search button has focus and is pressed, it keeps focus', () => {
    mount([typedPart()])
    searchButton().focus()
    pressSearch()
    expect(document.activeElement).toBe(searchButton())
  })
  it('RH-38 the loading alert also renders no calcite-popover', () => {
    mount([typedPart()], { datasourceReady: false })
    pressSearch()
    expect(document.querySelector('calcite-popover')).toBeNull()
  })
})

describe('RH-39 logging carries the state and the press counter (R27)', () => {
  it('RH-39 the blocked-line log on mount carries state notice', () => {
    mount([typedPart()])
    const hit = logsOf('blocked-line')
    expect(hit.length).toBeGreaterThan(0)
    expect(JSON.stringify(hit[0])).toMatch(/"state":\s*"notice"/)
  })
  it('RH-39 a blocked-line log carries state alert once a loading press has been made', () => {
    mount([typedPart()], { datasourceReady: false })
    pressSearch()
    const hits = logsOf('blocked-line')
    expect(hits.some(a => /"state":\s*"alert"/.test(JSON.stringify(a)))).toBe(true)
  })
  it('RH-39 search-refused carries press 1 on the first blocked press', () => {
    mount([typedPart()])
    pressSearch()
    const hits = logsOf('search-refused')
    expect(hits.length).toBeGreaterThan(0)
    expect(JSON.stringify(hits[hits.length - 1])).toMatch(/"press":\s*1\b/)
  })
  it('RH-39 search-refused press follows the counter on repeated presses (1, 2, 3)', () => {
    mount([typedPart(), typedPart()])
    pressSearch()
    pressEnter()
    pressSearch()
    const hits = logsOf('search-refused')
    expect(hits).toHaveLength(3)
    expect(JSON.stringify(hits[0])).toMatch(/"press":\s*1\b/)
    expect(JSON.stringify(hits[1])).toMatch(/"press":\s*2\b/)
    expect(JSON.stringify(hits[2])).toMatch(/"press":\s*3\b/)
  })
  it('RH-39 search-refused keeps its hint alongside the press', () => {
    mount([typedPart(), typedPart()])
    pressSearch()
    const hits = logsOf('search-refused')
    expect(JSON.stringify(hits[hits.length - 1])).toContain('multiple')
  })
  it('RH-39 search-refused press restarts at 1 after the form was valid', () => {
    mount([typedPart()])
    pressSearch()
    pressSearch()
    type(0, 'a')
    type(0, '')
    pressSearch()
    const hits = logsOf('search-refused')
    expect(JSON.stringify(hits[hits.length - 1])).toMatch(/"press":\s*1\b/)
  })
})
