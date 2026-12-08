import {
  createNewQueryItem,
  rebuildQueryItemForNewDataSource,
  retargetQueryItemToSameMainDataSource,
  buildDuplicateQueryItem,
  buildItemForSqlExpressionChange,
  logTextCaseModeSet
} from '../src/setting/query-item-builders'
import { Immutable } from 'jimu-core'

// Cold-room acceptance tests for docs/specs/TEXT_CASE_BRIEF.md (query item builders).
// Authored from the brief only. Do not edit to make them pass.

const mockLog = jest.fn()
jest.mock('widgets/shared-code/mapsimple-common', () => ({
  ...jest.requireActual('widgets/shared-code/mapsimple-common'),
  createQuerySimpleDebugLogger: () => ({ log: (...args: any[]) => mockLog(...args) })
}))

const OLD_DS = { dataSourceId: 'ds-1', mainDataSourceId: 'ds-1', rootDataSourceId: 'root-1', fields: ['NAME'] }
const NEW_DS = { dataSourceId: 'ds-2', mainDataSourceId: 'ds-2', rootDataSourceId: 'root-1' }

function sourceItem (extra: any = {}): any {
  return Immutable({
    configId: 'c1',
    name: 'Parcels',
    outputDataSourceId: 'widget_1_output_c1',
    useDataSource: OLD_DS,
    useAttributeFilter: true,
    shortId: 'PARCELS',
    searchAlias: 'By name',
    resultTitleExpression: '{{NAME}}',
    resultDisplayFields: ['NAME'],
    sqlExprObj: { logicalOperator: 'AND', parts: [], sql: '', displaySQL: '' },
    ...extra
  })
}

const hasMode = (o: any): boolean => 'textCaseMode' in o

beforeEach(() => {
  mockLog.mockClear()
})

describe('TC-40 createNewQueryItem writes Mixed', () => {
  it('TC-40 textCaseMode is mixed and the usual properties are present', () => {
    const item: any = createNewQueryItem('widget_1', NEW_DS as any, { getLabel: () => 'Parcels layer' })
    expect(item.textCaseMode).toBe('mixed')
    expect(typeof item.configId).toBe('string')
    expect(item.configId.length).toBeGreaterThan(0)
    expect(item.name).toBe('Parcels layer')
    expect(item.useDataSource).toMatchObject(NEW_DS)
    expect(item.outputDataSourceId).toBe(`widget_1_output_${item.configId}`)
  })
  it('TC-40 a different widget id flows into outputDataSourceId', () => {
    const item: any = createNewQueryItem('widget_77', NEW_DS as any, { getLabel: () => 'X' })
    expect(item.outputDataSourceId).toBe(`widget_77_output_${item.configId}`)
  })
  it('TC-40 does not mutate the useDataSource it was given', () => {
    const ds: any = { ...NEW_DS }
    createNewQueryItem('widget_1', ds, { getLabel: () => 'X' })
    expect(ds).toEqual(NEW_DS)
  })
})

describe('TC-41 rebuildQueryItemForNewDataSource sets Mixed and keeps only the ids', () => {
  it.each([[undefined], ['upper'], ['lower'], ['mixed']])('TC-41 input mode %p gives mixed', (m) => {
    const input = m === undefined ? sourceItem() : sourceItem({ textCaseMode: m })
    const out: any = rebuildQueryItemForNewDataSource(input, NEW_DS as any, 'New name')
    expect(out.textCaseMode).toBe('mixed')
    expect(out.configId).toBe('c1')
    expect(out.outputDataSourceId).toBe('widget_1_output_c1')
    expect(out.useDataSource).toMatchObject(NEW_DS)
    expect(out.name).toBe('New name')
  })
  it('TC-41 drops the input properties other than the kept ids, name and data source', () => {
    const out: any = rebuildQueryItemForNewDataSource(sourceItem({ textCaseMode: 'upper' }), NEW_DS as any, 'New name')
    expect(out.shortId).toBeUndefined()
    expect(out.searchAlias).toBeUndefined()
    expect(out.resultTitleExpression).toBeUndefined()
    expect(out.resultDisplayFields).toBeUndefined()
    expect(out.sqlExprObj).toBeUndefined()
  })
  it('TC-41 does not mutate the input', () => {
    const input = sourceItem({ textCaseMode: 'upper' })
    rebuildQueryItemForNewDataSource(input, NEW_DS as any, 'New name')
    expect((input as any).textCaseMode).toBe('upper')
    expect((input as any).name).toBe('Parcels')
  })
})

