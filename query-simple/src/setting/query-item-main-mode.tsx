/** @jsx jsx */
import {
  React,
  jsx,
  css,
  Immutable,
  type ImmutableObject,
  DataSourceManager,
  type UseDataSource,
  type FeatureLayerDataSource,
  type SceneLayerDataSource,
  type IconResult,
  classNames,
  AllDataSourceTypes,
  hooks,
  dataSourceUtils,
  focusElementInKeyboardMode
} from 'jimu-core'
import { TextInput, Switch } from 'jimu-ui'
import { IconPicker } from 'jimu-ui/advanced/resource-selector'
import { DataSourceSelector } from 'jimu-ui/advanced/data-source-selector'
import { SettingRow, SettingSection } from 'jimu-ui/advanced/setting-components'
import { getAppConfigAction } from 'jimu-for-builder'
import defaultMessages from './translations/default'
import { type QueryItemType, QueryArrangeType } from '../config'
import { getOutputJsonOriginDs } from './setting-utils'
import { AttributeFilterSetting } from './attribute-filter'
import { SpatialFilterSetting } from './spatial-filter'
import { ResultsSetting } from './results'
import { DEFAULT_QUERY_ITEM } from '../default-query-item'
import { createNewQueryItem, rebuildQueryItemForNewDataSource, retargetQueryItemToSameMainDataSource, logTextCaseModeSet } from './query-item-builders'
import { useDataSourceExists, isDuplicateShortId } from 'widgets/shared-code/mapsimple-common'

const dsTypes = Immutable([
  AllDataSourceTypes.FeatureLayer,
  AllDataSourceTypes.SceneLayer,
  AllDataSourceTypes.BuildingComponentSubLayer,
  AllDataSourceTypes.OrientedImageryLayer,
  AllDataSourceTypes.ImageryLayer,
  AllDataSourceTypes.SubtypeSublayer
])

interface Props {
  widgetId: string
  arrangeType: QueryArrangeType
  total: number
  index: number
  visible: boolean
  queryItem?: ImmutableObject<QueryItemType>
  handleStageChange: (id: number) => void
  onQueryItemChanged: (index: number, item: ImmutableObject<QueryItemType>, dsUpdateRequired?: boolean) => void
  onQueryItemAdded: (item: ImmutableObject<QueryItemType>) => void
}

