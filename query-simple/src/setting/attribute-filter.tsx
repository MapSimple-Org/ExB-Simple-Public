/** @jsx jsx */
import {
  React,
  jsx,
  css,
  type ImmutableObject,
  DataSourceComponent,
  dataSourceUtils,
  DataSourceManager,
  type IMSqlExpression,
  Immutable,
  hooks
} from 'jimu-core'
import { TextInput, TextArea, Collapse, Button, Switch, NumericInput, Select } from 'jimu-ui'
import { SqlExpressionBuilderPopup } from 'jimu-ui/advanced/sql-expression-builder'
import { getJimuFieldNamesBySqlExpression } from 'jimu-ui/basic/sql-expression-runtime'
import { SettingRow, SettingSection } from 'jimu-ui/advanced/setting-components'
import defaultMessages from './translations/default'
import type { QueryItemType } from '../config'
import { DEFAULT_QUERY_ITEM } from '../default-query-item'
import { TitleComponent } from './titleComponent'
import { buildItemForSqlExpressionChange, logTextCaseModeSet } from './query-item-builders'
import { resolveTextCaseMode, haveQueryFieldsChanged } from '../runtime/text-case'
import { TextCaseAdvice } from './text-case-advice'

interface Props {
  queryItem: ImmutableObject<QueryItemType>
  onPropertyChanged: (prop: string, value: any, dsUpdateRequired?: boolean) => void
  onQueryItemChanged: (queryItem: ImmutableObject<QueryItemType>, dsUpdateRequired?: boolean) => void
}