describe('TC-42 retargetQueryItemToSameMainDataSource leaves the mode as it was', () => {
  it('TC-42 no mode stays absent', () => {
    const out: any = retargetQueryItemToSameMainDataSource(sourceItem(), NEW_DS as any, 'View 2')
    expect(hasMode(out)).toBe(false)
    expect(out.textCaseMode).toBeUndefined()
  })
  it.each([['upper'], ['lower'], ['mixed']])('TC-42 %s stays %s', (m) => {
    const out: any = retargetQueryItemToSameMainDataSource(sourceItem({ textCaseMode: m }), NEW_DS as any, 'View 2')
    expect(out.textCaseMode).toBe(m)
  })
  const SAME_MAIN_NO_VIEW = { dataSourceId: 'ds-1-view2', mainDataSourceId: 'ds-1', rootDataSourceId: 'root-1' }
  const SAME_MAIN_VIEW = { dataSourceId: 'ds-1-view2', mainDataSourceId: 'ds-1', rootDataSourceId: 'root-1', dataViewId: 'view-2' }
  it('TC-42 (a) no data view on either side: only dataSourceId changes, name unchanged', () => {
    const out: any = retargetQueryItemToSameMainDataSource(sourceItem({ textCaseMode: 'upper' }), SAME_MAIN_NO_VIEW as any, 'View 2')
    expect(out.useDataSource.dataSourceId).toBe('ds-1-view2')
    expect(out.useDataSource.mainDataSourceId).toBe('ds-1')
    expect(out.useDataSource.rootDataSourceId).toBe('root-1')
    expect(out.useDataSource.fields).toEqual(['NAME'])
    expect(out.useDataSource.dataViewId).toBeUndefined()
    expect(out.name).toBe('Parcels')
  })
  it('TC-42 (b) the picked source has a dataViewId: it is set and name becomes the label', () => {
    const out: any = retargetQueryItemToSameMainDataSource(sourceItem(), SAME_MAIN_VIEW as any, 'View 2')
    expect(out.useDataSource.dataSourceId).toBe('ds-1-view2')
    expect(out.useDataSource.dataViewId).toBe('view-2')
    expect(out.useDataSource.mainDataSourceId).toBe('ds-1')
    expect(out.useDataSource.rootDataSourceId).toBe('root-1')
    expect(out.useDataSource.fields).toEqual(['NAME'])
    expect(out.name).toBe('View 2')
  })
  it('TC-42 (c) the picked source has no dataViewId but the input had one: it is removed and name becomes the label', () => {
    const withView = sourceItem({ useDataSource: { ...OLD_DS, dataViewId: 'view-1' } })
    const out: any = retargetQueryItemToSameMainDataSource(withView, SAME_MAIN_NO_VIEW as any, 'View 2')
    expect(out.useDataSource.dataSourceId).toBe('ds-1-view2')
    expect(out.useDataSource.dataViewId).toBeUndefined()
    expect(out.useDataSource.mainDataSourceId).toBe('ds-1')
    expect(out.useDataSource.rootDataSourceId).toBe('root-1')
    expect(out.useDataSource.fields).toEqual(['NAME'])
    expect(out.name).toBe('View 2')
  })
  it('TC-42 (d) every other property of the input is kept', () => {
    const input = sourceItem({ textCaseMode: 'lower' })
    const out: any = retargetQueryItemToSameMainDataSource(input, SAME_MAIN_VIEW as any, 'View 2')
    const { useDataSource: _u, name: _n, ...restIn }: any = input
    const { useDataSource: _u2, name: _n2, ...restOut }: any = out
    expect(restOut).toEqual(restIn)
    expect(out.configId).toBe('c1')
    expect(out.outputDataSourceId).toBe('widget_1_output_c1')
    expect(out.shortId).toBe('PARCELS')
    expect(out.resultTitleExpression).toBe('{{NAME}}')
  })
  it('TC-42 does not mutate the input', () => {
    const input = sourceItem()
    retargetQueryItemToSameMainDataSource(input, SAME_MAIN_VIEW as any, 'View 2')
    expect((input as any).name).toBe('Parcels')
    expect((input as any).useDataSource.dataSourceId).toBe('ds-1')
  })
})

