import { React, Immutable, IntlProvider, dataSourceUtils } from 'jimu-core'
import { render, fireEvent, act } from '@testing-library/react'
import '@testing-library/jest-dom'

// Cold-room acceptance test TC-70 for docs/specs/TEXT_CASE_BRIEF.md, promise P30.
// Authored from the brief only. Do not edit to make it pass.
// jimu-core is NOT mocked: the real Immutable, IntlProvider and dataSourceUtils are used.

const mockGetQueryItem = jest.fn()
jest.mock('widgets/shared-code/mapsimple-common', () => ({
  ...jest.requireActual('widgets/shared-code/mapsimple-common'),
  createQuerySimpleDebugLogger: () => ({ log: jest.fn() }),
  widgetConfigManager: { getQueryItemByConfigId: (...a: any[]) => mockGetQueryItem(...a) }
}))
jest.mock('jimu-ui', () => {
  const React = require('react')
  return {
    Button: React.forwardRef(({ children, onClick }: any, ref: any) => React.createElement('button', { onClick, ref }, children)),
    Tooltip: ({ children }: any) => children,
    Checkbox: (p: any) => React.createElement('input', { type: 'checkbox', checked: !!p.checked, onChange: p.onChange || (() => {}) })
  }
})
jest.mock('jimu-arcgis', () => ({ loadArcGISJSAPIModules: jest.fn() }))
jest.mock('jimu-ui/basic/sql-expression-runtime', () => ({ SqlExpressionRuntime: () => null, getShownClauseNumberByExpression: () => 1 }))
jest.mock('jimu-icons/outlined/suggested/info', () => ({ InfoOutlined: () => null }))
jest.mock('../src/runtime/query-task-spatial-form', () => ({ QueryTaskSpatialForm: () => null }))
jest.mock('../src/runtime/useSuggest', () => ({ useSuggest: () => ({ suggestProps: { isOpen: false, activeIndex: -1 }, resetSuggest: jest.fn() }) }))
jest.mock('../src/runtime/SuggestPopover', () => ({ SuggestPopover: () => null }))
jest.mock('../src/runtime/selection-utils', () => ({ clearSelectionInDataSources: jest.fn() }))
jest.mock('../src/runtime/useAutoHeight', () => ({ useAutoHeight: () => false }))

import { QueryTaskForm } from '../src/runtime/query-task-form'

const URL = 'https://example.com/arcgis/rest/services/X/MapServer/0'
const fakeDs = (caseSensitive: boolean): any => ({
  isSqlCaseSensitive: caseSensitive,
  id: 'ds1',
  type: 'FEATURE_LAYER',
  url: URL,
  getSchema: () => ({ fields: { NAME: { jimuName: 'NAME', name: 'NAME', alias: 'NAME', type: 'STRING', esriType: 'esriFieldTypeString' } } }),
  getLayerDefinition: () => ({ currentVersion: 11.5, useStandardizedQueries: true, fields: [{ name: 'NAME', type: 'esriFieldTypeString' }] }),
  getDataSourceJson: () => ({ url: URL }),
  getMainDataSource: function () { return this },
  getRootDataSource: () => null,
  getIdField: () => 'OBJECTID',
  getTimezone: () => null
})

function clause (op: string, values: Array<{ value: string, label: string }>, multi = false): any {
  return {
    type: 'SINGLE',
    jimuFieldName: 'NAME',
    operator: op,
    valueOptions: {
      isValid: true,
      sourceType: multi ? 'MULTIPLE' : 'USER_INPUT',
      inputEditor: multi ? 'MULTIPLE_SELECT' : 'TEXT_BOX',
      value: values
    },
    displayType: 'USE_ASK_FOR_VALUE',
    caseSensitive: false
  }
}

const plain = (x: any): any => JSON.parse(JSON.stringify(x))

let current: any = null

