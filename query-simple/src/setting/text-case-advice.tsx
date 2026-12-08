/** @jsx jsx */
/**
 * text-case-advice.tsx - the check result shown under "Text case of the data".
 *
 * r028.171 (docs/specs/TEXT_CASE_DETECTION_BRIEF.md, rulings F2 to F5 and F9).
 *
 * When a query's attribute filter is opened in settings, the fields its text case
 * mode affects are checked once, with no click (F9). The check runs again only
 * when the query's data source or checked fields change, or when Detect is
 * pressed. A result is shown only while it still matches what it was checked for.
 *
 * This component writes nothing by itself. Only the switch button writes, through
 * the same path as the dropdown (the onSwitch callback).
 */
import { React, jsx, css, hooks } from 'jimu-core'
import { Button } from 'jimu-ui'
import { SettingRow } from 'jimu-ui/advanced/setting-components'
import defaultMessages from './translations/default'
import type { TextCaseMode } from '../config'
import { adviseTextCase, type Advice, type DetectResult } from '../runtime/text-case-detect'
import {
  currentCheckKey,
  findOrCreateDataSource,
  forgetLayerCounts,
  logTextCaseDetectDiscarded,
  runTextCaseCheck,
  type TextCaseCheckTrigger
} from './text-case-check'

type GetI18nMessage = (id: string, values?: any) => string

const MODE_LABEL_KEY: { [mode: string]: string } = {
  mixed: 'textCaseNameMixed',
  upper: 'textCaseNameUpper',
  lower: 'textCaseNameLower'
}

const SWITCH_LABEL_KEY: { [mode: string]: string } = {
  mixed: 'textCaseSwitchToMixed',
  upper: 'textCaseSwitchToUpper',
  lower: 'textCaseSwitchToLower'
}

/** The sentence for a piece of advice. Shared with "Check all queries" so both read the same. */
export function getAdviceText (advice: Advice, effectiveMode: TextCaseMode, getI18nMessage: GetI18nMessage): string {
  switch (advice.kind) {
    case 'warning':
      return getI18nMessage('textCaseAdviceWarning', {
        mode: getI18nMessage(MODE_LABEL_KEY[effectiveMode]),
        fields: advice.fields.join(', ')
      })
    case 'suggestion':
      return getI18nMessage(advice.switchTo === 'upper' ? 'textCaseAdviceSuggestUpper' : 'textCaseAdviceSuggestLower')
    case 'could-not-check':
      return getI18nMessage('textCaseAdviceCouldNotCheck')
    case 'nothing-to-check':
      if (advice.reason === 'not-case-sensitive') return getI18nMessage('textCaseAdviceNothingNotCaseSensitive')
      if (advice.reason === 'no-values') return getI18nMessage('textCaseAdviceNothingNoValues')
      return getI18nMessage('textCaseAdviceNothingNoFields')
    default:
      return ''
  }
}

/** The label of the switch button for a piece of advice, or null when there is nothing to switch to. */
export function getSwitchLabel (advice: Advice, getI18nMessage: GetI18nMessage): string | null {
  if (advice.kind !== 'warning' && advice.kind !== 'suggestion') return null
  return getI18nMessage(SWITCH_LABEL_KEY[advice.switchTo])
}

interface Props {
  /** The query, with defaults filled in. */
  queryItem: any
  /** The mode the query runs as (a query with no saved mode runs as Uppercase). */
  effectiveMode: TextCaseMode
  /** False when the attribute filter is switched off: nothing is checked. */
  enabled: boolean
  /** The author clicked the switch button. The only path that writes. */
  onSwitch: (mode: TextCaseMode) => void
}

interface CheckState {
  phase: 'idle' | 'checking' | 'done'
  result?: DetectResult
  /** What the result was checked for. */
  key?: string
}