export function QueryItemSettingMain (props: Props) {
  const { index, total, arrangeType, widgetId, queryItem, onQueryItemAdded, onQueryItemChanged, handleStageChange, visible } = props
  const getI18nMessage = hooks.useTranslation(defaultMessages)
  const [itemLabel, setItemLabel] = React.useState('')
  const [searchAliasValue, setSearchAliasValue] = React.useState('')
  const [shortIdValue, setShortIdValue] = React.useState('')
  const [groupIdValue, setGroupIdValue] = React.useState('')
  const [displayOrderValue, setDisplayOrderValue] = React.useState('')
  const currentItem = Object.assign({}, DEFAULT_QUERY_ITEM, queryItem)
  const stageChangeTrigger = React.useRef<HTMLElement>(undefined)
  const useDataSources = currentItem.useDataSource != null ? Immutable([currentItem.useDataSource]) : undefined

  const dsExists: boolean = useDataSourceExists({ widgetId, useDataSourceId: currentItem.useDataSource?.dataSourceId })

  // Check if any Helper-Simple widget is configured to manage THIS widget
  const isManagedByHelper = React.useMemo(() => {
    const appConfig = getAppConfigAction().appConfig
    if (!appConfig?.widgets) return false

    return Object.values(appConfig.widgets).some((widget: any) =>
      widget.uri?.includes('helper-simple') &&
      widget.config?.managedWidgetId === widgetId
    )
  }, [widgetId])

  // r028.169: shortIds match ignoring case at runtime, so two queries whose Short IDs differ
  // only by case collide (the first in config order wins). Warn, do not block. Read on every
  // render so the warning follows edits made to the other queries.
  const otherShortIds: Array<string | null | undefined> = []
  const siblingQueryItems = getAppConfigAction().appConfig?.widgets?.[widgetId]?.config?.queryItems
  siblingQueryItems?.forEach((item: any, itemIndex: number) => {
    if (itemIndex !== index) otherShortIds.push(item?.shortId)
  })
  const isShortIdDuplicate = isDuplicateShortId(shortIdValue.trim(), otherShortIds)

  React.useEffect(() => {
    if (queryItem?.name && itemLabel !== queryItem.name) {
      setItemLabel(queryItem.name)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryItem?.name])

  React.useEffect(() => {
    if (queryItem?.searchAlias !== undefined) {
      setSearchAliasValue(queryItem.searchAlias || '')
    } else {
      setSearchAliasValue('')
    }
  }, [queryItem?.searchAlias, queryItem?.configId])

  React.useEffect(() => {
    if (queryItem?.shortId !== undefined) {
      setShortIdValue(queryItem.shortId || '')
    } else {
      setShortIdValue('')
    }
  }, [queryItem?.shortId, queryItem?.configId])

  React.useEffect(() => {
    if (queryItem?.groupId !== undefined) {
      setGroupIdValue(queryItem.groupId || '')
    } else {
      setGroupIdValue('')
    }
  }, [queryItem?.groupId, queryItem?.configId])

  React.useEffect(() => {
    if (queryItem?.order !== undefined && queryItem.order !== null) {
      setDisplayOrderValue(queryItem.order.toString())
    } else {
      setDisplayOrderValue('')
    }
  }, [queryItem?.order, queryItem?.configId])

  React.useEffect(() => {
    if (visible && stageChangeTrigger.current) {
      focusElementInKeyboardMode(stageChangeTrigger.current)
    }
  }, [visible])

  const handleStageChangeInSpatialFilter = React.useCallback((id, event) => {
    stageChangeTrigger.current = event.target
    handleStageChange(id)
  }, [handleStageChange])

  const handleUseDsChanged = (useDataSource: UseDataSource) => {
    if (!useDataSource) {
      return
    }
    // check if the new ds is derived from the same main ds
    if (queryItem?.useDataSource?.dataSourceId && dataSourceUtils.areDerivedFromSameMain(queryItem.useDataSource.dataSourceId, useDataSource.dataSourceId)) {
      // Another view of the same layer: same stored values, so textCaseMode is kept (r028.170).
      const ds = DataSourceManager.getInstance().getDataSource(useDataSource.dataSourceId)
      const newItem = retargetQueryItemToSameMainDataSource(queryItem, useDataSource, ds.getLabel())
      onQueryItemChanged(index, newItem, true)
      return
    }

    DataSourceManager.getInstance()
      .createDataSourceByUseDataSource(Immutable(useDataSource))
      .then((originDs: FeatureLayerDataSource | SceneLayerDataSource) => {
        const outputJsonOriginDs = getOutputJsonOriginDs(originDs)
        if (!outputJsonOriginDs) Promise.reject(Error(''))
        return outputJsonOriginDs
      })
      .then((outputJsonOriginDs: FeatureLayerDataSource) => {
        if (queryItem == null) {
          // r028.170: a new query is written as 'mixed' (always correct).
          const newItem = createNewQueryItem(widgetId, useDataSource, outputJsonOriginDs)
          logTextCaseModeSet(newItem.configId, 'mixed', 'new-query')
          onQueryItemAdded(newItem)
        } else {
          // only keep the configId when data source changed.
          // r028.170: a different layer, so textCaseMode becomes 'mixed'.
          const newItem = rebuildQueryItemForNewDataSource(queryItem, useDataSource, outputJsonOriginDs?.getLabel())
          logTextCaseModeSet(newItem.configId, 'mixed', 'data-source-changed')

          onQueryItemChanged(index, newItem, true)
        }
      })
  }

  const updateProperty = React.useCallback((prop: string, value: any, dsUpdateRequired = false) => {
    let newItem
    if (value == null) {
      newItem = queryItem.without(prop as any)
    } else {
      newItem = queryItem.set(prop, value)
    }
    onQueryItemChanged(index, newItem, dsUpdateRequired)
  }, [onQueryItemChanged, index, queryItem])

  const updateItem = (newItem: ImmutableObject<QueryItemType>, dsUpdateRequired = false) => {
    onQueryItemChanged(index, newItem, dsUpdateRequired)
  }

  const handleLabelChange = React.useCallback((e) => { setItemLabel(e.target.value) }, [])

  const handleLabelAccept = React.useCallback((value) => {
    if (value.trim().length > 0) {
      updateProperty('name', value, true)
    } else {
      setItemLabel(queryItem.name)
    }
  }, [queryItem?.name, updateProperty])

  return (
    <div className={classNames('h-100', { 'd-none': !visible })}>
      <div css={css`height: 100%;overflow: auto;`}>
        <SettingSection role='group' aria-label={getI18nMessage('data')} title={getI18nMessage('data')} className='pt-0'>
          <SettingRow>
            <DataSourceSelector
              widgetId={widgetId}
              disableRemove={() => true}
              mustUseDataSource
              closeDataSourceListOnChange
              types={dsTypes}
              isMultiple={false}
              useDataSources={dsExists ? useDataSources as any : undefined}
              onChange={(useDataSources) => { handleUseDsChanged(useDataSources?.[0]) }}
            />
          </SettingRow>
        </SettingSection>
        {queryItem && dsExists && (
          <React.Fragment>
            <SettingSection role='group' aria-label={getI18nMessage('label')} title={getI18nMessage('label')}>
              <SettingRow>
                <TextInput
                  aria-label={getI18nMessage('label')}
                  className='w-100'
                  size='sm'
                  value={itemLabel}
                  onChange={handleLabelChange}
                  onAcceptValue={handleLabelAccept}
                />
              </SettingRow>
              {total < 2 && arrangeType !== QueryArrangeType.Inline && (
                <SettingRow tag='label' label={getI18nMessage('displayLabel')}>
                  <Switch
                    checked={currentItem.displayLabel}
                    onChange={(e) => { updateProperty('displayLabel', e.target.checked) }}
                  />
                </SettingRow>
              )}
            </SettingSection>
            <SettingSection role='group' aria-label={getI18nMessage('icon')}>
              <SettingRow label={getI18nMessage('icon')} truncateLabel>
                <IconPicker
                  icon={currentItem.icon as IconResult}
                  onChange={(icon) => { updateProperty('icon', icon) }}
                  configurableOption='none'
                  setButtonUseColor={false}
                />
              </SettingRow>
            </SettingSection>
            <SettingSection role='group' aria-label={getI18nMessage('spatialOnly')}>
              <SettingRow tag='label' label={getI18nMessage('spatialOnly')}>
                <Switch
                  checked={currentItem.spatialOnly ?? false}
                  onChange={(e) => { updateProperty('spatialOnly', e.target.checked) }}
                />
              </SettingRow>
              {currentItem.spatialOnly && (
                <SettingRow>
                  <div css={css`
                    font-size: 0.75rem;
                    color: var(--dark-400);
                  `}>
                    {getI18nMessage('spatialOnlyDescription')}
                  </div>
                </SettingRow>
              )}
            </SettingSection>
            {/* r025.060: Hide query-routing fields for spatial-only layers */}
            {!currentItem.spatialOnly && (
              <React.Fragment>
                <SettingSection role='group' aria-label='Short ID' title='Short ID'>
                  <SettingRow flow='wrap' label='Short ID'>
                    <TextInput
                      aria-label='Short ID'
                      className='w-100'
                      size='sm'
                      value={shortIdValue}
                      onChange={(e) => { setShortIdValue(e.target.value) }}
                      onAcceptValue={(value) => {
                        const trimmedValue = value.trim()
                        updateProperty('shortId', trimmedValue || null)
                      }}
                      placeholder='e.g., PIN_SEARCH, MAJOR_SEARCH'
                    />
                    <div css={css`
                      font-size: 0.75rem;
                      color: var(--dark-400);
                      margin-top: 0.25rem;
                      line-height: 1.4;
                    `}>
                      {getI18nMessage('shortIdDescription')}
                    </div>
                    {isShortIdDuplicate && (
                      <div role='alert' css={css`
                        font-size: 0.75rem;
                        color: var(--warning-700);
                        margin-top: 0.25rem;
                        line-height: 1.4;
                      `}>
                        {getI18nMessage('shortIdDuplicateWarning')}
                      </div>
                    )}
                    {!isManagedByHelper && (
                      <div css={css`
                        font-size: 0.75rem;
                        color: var(--warning-700);
                        margin-top: 0.25rem;
                        line-height: 1.4;
                        font-style: italic;
                      `}>
                        {getI18nMessage('shortIdHelperNote')}
                      </div>
                    )}
                  </SettingRow>
                </SettingSection>
                <SettingSection role='group' aria-label={getI18nMessage('groupId')} title={getI18nMessage('groupId')}>
                  <SettingRow flow='wrap' label={getI18nMessage('groupId')}>
                    <TextInput
                      aria-label={getI18nMessage('groupId')}
                      className='w-100'
                      size='sm'
                      value={groupIdValue}
                      onChange={(e) => { setGroupIdValue(e.target.value) }}
                      onAcceptValue={(value) => {
                        const trimmedValue = value.trim()
                        updateProperty('groupId', trimmedValue || null)
                        if (!trimmedValue) {
                          updateProperty('order', null)
                          setDisplayOrderValue('')
                        }
                      }}
                      placeholder='e.g., PARCELS, ADDRESSES'
                    />
                    <div css={css`
                      font-size: 0.75rem;
                      color: var(--dark-400);
                      margin-top: 0.25rem;
                      line-height: 1.4;
                    `}>
                      {getI18nMessage('groupIdDescription')}
                    </div>
                  </SettingRow>
                </SettingSection>
                <SettingSection role='group' aria-label='Search by' title='Search by'>
                  <SettingRow flow='wrap' label='Search by'>
                    <TextInput
                      aria-label='Search by'
                      className='w-100'
                      size='sm'
                      value={searchAliasValue}
                      onChange={(e) => { setSearchAliasValue(e.target.value) }}
                      onAcceptValue={(value) => {
                        const trimmedValue = value.trim()
                        updateProperty('searchAlias', trimmedValue || null)
                      }}
                      placeholder='e.g., Parcel Number, Major'
                    />
                  </SettingRow>
                </SettingSection>
                {groupIdValue && (
                <SettingSection role='group' aria-label={getI18nMessage('displayOrder')} title={getI18nMessage('displayOrder')}>
                  <SettingRow flow='wrap' label={getI18nMessage('displayOrder')}>
                    <TextInput
                      aria-label={getI18nMessage('displayOrder')}
                      className='w-100'
                      size='sm'
                      inputMode='numeric'
                      value={displayOrderValue}
                      onChange={(e) => { setDisplayOrderValue(e.target.value) }}
                      onAcceptValue={(value) => {
                        const trimmedValue = value.trim()
                        const numValue = trimmedValue ? parseInt(trimmedValue, 10) : null
                        if (numValue !== null && !isNaN(numValue)) {
                          updateProperty('order', numValue)
                        } else {
                          updateProperty('order', null)
                          setDisplayOrderValue('')
                        }
                      }}
                      placeholder='e.g., 1, 2, 3'
                    />
                    <div css={css`
                      font-size: 0.75rem;
                      color: var(--dark-400);
                      margin-top: 0.25rem;
                      line-height: 1.4;
                    `}>
                      {getI18nMessage('displayOrderDescription')}
                    </div>
                  </SettingRow>
                </SettingSection>
                )}
              </React.Fragment>
            )}
            {/* r025.060: Hide query config sections for spatial-only layers */}
            {!currentItem.spatialOnly && (
              <React.Fragment>
                <AttributeFilterSetting
                  key={`${queryItem.configId}_attr`}
                  queryItem={queryItem}
                  onPropertyChanged={updateProperty}
                  onQueryItemChanged={updateItem}
                />
                <SpatialFilterSetting
                  key={`${queryItem.configId}_spatial`}
                  queryItem={queryItem}
                  onPropertyChanged={updateProperty}
                  handleStageChange={handleStageChangeInSpatialFilter}
                />
              </React.Fragment>
            )}
            <ResultsSetting key={`${queryItem.configId}_result`} widgetId={widgetId} queryItem={queryItem} onPropertyChanged={updateProperty} onQueryItemChanged={updateItem} />
          </React.Fragment>
        )}
      </div>
    </div>
  )
}
