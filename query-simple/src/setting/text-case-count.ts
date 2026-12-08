/**
 * text-case-count.ts - counts rows on the whole layer behind a data source.
 *
 * r028.171 (docs/specs/TEXT_CASE_DETECTION_BRIEF.md, rulings F7 and F8).
 *
 * The scope matters: a data source's count is filtered by default (the data
 * source's own filters plus every widget's applied query). The text case check
 * must see every value the layer holds, so it asks with QueryScope.InAllData.
 *
 * Recorded exception to Config/Runtime Separation (F8): settings may make
 * read-only count requests for the text case check only. Nothing else in
 * settings requests data, and nothing in the live app uses this file.
 */
import { QueryScope } from 'jimu-core'
import type { CountFn } from '../runtime/text-case-detect'

/** A CountFn over the whole layer behind a data source. Rejects on anything that is not a usable count. */
export function createLayerCountFn (
  dataSource: { queryCount: (query: any, options?: any) => Promise<any> }
): CountFn {
  return async (where: string): Promise<number> => {
    const result = await dataSource.queryCount({ where }, { scope: QueryScope.InAllData })
    const count = result?.count
    if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) {
      throw new Error('text-case-count: the layer did not return a count')
    }
    return count
  }
}
