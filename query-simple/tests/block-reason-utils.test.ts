import {
  getQueryFormBlockReason,
  getSpatialBlockReason,
  QUERY_FORM_REASON_I18N,
  SPATIAL_REASON_I18N
} from '../src/runtime/block-reason-utils'
import type { SpatialBlockArgs, QueryFormBlockReason, SpatialBlockReason } from '../src/runtime/block-reason-utils'

// Cold-room acceptance tests for the block-reason resolvers.
// Written from the DCE Aug 2026 brief (Items 1 and 5) and the module's declared
// public API only. These resolvers pick the message; they do not decide executability.

const spatialArgs = (overrides: Partial<SpatialBlockArgs> = {}): SpatialBlockArgs => ({
  spatialMode: 'operations',
  hasResults: true,
  hasDrawnGeometry: true,
  hasInputGeometry: true,
  relationshipSelected: true,
  layerCount: 1,
  ...overrides
})

describe('getQueryFormBlockReason', () => {
  it('returns null when the data source is ready and input is valid (P1.6 happy path)', () => {
    expect(getQueryFormBlockReason(true, true)).toBeNull()
  })

  it('returns input-invalid for a ready data source with empty/invalid input (out-of-the-box case)', () => {
    expect(getQueryFormBlockReason(true, false)).toBe('input-invalid')
  })

  it('returns datasource-loading when the data source is not ready, even with valid input', () => {
    expect(getQueryFormBlockReason(false, true)).toBe('datasource-loading')
  })

  it('datasource-loading takes precedence when both blockers are present (more fundamental first)', () => {
    expect(getQueryFormBlockReason(false, false)).toBe('datasource-loading')
  })

  it('is total: every boolean combination resolves to a declared reason or null, never throws', () => {
    const allowed: QueryFormBlockReason[] = ['datasource-loading', 'input-invalid', null]
    for (const ready of [true, false]) {
      for (const valid of [true, false]) {
        let result: QueryFormBlockReason
        expect(() => { result = getQueryFormBlockReason(ready, valid) }).not.toThrow()
        expect(allowed).toContain(result)
      }
    }
  })
})

describe('QUERY_FORM_REASON_I18N', () => {
  it('has exactly one key per non-null query-form reason', () => {
    expect(Object.keys(QUERY_FORM_REASON_I18N).sort()).toEqual(['datasource-loading', 'input-invalid'])
  })

  it('maps each reason to its expected i18n key', () => {
    expect(QUERY_FORM_REASON_I18N['datasource-loading']).toBe('searchBlockedLoading')
    expect(QUERY_FORM_REASON_I18N['input-invalid']).toBe('searchBlockedNoValue')
  })
})

