/** @jsx jsx */
import {
  React,
  jsx,
  css,
  Immutable,
  type UseDataSource,
  DataSourceManager,
  AllDataSourceTypes,
  type SubtypeSublayerDataSource,
  type SubtypeGroupLayerDataSource,
  type ImmutableArray,
  type SceneLayerDataSource,
  type FeatureLayerDataSource
} from 'jimu-core'
import { type AllWidgetSettingProps, type SettingChangeFunction, getAppConfigAction } from 'jimu-for-builder'
import {
  DataSourceRemoveWarningPopup,
  DataSourceRemoveWaringReason,
  dataComponentsUtils
} from 'jimu-ui/advanced/data-source-selector'
import { Button, NumericInput, Select, Switch, TextArea, TextInput, defaultMessages as jimuUIDefaultMessages } from 'jimu-ui'
import { ThemeColorPicker } from 'jimu-ui/basic/color-picker'
import { SettingRow, SettingSection, DirectionSelector, MapWidgetSelector } from 'jimu-ui/advanced/setting-components'
import { type IMConfig, type QueryArrangeType, type QueryItemType, PagingType, ListDirection, FieldsType } from '../config'
import defaultMessages from './translations/default'
// r028.134: runtime defaults reused as tab-help placeholders so admins see the text they are replacing
import runtimeMessages from '../runtime/translations/default'
// Inlined from shared-code/mapsimple-common to avoid SystemJS load failure in builder settings context
type GetI18nMessageType = (id: string, options?: { messages?: any, values?: any }) => string
function createGetI18nMessage (options: { intl: any, defaultMessages?: any }) {
  const { intl, defaultMessages = {} } = options || {}
  const getI18nMessage: GetI18nMessageType = (id, options) => {
    const { messages, values } = options || {}
    return intl.formatMessage({ id, defaultMessage: (messages || defaultMessages)[id] }, values)
  }
  return getI18nMessage
}
import type { ValueManSetByKeyType } from './setting-config'
import { getOutputJsonOriginDs } from './setting-utils'
import { QueryItemList } from './query-item-list'
import { Arrangement } from './arrangement'
import { RebindTool } from './rebind-tool'
import { TextCaseCheckAll } from './text-case-check-all'
import { DsConflictGuard } from './ds-conflict-guard'

export interface State {
  showRemoveQueryItemWarning: boolean
  indexOfQueryItemToRemove: number
  dsToRemove: string
}

const messages = Object.assign({}, defaultMessages, jimuUIDefaultMessages)

function getQueryOfSubtypeSublayer (ds: SubtypeSublayerDataSource) {
  const mainDs = ds.getMainDataSource()
  const subtypeField = (mainDs.parentDataSource as SubtypeGroupLayerDataSource).getSubtypeField()
  return {
    where: {
      logicalOperator: 'AND',
      parts: [
        {
          jimuFieldName: subtypeField,
          operator: 'NUMBER_OPERATOR_IS',
          type: 'SINGLE',
          valueOptions: {
            inputEditor: 'SIMPLE_SELECT',
            isValid: true,
            value: [{
              value: ds.getSubtypeCode(),
              label: ds.getLabel()
            }]
          }
        }
      ]
    }
  }
}

export default class Setting extends React.PureComponent<AllWidgetSettingProps<IMConfig>, State> {
  getI18nMessage = createGetI18nMessage({ intl: this.props.intl, defaultMessages: messages })

  constructor (props) {
    super(props)
    this.state = {
      showRemoveQueryItemWarning: false,
      indexOfQueryItemToRemove: -1,
      dsToRemove: null
    }
  }

  updateWidgetJson: SettingChangeFunction = (...args) => {
    const [changedWidgetJson, ...restArgs] = args
    const widgetJson = Object.assign({ id: this.props.id, ...changedWidgetJson })
    this.props.onSettingChange(widgetJson, ...restArgs)
  }

  updateConfigForOptions = (...setByKeyPairs: ValueManSetByKeyType[]) => {
    let allDataSources = null
    const config = setByKeyPairs.reduce((config, [key, value, options]) => {
      if (key === 'queryItems' && options?.dsUpdateRequired) {
        allDataSources = this.getAllDataSources(value)
      }
      return config.set(key, value)
    }, this.props.config)
    if (allDataSources) {
      this.updateWidgetJson(
        {
          config,
          useDataSources: Object.values(allDataSources.useDataSourceMap)
        },
        allDataSources.outputDataSources
      )
    } else {
      this.updateWidgetJson({ config })
    }
  }