export function TextCaseAdvice (props: Props): React.ReactElement {
  const { queryItem, effectiveMode, enabled, onSwitch } = props
  const getI18nMessage = hooks.useTranslation(defaultMessages)
  const configId: string = queryItem?.configId
  const dataSourceId: string = queryItem?.useDataSource?.dataSourceId

  // undefined: still looking. null: not available. Otherwise the data source.
  // Held with the id it was looked up for, so a data source picked a moment ago is
  // never used to check the one picked now.
  const [found, setFound] = React.useState<{ forId: string, ds: any }>({ forId: dataSourceId, ds: undefined })
  const dataSource = found.forId === dataSourceId ? found.ds : undefined
  const [check, setCheck] = React.useState<CheckState>({ phase: 'idle' })

  const itemRef = React.useRef(queryItem)
  itemRef.current = queryItem

  React.useEffect(() => {
    let cancelled = false
    findOrCreateDataSource(itemRef.current).then((ds) => {
      if (!cancelled) setFound({ forId: dataSourceId, ds })
    }).catch(() => {
      if (!cancelled) setFound({ forId: dataSourceId, ds: null })
    })
    return () => { cancelled = true }
  }, [dataSourceId])

  // What a check would be run against right now. undefined while the data source is
  // still being looked up. A data source that cannot be reached still gets a key, so
  // the panel says "Could not check" once instead of staying blank.
  let checkKey: string | undefined
  if (dataSource !== undefined) {
    checkKey = (dataSource ? currentCheckKey(queryItem, dataSource) : null) ??
      `no-data-source:${configId}:${dataSourceId ?? ''}`
  }

  const liveKeyRef = React.useRef<string | null>(null)
  liveKeyRef.current = enabled ? (checkKey ?? null) : null

  const dataSourceRef = React.useRef<any>(dataSource)
  dataSourceRef.current = dataSource

  React.useEffect(() => {
    return () => { liveKeyRef.current = null }
  }, [])

  const run = React.useCallback((trigger: TextCaseCheckTrigger, key: string) => {
    setCheck({ phase: 'checking', key })
    runTextCaseCheck(itemRef.current, dataSourceRef.current ?? null, trigger).then(({ result }) => {
      // The query, its data source or its fields changed while the check ran, or the
      // panel closed: this answer belongs to something else. Drop it.
      if (liveKeyRef.current !== key) {
        logTextCaseDetectDiscarded(itemRef.current?.configId)
        return
      }
      setCheck({ phase: 'done', result, key })
    }).catch(() => {
      if (liveKeyRef.current === key) setCheck({ phase: 'idle' })
    })
  }, [])

  // F9: once when the filter is opened, then only when the key changes.
  React.useEffect(() => {
    if (!enabled || checkKey === undefined) return
    run('open', checkKey)
  }, [enabled, checkKey, run])

  const checking = check.phase === 'checking'

  const handleDetect = () => {
    // A second Detect while one is running is ignored.
    if (checking || checkKey === undefined) return
    forgetLayerCounts(dataSource)
    run('detect-button', checkKey)
  }

  // Only a result for exactly what the query is now is shown.
  const usable = check.phase === 'done' && check.key === checkKey && check.result
  const advice: Advice = usable ? adviseTextCase(effectiveMode, check.result) : { kind: 'none' }
  const switchLabel = getSwitchLabel(advice, getI18nMessage)

  let text = ''
  if (checking || (enabled && checkKey === undefined)) {
    text = getI18nMessage('textCaseAdviceChecking')
  } else if (usable) {
    text = getAdviceText(advice, effectiveMode, getI18nMessage)
  }

  const isWarning = advice.kind === 'warning'

  return (
    <SettingRow>
      <div className='w-100' data-testid='text-case-advice'>
        <div css={css`display: flex; align-items: flex-start; gap: 8px;`}>
          <Button
            size='sm'
            type='default'
            disabled={checking || checkKey === undefined}
            aria-label={getI18nMessage('textCaseDetectLabel')}
            title={getI18nMessage('textCaseDetectLabel')}
            onClick={handleDetect}
            css={css`flex: 0 0 auto;`}
          >
            {getI18nMessage('textCaseDetect')}
          </Button>
          {/* Always present, so a screen reader hears the text when it arrives. */}
          <div
            role={isWarning ? 'alert' : 'status'}
            className='text-break'
            css={css`
              flex: 1 1 auto;
              min-height: 26px;
              font-size: 12px;
              line-height: 1.4;
              padding: ${isWarning ? '4px 0 4px 8px' : '4px 0'};
              /* r028.172: a warning keeps the panel's own text color and gets a yellow bar on
                 the left. The filled yellow box of r028.171 put yellow text on yellow in the
                 builder's dark theme. */
              border-left: ${isWarning ? '3px solid var(--sys-color-warning-main, #f0ad00)' : 'none'};
              color: ${isWarning ? 'inherit' : 'var(--sys-color-surface-paper-hint)'};
            `}
          >
            {text}
          </div>
        </div>
        {switchLabel && (
          <Button
            size='sm'
            type='primary'
            className='w-100 mt-2'
            onClick={() => { onSwitch((advice as any).switchTo) }}
          >
            {switchLabel}
          </Button>
        )}
      </div>
    </SettingRow>
  )
}