describe('getSpatialBlockReason', () => {
  describe('unblocked', () => {
    it('returns null in operations mode when results, geometry, relationship, and layers are all present (P5.3)', () => {
      expect(getSpatialBlockReason(spatialArgs())).toBeNull()
    })

    it('returns null in draw mode when drawing, geometry, relationship, and layers are all present (P5.3)', () => {
      expect(getSpatialBlockReason(spatialArgs({ spatialMode: 'draw' }))).toBeNull()
    })
  })

  describe('single missing dependency (absence cases, honest reasons)', () => {
    it('operations mode with no results reports no-results', () => {
      expect(getSpatialBlockReason(spatialArgs({ hasResults: false, hasInputGeometry: false }))).toBe('no-results')
    })

    it('draw mode with nothing drawn reports no-drawing', () => {
      expect(getSpatialBlockReason(spatialArgs({
        spatialMode: 'draw', hasDrawnGeometry: false, hasInputGeometry: false
      }))).toBe('no-drawing')
    })

    it('no relationship selected reports no-relationship (operations mode)', () => {
      expect(getSpatialBlockReason(spatialArgs({ relationshipSelected: false }))).toBe('no-relationship')
    })

    it('no relationship selected reports no-relationship (draw mode)', () => {
      expect(getSpatialBlockReason(spatialArgs({ spatialMode: 'draw', relationshipSelected: false }))).toBe('no-relationship')
    })

    it('zero layers reports no-layers (operations mode)', () => {
      expect(getSpatialBlockReason(spatialArgs({ layerCount: 0 }))).toBe('no-layers')
    })

    it('zero layers reports no-layers (draw mode)', () => {
      expect(getSpatialBlockReason(spatialArgs({ spatialMode: 'draw', layerCount: 0 }))).toBe('no-layers')
    })
  })

  describe("Christie's case (Item 5 symptom)", () => {
    it('draw mode, line drawn and assembled, layers selected, NO relationship -> no-relationship', () => {
      expect(getSpatialBlockReason({
        spatialMode: 'draw',
        hasResults: false,
        hasDrawnGeometry: true,
        hasInputGeometry: true,
        relationshipSelected: false,
        layerCount: 2
      })).toBe('no-relationship')
    })
  })

  describe('U1 transient: mode input present, assembled geometry lagging', () => {
    it('operations mode: results present but hasInputGeometry false -> no-results', () => {
      expect(getSpatialBlockReason(spatialArgs({ hasInputGeometry: false }))).toBe('no-results')
    })

    it('draw mode: drawing present but hasInputGeometry false -> no-drawing', () => {
      expect(getSpatialBlockReason(spatialArgs({ spatialMode: 'draw', hasInputGeometry: false }))).toBe('no-drawing')
    })

    // ADAPTED WITH RECORDED REASON (cold-room protocol, r028.143): the cold author flagged this
    // exact case as ambiguity #3 in its report ("a spec question, not a settled fact") and chose
    // the literal form-order reading: transient wins the geometry slot over a missing
    // relationship. Ruling: ACTIONABLE reasons win. The transient self-resolves in milliseconds;
    // reporting "run a search first" to a user who already did (while their real blocker is the
    // unselected relationship) reproduces the Christie-class confusion this feature exists to
    // kill. Brief P5.2 clarified in the same change. Original assertions inverted, not removed.
    it('a missing relationship (actionable) wins over the self-resolving transient', () => {
      expect(getSpatialBlockReason(spatialArgs({
        hasInputGeometry: false, relationshipSelected: false
      }))).toBe('no-relationship')
      expect(getSpatialBlockReason(spatialArgs({
        spatialMode: 'draw', hasInputGeometry: false, relationshipSelected: false
      }))).toBe('no-relationship')
    })
  })

  describe('form-order precedence: one reason at a time (P5.2), pairwise', () => {
    it('operations: geometry missing + relationship missing -> no-results', () => {
      expect(getSpatialBlockReason(spatialArgs({
        hasResults: false, hasInputGeometry: false, relationshipSelected: false
      }))).toBe('no-results')
    })

    it('operations: geometry missing + zero layers -> no-results', () => {
      expect(getSpatialBlockReason(spatialArgs({
        hasResults: false, hasInputGeometry: false, layerCount: 0
      }))).toBe('no-results')
    })

    it('draw: geometry missing + relationship missing -> no-drawing', () => {
      expect(getSpatialBlockReason(spatialArgs({
        spatialMode: 'draw', hasDrawnGeometry: false, hasInputGeometry: false, relationshipSelected: false
      }))).toBe('no-drawing')
    })

    it('draw: geometry missing + zero layers -> no-drawing', () => {
      expect(getSpatialBlockReason(spatialArgs({
        spatialMode: 'draw', hasDrawnGeometry: false, hasInputGeometry: false, layerCount: 0
      }))).toBe('no-drawing')
    })

    it('relationship missing + zero layers -> no-relationship (both modes)', () => {
      expect(getSpatialBlockReason(spatialArgs({
        relationshipSelected: false, layerCount: 0
      }))).toBe('no-relationship')
      expect(getSpatialBlockReason(spatialArgs({
        spatialMode: 'draw', relationshipSelected: false, layerCount: 0
      }))).toBe('no-relationship')
    })

    it('everything missing -> the geometry reason still wins (adding blockers never reorders)', () => {
      expect(getSpatialBlockReason({
        spatialMode: 'operations',
        hasResults: false,
        hasDrawnGeometry: false,
        hasInputGeometry: false,
        relationshipSelected: false,
        layerCount: 0
      })).toBe('no-results')
      expect(getSpatialBlockReason({
        spatialMode: 'draw',
        hasResults: false,
        hasDrawnGeometry: false,
        hasInputGeometry: false,
        relationshipSelected: false,
        layerCount: 0
      })).toBe('no-drawing')
    })
  })

  describe('mode-specific geometry input', () => {
    it('operations mode ignores the draw flag: no drawing but results assembled -> null', () => {
      expect(getSpatialBlockReason(spatialArgs({ hasDrawnGeometry: false }))).toBeNull()
    })

    it('draw mode ignores the results flag: no results but drawing assembled -> null', () => {
      expect(getSpatialBlockReason(spatialArgs({ spatialMode: 'draw', hasResults: false }))).toBeNull()
    })

    it('operations mode: results absent reports no-results even if a stale assembled geometry exists', () => {
      expect(getSpatialBlockReason(spatialArgs({ hasResults: false }))).toBe('no-results')
    })

    it('draw mode: drawing absent reports no-drawing even if a stale assembled geometry exists', () => {
      expect(getSpatialBlockReason(spatialArgs({ spatialMode: 'draw', hasDrawnGeometry: false }))).toBe('no-drawing')
    })
  })

  describe('totality', () => {
    it('never throws and always returns a declared reason or null, over the full flag cross-product', () => {
      const allowed: SpatialBlockReason[] = ['no-drawing', 'no-results', 'no-relationship', 'no-layers', null]
      const bools = [true, false]
      for (const spatialMode of ['operations', 'draw'] as const) {
        for (const hasResults of bools) {
          for (const hasDrawnGeometry of bools) {
            for (const hasInputGeometry of bools) {
              for (const relationshipSelected of bools) {
                for (const layerCount of [0, 1, 5]) {
                  const args: SpatialBlockArgs = {
                    spatialMode, hasResults, hasDrawnGeometry, hasInputGeometry, relationshipSelected, layerCount
                  }
                  let result: SpatialBlockReason
                  expect(() => { result = getSpatialBlockReason(args) }).not.toThrow()
                  expect(allowed).toContain(result)
                }
              }
            }
          }
        }
      }
    })
  })
})