  handleArrangeTypeChange = (arrangeType: QueryArrangeType) => {
    this.props.onSettingChange({
      id: this.props.id,
      config: this.props.config.set('arrangeType', arrangeType)
    })
  }

  handleArrangeWrapChange = (arrangeWrap: boolean) => {
    this.props.onSettingChange({
      id: this.props.id,
      config: this.props.config.set('arrangeWrap', arrangeWrap)
    })
  }

  handleResultDirectionChange = (vertical: boolean) => {
    this.props.onSettingChange({
      id: this.props.id,
      config: this.props.config.set('resultListDirection', vertical ? ListDirection.Vertical : ListDirection.Horizontal)
    })
  }



  tryRemoveQueryItem = (index: number) => {
    const queryItems = this.props.config.queryItems
    const currentQueryItem = queryItems[index]
    const appConfig = getAppConfigAction().appConfig
    const relatedWidgets = dataComponentsUtils.getWidgetsUsingDsOrItsDescendantDss(
      currentQueryItem.outputDataSourceId,
      appConfig.widgets
    )

    if (relatedWidgets.length === 0) {
      this.doRemoveQueryItem(index, true)
    } else {
      this.setState({
        showRemoveQueryItemWarning: true,
        indexOfQueryItemToRemove: index,
        dsToRemove: currentQueryItem.outputDataSourceId
      })
    }
  }

  beforeRemovingDataSource = () => {
    this.doRemoveQueryItem(this.state.indexOfQueryItemToRemove)
  }

  doRemoveQueryItem = (index: number, dsUpdateRequired = false) => {
    const configOptions = { dsUpdateRequired }
    const queryItems = this.props.config.queryItems.asMutable({ deep: true })
    const removedItem = queryItems[index]
    queryItems.splice(index, 1)

    // If removed item was spatial result default, reassign to first remaining query for same layer
    if (removedItem?.isSpatialResultDefault && removedItem.useDataSource?.dataSourceId) {
      const dsId = removedItem.useDataSource.dataSourceId
      const replacement = queryItems.find(item => item.useDataSource?.dataSourceId === dsId)
      if (replacement) {
        replacement.isSpatialResultDefault = true
      }
    }

    this.updateConfigForOptions(['queryItems', queryItems, configOptions])
  }

  afterRemovingDataSource = () => {
    this.setState({
      showRemoveQueryItemWarning: false,
      indexOfQueryItemToRemove: -1,
      dsToRemove: null
    })
  }

  addQueryItem = (queryItem) => {
    const existingItems = this.props.config.queryItems ?? Immutable([])
    const dsId = queryItem.useDataSource?.dataSourceId

    // Auto-set as spatial result default if no other query for this layer has it
    if (dsId) {
      const hasExistingDefault = existingItems.some(item =>
        item.useDataSource?.dataSourceId === dsId && item.isSpatialResultDefault
      )
      if (!hasExistingDefault) {
        queryItem = queryItem.set
          ? queryItem.set('isSpatialResultDefault', true)
          : { ...queryItem, isSpatialResultDefault: true }
      }
    }

    this.updateQueryItem(existingItems.length, queryItem, true)
  }

  updateQueryItem = (index: number, queryItem, dsUpdateRequired = false) => {
    let queryItems: ImmutableArray<QueryItemType> = this.props.config.queryItems ?? Immutable([])
    queryItems = Immutable.set(queryItems, index, queryItem)

    // Enforce: only one isSpatialResultDefault per layer (dataSourceId)
    if (queryItem.isSpatialResultDefault) {
      const dsId = queryItem.useDataSource?.dataSourceId
      if (dsId) {
        const mutableItems = queryItems.asMutable({ deep: true })
        mutableItems.forEach((item, i) => {
          if (i !== index && item.useDataSource?.dataSourceId === dsId && item.isSpatialResultDefault) {
            item.isSpatialResultDefault = false
          }
        })
        queryItems = Immutable(mutableItems)
      }
    }

    this.updateConfigForOptions(['queryItems', queryItems, { dsUpdateRequired }])
  }

  reOrderQueryItems = (queryItems) => {
    this.updateConfigForOptions(['queryItems', queryItems])
  }