export function AttributeFilterSetting (props: Props) {
  const { queryItem, onQueryItemChanged, onPropertyChanged } = props
  const [popperVisible, setPopperVisible] = React.useState(false)
  const getI18nMessage = hooks.useTranslation(defaultMessages)

  // fill the queryItem with default values
  const currentItem = Object.assign({}, DEFAULT_QUERY_ITEM, queryItem)
  const enabled = currentItem.useAttributeFilter
  const dataSourceIdAvailable = currentItem.useDataSource?.dataSourceId != null
  const dataSource = DataSourceManager.getInstance().getDataSource(currentItem.useDataSource?.dataSourceId)

  const [label, setLabel] = React.useState(currentItem.attributeFilterLabel ?? getI18nMessage('attributeFilter'))
  const [desc, setDesc] = React.useState(currentItem.attributeFilterDesc)

  React.useEffect(() => {
    setLabel(queryItem?.attributeFilterLabel ?? getI18nMessage('attributeFilter'))
    setDesc(queryItem?.attributeFilterDesc ?? '')
  }, [queryItem, getI18nMessage])

  const showPopper = React.useCallback(() => {
    setPopperVisible(true)
  }, [setPopperVisible])

  const hidePopper = React.useCallback(() => {
    setPopperVisible(false)
  }, [setPopperVisible])

  const handleLabelChanged = (prop: string, value: string, defaultValue: string) => {
    if (value === defaultValue) {
      onPropertyChanged(prop, null)
    } else {
      onPropertyChanged(prop, value)
    }
  }

  // r028.170 (BUG-TEXT-CASE-001): the field names an expression searches. Never throws.
  const readExpressionFields = (expr: any): string[] => {
    try {
      const fields = getJimuFieldNamesBySqlExpression(Immutable(expr ?? null))
      return fields ? Array.from(fields as any) : []
    } catch (e) {
      return []
    }
  }

  const handleSqlExpressionChanged = (sqlExprObj: IMSqlExpression) => {
    const nextSqlExprObj = sqlExprObj?.parts?.length > 0 ? sqlExprObj : null
    const prevFields = readExpressionFields(queryItem.sqlExprObj)
    const nextFields = readExpressionFields(nextSqlExprObj)

    // r028.170: the item is built in query-item-builders.ts. When the author changes
    // which fields the query searches, textCaseMode becomes 'mixed' (always correct).
    // When the fields are the same, the mode is left exactly as it was. This handler
    // is also called on open when ExB regenerates the display SQL (see the
    // DataSourceComponent below); the fields do not change then, so no mode is written.
    const newItem = buildItemForSqlExpressionChange(queryItem, nextSqlExprObj, prevFields, nextFields)
    if (haveQueryFieldsChanged(prevFields, nextFields)) {
      logTextCaseModeSet(queryItem.configId, 'mixed', 'fields-changed')
    }
    onQueryItemChanged(newItem, true)
  }

  // r028.170: shown for a query with no saved mode as Uppercase (what it runs as),
  // without saving anything. Only the author picking a value writes it.
  const effectiveTextCaseMode = resolveTextCaseMode(currentItem.textCaseMode).mode

  const titleComponent = (
    <TitleComponent label='attributeFilter' enabled={enabled} onChange={(e) => { onPropertyChanged('useAttributeFilter', e.target.checked) }} />
  )
  return (
    <SettingSection role='group' aria-label={getI18nMessage('attributeFilter')} title={titleComponent}>
      <Collapse isOpen={enabled}>
        <SettingRow flow='wrap' label={getI18nMessage('label')}>
          <TextInput
            aria-label={getI18nMessage('label')}
            className='w-100'
            size='sm'
            value={label}
            onChange={(e) => { setLabel(e.target.value) }}
            onAcceptValue={(value) => { handleLabelChanged('attributeFilterLabel', value, getI18nMessage('attributeFilter')) }
            }
          />
        </SettingRow>
        <SettingRow flow='wrap' truncateLabel label={getI18nMessage('addSQLExpressionsToYourQuery')}>
          <Button
            className='w-100 text-default set-link-btn'
            type={dataSourceIdAvailable ? 'primary' : 'secondary'}
            disabled={!dataSourceIdAvailable}
            onClick={showPopper}
          >
            {getI18nMessage('sqlExpressionBuilder')}
          </Button>
        </SettingRow>
        <SettingRow>
          <TextArea
            css={css`
              flex: 1;
            `}
            height={80}
            value={dataSourceUtils.getArcGISSQL(currentItem.sqlExprObj, dataSource).displaySQL ?? ''}
            spellCheck={false}
            readOnly
            onClick={(e) => { e.currentTarget.select() }}
            placeholder={getI18nMessage('pleaseAddYourSQLExpressionsFirst')}
          />
        </SettingRow>
        <SettingRow flow='wrap' label={getI18nMessage('textCaseMode')}>
          <Select
            aria-label={getI18nMessage('textCaseMode')}
            className='w-100'
            size='sm'
            value={effectiveTextCaseMode}
            onChange={(e) => {
              const mode = e.target.value
              logTextCaseModeSet(queryItem.configId, mode, 'author')
              onPropertyChanged('textCaseMode', mode)
            }}
          >
            <option value='mixed'>{getI18nMessage('textCaseModeMixed')}</option>
            <option value='upper'>{getI18nMessage('textCaseModeUpper')}</option>
            <option value='lower'>{getI18nMessage('textCaseModeLower')}</option>
          </Select>
        </SettingRow>
        {/* r028.171: checks the data once when this filter is opened and says whether the
            mode above fits. Shows only; the switch button is the one thing that writes. */}
        <TextCaseAdvice
          queryItem={currentItem}
          effectiveMode={effectiveTextCaseMode}
          enabled={!!enabled}
          onSwitch={(mode) => {
            logTextCaseModeSet(queryItem.configId, mode, 'advice')
            onPropertyChanged('textCaseMode', mode)
          }}
        />
        <SettingRow>
          <div
            className='text-break'
            css={css`font-size: 12px; line-height: 1.4; color: var(--sys-color-surface-paper-hint);`}
          >
            {getI18nMessage('textCaseModeHelp')}
          </div>
        </SettingRow>
        <SettingRow label={getI18nMessage('description')} flow='wrap'>
          <TextArea
            aria-label={getI18nMessage('description')}
            height={80}
            value={desc}
            placeholder={getI18nMessage('describeTheFilter')}
            onChange={(e) => { setDesc(e.target.value) }}
            onAcceptValue={(value) => { onPropertyChanged('attributeFilterDesc', value) }}
          />
        </SettingRow>
        <SettingRow tag='label' label={getI18nMessage('enableSuggest')} truncateLabel>
          <Switch
            checked={currentItem.enableSuggest ?? false}
            onChange={(e) => { onPropertyChanged('enableSuggest', e.target.checked) }}
          />
        </SettingRow>
        <Collapse isOpen={currentItem.enableSuggest ?? false}>
          <SettingRow label={getI18nMessage('suggestMinChars')}>
            <NumericInput
              aria-label={getI18nMessage('suggestMinChars')}
              size='sm'
              min={1}
              max={10}
              step={1}
              value={currentItem.suggestMinChars ?? 2}
              onAcceptValue={(value) => { onPropertyChanged('suggestMinChars', value) }}
              css={css`width: 70px;`}
            />
          </SettingRow>
          <SettingRow label={getI18nMessage('suggestLimit')}>
            <NumericInput
              aria-label={getI18nMessage('suggestLimit')}
              size='sm'
              min={1}
              max={50}
              step={1}
              value={currentItem.suggestLimit ?? 10}
              onAcceptValue={(value) => { onPropertyChanged('suggestLimit', value) }}
              css={css`width: 70px;`}
            />
          </SettingRow>
        </Collapse>
      </Collapse>
      <DataSourceComponent useDataSource={currentItem.useDataSource}>
        {(ds) => {
          // check if timezone is changed
          if (currentItem.sqlExprObj) {
            const sqlResult = dataSourceUtils.getArcGISSQL(currentItem.sqlExprObj, ds)
            if (sqlResult.displaySQL !== currentItem.sqlExprObj.displaySQL) {
              handleSqlExpressionChanged(Object.assign({}, currentItem.sqlExprObj, sqlResult) as any)
            }
          }
          return (
            <SqlExpressionBuilderPopup
              dataSource={ds}
              isOpen={popperVisible}
              toggle={hidePopper}
              expression={currentItem.sqlExprObj}
              onChange={(expr) => { handleSqlExpressionChanged(expr) }}
            />
          )
        }}
      </DataSourceComponent>
    </SettingSection>
  )
}