describe('SPATIAL_REASON_I18N', () => {
  it('has exactly one key per non-null spatial reason', () => {
    expect(Object.keys(SPATIAL_REASON_I18N).sort()).toEqual(
      ['no-drawing', 'no-layers', 'no-relationship', 'no-results']
    )
  })

  it('maps each reason to its expected i18n key', () => {
    expect(SPATIAL_REASON_I18N['no-drawing']).toBe('spatialBlockedNoDrawing')
    expect(SPATIAL_REASON_I18N['no-results']).toBe('spatialBlockedNoResults')
    expect(SPATIAL_REASON_I18N['no-relationship']).toBe('spatialBlockedNoRelationship')
    expect(SPATIAL_REASON_I18N['no-layers']).toBe('spatialBlockedNoLayers')
  })
})

// Cold-room acceptance tests RH-01 to RH-07 for docs/specs/QUERY_REQUIRED_MARKER_BRIEF.md.
// Authored from the brief only. Do not edit to make them pass.
// The new functions are reached through require so the pre-existing tests above keep running
// even while the new exports do not exist yet.
import { Immutable as rhImmutable } from 'jimu-core'

const rhMod: any = require('../src/runtime/block-reason-utils')
const rhHint = (expr: unknown, valid: boolean): any => rhMod.getQueryRequiredHint(expr, valid)
const rhLine = (ready: boolean, hint: string, refused: boolean): any => rhMod.getQueryFormLineKey(ready, hint, refused)

