import { applyRebinding, buildIdentityFieldMap } from '../src/setting/rebind-utils'
import { buildQueryCopyPayload } from '../src/setting/query-copy-utils'
import type { QueryItemType } from '../src/config'

// Cold-room acceptance tests for docs/specs/TEXT_CASE_BRIEF.md (rebind and copy).
// Authored from the brief only. Do not edit to make them pass.
// Fixtures re-created from the shape used in rebind-utils.test.ts and query-copy-utils.test.ts.

function makeQueryItem (overrides: any = {}): QueryItemType {
  return {
    configId: 'test-001',
    useDataSource: {
      dataSourceId: 'ds-old-123',
      mainDataSourceId: 'ds-old-123',
      rootDataSourceId: 'ds-root-1',
      fields: ['PIN', 'ADDR']
    },
    outputDataSourceId: 'widget_1_output_test-001',
    resultTitleExpression: 'Parcel: {{PIN}}',
    resultContentExpression: '**Address:** {{ADDR}}',
    resultDisplayFields: ['PIN', 'ADDR'],
    sortOptions: [{ jimuFieldName: 'PIN', order: 'ASC' }],
    resultTitleFields: ['PIN'],
    sqlExprObj: {
      sql: "PIN = 'test'",
      logicalOperator: 'AND',
      parts: [
        { type: 'SINGLE', jimuFieldName: 'PIN', operator: 'STRING_OPERATOR_IS', valueOptions: { sourceType: 'USER_INPUT', inputEditor: 'TEXT_INPUT', value: [] }, displayType: 'USE_ASK_FOR_VALUE' }
      ]
    },
    ...overrides
  } as any
}

const newUseDataSource: any = {
  dataSourceId: 'ds-new-456',
  mainDataSourceId: 'ds-new-456',
  rootDataSourceId: 'ds-root-2'
}

const identity = buildIdentityFieldMap(['PIN', 'ADDR'])
const hasMode = (o: any): boolean => 'textCaseMode' in o

describe('TC-50 applyRebinding sets Mixed on every rebound item', () => {
  it('TC-50 an item with no mode becomes mixed', () => {
    const out = applyRebinding('ds-old-123', newUseDataSource, [makeQueryItem()], identity)
    expect((out[0] as any).textCaseMode).toBe('mixed')
  })
  it.each([['upper'], ['lower'], ['mixed']])('TC-50 an item with %s becomes mixed', (m) => {
    const out = applyRebinding('ds-old-123', newUseDataSource, [makeQueryItem({ textCaseMode: m })], identity)
    expect((out[0] as any).textCaseMode).toBe('mixed')
  })
  it('TC-50 every one of several affected items is mixed', () => {
    const items = [
      makeQueryItem({ configId: 'a' }),
      makeQueryItem({ configId: 'b', textCaseMode: 'upper' }),
      makeQueryItem({ configId: 'c', textCaseMode: 'lower' })
    ]
    const out = applyRebinding('ds-old-123', newUseDataSource, items, identity)
    expect(out).toHaveLength(3)
    for (const o of out) expect((o as any).textCaseMode).toBe('mixed')
  })
  it('TC-50 a field-mapped rebind is mixed too', () => {
    const out = applyRebinding('ds-old-123', newUseDataSource, [makeQueryItem({ textCaseMode: 'upper' })], { PIN: 'PARCEL_NUM', ADDR: 'ADDRESS' })
    expect((out[0] as any).textCaseMode).toBe('mixed')
  })
  // Absence: an empty field map. The brief says every rebound item is Mixed, so it still is.
  it('TC-50 an empty field map does not throw and the rebound item is mixed', () => {
    let out: QueryItemType[] = []
    expect(() => { out = applyRebinding('ds-old-123', newUseDataSource, [makeQueryItem({ textCaseMode: 'upper' })], {}) }).not.toThrow()
    expect((out[0] as any).textCaseMode).toBe('mixed')
  })
  it('TC-50 the input item is not mutated', () => {
    const input = makeQueryItem({ textCaseMode: 'upper' })
    applyRebinding('ds-old-123', newUseDataSource, [input], identity)
    expect((input as any).textCaseMode).toBe('upper')
  })
})

