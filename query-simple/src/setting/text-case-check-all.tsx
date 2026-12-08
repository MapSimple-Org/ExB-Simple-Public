/** @jsx jsx */
/**
 * text-case-check-all.tsx - "Check all queries" for the text case mode.
 *
 * r028.171 (docs/specs/TEXT_CASE_DETECTION_BRIEF.md, ruling F1).
 *
 * Shows how many queries have no saved text case mode (they run as All
 * uppercase), and checks every query that has a filter, one at a time, with
 * progress and Cancel. The results are listed first. Nothing is written until
 * the author presses a switch button: one per row, or one that sets Mixed case
 * on every query with a warning. A query that changed after it was checked is
 * skipped. Counts are shared with the per-query check, so a layer and field is
 * asked once per settings session.
 *
 * No new data source reference is added to the widget: the config update carries
 * the query list only.
 */
import { React, jsx, css, Immutable, type ImmutableArray, hooks } from 'jimu-core'
import { Button } from 'jimu-ui'
import { SettingSection } from 'jimu-ui/advanced/setting-components'
import type { QueryItemType, TextCaseMode } from '../config'
import type { ValueManSetByKeyType } from './setting-config'
import defaultMessages from './translations/default'
import { resolveTextCaseMode } from '../runtime/text-case'
import {
  adviseTextCase,
  applyModesToQueries,
  countQueriesWithoutSavedMode,
  selectQueriesToSwitch,
  type Advice,
  type DetectResult
} from '../runtime/text-case-detect'
import {
  currentCheckKey,
  findOrCreateDataSource,
  logTextCaseCheckAllDone,
  logTextCaseCheckAllStart,
  runTextCaseCheck
} from './text-case-check'
import { logTextCaseModeSet } from './query-item-builders'
import { getAdviceText, getSwitchLabel } from './text-case-advice'

interface Props {
  widgetId: string
  queryItems: ImmutableArray<QueryItemType>
  updateConfigForOptions: (...args: ValueManSetByKeyType[]) => void
}

/** One checked query: the result and what it was checked for. */
interface CheckedRow {
  configId: string
  name: string
  result: DetectResult
  key: string | null
}

/** A row as shown: its advice against the query as it is now. */
interface ShownRow {
  configId: string
  name: string
  key: string | null
  mode: TextCaseMode
  advice: Advice
  /** The query was edited or removed after it was checked. */
  changed: boolean
}

const hasFilter = (item: any): boolean =>
  item?.useAttributeFilter !== false && item?.sqlExprObj?.parts?.length > 0

const keyOfItem = (item: any): string | null => currentCheckKey(item)