  getAllDataSources = (queryItems: QueryItemType[]) => {
    const dsUseFields: { [dsId: string]: Set<string> } = {}
    const dsMap = Immutable(queryItems)
      .asMutable({ deep: true })
      .reduce(
        (currentDsMap, queryItem) => {
          // add useDataSource
          // note: one data source may be used by multiple query items
          const sources = [queryItem.useDataSource, ...queryItem.spatialRelationUseDataSources]
          sources.forEach((useDs: UseDataSource) => {
            const dsId = useDs.dataSourceId
            currentDsMap.useDataSourceMap[dsId] = currentDsMap.useDataSourceMap[dsId] || useDs
            // const resultDisplayFields = useDs.
            const sortOptions = (queryItem.sortOptions || []).filter((i) => i.jimuFieldName)
            const sortFields = sortOptions.map((i) => i.jimuFieldName)
            // fields used in resultTitleExpression
            // r026.002: Support both {{field}} (new) and {field} (legacy) syntax
            const reg = /\{\{(\w+)(?:\|[^}]*)?\}\}|\{(\w+)\}/g
            const fields = queryItem.resultTitleExpression?.match(reg)
            const titleFields = []
            if (fields?.length > 0) {
              const dataSource = DataSourceManager.getInstance().getDataSource(dsId)
              const schemaFields = dataSource?.getSchema()?.fields ?? {}
              fields.forEach(field => { // like "{{NAME}}" or "{NAME}"
                // Strip braces: {{NAME}} → NAME, {{NAME | filter}} → NAME, {NAME} → NAME
                const fieldName = field.replace(/^\{\{|\}\}$|\{|\}|\|.*$/g, '').trim()
                if (schemaFields[fieldName]) {
                  titleFields.push(fieldName)
                }
              })
            }
            const alreadyUsedFields = dsUseFields[dsId] ?? new Set()
            currentDsMap.useDataSourceMap[dsId].fields = Array.from(
              new Set([
                ...(Array.from(alreadyUsedFields)),
                ...(useDs.fields || []),
                ...(titleFields),
                ...(queryItem.resultFieldsType === FieldsType.SelectAttributes && queryItem.resultDisplayFields ? queryItem.resultDisplayFields : []),
                ...(sortFields)
              ])
            )
            dsUseFields[dsId] = currentDsMap.useDataSourceMap[dsId].fields

            if (queryItem.resultFieldsType !== FieldsType.SelectAttributes) {
              currentDsMap.useDataSourceMap[dsId].useFieldsInPopupInfo = true
            }
          })
          // add outputDataSource
          const originDs = DataSourceManager.getInstance().getDataSource(queryItem.useDataSource?.dataSourceId) as
            | FeatureLayerDataSource
            | SceneLayerDataSource
          if (originDs) {
            const originDataSourceJson = getOutputJsonOriginDs(originDs)?.getDataSourceJson()
            const outputDataSourceJson = {
              id: queryItem.outputDataSourceId,
              label: this.getI18nMessage('outputDsLabel', { values: { label: queryItem.name } }),
              type: originDataSourceJson?.type === AllDataSourceTypes.SubtypeSublayer ? AllDataSourceTypes.FeatureLayer : originDataSourceJson?.type,
              geometryType: originDataSourceJson?.geometryType,
              url: originDataSourceJson?.url,
              itemId: originDataSourceJson?.itemId,
              portalUrl: originDataSourceJson?.portalUrl,
              originDataSources: [queryItem.useDataSource],
              layerId: originDataSourceJson?.layerId,
              isDataInDataSourceInstance: originDataSourceJson?.isDataInDataSourceInstance,
              query: originDataSourceJson?.type === AllDataSourceTypes.SubtypeSublayer ? getQueryOfSubtypeSublayer(originDs as any) : null
            }
            currentDsMap.outputDataSources.push(outputDataSourceJson)
          }
          return currentDsMap
        },
        { useDataSourceMap: {}, outputDataSources: [] }
      )
    return dsMap
  }

  hideRemovePopup = () => {
    this.setState({ showRemoveQueryItemWarning: false })
  }

  render () {
    const { config } = this.props
    // use the first item's direction if it doesn't exist in the config
    let { resultListDirection } = config
    if (!resultListDirection) {
      resultListDirection = config.queryItems?.[0]?.resultListDirection ?? ListDirection.Vertical
    }
    return (
      <div className='jimu-widget-setting setting-query__setting-content h-100'>
        {this.props.config.queryItems?.length > 0 && (
          <DsConflictGuard
            widgetId={this.props.id}
            queryItems={this.props.config.queryItems}
            updateConfigForOptions={this.updateConfigForOptions}
          />
        )}
        <QueryItemList
          widgetId={this.props.id}
          arrangeType={this.props.config.arrangeType}
          queryItems={this.props.config.queryItems}
          onNewQueryItemAdded={this.addQueryItem}
          onQueryItemRemoved={this.tryRemoveQueryItem}
          onQueryItemChanged={this.updateQueryItem}
          onOrderChanged={this.reOrderQueryItems}
        />
        {/* r028.171: how many queries have no saved text case mode, and Check all queries */}
        {this.props.config.queryItems.length > 0 && (
          <TextCaseCheckAll
            widgetId={this.props.id}
            queryItems={this.props.config.queryItems}
            updateConfigForOptions={this.updateConfigForOptions}
          />
        )}
        {this.props.config.queryItems.length > 0 && (
          <RebindTool
            widgetId={this.props.id}
            queryItems={this.props.config.queryItems}
            updateConfigForOptions={this.updateConfigForOptions}
          />
        )}
        {this.props.config.queryItems.length > 0 && !this.props.controllerWidgetId && (
          <Arrangement
            arrangeType={config.arrangeType}
            arrangeWrap={config.arrangeWrap}
            onArrangeTypeChanged={this.handleArrangeTypeChange}
            onArrangeWrapChanged={this.handleArrangeWrapChange}
          />
        )}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('displayOptions')} title={this.getI18nMessage('displayOptions')}>
            <SettingRow label={this.getI18nMessage('showHeader')}>
              <Switch
                checked={config.showHeader !== false}
                onChange={(e) => {
                  this.updateConfigForOptions(['showHeader', (e.target as HTMLInputElement).checked])
                }}
                aria-label={this.getI18nMessage('showHeader')}
              />
            </SettingRow>
          </SettingSection>
        )}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('resultStyle')} title={this.getI18nMessage('resultStyle')}>
            <SettingRow label={this.getI18nMessage('listDirection')}>
              <DirectionSelector
                aria-label={this.getI18nMessage('listDirection')}
                vertical={resultListDirection === ListDirection.Vertical}
                onChange={this.handleResultDirectionChange}
              />
            </SettingRow>
          </SettingSection>
        )}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('highlightOptions')} title={this.getI18nMessage('highlightOptions')}>
            <SettingSection role='group' title={this.getI18nMessage('selectMapForHighlight')} className='text-truncate'>
                <SettingRow>
                  <MapWidgetSelector
                    onSelect={(mapWidgetIds) => {
                      const selectedMapWidgetId = mapWidgetIds && mapWidgetIds.length > 0 ? mapWidgetIds[0] : null
                      this.updateConfigForOptions(['highlightMapWidgetId', selectedMapWidgetId])
                    }}
                    useMapWidgetIds={config.highlightMapWidgetId 
                      ? Immutable([String(config.highlightMapWidgetId)] as string[]) 
                      : undefined}
                  />
                </SettingRow>
                {!config.highlightMapWidgetId && (
                  <SettingRow>
                    <div css={css`
                      color: var(--ref-palette-red-600, #dc3545);
                      font-size: 12px;
                      line-height: 1.4;
                      padding: 4px 0;
                    `}>
                      {this.getI18nMessage('mapWidgetRequired')}
                    </div>
                  </SettingRow>
                )}
              </SettingSection>
          </SettingSection>
        )}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('graphicsSymbology')} title={this.getI18nMessage('graphicsSymbology')}>
                <SettingRow label={this.getI18nMessage('addResultsAsMapLayer')}>
                  <Switch
                    checked={config.addResultsAsMapLayer === true}
                    onChange={(e) => {
                      this.updateConfigForOptions(['addResultsAsMapLayer', e.target.checked])
                    }}
                    aria-label={this.getI18nMessage('addResultsAsMapLayer')}
                  />
                </SettingRow>
                <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
                  {this.getI18nMessage('addResultsAsMapLayerDescription')}
                </div>
                {config.addResultsAsMapLayer && (
                  <SettingRow label={this.getI18nMessage('resultsLayerTitle')} flow='wrap'>
                    <TextInput
                      value={config.resultsLayerTitle || ''}
                      placeholder={this.getI18nMessage('resultsLayerTitlePlaceholder')}
                      onChange={(e) => {
                        this.updateConfigForOptions(['resultsLayerTitle', e.target.value])
                      }}
                      aria-label={this.getI18nMessage('resultsLayerTitle')}
                    />
                  </SettingRow>
                )}
                {/* The legacy useFeatureLayerResults toggle was removed in r028.092 and
                    its config field deleted in the Path 2 removal tail (r028.102, TODO #24).
                    Path 3 (FeatureLayer) is selected when addResultsAsMapLayer === true;
                    Path 1 (GraphicsLayer, ephemeral) when false. */}
                <SettingRow label={this.getI18nMessage('fillColor')} flow='wrap'>
                  <ThemeColorPicker
                    specificTheme={this.props.theme2}
                    value={config.highlightFillColor || '#DF00FF'}
                    onChange={(color: string) => {
                      this.updateConfigForOptions(['highlightFillColor', color])
                    }}
                  />
                </SettingRow>
            
            <SettingRow label={this.getI18nMessage('fillOpacity')} flow='wrap'>
              <NumericInput
                value={config.highlightFillOpacity ?? 0.25}
                min={0}
                max={1}
                step={0.05}
                onChange={(value: number) => {
                  this.updateConfigForOptions(['highlightFillOpacity', value])
                }}
              />
            </SettingRow>
            
                <SettingRow label={this.getI18nMessage('outlineColor')} flow='wrap'>
                  <ThemeColorPicker
                    specificTheme={this.props.theme2}
                    value={config.highlightOutlineColor || '#DF00FF'}
                    onChange={(color: string) => {
                      this.updateConfigForOptions(['highlightOutlineColor', color])
                    }}
                  />
                </SettingRow>
            
            <SettingRow label={this.getI18nMessage('outlineOpacity')} flow='wrap'>
              <NumericInput
                value={config.highlightOutlineOpacity ?? 1.0}
                min={0}
                max={1}
                step={0.05}
                onChange={(value: number) => {
                  this.updateConfigForOptions(['highlightOutlineOpacity', value])
                }}
              />
            </SettingRow>
            
            <SettingRow label={this.getI18nMessage('outlineWidth')} flow='wrap'>
              <NumericInput
                value={config.highlightOutlineWidth ?? 2}
                min={1}
                max={10}
                step={1}
                onChange={(value: number) => {
                  this.updateConfigForOptions(['highlightOutlineWidth', value])
                }}
              />
            </SettingRow>
            
            <SettingRow label={this.getI18nMessage('pointMarkerSize')} flow='wrap'>
              <NumericInput
                value={config.highlightPointSize ?? 12}
                min={8}
                max={32}
                step={2}
                onChange={(value: number) => {
                  this.updateConfigForOptions(['highlightPointSize', value])
                }}
              />
            </SettingRow>
            
            <SettingRow label={this.getI18nMessage('pointOutlineWidth')} flow='wrap'>
              <NumericInput
                value={config.highlightPointOutlineWidth ?? 2}
                min={1}
                max={6}
                step={1}
                onChange={(value: number) => {
                  this.updateConfigForOptions(['highlightPointOutlineWidth', value])
                }}
              />
            </SettingRow>
            
            <SettingRow label={this.getI18nMessage('pointMarkerStyle')} flow='wrap'>
              <Select
                value={config.highlightPointStyle || 'circle'}
                onChange={(e) => {
                  this.updateConfigForOptions(['highlightPointStyle', e.target.value])
                }}
              >
                <option value='circle'>{this.getI18nMessage('styleCircle')}</option>
                <option value='square'>{this.getI18nMessage('styleSquare')}</option>
                <option value='cross'>{this.getI18nMessage('styleCross')}</option>
                <option value='x'>{this.getI18nMessage('styleX')}</option>
                <option value='diamond'>{this.getI18nMessage('styleDiamond')}</option>
              </Select>
            </SettingRow>
          </SettingSection>
        )}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('hoverPinColor')} title={this.getI18nMessage('hoverPinColor')}>
            <SettingRow label={this.getI18nMessage('showHoverPin')}>
              <Switch
                checked={config.hoverPinEnabled !== false}
                onChange={(e) => {
                  this.updateConfigForOptions(['hoverPinEnabled', e.target.checked])
                }}
                aria-label={this.getI18nMessage('showHoverPin')}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('pinColor')} flow='wrap'>
              <ThemeColorPicker
                specificTheme={this.props.theme2}
                value={config.hoverPinColor || '#EA4335'}
                onChange={(color: string) => {
                  this.updateConfigForOptions(['hoverPinColor', color])
                }}
              />
            </SettingRow>
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('hoverPinColorDescription')}
            </div>
          </SettingSection>
        )}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('hoverHighlight')} title={this.getI18nMessage('hoverHighlight')}>
            <SettingRow label={this.getI18nMessage('showHoverHighlight')}>
              <Switch
                checked={config.hoverHighlightFeature !== false}
                onChange={(e) => {
                  this.updateConfigForOptions(['hoverHighlightFeature', e.target.checked])
                }}
                aria-label={this.getI18nMessage('showHoverHighlight')}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('highlightColor')} flow='wrap'>
              <ThemeColorPicker
                specificTheme={this.props.theme2}
                value={config.hoverHighlightColor || '#EA4335'}
                onChange={(color: string) => {
                  this.updateConfigForOptions(['hoverHighlightColor', color])
                }}
              />
            </SettingRow>
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('hoverHighlightColorDescription')}
            </div>
          </SettingSection>
        )}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('tabHelpSection')} title={this.getI18nMessage('tabHelpSection')}>
            <SettingRow label={this.getI18nMessage('tabHelpEnabledLabel')}>
              <Switch
                checked={config.tabHelpEnabled !== false}
                onChange={(e) => {
                  this.updateConfigForOptions(['tabHelpEnabled', e.target.checked])
                }}
                aria-label={this.getI18nMessage('tabHelpEnabledLabel')}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('tabHelpQueryLabel')} flow='wrap'>
              <TextArea
                aria-label={this.getI18nMessage('tabHelpQueryLabel')}
                className='w-100'
                css={css`
                  background-color: var(--ref-palette-neutral-300);
                  font-family: monospace;
                  font-size: 0.85rem;
                `}
                height={80}
                value={config.tabHelpQueryText || ''}
                placeholder={runtimeMessages.tabHelpQueryDefault}
                onChange={(e) => {
                  this.updateConfigForOptions(['tabHelpQueryText', e.target.value])
                }}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('tabHelpSpatialLabel')} flow='wrap'>
              <TextArea
                aria-label={this.getI18nMessage('tabHelpSpatialLabel')}
                className='w-100'
                css={css`
                  background-color: var(--ref-palette-neutral-300);
                  font-family: monospace;
                  font-size: 0.85rem;
                `}
                height={80}
                value={config.tabHelpSpatialText || ''}
                placeholder={runtimeMessages.tabHelpSpatialDefault}
                onChange={(e) => {
                  this.updateConfigForOptions(['tabHelpSpatialText', e.target.value])
                }}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('tabHelpResultsLabel')} flow='wrap'>
              <TextArea
                aria-label={this.getI18nMessage('tabHelpResultsLabel')}
                className='w-100'
                css={css`
                  background-color: var(--ref-palette-neutral-300);
                  font-family: monospace;
                  font-size: 0.85rem;
                `}
                height={80}
                value={config.tabHelpResultsText || ''}
                placeholder={runtimeMessages.tabHelpResultsDefault}
                onChange={(e) => {
                  this.updateConfigForOptions(['tabHelpResultsText', e.target.value])
                }}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('tabHelpOperationsLabel')} flow='wrap'>
              <TextArea
                aria-label={this.getI18nMessage('tabHelpOperationsLabel')}
                className='w-100'
                css={css`
                  background-color: var(--ref-palette-neutral-300);
                  font-family: monospace;
                  font-size: 0.85rem;
                `}
                height={80}
                value={config.tabHelpOperationsText || ''}
                placeholder={runtimeMessages.tabHelpOperationsDefault}
                onChange={(e) => {
                  this.updateConfigForOptions(['tabHelpOperationsText', e.target.value])
                }}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('tabHelpDrawLabel')} flow='wrap'>
              <TextArea
                aria-label={this.getI18nMessage('tabHelpDrawLabel')}
                className='w-100'
                css={css`
                  background-color: var(--ref-palette-neutral-300);
                  font-family: monospace;
                  font-size: 0.85rem;
                `}
                height={80}
                value={config.tabHelpDrawText || ''}
                placeholder={runtimeMessages.tabHelpDrawDefault}
                onChange={(e) => {
                  this.updateConfigForOptions(['tabHelpDrawText', e.target.value])
                }}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('tabHelpBgLabel')} flow='wrap'>
              <ThemeColorPicker
                specificTheme={this.props.theme2}
                value={config.tabHelpBackgroundColor || ''}
                onChange={(color: string) => {
                  this.updateConfigForOptions(['tabHelpBackgroundColor', color])
                }}
              />
            </SettingRow>
            {config.tabHelpBackgroundColor && (
              <SettingRow>
                <Button
                  size='sm'
                  type='tertiary'
                  onClick={() => {
                    this.updateConfigForOptions(['tabHelpBackgroundColor', ''])
                  }}
                >
                  {this.getI18nMessage('tabHelpBgReset')}
                </Button>
              </SettingRow>
            )}
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('tabHelpDescription')}
              <div css={css`font-family: monospace; font-size: 0.8rem; margin-top: 4px; white-space: pre-line;`}>
                {this.getI18nMessage('tabHelpSyntax')}
              </div>
            </div>
          </SettingSection>
        )}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('spatialDrawColors')} title={this.getI18nMessage('spatialDrawColors')}>
            <SettingRow label={this.getI18nMessage('drawColor')} flow='wrap'>
              <ThemeColorPicker
                specificTheme={this.props.theme2}
                value={config.drawColor || '#32FF00'}
                onChange={(color: string) => {
                  this.updateConfigForOptions(['drawColor', color])
                }}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('bufferColor')} flow='wrap'>
              <ThemeColorPicker
                specificTheme={this.props.theme2}
                value={config.bufferColor || '#FFA500'}
                onChange={(color: string) => {
                  this.updateConfigForOptions(['bufferColor', color])
                }}
              />
            </SettingRow>
            <SettingRow label={this.getI18nMessage('spatialTabRelationships')} flow='wrap'>
              <div css={css`width: 100%; display: flex; flex-direction: column; gap: 4px; margin-top: 4px;`}>
                {[
                  { id: 'contains', label: 'Within' },
                  { id: 'intersects', label: 'Intersects' },
                  { id: 'envelope-intersects', label: 'Envelope intersects' },
                  { id: 'overlaps', label: 'Overlaps' },
                  { id: 'within', label: 'Encloses search area' },
                  { id: 'touches', label: 'Touches' },
                  { id: 'crosses', label: 'Crosses' }
                ].map(rel => {
                  const currentList: string[] = config.spatialTabRelationships
                    ? Array.from(config.spatialTabRelationships as any)
                    : []
                  const showAll = currentList.length === 0
                  const isChecked = showAll || currentList.includes(rel.id)
                  return (
                    <label key={rel.id} css={css`display: flex; align-items: center; gap: 6px; font-size: 0.8125rem; cursor: pointer;`}>
                      <input
                        type='checkbox'
                        checked={isChecked}
                        onChange={(e) => {
                          let newList: string[]
                          if (showAll) {
                            // First uncheck: keep all others, remove this one
                            newList = ['contains', 'intersects', 'envelope-intersects', 'overlaps', 'within', 'touches', 'crosses'].filter(id => id !== rel.id)
                          } else if (e.target.checked) {
                            newList = [...currentList, rel.id]
                          } else {
                            newList = currentList.filter(id => id !== rel.id)
                          }
                          // If all 7 are checked, reset to empty (show all)
                          if (newList.length >= 7) newList = []
                          // Don't allow unchecking all
                          if (newList.length === 0 && !e.target.checked) return
                          this.updateConfigForOptions(['spatialTabRelationships', newList])
                        }}
                      />
                      {rel.label}
                    </label>
                  )
                })}
              </div>
            </SettingRow>
            <div css={css`font-size: 0.75rem; margin-top: 2px; padding: 0 16px 8px; opacity: 0.7;`}>
              {this.getI18nMessage('spatialTabRelationshipsDescription')}
            </div>
          </SettingSection>
        )}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('resultClickBehavior')} title={this.getI18nMessage('resultClickBehavior')}>
            <SettingRow label={this.getI18nMessage('zoomOnResultClick')}>
              <Switch
                checked={config.zoomOnResultClick === true}
                onChange={(e) => {
                  const checked = e.target.checked
                  // r026.011: Mutually exclusive — single call to avoid stale config
                  if (checked && config.panOnResultClick === true) {
                    this.updateConfigForOptions(['zoomOnResultClick', checked], ['panOnResultClick', false])
                  } else {
                    this.updateConfigForOptions(['zoomOnResultClick', checked])
                  }
                }}
                aria-label={this.getI18nMessage('zoomOnResultClick')}
              />
            </SettingRow>
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('zoomOnResultClickDescription')}
            </div>
            <SettingRow label={this.getI18nMessage('panOnResultClick')}>
              <Switch
                checked={config.panOnResultClick === true}
                onChange={(e) => {
                  const checked = e.target.checked
                  // r026.011: Mutually exclusive — single call to avoid stale config
                  if (checked && config.zoomOnResultClick === true) {
                    this.updateConfigForOptions(['panOnResultClick', checked], ['zoomOnResultClick', false])
                  } else {
                    this.updateConfigForOptions(['panOnResultClick', checked])
                  }
                }}
                aria-label={this.getI18nMessage('panOnResultClick')}
              />
            </SettingRow>
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('panOnResultClickDescription')}
            </div>
            <SettingRow label={this.getI18nMessage('pointZoomBuffer')} flow='wrap'>
              <NumericInput
                value={config.pointZoomBufferFeet ?? 300}
                min={50}
                max={5000}
                step={50}
                onChange={(value: number) => {
                  this.updateConfigForOptions(['pointZoomBufferFeet', value])
                }}
              />
            </SettingRow>
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('pointZoomBufferDescription')}
            </div>
            <SettingRow label={this.getI18nMessage('zoomExpansionFactor')} flow='wrap'>
              <NumericInput
                value={config.zoomExpansionFactor ?? 1.2}
                min={1.0}
                step={0.1}
                onChange={(value: number) => {
                  this.updateConfigForOptions(['zoomExpansionFactor', value])
                }}
              />
            </SettingRow>
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('zoomExpansionFactorDescription')}
            </div>
            {config.addResultsAsMapLayer === true && (
              <React.Fragment>
                <SettingRow label={this.getI18nMessage('flashOnMapIdentify')}>
                  <Switch
                    checked={config.flashOnMapIdentify !== false}
                    onChange={(e) => {
                      this.updateConfigForOptions(['flashOnMapIdentify', e.target.checked])
                    }}
                    aria-label={this.getI18nMessage('flashOnMapIdentify')}
                  />
                </SettingRow>
                <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
                  {this.getI18nMessage('flashOnMapIdentifyDescription')}
                </div>
              </React.Fragment>
            )}
          </SettingSection>
        )}
        {/* r025.072: Mobile Popup Behavior */}
        {this.props.config.queryItems.length > 0 && (
          <SettingSection role='group' aria-label={this.getI18nMessage('mobilePopupBehavior')} title={this.getI18nMessage('mobilePopupBehavior')}>
            <SettingRow label={this.getI18nMessage('mobilePopupCollapsed')}>
              <Switch
                checked={config.mobilePopupCollapsed === true}
                onChange={(e) => {
                  this.updateConfigForOptions(['mobilePopupCollapsed', e.target.checked])
                }}
                aria-label={this.getI18nMessage('mobilePopupCollapsed')}
              />
            </SettingRow>
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('mobilePopupCollapsedDescription')}
            </div>
            <SettingRow label={this.getI18nMessage('mobilePopupDockPosition')}>
              <Select
                value={config.mobilePopupDockPosition || ''}
                onChange={(e) => {
                  this.updateConfigForOptions(['mobilePopupDockPosition', e.target.value])
                }}
                css={css`width: 120px;`}
                aria-label={this.getI18nMessage('mobilePopupDockPosition')}
              >
                <option value=''>{this.getI18nMessage('mobilePopupDockPositionAuto')}</option>
                <option value='top-center'>{this.getI18nMessage('mobilePopupDockPositionTop')}</option>
                <option value='bottom-center'>{this.getI18nMessage('mobilePopupDockPositionBottom')}</option>
              </Select>
            </SettingRow>
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('mobilePopupDockPositionDescription')}
            </div>
            {/* Progressive disclosure: only show hide dock button when a dock position is set */}
            {config.mobilePopupDockPosition && (
              <React.Fragment>
                <SettingRow label={this.getI18nMessage('mobilePopupHideDockButton')}>
                  <Switch
                    checked={config.mobilePopupHideDockButton === true}
                    onChange={(e) => {
                      this.updateConfigForOptions(['mobilePopupHideDockButton', e.target.checked])
                    }}
                    aria-label={this.getI18nMessage('mobilePopupHideDockButton')}
                  />
                </SettingRow>
                <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
                  {this.getI18nMessage('mobilePopupHideDockButtonDescription')}
                </div>
              </React.Fragment>
            )}
            <SettingRow label={this.getI18nMessage('mobilePopupHideActionBar')}>
              <Switch
                checked={config.mobilePopupHideActionBar === true}
                onChange={(e) => {
                  this.updateConfigForOptions(['mobilePopupHideActionBar', e.target.checked])
                }}
                aria-label={this.getI18nMessage('mobilePopupHideActionBar')}
              />
            </SettingRow>
            <div css={css`font-size: 0.875rem; margin-top: 4px; padding: 0 16px 8px; opacity: 0.8;`}>
              {this.getI18nMessage('mobilePopupHideActionBarDescription')}
            </div>
          </SettingSection>
        )}
        <DataSourceRemoveWarningPopup
          dataSourceId={this.state.dsToRemove}
          isOpen={this.state.showRemoveQueryItemWarning}
          toggle={this.hideRemovePopup}
          reason={DataSourceRemoveWaringReason.DataSourceRemoved}
          afterRemove={this.afterRemovingDataSource}
          beforeRemove={this.beforeRemovingDataSource}
        />
      </div>
    )
  }
}