describe('TC-51 applyRebinding leaves unaffected items alone', () => {
  const otherDs = { dataSourceId: 'ds-other', mainDataSourceId: 'ds-other', rootDataSourceId: 'ds-root-1', fields: ['X'] }

  it('TC-51 an unaffected item is the same object', () => {
    const unaffected = makeQueryItem({ configId: 'other', useDataSource: otherDs })
    const out = applyRebinding('ds-old-123', newUseDataSource, [makeQueryItem(), unaffected], identity)
    expect(out[1]).toBe(unaffected)
  })
  it('TC-51 an unaffected item with no mode still has no mode key', () => {
    const unaffected = makeQueryItem({ configId: 'other', useDataSource: otherDs })
    const out = applyRebinding('ds-old-123', newUseDataSource, [makeQueryItem(), unaffected], identity)
    expect(hasMode(out[1])).toBe(false)
  })
  it.each([['upper'], ['lower'], ['mixed']])('TC-51 an unaffected item with %s keeps %s', (m) => {
    const unaffected = makeQueryItem({ configId: 'other', useDataSource: otherDs, textCaseMode: m })
    const out = applyRebinding('ds-old-123', newUseDataSource, [makeQueryItem(), unaffected], identity)
    expect(out[1]).toBe(unaffected)
    expect((out[1] as any).textCaseMode).toBe(m)
  })
  it('TC-51 a rebind that affects nothing changes nothing', () => {
    const a = makeQueryItem({ configId: 'a', useDataSource: otherDs })
    const b = makeQueryItem({ configId: 'b', useDataSource: otherDs, textCaseMode: 'upper' })
    const out = applyRebinding('ds-old-123', newUseDataSource, [a, b], identity)
    expect(out).toHaveLength(2)
    expect(out[0]).toBe(a)
    expect(out[1]).toBe(b)
    expect(hasMode(out[0])).toBe(false)
    expect((out[1] as any).textCaseMode).toBe('upper')
  })
  it('TC-51 an empty list gives an empty list', () => {
    expect(applyRebinding('ds-old-123', newUseDataSource, [], identity)).toEqual([])
  })
})

describe('TC-52 buildQueryCopyPayload carries the mode', () => {
  const makeSourceQuery = (overrides: any = {}): any => ({
    configId: 'src-config-1',
    outputDataSourceId: 'widget_63_output_src-config-1',
    name: 'Streams',
    useDataSource: { dataSourceId: 'ds_streams', mainDataSourceId: 'ds_streams', rootDataSourceId: 'dataSource_1' },
    resultFieldsType: 'SelectAttributes',
    ...overrides
  })
  const baseParams = (overrides: any = {}): any => ({
    sourceQuery: makeSourceQuery(),
    sourceIndex: 0,
    targetWidgetId: 'widget_66',
    targetQueryItems: [],
    targetUseDataSources: [],
    sourceOutputDs: null,
    newConfigId: 'new-123',
    ...overrides
  })

  it.each([['upper'], ['lower'], ['mixed']])('TC-52 %s is carried', (m) => {
    const { copiedQuery } = buildQueryCopyPayload(baseParams({ sourceQuery: makeSourceQuery({ textCaseMode: m }) }))
    expect((copiedQuery as any).textCaseMode).toBe(m)
  })
  it('TC-52 absent in the source is absent in the copy (no key)', () => {
    const { copiedQuery } = buildQueryCopyPayload(baseParams())
    expect(hasMode(copiedQuery)).toBe(false)
    expect((copiedQuery as any).textCaseMode).toBeUndefined()
  })
  it('TC-52 the copied item is also the one inserted in the new list', () => {
    const { newQueryItems } = buildQueryCopyPayload(baseParams({
      sourceQuery: makeSourceQuery({ textCaseMode: 'upper' }),
      targetQueryItems: [{ name: 'A' }]
    }))
    const inserted: any = newQueryItems.find((q: any) => q.name === 'Streams')
    expect(inserted.textCaseMode).toBe('upper')
  })
  it('TC-52 new ids are still applied', () => {
    const { copiedQuery } = buildQueryCopyPayload(baseParams({ sourceQuery: makeSourceQuery({ textCaseMode: 'mixed' }) }))
    expect(copiedQuery.configId).toBe('new-123')
    expect(copiedQuery.outputDataSourceId).toBe('widget_66_output_new-123')
  })
  it('TC-52 the source is not mutated', () => {
    const src = makeSourceQuery({ textCaseMode: 'upper' })
    buildQueryCopyPayload(baseParams({ sourceQuery: src }))
    expect(src.configId).toBe('src-config-1')
    expect(src.textCaseMode).toBe('upper')
  })
})