const rhTyped = (extra: any = {}): any => ({
  type: 'SINGLE',
  jimuFieldName: 'NAME',
  operator: 'STRING_OPERATOR_IS',
  valueOptions: { isValid: true, sourceType: 'USER_INPUT', inputEditor: 'TEXT_BOX', value: null },
  displayType: 'USE_ASK_FOR_VALUE',
  ...extra
})
const rhExpr = (parts: any[]): any => ({ logicalOperator: 'AND', sql: '', displaySQL: '', parts })

describe('RH-01 getQueryRequiredHint with a valid form', () => {
  it('RH-01 is none for a valid form with typed boxes', () => {
    expect(rhHint(rhExpr([rhTyped(), rhTyped()]), true)).toBe('none')
  })
  it('RH-01 is none for a valid form with one typed box', () => {
    expect(rhHint(rhExpr([rhTyped()]), true)).toBe('none')
  })
  it('RH-01 is none for any expression shape when valid (null, undefined, empty, junk)', () => {
    for (const e of [null, undefined, {}, rhExpr([]), 'x', 5, { parts: 'x' }, rhExpr([null, 3, 'a'])]) {
      expect(rhHint(e, true)).toBe('none')
    }
  })
})

describe('RH-02 getQueryRequiredHint counts typed boxes when invalid', () => {
  it('RH-02 two typed boxes give multiple', () => {
    expect(rhHint(rhExpr([rhTyped(), rhTyped()]), false)).toBe('multiple')
  })
  it('RH-02 three typed boxes give multiple', () => {
    expect(rhHint(rhExpr([rhTyped(), rhTyped(), rhTyped()]), false)).toBe('multiple')
  })
  it('RH-02 exactly one typed box gives single', () => {
    expect(rhHint(rhExpr([rhTyped()]), false)).toBe('single')
  })
  it('RH-02 a typed box with sourceType absent is counted (two give multiple)', () => {
    const noSource = (): any => rhTyped({ valueOptions: { value: null } })
    expect(rhHint(rhExpr([noSource(), noSource()]), false)).toBe('multiple')
  })
})

describe('RH-03 what is not a typed box', () => {
  const listBySource = (): any => rhTyped({ valueOptions: { sourceType: 'MULTIPLE', value: null } })
  const listByDs = (): any => rhTyped({ valueOptions: { sourceType: 'USER_INPUT', value: null }, dataSource: { source: 'ds' } })
  const fixed = (): any => rhTyped({ displayType: 'USE_FIXED_VALUE' })
  const aSet = (): any => ({ type: 'SET', logicalOperator: 'AND', parts: [rhTyped(), rhTyped()] })

  it('RH-03 a list clause by sourceType is not counted (typed + list = single)', () => {
    expect(rhHint(rhExpr([rhTyped(), listBySource()]), false)).toBe('single')
  })
  it('RH-03 a list clause by dataSource.source is not counted (typed + list = single)', () => {
    expect(rhHint(rhExpr([rhTyped(), listByDs()]), false)).toBe('single')
  })
  it('RH-03 a fixed-value clause is not counted (typed + fixed = single)', () => {
    expect(rhHint(rhExpr([rhTyped(), fixed()]), false)).toBe('single')
  })
  it('RH-03 a set is not counted as a box (typed + set = single)', () => {
    expect(rhHint(rhExpr([rhTyped(), aSet()]), false)).toBe('single')
  })
  it('RH-03 null and non-object parts are not counted (typed + null + string = single)', () => {
    expect(rhHint(rhExpr([rhTyped(), null, 'x', 7]), false)).toBe('single')
  })
  it('RH-03 two typed boxes among excluded parts still give multiple', () => {
    expect(rhHint(rhExpr([listBySource(), rhTyped(), fixed(), null, rhTyped(), aSet(), listByDs()]), false)).toBe('multiple')
  })
  it('RH-03 a clause with no displayType IS counted (two give multiple)', () => {
    const noDisplay = (): any => { const p = rhTyped(); delete p.displayType; return p }
    expect(rhHint(rhExpr([noDisplay(), noDisplay()]), false)).toBe('multiple')
  })
})