export function TextCaseCheckAll (props: Props): React.ReactElement {
  const { widgetId, queryItems, updateConfigForOptions } = props
  const getI18nMessage = hooks.useTranslation(defaultMessages)

  const [running, setRunning] = React.useState(false)
  const [progress, setProgress] = React.useState<{ done: number, total: number } | null>(null)
  const [rows, setRows] = React.useState<CheckedRow[] | null>(null)
  const [wasCancelled, setWasCancelled] = React.useState(false)
  const [note, setNote] = React.useState('')

  const cancelRef = React.useRef(false)
  const mountedRef = React.useRef(true)
  const queryItemsRef = React.useRef(queryItems)
  queryItemsRef.current = queryItems

  React.useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      cancelRef.current = true
    }
  }, [])

  const withoutSavedMode = countQueriesWithoutSavedMode(queryItems as any)
  const checkable = (queryItems as any)?.filter?.((item: any) => hasFilter(item)) ?? []

  const handleCheckAll = async () => {
    if (running) return
    const items: any[] = []
    const source: any = queryItemsRef.current
    for (let i = 0; i < (source?.length ?? 0); i++) {
      if (hasFilter(source[i])) items.push(source[i])
    }
    cancelRef.current = false
    setRunning(true)
    setWasCancelled(false)
    setNote('')
    setRows([])
    setProgress({ done: 0, total: items.length })
    logTextCaseCheckAllStart(widgetId, items.length)

    const checked: CheckedRow[] = []
    for (const item of items) {
      // Cancel stops before the next query. What was checked so far stays on screen.
      if (cancelRef.current) break
      const dataSource = await findOrCreateDataSource(item)
      if (cancelRef.current) break
      const { result, key } = await runTextCaseCheck(item, dataSource, 'check-all')
      checked.push({ configId: item.configId, name: item.name ?? item.configId, result, key })
      if (!mountedRef.current) break
      setRows(checked.slice())
      setProgress({ done: checked.length, total: items.length })
    }

    const cancelled = cancelRef.current
    const current: any = queryItemsRef.current
    const advices = checked.map((row) => {
      const item = current?.find?.((q: any) => q.configId === row.configId)
      return adviseTextCase(resolveTextCaseMode(item?.textCaseMode).mode, row.result)
    })
    logTextCaseCheckAllDone(widgetId, {
      checked: checked.length,
      warnings: advices.filter(a => a.kind === 'warning').length,
      suggestions: advices.filter(a => a.kind === 'suggestion').length,
      couldNotCheck: advices.filter(a => a.kind === 'could-not-check').length,
      cancelled
    })
    if (!mountedRef.current) return
    setWasCancelled(cancelled)
    setRunning(false)
  }

  const handleCancel = () => {
    cancelRef.current = true
  }

  // Each row's advice is worked out against the query as it is now, so a row
  // updates when the author switches it, and a query edited since says so.
  const shown: ShownRow[] = (rows ?? []).map((row) => {
    const item: any = (queryItems as any)?.find?.((q: any) => q.configId === row.configId)
    const mode = resolveTextCaseMode(item?.textCaseMode).mode
    const changed = !item || (row.key !== null && keyOfItem(item) !== row.key)
    const advice: Advice = changed ? { kind: 'none' } : adviseTextCase(mode, row.result)
    return { configId: row.configId, name: row.name, key: row.key, mode, advice, changed }
  })

  const toSwitch = selectQueriesToSwitch(shown)

  /** The only writer here. Applies modes to queries that are still what was checked. */
  const applyTargets = (targets: Array<{ configId: string, mode: TextCaseMode, key: string }>) => {
    const { items, applied, skipped } = applyModesToQueries(queryItems as any, targets, keyOfItem)
    if (applied.length > 0) {
      applied.forEach((configId) => {
        const target = targets.find(t => t.configId === configId)
        logTextCaseModeSet(configId, target.mode, 'check-all')
      })
      // One update for the whole list. No data source change is asked for.
      updateConfigForOptions(['queryItems', Immutable(items)])
    }
    setNote(skipped.length > 0
      ? getI18nMessage('textCaseCheckAllSwitchedSkipped', { applied: applied.length, skipped: skipped.length })
      : getI18nMessage('textCaseCheckAllSwitched', { applied: applied.length }))
  }

  const handleSwitchRow = (row: ShownRow) => {
    if (row.key === null) return
    if (row.advice.kind !== 'warning' && row.advice.kind !== 'suggestion') return
    applyTargets([{ configId: row.configId, mode: row.advice.switchTo, key: row.key }])
  }

  const handleSwitchAll = () => {
    const targets = shown
      .filter(row => toSwitch.includes(row.configId) && row.key !== null)
      .map(row => ({ configId: row.configId, mode: 'mixed' as TextCaseMode, key: row.key }))
    if (targets.length > 0) applyTargets(targets)
  }

  if (checkable.length === 0 && withoutSavedMode === 0) return null

  const hintCss = css`font-size: 12px; line-height: 1.4; color: var(--sys-color-surface-paper-hint);`

  return (
    <SettingSection
      role='group'
      aria-label={getI18nMessage('textCaseCheckAllTitle')}
      title={getI18nMessage('textCaseCheckAllTitle')}
    >
      {withoutSavedMode > 0 && (
        <div className='text-break' css={css`font-size: 12px; line-height: 1.4; margin-bottom: 8px;`}>
          {getI18nMessage('textCaseNoSavedModeCount', { count: withoutSavedMode })}
        </div>
      )}

      <div css={css`display: flex; gap: 8px; align-items: center;`}>
        <Button size='sm' type='default' disabled={running || checkable.length === 0} onClick={handleCheckAll}>
          {getI18nMessage('textCaseCheckAll')}
        </Button>
        {running && (
          <Button size='sm' type='default' onClick={handleCancel}>
            {getI18nMessage('textCaseCheckAllCancel')}
          </Button>
        )}
      </div>

      {/* Always present, so progress is announced as it changes. */}
      <div role='status' className='text-break' css={css`${hintCss}; margin-top: 6px; min-height: 17px;`}>
        {progress && running && getI18nMessage('textCaseCheckAllProgress', { done: progress.done, total: progress.total })}
        {progress && !running && wasCancelled && getI18nMessage('textCaseCheckAllCancelled', { done: progress.done, total: progress.total })}
        {progress && !running && !wasCancelled && getI18nMessage('textCaseCheckAllDone', { done: progress.done })}
      </div>

      {shown.length > 0 && (
        <ul css={css`list-style: none; margin: 8px 0 0 0; padding: 0;`}>
          {shown.map((row) => {
            const switchLabel = row.changed ? null : getSwitchLabel(row.advice, getI18nMessage)
            let text: string
            if (row.changed) text = getI18nMessage('textCaseCheckAllChanged')
            else if (row.advice.kind === 'none') text = getI18nMessage('textCaseCheckAllFine')
            else text = getAdviceText(row.advice, row.mode, getI18nMessage)
            const isWarning = !row.changed && row.advice.kind === 'warning'
            return (
              <li
                key={row.configId}
                css={css`
                  margin-bottom: 6px; padding: 6px 8px;
                  border: 1px solid var(--sys-color-divider-secondary, #e0e0e0);
                  border-radius: 4px;
                `}
              >
                <div className='text-break' css={css`font-size: 13px; font-weight: 500;`}>{row.name}</div>
                <div
                  className='text-break'
                  css={css`
                    font-size: 12px; line-height: 1.4; margin-top: 2px;
                    color: ${isWarning ? 'inherit' : 'var(--sys-color-surface-paper-hint)'};
                    padding-left: ${isWarning ? '8px' : '0'};
                    border-left: ${isWarning ? '3px solid var(--sys-color-warning-main, #f0ad00)' : 'none'};
                  `}
                >
                  {isWarning && <strong>{getI18nMessage('textCaseCheckAllWarningTag')} </strong>}
                  {text}
                </div>
                {switchLabel && (
                  <Button
                    size='sm'
                    type='default'
                    className='mt-1'
                    aria-label={`${switchLabel}: ${row.name}`}
                    onClick={() => { handleSwitchRow(row) }}
                  >
                    {switchLabel}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {!running && toSwitch.length > 0 && (
        <Button size='sm' type='primary' className='w-100 mt-2' onClick={handleSwitchAll}>
          {getI18nMessage('textCaseCheckAllSwitchN', { count: toSwitch.length })}
        </Button>
      )}

      <div role='status' className='text-break' css={css`${hintCss}; margin-top: 6px;`}>
        {note}
      </div>
    </SettingSection>
  )
}
