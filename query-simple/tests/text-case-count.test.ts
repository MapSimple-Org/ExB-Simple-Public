// Cold-room acceptance tests for docs/specs/TEXT_CASE_DETECTION_BRIEF.md.
// Authored from the brief only. Do not edit to make them pass.

import { createLayerCountFn } from '../src/setting/text-case-count'
import { createCountCache } from '../src/runtime/text-case-detect'

const WHERE = 'RANGE_NAME <> UPPER(RANGE_NAME)'

describe('TD-50 createLayerCountFn asks the whole layer (D11, F7)', () => {
  it('TD-50 calls queryCount once with { where } and scope IN_ALL_DATA, and resolves the count', async () => {
    const queryCount = jest.fn().mockResolvedValue({ count: 15 })
    const fn = createLayerCountFn({ queryCount })
    await expect(fn(WHERE)).resolves.toBe(15)
    expect(queryCount).toHaveBeenCalledTimes(1)
    expect(queryCount).toHaveBeenCalledWith({ where: WHERE }, { scope: 'IN_ALL_DATA' })
  })

  it('TD-50 resolves a count of 0 as 0', async () => {
    const queryCount = jest.fn().mockResolvedValue({ count: 0 })
    const fn = createLayerCountFn({ queryCount })
    await expect(fn(WHERE)).resolves.toBe(0)
  })

  it('TD-50 makes one queryCount call per call of the function', async () => {
    const queryCount = jest.fn().mockResolvedValue({ count: 3 })
    const fn = createLayerCountFn({ queryCount })
    await fn('A <> UPPER(A)')
    await fn('A <> LOWER(A)')
    expect(queryCount).toHaveBeenCalledTimes(2)
    expect(queryCount.mock.calls[0][0]).toEqual({ where: 'A <> UPPER(A)' })
    expect(queryCount.mock.calls[1][0]).toEqual({ where: 'A <> LOWER(A)' })
  })
})

describe('TD-51 a failed request is passed on (D11)', () => {
  it('TD-51 rejects when queryCount rejects', async () => {
    const boom = new Error('service down')
    const queryCount = jest.fn().mockRejectedValue(boom)
    const fn = createLayerCountFn({ queryCount })
    await expect(fn(WHERE)).rejects.toBe(boom)
  })
})

describe('TD-52 a result without a usable count rejects (D11)', () => {
  const bad: Array<[string, any]> = [
    ['an object with no count', {}],
    ['a string count', { count: '5' }],
    ['a null count', { count: null }],
    ['NaN', { count: NaN }],
    ['a negative count', { count: -1 }],
    ['Infinity', { count: Infinity }],
    ['an undefined result', undefined],
    ['a null result', null]
  ]
  it.each(bad)('TD-52 rejects for %s', async (_label, result) => {
    const queryCount = jest.fn().mockResolvedValue(result)
    const fn = createLayerCountFn({ queryCount })
    await expect(fn(WHERE)).rejects.toBeDefined()
  })
})

describe('TD-53 wrapped in the count cache the data source is asked once per clause (D10, D11)', () => {
  it('TD-53 the same clause twice asks queryCount once', async () => {
    const queryCount = jest.fn().mockResolvedValue({ count: 9 })
    const cache = createCountCache()
    const fn = cache.wrap('layer-1', createLayerCountFn({ queryCount }))
    await expect(fn(WHERE)).resolves.toBe(9)
    await expect(fn(WHERE)).resolves.toBe(9)
    expect(queryCount).toHaveBeenCalledTimes(1)
  })

  it('TD-53 two different clauses ask queryCount twice', async () => {
    const queryCount = jest.fn().mockResolvedValue({ count: 9 })
    const cache = createCountCache()
    const fn = cache.wrap('layer-1', createLayerCountFn({ queryCount }))
    await fn('A <> UPPER(A)')
    await fn('A <> LOWER(A)')
    await fn('A <> UPPER(A)')
    expect(queryCount).toHaveBeenCalledTimes(2)
  })
})