describe('RH-04 getQueryRequiredHint falls back to single and never throws', () => {
  it('RH-04 invalid with no typed box counted gives single', () => {
    expect(rhHint(rhExpr([]), false)).toBe('single')
    expect(rhHint(rhExpr([rhTyped({ displayType: 'USE_FIXED_VALUE' })]), false)).toBe('single')
    expect(rhHint(rhExpr([{ type: 'SET', parts: [] }]), false)).toBe('single')
  })
  it('RH-04 null, undefined and wrong-typed input give single and do not throw', () => {
    for (const e of [null, undefined, {}, 'x', 5, true, [], { parts: null }, { parts: 'x' }, { parts: 5 }, rhExpr([null, undefined, 3, 'a', {}])]) {
      let out: any
      expect(() => { out = rhHint(e, false) }).not.toThrow()
      expect(out).toBe('single')
    }
  })
  it('RH-04 a part with no valueOptions does not throw', () => {
    expect(() => rhHint(rhExpr([{ type: 'SINGLE' }, { type: 'SINGLE', displayType: 'USE_ASK_FOR_VALUE' }]), false)).not.toThrow()
  })
})

describe('RH-05 getQueryRequiredHint with Immutable input', () => {
  it('RH-05 an Immutable expression with two typed boxes gives multiple', () => {
    expect(rhHint(rhImmutable(rhExpr([rhTyped(), rhTyped()])), false)).toBe('multiple')
  })
  it('RH-05 an Immutable expression with one typed box gives single', () => {
    expect(rhHint(rhImmutable(rhExpr([rhTyped()])), false)).toBe('single')
  })
  it('RH-05 an Immutable expression is none when valid and does not throw when odd', () => {
    expect(rhHint(rhImmutable(rhExpr([rhTyped(), rhTyped()])), true)).toBe('none')
    expect(() => rhHint(rhImmutable({}), false)).not.toThrow()
    expect(rhHint(rhImmutable(rhExpr([null, 'x'])), false)).toBe('single')
  })
})

describe('RH-06 getQueryFormLineKey with the data source ready', () => {
  it('RH-06 single gives searchBlockedNoValue whatever loadingRefused is', () => {
    expect(rhLine(true, 'single', false)).toBe('searchBlockedNoValue')
    expect(rhLine(true, 'single', true)).toBe('searchBlockedNoValue')
  })
  it('RH-06 multiple gives qsEnterAtLeastOneValue whatever loadingRefused is', () => {
    expect(rhLine(true, 'multiple', false)).toBe('qsEnterAtLeastOneValue')
    expect(rhLine(true, 'multiple', true)).toBe('qsEnterAtLeastOneValue')
  })
  it('RH-06 none gives null whatever loadingRefused is', () => {
    expect(rhLine(true, 'none', false)).toBeNull()
    expect(rhLine(true, 'none', true)).toBeNull()
  })
})

describe('RH-07 getQueryFormLineKey with the data source not ready', () => {
  it('RH-07 loadingRefused true gives searchBlockedLoading for every hint', () => {
    for (const h of ['none', 'single', 'multiple']) {
      expect(rhLine(false, h, true)).toBe('searchBlockedLoading')
    }
  })
  it('RH-07 loadingRefused false gives null for every hint', () => {
    for (const h of ['none', 'single', 'multiple']) {
      expect(rhLine(false, h, false)).toBeNull()
    }
  })
})