/** mounts the form for one clause, presses Search, returns what onFormSubmit got */
function pressSearch (part: any): { onFormSubmit: jest.Mock, expression: any } {
  mockGetQueryItem.mockReturnValue(Immutable({
    configId: 'c1',
    useAttributeFilter: true,
    useSpatialFilter: false,
    sqlExprObj: { logicalOperator: 'AND', sql: '', displaySQL: '', parts: [part] }
  }))
  const onFormSubmit = jest.fn()
  const outputDS: any = { id: 'out', getOriginDataSources: () => [{ getDataViewConfig: () => null, id: 'o' }], getDataSourceJson: () => Immutable({}) }
  current = render(
    <IntlProvider locale='en' messages={{}}>
      <QueryTaskForm widgetId='w1' configId='c1' spatialFilterEnabled={false} datasourceReady={true} outputDS={outputDS} onFormSubmit={onFormSubmit} />
    </IntlProvider>
  )
  const btn: any = current.getAllByRole('button').find((b: any) => /^search$/i.test((b.textContent || '').trim()))
  act(() => { fireEvent.click(btn) })
  return { onFormSubmit, expression: onFormSubmit.mock.calls[0]?.[0] }
}

beforeEach(() => {
  mockGetQueryItem.mockReset()
})
afterEach(() => {
  if (current) { current.unmount(); current = null }
})

describe('TC-70 the form submit hands on a prepared expression (P30)', () => {
  const typed = (): any => clause('STRING_OPERATOR_IS', [{ value: "  o'brien  ", label: "  o'brien  " }])
  const list = (): any => clause('STRING_OPERATOR_IS_ANY_OF', [{ value: "O'Brien", label: "O'Brien" }, { value: 'Smith', label: 'Smith' }], true)

  it('TC-70 onFormSubmit is called exactly once per press (typed value)', () => {
    const { onFormSubmit } = pressSearch(typed())
    expect(onFormSubmit).toHaveBeenCalledTimes(1)
  })
  it('TC-70 onFormSubmit is called exactly once per press (list)', () => {
    const { onFormSubmit } = pressSearch(list())
    expect(onFormSubmit).toHaveBeenCalledTimes(1)
  })
  it("TC-70 typed value '  o'brien  ' arrives trimmed with a single apostrophe", () => {
    const { expression } = pressSearch(typed())
    const v = plain(expression.parts[0].valueOptions.value)
    expect(v).toHaveLength(1)
    expect(v[0].value).toBe("o'brien")
  })
  it("TC-70 list O'Brien, Smith arrives as O'Brien, Smith", () => {
    const { expression } = pressSearch(list())
    const v = plain(expression.parts[0].valueOptions.value)
    expect(v.map((i: any) => i.value)).toEqual(["O'Brien", 'Smith'])
  })
  it('TC-70a list items with surrounding whitespace arrive trimmed', () => {
    const { expression } = pressSearch(clause('STRING_OPERATOR_IS_ANY_OF', [{ value: "  O'Brien  ", label: "O'Brien" }, { value: '  Smith  ', label: 'Smith' }], true))
    const v = plain(expression.parts[0].valueOptions.value)
    expect(v.map((i: any) => i.value)).toEqual(["O'Brien", 'Smith'])
  })
  it('TC-70 labels are as they were (typed value)', () => {
    const { expression } = pressSearch(typed())
    expect(plain(expression.parts[0].valueOptions.value)[0].label).toBe("  o'brien  ")
  })
  it('TC-70 labels are as they were (list)', () => {
    const { expression } = pressSearch(list())
    expect(plain(expression.parts[0].valueOptions.value).map((i: any) => i.label)).toEqual(["O'Brien", 'Smith'])
  })
  it("TC-70 the real ExB builder emits the typed value with one doubling", () => {
    const { expression } = pressSearch(typed())
    expect((dataSourceUtils as any).getArcGISSQL(expression, fakeDs(true)).sql).toBe("LOWER(NAME) = 'o''brien'")
  })
  it("TC-70 the real ExB builder emits the list with one doubling", () => {
    const { expression } = pressSearch(list())
    expect((dataSourceUtils as any).getArcGISSQL(expression, fakeDs(true)).sql).toBe("LOWER(NAME) IN ('o''brien','smith')")
  })
})