describe('TC-43 buildItemForSqlExpressionChange: fields differ sets Mixed', () => {
  const nextExpr: any = Immutable({
    logicalOperator: 'AND',
    parts: [{ type: 'SINGLE', jimuFieldName: 'TYPE', operator: 'STRING_OPERATOR_IS', valueOptions: { value: null } }],
    sql: '',
    displaySQL: '(TYPE = ?)'
  })
  it.each([[undefined], ['upper'], ['lower'], ['mixed']])('TC-43 input mode %p gives mixed', (m) => {
    const input = m === undefined ? sourceItem() : sourceItem({ textCaseMode: m })
    const out: any = buildItemForSqlExpressionChange(input, nextExpr, ['NAME'], ['TYPE'])
    expect(out.textCaseMode).toBe('mixed')
  })
  it('TC-43 a field added', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem({ textCaseMode: 'upper' }), nextExpr, ['NAME'], ['NAME', 'TYPE'])
    expect(out.textCaseMode).toBe('mixed')
  })
  it('TC-43 null prevFields against real nextFields', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem(), nextExpr, null, ['TYPE'])
    expect(out.textCaseMode).toBe('mixed')
  })
  it('TC-43 undefined prevFields against real nextFields', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem({ textCaseMode: 'upper' }), nextExpr, undefined, ['TYPE'])
    expect(out.textCaseMode).toBe('mixed')
  })
  it('TC-43 a field removed down to none', () => {
    const empty: any = Immutable({ logicalOperator: 'AND', parts: [], sql: '', displaySQL: '' })
    const out: any = buildItemForSqlExpressionChange(sourceItem({ textCaseMode: 'upper' }), empty, ['NAME'], [])
    expect(out.textCaseMode).toBe('mixed')
  })
  it('TC-43 does not mutate the input', () => {
    const input = sourceItem({ textCaseMode: 'upper' })
    buildItemForSqlExpressionChange(input, nextExpr, ['NAME'], ['TYPE'])
    expect((input as any).textCaseMode).toBe('upper')
  })
})

describe('TC-44 buildItemForSqlExpressionChange: same fields leaves the mode alone', () => {
  const sameExpr: any = Immutable({
    logicalOperator: 'AND',
    parts: [{ type: 'SINGLE', jimuFieldName: 'NAME', operator: 'STRING_OPERATOR_IS', valueOptions: { value: null } }],
    sql: '',
    displaySQL: '(NAME = ?)'
  })
  it('TC-44 no mode on the input means no textCaseMode key on the output', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem(), sameExpr, ['NAME'], ['NAME'])
    expect(hasMode(out)).toBe(false)
    expect(out.textCaseMode).toBeUndefined()
  })
  it.each([['upper'], ['lower'], ['mixed']])('TC-44 %s stays %s', (m) => {
    const out: any = buildItemForSqlExpressionChange(sourceItem({ textCaseMode: m }), sameExpr, ['NAME'], ['NAME'])
    expect(out.textCaseMode).toBe(m)
  })
  it('TC-44 reordered and duplicated lists count as the same', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem({ textCaseMode: 'upper' }), sameExpr, ['A', 'B'], ['B', 'A', 'A'])
    expect(out.textCaseMode).toBe('upper')
  })
  it('TC-44 null, undefined and [] count as the same', () => {
    const empty: any = Immutable({ logicalOperator: 'AND', parts: [], sql: '', displaySQL: '' })
    const a: any = buildItemForSqlExpressionChange(sourceItem(), empty, null, [])
    expect(hasMode(a)).toBe(false)
    const b: any = buildItemForSqlExpressionChange(sourceItem({ textCaseMode: 'upper' }), empty, undefined, null)
    expect(b.textCaseMode).toBe('upper')
  })
})

describe('TC-45 buildItemForSqlExpressionChange carries the expression and the fields', () => {
  const expr: any = Immutable({
    logicalOperator: 'AND',
    parts: [{ type: 'SINGLE', jimuFieldName: 'TYPE', operator: 'STRING_OPERATOR_IS', valueOptions: { value: null } }],
    sql: '',
    displaySQL: '(TYPE = ?)'
  })
  const empty: any = Immutable({ logicalOperator: 'AND', parts: [], sql: '', displaySQL: '' })

  it('TC-45 sqlExprObj is the new expression and fields equal nextFields (fields differ)', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem(), expr, ['NAME'], ['TYPE'])
    expect(out.sqlExprObj).toEqual(expr)
    expect([...out.useDataSource.fields]).toEqual(['TYPE'])
  })
  it('TC-45 sqlExprObj is the new expression and fields equal nextFields (fields same)', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem(), expr, ['TYPE'], ['TYPE'])
    expect(out.sqlExprObj).toEqual(expr)
    expect([...out.useDataSource.fields]).toEqual(['TYPE'])
  })
  it('TC-45 an expression with no parts gives sqlExprObj null', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem(), empty, ['NAME'], [])
    expect(out.sqlExprObj).toBeNull()
    expect([...out.useDataSource.fields]).toEqual([])
  })
  it('TC-45 the rest of useDataSource is kept', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem(), expr, ['NAME'], ['TYPE'])
    expect(out.useDataSource.dataSourceId).toBe('ds-1')
    expect(out.useDataSource.mainDataSourceId).toBe('ds-1')
    expect(out.useDataSource.rootDataSourceId).toBe('root-1')
  })
  it('TC-45 field order from nextFields is kept as given', () => {
    const out: any = buildItemForSqlExpressionChange(sourceItem(), expr, ['NAME'], ['B', 'A'])
    expect([...out.useDataSource.fields]).toEqual(['B', 'A'])
  })
  // Absence: the brief says null for "no parts" but not for a missing expression.
  // Narrowest check: it does not throw and the result has no usable expression.
  it('TC-45a a null or undefined expression does not throw and leaves no usable expression', () => {
    for (const e of [null, undefined]) {
      let out: any
      expect(() => { out = buildItemForSqlExpressionChange(sourceItem(), e as any, ['NAME'], []) }).not.toThrow()
      expect(out.sqlExprObj ?? null).toBeNull()
    }
  })
})

describe('TC-46 buildDuplicateQueryItem carries the mode', () => {
  it.each([['upper'], ['lower'], ['mixed']])('TC-46 %s is carried', (m) => {
    const out: any = buildDuplicateQueryItem(sourceItem({ textCaseMode: m }), 'widget_9', 'c2')
    expect(out.textCaseMode).toBe(m)
  })
  it('TC-46 absent in the source is absent in the duplicate (no key)', () => {
    const out: any = buildDuplicateQueryItem(sourceItem(), 'widget_9', 'c2')
    expect(hasMode(out)).toBe(false)
    expect(out.textCaseMode).toBeUndefined()
  })
  it('TC-46 new ids and a (Copy) name', () => {
    const out: any = buildDuplicateQueryItem(sourceItem({ textCaseMode: 'upper' }), 'widget_9', 'c2')
    expect(out.configId).toBe('c2')
    expect(out.outputDataSourceId).toBe('widget_9_output_c2')
    expect(out.name.endsWith(' (Copy)')).toBe(true)
    expect(out.name.startsWith('Parcels')).toBe(true)
  })
  it('TC-46 the rest of the source is carried', () => {
    const out: any = buildDuplicateQueryItem(sourceItem({ textCaseMode: 'upper' }), 'widget_9', 'c2')
    expect(out.useDataSource).toMatchObject(OLD_DS)
    expect(out.resultTitleExpression).toBe('{{NAME}}')
  })
  it('TC-46 does not mutate the source', () => {
    const src = sourceItem({ textCaseMode: 'upper' })
    buildDuplicateQueryItem(src, 'widget_9', 'c2')
    expect((src as any).configId).toBe('c1')
    expect((src as any).name).toBe('Parcels')
  })
})

describe('TC-47 logTextCaseModeSet logs on TASK', () => {
  const reasons = ['new-query', 'author', 'fields-changed', 'data-source-changed', 'rebind'] as const
  it.each(reasons.map((r) => [r]))('TC-47 reason %s', (reason) => {
    logTextCaseModeSet('c1', 'mixed', reason)
    expect(mockLog).toHaveBeenCalledWith('TASK', expect.objectContaining({
      event: 'text-case-mode-set',
      configId: 'c1',
      mode: 'mixed',
      reason
    }))
  })
  it('TC-47 carries the mode it was given', () => {
    logTextCaseModeSet('c9', 'lower', 'author')
    expect(mockLog).toHaveBeenCalledWith('TASK', expect.objectContaining({
      event: 'text-case-mode-set', configId: 'c9', mode: 'lower', reason: 'author'
    }))
  })
  it('TC-47 makes exactly one call per invocation', () => {
    logTextCaseModeSet('c1', 'upper', 'author')
    expect(mockLog).toHaveBeenCalledTimes(1)
  })
})
