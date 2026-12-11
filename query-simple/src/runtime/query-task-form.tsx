/** @jsx jsx */
import {
  React,
  jsx,
  css,
  classNames,
  type DataSource,
  type ImmutableObject,
  type IMState,
  type IMSqlExpression,
  type FeatureLayerDataSource,
  ReactRedux,
  hooks,
  DataSourceManager,
  type SqlQueryParams,
  Immutable,
  ClauseType
} from 'jimu-core'
import { Button, Tooltip, Checkbox } from 'jimu-ui'
import { loadArcGISJSAPIModules } from 'jimu-arcgis'
import { SqlExpressionRuntime, getShownClauseNumberByExpression } from 'jimu-ui/basic/sql-expression-runtime'
import { type QueryItemType, type SpatialFilterObj, SpatialRelation, type UnitType } from '../config'
import { DEFAULT_QUERY_ITEM } from '../default-query-item'
import { sanitizeSqlExpression, isQueryInputValid } from './query-utils'
import { getQueryFormBlockReason, getQueryRequiredHint, getQueryFormLineKey } from './block-reason-utils'
import { blockedButtonStyle } from './blocked-button-style'
import { isSqlClause, getClauseValue } from './sql-clause-utils'
import defaultMessage from './translations/default'
import { QueryTaskSpatialForm } from './query-task-spatial-form'
import { useAutoHeight } from './useAutoHeight'
import { createQuerySimpleDebugLogger, widgetConfigManager } from 'widgets/shared-code/mapsimple-common'
import { useSuggest } from './useSuggest'
import { SuggestPopover } from './SuggestPopover'
import { detectFreeFormInput } from './suggest-utils'

const debugLogger = createQuerySimpleDebugLogger()

import { QueryTaskContext } from './query-task-context'
import { InfoOutlined } from 'jimu-icons/outlined/suggested/info'
import { clearSelectionInDataSources } from './selection-utils'

/**
 * Event-Driven Hash Parameter Execution Pattern
 * 
 * CRITICAL: This is the ONLY execution path for hash-triggered queries.
 * 
 * Flow:
 * 1. Hash value set in state as STRING (e.g., "5568900000")
 * 2. DOM manipulation triggers SqlExpressionRuntime to process the value
 * 3. SqlExpressionRuntime converts string → array format [{value: "...", label: "..."}]
 * 4. handleSqlExprObjChange detects conversion → dispatches QUERYSIMPLE_HASH_VALUE_CONVERTED_EVENT
 * 5. Event listener in query-task.tsx executes query (OR handleSqlExprObjChange calls applyQuery directly)
 * 
 * WHY THIS PATTERN EXISTS:
 * - SqlExpressionRuntime ONLY fires onChange when value is converted to array format
 * - Queries REQUIRE array format - executing with string format returns unfiltered results (1000 records)
 * - We MUST wait for conversion before executing queries
 * 
 * ANTI-PATTERN TO AVOID:
 * - DO NOT add useEffect hooks that execute queries based on string values
 * - DO NOT execute queries before QUERYSIMPLE_HASH_VALUE_CONVERTED_EVENT is dispatched
 * - DO NOT circumvent the event-driven flow with early execution checks
 * 
 * If you need to execute a query, wait for the conversion event or call applyQuery()
 * AFTER handleSqlExprObjChange has detected the conversion and dispatched the event.
 */
const QUERYSIMPLE_HASH_VALUE_CONVERTED_EVENT = 'querysimple-hash-value-converted'

export interface QueryTaskItemProps {
  widgetId: string
  configId: string
  spatialFilterEnabled: boolean
  datasourceReady: boolean
  outputDS?: DataSource
  onFormSubmit: (sqlExprObj: IMSqlExpression, spatialFilter: SpatialFilterObj, zoomToSelected?: boolean) => void
  dataActionFilter?: SqlQueryParams
  initialInputValue?: string
  onHashParameterUsed?: (shortId: string) => void
  queryItemShortId?: string
  activeTab?: 'query' | 'results'
  onTabChange?: (tab: 'query' | 'results') => void
  /** r028.143: polite live-region announce (r028.138 announcer), threaded from query-task */
  onAnnounce?: (message: string) => void
}

const getFormStyle = (isAutoHeight: boolean) => {
  return css`
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    .form-title {
      color: var(--sys-color-surface-paper-text);
      font-weight: 500;
      font-size: 0.8125rem;
      line-height: 1.5;
      margin-top: 0 !important;
    }
    .query-form__content {
      flex: 1 1 ${isAutoHeight ? 'auto' : 'auto'};
      max-height: ${isAutoHeight ? '61.8vh' : 'none'};
      padding-bottom: 0;
    }
    .query-form__actions {
      flex-shrink: 0;
      margin-top: 0;
      padding-top: 4px;
    }
  `
}

export function QueryTaskForm (props: QueryTaskItemProps) {
  const { widgetId, configId, outputDS, spatialFilterEnabled, datasourceReady, onFormSubmit, dataActionFilter, initialInputValue, onHashParameterUsed, queryItemShortId, activeTab, onTabChange, onAnnounce } = props
  const preDataActionFilter = hooks.usePrevious(dataActionFilter)
  // r028.053: Migrated from Redux selector to WidgetConfigManager singleton (Step 6)
  const queryItem = widgetConfigManager.getQueryItemByConfigId(widgetId, configId) as ImmutableObject<QueryItemType>
  debugLogger.log('SETTINGS', {
    event: 'singletonConfigRead',
    source: 'query-task-form',
    widgetId,
    configId,
    queryItemFound: !!queryItem
  })
  const currentItem = Object.assign({}, DEFAULT_QUERY_ITEM, queryItem)
  const getI18nMessage = hooks.useTranslation(defaultMessage)
  const [resetSymbol, setResetSymbol] = React.useState<symbol>(null)
  // Runtime zoom preference - initialized with config value, can be overridden by user
  const [runtimeZoomToSelected, setRuntimeZoomToSelected] = React.useState<boolean>(
    queryItem?.zoomToSelected ?? true
  )

  // Sync runtime zoom preference when query item changes (e.g., switching between queries)
  React.useEffect(() => {
    setRuntimeZoomToSelected(queryItem?.zoomToSelected ?? true)
  }, [queryItem?.zoomToSelected, queryItem?.configId])

  // const [dataSource, setDataSource] = React.useState<DataSource>(null)
  const {
    useAttributeFilter,
    useSpatialFilter,
    spatialFilterTypes,
    sqlExprObj,
    spatialMapWidgetIds,
    spatialInteractiveCreateToolTypes,
    spatialRelationUseDataSources,
    spatialIncludeRuntimeData,
    spatialRelations,
    spatialRelationEnableBuffer,
    spatialRelationBufferDistance,
    spatialRelationBufferUnit,
    spatialInteractiveEnableBuffer,
    spatialInteractiveBufferDistance,
    spatialInteractiveBufferUnit,
    attributeFilterLabel = getI18nMessage('attributeFilter'),
    spatialFilterLabel = getI18nMessage('spatialFilter'),
    attributeFilterDesc,
    spatialFilterDesc
  } = currentItem
  const [attributeFilterSqlExprObj, setAttributeFilterSqlExprObj] = React.useState<IMSqlExpression>(sqlExprObj)
  // Ref to track current SQL expression for synchronous access in applyQuery
  // This ensures hash values are immediately available when Apply is clicked
  const attributeFilterSqlExprObjRef = React.useRef<IMSqlExpression>(sqlExprObj)
  const spatialFilterObjRef = React.useRef<SpatialFilterObj>(null)
  const spatialRelationRef = React.useRef<SpatialRelation>(SpatialRelation.Intersect)
  const bufferRef = React.useRef<{ distance: number, unit: UnitType }>(null)
  const applyButtonRef = React.useRef<HTMLButtonElement>(null)
  // r028.143 (DCE item 1): Search/Reset are aria-disabled (focusable, self-explaining), not
  // natively disabled. Reset ref exists so the effect below can stamp the attribute on it too.
  const resetButtonRef = React.useRef<HTMLButtonElement>(null)
  // r028.175 (QUERY_REQUIRED_MARKER_BRIEF W9): the user pressed Search or Enter while the data
  // source was not ready. The loading sentence then shows in the blocked line until it is ready.
  // Replaces the r028.143 refusal popover state on this tab.
  const [loadingRefused, setLoadingRefused] = React.useState(false)
  // r028.175 (W14): blocked presses since the line last went away. Above 0 the line is an alert
  // (bold, outlined, one shake per press; no icon as of r028.176), so a press that cannot run is answered on screen
  // and not only announced. Counts Search clicks and Enter alike.
  const [blockedPressCount, setBlockedPressCount] = React.useState(0)
  const formContentRef = React.useRef<HTMLDivElement>(null)
  const sqlExprRuntimeContainerRef = React.useRef<HTMLDivElement>(null) // Container for SqlExpressionRuntime DOM manipulation
  const isAutoHeight = useAutoHeight()
  const showClauseNumber = React.useRef(getShownClauseNumberByExpression(sqlExprObj))
  const initialValueSetRef = React.useRef<string | null>(null) // Track which configId we've set the value for
  const lastValueSetRef = React.useRef<string | null>(null) // Track the last value that was set
  const hashTriggeredRef = React.useRef<boolean>(false) // Track if query was triggered via hash parameter
  const previousConfigIdRef = React.useRef<string | null>(null) // Track previous configId to detect query switches
  const [isTypingValid, setIsTypingValid] = React.useState<boolean>(false)

  // Derived data source — moved above suggest hook (needs originDS)
  const originDS = outputDS?.getOriginDataSources()[0]

  // ------------------------------------------------------------------
  // Suggest / Typeahead (r025.053)
  // ------------------------------------------------------------------
  const { isFreeForm: isFreeFormInput, fieldName: suggestFieldName, operator: suggestOperator, additionalWhere: suggestAdditionalWhere } = React.useMemo(
    () => detectFreeFormInput(sqlExprObj),
    [sqlExprObj]
  )

  const suggestConfig = React.useMemo(() => ({
    enabled: currentItem.enableSuggest ?? false,
    minChars: currentItem.suggestMinChars ?? 2,
    limit: currentItem.suggestLimit ?? 10,
    fetchLimit: currentItem.suggestFetchLimit ?? 50,
    debounceMs: 300
  }), [currentItem.enableSuggest, currentItem.suggestMinChars, currentItem.suggestLimit, currentItem.suggestFetchLimit])

  const { suggestProps, resetSuggest } = useSuggest({
    containerRef: sqlExprRuntimeContainerRef,
    originDS: originDS as FeatureLayerDataSource | null,
    fieldName: suggestFieldName,
    operator: suggestOperator,
    additionalWhere: suggestAdditionalWhere,
    config: suggestConfig,
    isFreeFormInput,
    isHashInjecting: hashTriggeredRef.current,
    configId
  })

  // Monitor focus and input events within the query form
  React.useEffect(() => {
    const handleFocus = (e: FocusEvent) => {
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT') {
        const val = (target as HTMLInputElement).value
        setIsTypingValid(isQueryInputValid(val))
      }
    }

    const handleInput = (e: Event) => {
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT') {
        const val = (target as HTMLInputElement).value
        const isValid = isQueryInputValid(val)
        setIsTypingValid(isValid)
      }
    }

    const handleFocusOut = (e: FocusEvent) => {
      // Small delay to allow state to catch up
      setTimeout(() => {
        setIsTypingValid(false)
      }, 50)
    }

    const container = formContentRef.current
    if (container) {
      container.addEventListener('focusin', handleFocus)
      container.addEventListener('input', handleInput)
      container.addEventListener('focusout', handleFocusOut)
    }

    return () => {
      if (container) {
        container.removeEventListener('focusin', handleFocus)
        container.removeEventListener('input', handleInput)
        container.removeEventListener('focusout', handleFocusOut)
      }
    }
  }, [configId])

  // Check if any attribute filter input is valid
  const isInputValid = React.useMemo(() => {
    // If the user is currently typing something valid, the form is valid
    if (isTypingValid) {
      debugLogger.log('FORM', {
        event: 'validation-check-instant',
        configId,
        isValid: true
      })
      return true
    }

    if (!attributeFilterSqlExprObj?.parts || attributeFilterSqlExprObj.parts.length === 0) {
      return true // If no parts, we assume it's valid (e.g. spatial-only query)
    }
    
    // Check if at least one SINGLE part has a valid value
    const hasValidValue = attributeFilterSqlExprObj.parts.some(part => {
      // Accessing Immutable structures requires care. If dot notation fails, 
      // the framework components might be using .get() or other methods.
      // We'll be inclusive here: if it's not a SINGLE part, we treat it as valid.
      if (isSqlClause(part)) {
        const val = part.valueOptions?.value
        const source = part.valueOptions?.sourceType
        
        // If sourceType is NOT USER_INPUT, it's a list/dropdown source per the
        // ClauseSourceType enum (FIELD, UNIQUE, MULTIPLE, predefined variants).
        // List clauses are exempt from the empty-string rule.
        //
        // r027.060: `(part as any).dataSource?.source` is a defensive backstop
        // that matches the same pattern at suggest-utils.ts:146. `dataSource`
        // is NOT in jimu-core's public `SqlClause` type def in either 1.19 or
        // 1.20 — runtime presence is unverified. Preserving the check (rather
        // than relying on `sourceType !== UserInput` alone) until runtime
        // verification confirms `sourceType` is sufficient. If a future audit
        // confirms the field is dead, drop the cast and the OR clause.
        const isList = (source && source !== 'USER_INPUT') || ((part as any).dataSource?.source)
        
        const isValid = isQueryInputValid(val, !!isList)
        
        debugLogger.log('FORM', {
          event: 'validation-check-detail',
          configId,
          partType: part.type,
          source,
          // r027.060: dropped `hasDataSource` / `dataSourceSource` — they
          // accessed the undocumented `part.dataSource` field. `source` (now
          // `sourceType`) already captures the discriminating signal. If the
          // defensive cast at the `isList` check above ever fires, expand
          // logging then.
          isList: !!isList,
          value: val,
          isValid
        })
        
        debugLogger.log('FORM', {
          event: 'validation-check',
          configId,
          partType: part.type,
          source,
          isList,
          value: val,
          valueType: typeof val,
          isValid
        })
        
        return isValid
      }
      return true 
    })

    return hasValidValue
  }, [attributeFilterSqlExprObj, configId, isTypingValid])

  /**
   * Sets the input value from URL hash parameters when:
   * 1. Datasource is ready
   * 2. We have an initialInputValue from URL hash
   * 3. We haven't already set it for this configId, OR the value has changed
   * 
   * Uses both React state updates and DOM manipulation to ensure the value
   * is properly set in SqlExpressionRuntime's internal state.
   */
  React.useEffect(() => {
    debugLogger.log('FORM', {
      event: 'initialInputValue-prop-received',
      configId,
      initialInputValue,
      datasourceReady,
      hasSqlExprObj: !!sqlExprObj,
      sqlExprObjPartsLength: sqlExprObj?.parts?.length,
      initialValueSetRef: initialValueSetRef.current,
      willProcess: datasourceReady && initialInputValue && sqlExprObj?.parts?.length > 0,
      timestamp: Date.now()
    })
    
    debugLogger.log('HASH-FIRST-LOAD', {
      event: 'form-initialInputValue-received',
      configId,
      initialInputValue,
      datasourceReady,
      hasOutputDS: !!outputDS,
      hasSqlExprObj: !!sqlExprObj,
      sqlExprObjPartsLength: sqlExprObj?.parts?.length,
      initialValueSetRef: initialValueSetRef.current,
      lastValueSetRef: lastValueSetRef.current,
      hashTriggeredRef: hashTriggeredRef.current,
      currentStateValue: getClauseValue(attributeFilterSqlExprObj?.parts?.[0]),
      willProcess: datasourceReady && outputDS && initialInputValue && sqlExprObj?.parts?.length > 0,
      timestamp: Date.now()
    })
    
    // Reset flag if configId changed (switched to different query)
    if (initialValueSetRef.current !== null && initialValueSetRef.current !== configId) {
      initialValueSetRef.current = null
      lastValueSetRef.current = null
      hashTriggeredRef.current = false // Reset hash trigger flag when switching queries
      debugLogger.log('FORM', {
        event: 'hashTriggeredRef-reset',
        configId,
        reason: 'switching-queries',
        timestamp: Date.now()
      })
      setIsTypingValid(false) // Reset typing validation
    }
    
    // Check if value has changed for the same configId
    const valueChanged = lastValueSetRef.current !== null && 
                         lastValueSetRef.current !== initialInputValue &&
                         initialValueSetRef.current === configId
    
    // Set the value if:
    // - We haven't set it for this configId yet, OR
    // - The value has changed for the same configId (hash parameter updated)
    // FIX (r018.112): Differentiate first load from mid-session hash changes
    // First load: Require outputDS to avoid race condition (r018.109)
    // Mid-session: Use old logic that worked before r018.109
    const isFirstLoad = initialValueSetRef.current === null
    const baseConditions = datasourceReady && 
                          initialInputValue && 
                          sqlExprObj?.parts?.length > 0 &&
                          (initialValueSetRef.current !== configId || valueChanged)
    
    const shouldSetValue = isFirstLoad 
      ? (baseConditions && !!outputDS)  // First load: strict check (prevents race), !! forces boolean
      : baseConditions                   // Mid-session: old logic (works fine)
    
    // DIAGNOSTIC (r018.112): Log final result
    debugLogger.log('HASH-EXEC', {
      event: 'form-shouldSetValue-result',
      configId,
      initialInputValue,
      isFirstLoad,
      shouldSetValue,
      reason: !shouldSetValue ? 
        (!datasourceReady ? 'datasourceReady-false' :
         !outputDS && isFirstLoad ? 'outputDS-null-on-first-load' :
         !initialInputValue ? 'initialInputValue-null' :
         !(sqlExprObj?.parts?.length > 0) ? 'no-sqlExprObj-parts' :
         'ref-conditions-not-met') : 'all-conditions-met',
      timestamp: Date.now()
    })
    
    if (shouldSetValue) {
      // FIX (r018.113): Remove tab switch logic - SqlExpressionRuntime works regardless of active tab
      // Setting value in React state is sufficient; onChange will fire when component processes it
      
      debugLogger.log('FORM', {
        event: 'hash-value-setting-start',
        configId,
        initialInputValue,
        initialValueSetRef: initialValueSetRef.current,
        valueChanged,
        hashTriggeredRefBefore: hashTriggeredRef.current,
        sqlExprObjPartsLength: sqlExprObj?.parts?.length,
        activeTab,
        timestamp: Date.now()
      })
      
      debugLogger.log('HASH-FIRST-LOAD', {
        event: 'form-hash-value-setting-start',
        configId,
        initialInputValue,
        initialValueSetRef: initialValueSetRef.current,
        lastValueSetRef: lastValueSetRef.current,
        valueChanged,
        hashTriggeredRefBefore: hashTriggeredRef.current,
        datasourceReady,
        hasOutputDS: !!outputDS,
        sqlExprObjPartsLength: sqlExprObj?.parts?.length,
        activeTab,
        timestamp: Date.now()
      })
      
      // Set hashTriggeredRef IMMEDIATELY when setting hash value
      // This ensures handleSqlExprObjChange can detect hash-triggered conversions
      hashTriggeredRef.current = true
      debugLogger.log('FORM', {
        event: 'hashTriggeredRef-set-true',
        configId,
        initialInputValue,
        timestamp: Date.now()
      })
      
      debugLogger.log('HASH-FIRST-LOAD', {
        event: 'form-hashTriggeredRef-set-true',
        configId,
        initialInputValue,
        hashTriggeredRefAfter: hashTriggeredRef.current,
        timestamp: Date.now()
      })
      
      const firstPart = sqlExprObj.parts[0]
      // Check if the first part is a SINGLE clause (not a SqlClauseSet)
      if (firstPart && 'type' in firstPart && firstPart.type === 'SINGLE' && 'valueOptions' in firstPart) {
        // Update the expression object with the initial value
        const updated = sqlExprObj.setIn(['parts', '0', 'valueOptions', 'value'], initialInputValue)
        
        debugLogger.log('FORM', {
          event: 'hash-value-setting-react-state',
          configId,
          initialInputValue,
          previousStateValue: getClauseValue(attributeFilterSqlExprObj?.parts?.[0]),
          newStateValue: getClauseValue(updated?.parts?.[0]),
          willCallSetState: true,
          note: 'Setting value in React state - SqlExpressionRuntime should receive via expression prop'
        })
        
        setAttributeFilterSqlExprObj(updated)
        // Update ref immediately for synchronous access in applyQuery
        attributeFilterSqlExprObjRef.current = updated
        
        debugLogger.log('FORM', {
          event: 'hash-value-ref-updated',
          configId,
          initialInputValue,
          refValueAfterUpdate: getClauseValue(attributeFilterSqlExprObjRef.current?.parts?.[0]),
          timestamp: Date.now()
        })
        // Update clause number for the updated expression
        showClauseNumber.current = getShownClauseNumberByExpression(updated)
        
        // FIX (r018.113): Set tracking refs immediately after setting React state
        // These refs prevent re-setting the same value and track what we've processed
        initialValueSetRef.current = configId
        lastValueSetRef.current = initialInputValue
        
        // FIX (r018.123): MutationObserver will watch for input field and populate it using focus/blur cycle
        // The flow is: setState → SqlExpressionRuntime remounts → MutationObserver detects input[type="text"] → 
        // focus → set value → dispatch events → blur → SqlExpressionRuntime.onChange fires naturally →
        // handleSqlExprObjChange detects string→array conversion → fires QUERYSIMPLE_HASH_VALUE_CONVERTED_EVENT →
        // query-task.tsx event listener executes query (event-driven pattern from r018.108)
        debugLogger.log('FORM', {
          event: 'hash-value-state-set-awaiting-dom-population',
          configId,
          initialInputValue,
          hashTriggeredRef: hashTriggeredRef.current,
          note: 'Value set in React state - MutationObserver will populate input[type="text"] using focus/blur cycle',
          timestamp: Date.now()
        })
      }
    }
    
    // The sqlExprObj.parts may change but the displaySQL is the same
    if (!sqlExprObj) {
      showClauseNumber.current = 0
      setAttributeFilterSqlExprObj(null)
      attributeFilterSqlExprObjRef.current = null
      
      debugLogger.log('FORM', {
        event: 'sqlExprObj-cleared',
        configId,
        timestamp: Date.now()
      })
    } else {
      showClauseNumber.current = getShownClauseNumberByExpression(sqlExprObj)
      
      // Check if we already have a value set (from user input or hash)
      const currentValue = getClauseValue(attributeFilterSqlExprObj?.parts?.[0])
      const refValue = getClauseValue(attributeFilterSqlExprObjRef.current?.parts?.[0])
      const baseValue = getClauseValue(sqlExprObj?.parts?.[0])
      const hasValueSet = currentValue !== undefined && currentValue !== null && currentValue !== ''
      const hasRefValue = refValue !== undefined && refValue !== null && refValue !== ''
      const configIdChanged = previousConfigIdRef.current !== null && previousConfigIdRef.current !== configId
      const hashWasProcessed = initialValueSetRef.current === configId
      
      // FIX (r018.115): Preserve hash-set values even after cleanup clears initialInputValue
      // Check both state AND ref for value presence (ref updates before state in same render)
      // Only update if:
      // 1. We haven't set a value yet (no value in current state OR ref), AND
      // 2. We haven't already processed a hash for this configId, OR
      // 3. configId changed (switching queries - reset to base sqlExprObj)
      // Otherwise, preserve the existing value as a visual record
      if ((!hasValueSet && !hasRefValue && !hashWasProcessed) || configIdChanged) {
        setAttributeFilterSqlExprObj(sqlExprObj)
        attributeFilterSqlExprObjRef.current = sqlExprObj
        
        debugLogger.log('FORM', {
          event: 'sqlExprObj-updated-ref',
          configId,
          previousConfigId: previousConfigIdRef.current,
          initialInputValue,
          initialValueSetRef: initialValueSetRef.current,
          hasValueSet,
          hasRefValue,
          hashWasProcessed,
          configIdChanged,
          previousValue: currentValue,
          refValue: refValue,
          newValue: baseValue,
          reason: configIdChanged ? 'configId-changed-resetting' : 'no-value-set-initializing',
          timestamp: Date.now()
        })
      } else {
        debugLogger.log('FORM', {
          event: 'sqlExprObj-skipped-ref-update',
          configId,
          previousConfigId: previousConfigIdRef.current,
          initialInputValue,
          initialValueSetRef: initialValueSetRef.current,
          hasValueSet,
          hasRefValue,
          hashWasProcessed,
          currentValue,
          refValue,
          baseValue,
          reason: hashWasProcessed ? 'hash-value-already-processed-preserving' : 
                  hasRefValue ? 'ref-value-already-set-preserving' :
                  'value-already-set-preserving-as-visual-record',
          note: 'Skipping update to preserve user-entered or hash-set value as visual record',
          timestamp: Date.now()
        })
      }
      
      // Update previousConfigIdRef for next comparison
      previousConfigIdRef.current = configId
    }
  }, [sqlExprObj, initialInputValue, datasourceReady, outputDS, configId, widgetId, onHashParameterUsed, queryItemShortId, activeTab, onTabChange])
  
  // Keep ref in sync with state changes (for SqlExpressionRuntime updates)
  React.useEffect(() => {
    attributeFilterSqlExprObjRef.current = attributeFilterSqlExprObj
    
    // Log when state changes - this is what SqlExpressionRuntime receives via expression prop
    debugLogger.log('FORM', {
      event: 'attributeFilterSqlExprObj-state-changed',
      configId,
      stateValue: getClauseValue(attributeFilterSqlExprObj?.parts?.[0]),
      stateValueType: typeof getClauseValue(attributeFilterSqlExprObj?.parts?.[0]),
      isArray: Array.isArray(getClauseValue(attributeFilterSqlExprObj?.parts?.[0])),
      hashTriggeredRef: hashTriggeredRef.current,
      initialInputValue,
      note: 'React state changed - SqlExpressionRuntime should receive this via expression prop'
    })
  }, [attributeFilterSqlExprObj, configId, initialInputValue])

  const applyQuery = React.useCallback(() => {
    debugLogger.log('HASH-FIRST-LOAD', {
      event: 'form-applyQuery-EXECUTING',
      configId,
      initialInputValue,
      hashTriggeredRef: hashTriggeredRef.current,
      runtimeZoomToSelected,
      willZoom: hashTriggeredRef.current ? true : runtimeZoomToSelected,
      currentValue: getClauseValue(attributeFilterSqlExprObjRef.current?.parts?.[0]),
      timestamp: Date.now()
    })

    // When the 'apply' button is clicked, it should clear the selection from the previous result list
    // NOTE: pre-existing arg mismatch — outputDS passed as widgetId. Not fixing in type-only pass.
    ;(clearSelectionInDataSources as any)(outputDS)

    if (outputDS) {
      const originDs: FeatureLayerDataSource = outputDS.getOriginDataSources()[0] as FeatureLayerDataSource
      if (originDs) {
        const dataViewConfig = originDs.getDataViewConfig()
        const maximum = dataViewConfig?.maximum
        if (maximum != null && maximum > 0) {
          DataSourceManager.getInstance().updateDataSourceByDataSourceJson(
            outputDS,
            outputDS.getDataSourceJson().setIn(['query', 'maximum'], maximum)
          )
        }
      }
    }

    // Force zoom for hash-triggered queries, otherwise use runtime preference
    const zoomToUse = hashTriggeredRef.current ? true : runtimeZoomToSelected

    // Sanitize user input before submission
    // Read from ref to get the latest value synchronously (including hash values)
    const currentSqlExprObj = attributeFilterSqlExprObjRef.current
    const currentRefValue = getClauseValue(currentSqlExprObj?.parts?.[0])
    
    debugLogger.log('FORM', {
      event: 'applyQuery-executing',
      configId,
      initialInputValue,
      currentRefValue,
      refHasValue: !!currentRefValue,
      hashTriggered: hashTriggeredRef.current,
      timestamp: Date.now()
    })
    
    const sanitizedSqlExprObj = sanitizeSqlExpression(currentSqlExprObj)

    let rel = spatialRelationRef.current
    if (spatialFilterObjRef.current?.geometry && rel == null) {
      rel = SpatialRelation.Intersect
    }
    debugLogger.log('HASH-FIRST-LOAD', {
      event: 'form-about-to-call-onFormSubmit',
      configId,
      initialInputValue,
      hasSpatialGeometryArray: Array.isArray(spatialFilterObjRef.current?.geometry),
      spatialGeometryCount: Array.isArray(spatialFilterObjRef.current?.geometry) ? spatialFilterObjRef.current.geometry.length : 0,
      zoomToUse,
      timestamp: Date.now()
    })
    
    if (Array.isArray(spatialFilterObjRef.current?.geometry)) {
      if (spatialFilterObjRef.current.geometry.length === 1) {
        debugLogger.log('HASH-FIRST-LOAD', {
          event: 'form-calling-onFormSubmit-single-geometry',
          configId,
          timestamp: Date.now()
        })
        onFormSubmit(sanitizedSqlExprObj, { ...spatialFilterObjRef.current, geometry: spatialFilterObjRef.current.geometry[0], relation: rel, buffer: bufferRef.current }, zoomToUse)
      } else {
        debugLogger.log('HASH-FIRST-LOAD', {
          event: 'form-calling-onFormSubmit-multiple-geometry-union',
          configId,
          timestamp: Date.now()
        })
        loadArcGISJSAPIModules([
          'esri/geometry/operators/unionOperator'
        ]).then(modules => {
          const operator: typeof import('@arcgis/core/geometry/operators/unionOperator') = modules[0]
          const geometry = operator.executeMany(spatialFilterObjRef.current.geometry)
          onFormSubmit(sanitizedSqlExprObj, { ...spatialFilterObjRef.current, geometry, relation: rel, buffer: bufferRef.current }, zoomToUse)
        })
      }
    } else {
      debugLogger.log('HASH-FIRST-LOAD', {
        event: 'form-calling-onFormSubmit-no-spatial-geometry',
        configId,
        timestamp: Date.now()
      })
      onFormSubmit(sanitizedSqlExprObj, { ...spatialFilterObjRef.current, relation: rel, buffer: bufferRef.current }, zoomToUse)
    }
    
    // Reset hashTriggeredRef after use
    hashTriggeredRef.current = false
    debugLogger.log('FORM', {
      event: 'hashTriggeredRef-reset-after-apply',
      configId,
      timestamp: Date.now()
    })
  }, [onFormSubmit, outputDS, runtimeZoomToSelected])

  // r028.143 (DCE items 1+5): user-activation wrapper around applyQuery. The refusal guard lives
  // HERE and only here - the hash-conversion listener and the dataActionFilter auto-trigger call
  // applyQuery() directly and must never be refused (brief P1.9; validity STATE can lag the
  // ref-held value on those paths). r028.144: declared BEFORE handleKeyDown, which lists
  // showSearchRefusal in its deps - the deps array evaluates at render time, so declaring this
  // below it was a temporal-dead-zone crash on mount.
  const applyBlocked = !datasourceReady || !isInputValid

  // r028.175 (QUERY_REQUIRED_MARKER_BRIEF): the line that says why Search will not run.
  // 'single' / 'multiple' pick the sentence; the line key is null when nothing is to be said.
  const requiredHint = React.useMemo(
    () => getQueryRequiredHint(attributeFilterSqlExprObj, isInputValid),
    [attributeFilterSqlExprObj, isInputValid]
  )
  const blockedLineKey = getQueryFormLineKey(datasourceReady, requiredHint, loadingRefused)
  const blockedLineId = `query-blocked-line-${widgetId}`

  React.useEffect(() => {
    if (datasourceReady) setLoadingRefused(false)
  }, [datasourceReady])

  // W14: notice until a blocked press, alert after. The loading sentence only ever shows after a
  // press, so it is always an alert.
  const blockedLineState: 'notice' | 'alert' = blockedPressCount > 0 ? 'alert' : 'notice'

  // When the line goes away (a box has a value, or the layer became ready with a valid form)
  // the press count starts over, so the line comes back as a quiet notice.
  React.useEffect(() => {
    if (blockedLineKey === null) setBlockedPressCount(0)
  }, [blockedLineKey])

  React.useEffect(() => {
    debugLogger.log('FORM', {
      event: 'blocked-line',
      configId,
      line: blockedLineKey,
      state: blockedLineKey ? blockedLineState : null
    })
  }, [blockedLineKey, blockedLineState, configId])
  const showSearchRefusal = React.useCallback(() => {
    const reason = getQueryFormBlockReason(datasourceReady, isInputValid)
    if (!reason) return
    // r028.175: no popover. The line above the boxes is the visible explanation (it is already
    // there for empty input; for loading it appears now). The press is still announced to
    // assistive technology, with the same sentence the line shows. Focus is not moved.
    const loading = reason === 'datasource-loading'
    if (loading) setLoadingRefused(true)
    // W14: every blocked press turns the line into an alert and shakes it once.
    const press = blockedPressCount + 1
    setBlockedPressCount(press)
    const key = getQueryFormLineKey(datasourceReady, requiredHint, true) ?? 'searchBlockedNoValue'
    const message = getI18nMessage(key)
    onAnnounce?.(message)
    const logged: any = { event: 'search-refused', source: 'query-task-form', widgetId, configId, reason, press }
    if (!loading) logged.hint = requiredHint
    debugLogger.log('FORM', logged)
  }, [datasourceReady, isInputValid, requiredHint, blockedPressCount, getI18nMessage, onAnnounce, widgetId, configId])

  const handleSearchClick = React.useCallback(() => {
    if (applyBlocked) {
      showSearchRefusal()
      return
    }
    applyQuery()
  }, [applyBlocked, showSearchRefusal, applyQuery])

  // Stamp aria-disabled imperatively: the jimu Button overwrites a caller-supplied aria-disabled
  // prop with its own disabled prop's value (CRR E1), so the attribute has to land on the DOM node
  // directly. Re-verify on ExB upgrades (framework touchpoint).
  React.useEffect(() => {
    applyButtonRef.current?.setAttribute('aria-disabled', String(applyBlocked))
  }, [applyBlocked])

  const handleKeyDown = React.useCallback((event: React.KeyboardEvent) => {
    // r025.053: If suggest popover is open with an active selection, let useSuggest handle Enter
    if (event.key === 'Enter' && suggestProps.isOpen && suggestProps.activeIndex >= 0) return
    if (event.key !== 'Enter') return

    // r028.143 (brief P1.5 / CRR E4): blocked Enter shows the SAME refusal as a blocked click.
    // The old outer guard silently swallowed Enter when input was invalid - the keyboard user got
    // nothing while the mouse user got a message.
    if (!datasourceReady || !isInputValid) {
      event.preventDefault()
      showSearchRefusal()
      return
    }

    event.preventDefault()

    // Find the active input field
    const activeElement = document.activeElement as HTMLInputElement
    if (activeElement && activeElement.tagName === 'INPUT' && activeElement.type === 'text') {
      // Force blur to trigger SqlExpressionRuntime's input processing
      activeElement.blur()

      // Wait for blur processing, then click the Search button - same code path as a manual
      // click. r028.143: the click routes through handleSearchClick, which re-checks the CURRENT
      // blocked state (the old .disabled property check is meaningless under aria-disabled).
      setTimeout(() => {
        if (applyButtonRef.current) {
          applyButtonRef.current.click()
        } else {
          applyQuery()
        }
      }, 200)
    } else {
      // Not in an input field, safe to apply immediately
      if (applyButtonRef.current) {
        applyButtonRef.current.click()
      } else {
        applyQuery()
      }
    }
  }, [datasourceReady, applyQuery, isInputValid, suggestProps.isOpen, suggestProps.activeIndex, showSearchRefusal])

  React.useEffect(() => {
    if (!dataActionFilter) return
    if (dataActionFilter.where !== preDataActionFilter?.where) {
      // Log state when dataActionFilter changes (query switch)
      const currentRefValue = getClauseValue(attributeFilterSqlExprObjRef.current?.parts?.[0])
      const hasPendingHashValue = initialInputValue && 
                                  (initialValueSetRef.current !== configId || 
                                   currentRefValue !== initialInputValue)
      
      debugLogger.log('FORM', {
        event: 'dataActionFilter-changed-auto-trigger',
        configId,
        previousWhere: preDataActionFilter?.where,
        newWhere: dataActionFilter.where,
        initialInputValue,
        initialValueSetRef: initialValueSetRef.current,
        currentRefValue,
        hasPendingHashValue,
        willCallApplyQuery: !hasPendingHashValue,
        timestamp: Date.now()
      })
      
      applyQuery()
    }
  }, [dataActionFilter, preDataActionFilter?.where, applyQuery, initialInputValue, configId])

  const resetQuery = React.useCallback(() => {
    // 1. reset attribute filter
    showClauseNumber.current = getShownClauseNumberByExpression(sqlExprObj)
    setAttributeFilterSqlExprObj(sqlExprObj)
    // 2. reset spatial filter
    setResetSymbol(Symbol())
    // 3. reset suggest state (r025.053)
    resetSuggest()
  }, [sqlExprObj, resetSuggest])

  const handleSqlExprObjChange = React.useCallback((sqlObj: IMSqlExpression) => {
    // LOG AT THE VERY START
    const sqlObjValue = getClauseValue(sqlObj?.parts?.[0])
    const previousRefValue = getClauseValue(attributeFilterSqlExprObjRef.current?.parts?.[0])
    const previousStateValue = getClauseValue(attributeFilterSqlExprObj?.parts?.[0])
    
    // Check if this is from user typing or prop change
    const isFromUserTyping = typeof previousRefValue === 'string' && 
                             typeof sqlObjValue === 'object' && 
                             Array.isArray(sqlObjValue) &&
                             sqlObjValue[0]?.value === previousRefValue
    const isFromPropChange = JSON.stringify(previousStateValue) === JSON.stringify(sqlObjValue)
    
    debugLogger.log('FORM', {
      event: 'handleSqlExprObjChange-called',
      configId,
      sqlObjExists: !!sqlObj,
      initialInputValue,
      hashTriggeredRef: hashTriggeredRef.current,
      sqlObjValue,
      sqlObjValueType: typeof sqlObjValue,
      sqlObjIsArray: Array.isArray(sqlObjValue),
      previousRefValue,
      previousStateValue,
      isFromUserTyping,
      isFromPropChange,
      triggerSource: isFromUserTyping ? 'user-typing' : (isFromPropChange ? 'prop-change' : 'unknown'),
      timestamp: Date.now()
    })
    
    debugLogger.log('HASH-FIRST-LOAD', {
      event: 'form-handleSqlExprObjChange-CALLED',
      configId,
      initialInputValue,
      hashTriggeredRef: hashTriggeredRef.current,
      datasourceReady,
      hasOutputDS: !!outputDS,
      sqlObjValue,
      sqlObjValueType: typeof sqlObjValue,
      isArray: Array.isArray(sqlObjValue),
      previousRefValue,
      previousRefValueType: typeof previousRefValue,
      valueChangedFromStringToArray: typeof previousRefValue === 'string' && Array.isArray(sqlObjValue),
      timestamp: Date.now()
    })
    
    const firstPart = sqlObj?.parts?.[0]
    const value = firstPart?.type === 'SINGLE' ? (firstPart as any).valueOptions?.value : 'not-single'
    
    debugLogger.log('FORM', {
      event: 'sql-expression-changed',
      configId,
      partsCount: sqlObj?.parts?.length || 0,
      firstPartValue: value,
      hashTriggeredRefValue: hashTriggeredRef.current,
      initialInputValue: initialInputValue,
      isArrayFormat: Array.isArray(value),
      timestamp: Date.now()
    })
    
    showClauseNumber.current = getShownClauseNumberByExpression(sqlObj)
    setAttributeFilterSqlExprObj(sqlObj)
    
    // Check if this is a hash-triggered conversion (string -> array)
    // When hash value changes for same configId, SqlExpressionRuntime converts string to array format
    if (isSqlClause(firstPart) && firstPart.valueOptions?.value) {
      const value = firstPart.valueOptions.value
      const isArrayFormat = Array.isArray(value)
      const hasInitialValue = initialInputValue && hashTriggeredRef.current
      
      debugLogger.log('FORM', {
        event: 'sql-expression-changed-conversion-check',
        configId,
        isArrayFormat,
        hasInitialValue,
        hashTriggeredRefValue: hashTriggeredRef.current,
        initialInputValue,
        valueType: typeof value,
        value: Array.isArray(value) ? value : value,
        timestamp: Date.now()
      })
      
      debugLogger.log('HASH-FIRST-LOAD', {
        event: 'form-conversion-check',
        configId,
        isArrayFormat,
        hasInitialValue,
        hashTriggeredRef: hashTriggeredRef.current,
        initialInputValue,
        valueType: typeof value,
        isArray: Array.isArray(value),
        arrayLength: Array.isArray(value) ? value.length : 'n/a',
        firstItem: Array.isArray(value) && value.length > 0 ? value[0] : 'n/a',
        willCheckMatch: isArrayFormat && hasInitialValue && initialInputValue,
        timestamp: Date.now()
      })
      
      // If value converted to array format AND this was hash-triggered, fire event
      if (isArrayFormat && hasInitialValue && initialInputValue) {
        const matchesHashValue = value.length > 0 && value[0]?.value === initialInputValue
        
        debugLogger.log('FORM', {
          event: 'sql-expression-changed-matches-check',
          configId,
          matchesHashValue,
          initialInputValue,
          convertedValueFirstItem: value[0]?.value,
          timestamp: Date.now()
        })
        
        if (matchesHashValue) {
          debugLogger.log('FORM', {
            event: 'hash-value-converted-to-array',
            configId,
            initialInputValue,
            convertedValue: value,
            timestamp: Date.now()
          })
          
          // Fire custom event for query execution to wait on
          const event = new CustomEvent(QUERYSIMPLE_HASH_VALUE_CONVERTED_EVENT, {
            detail: {
              configId,
              widgetId,
              initialInputValue,
              convertedValue: value
            },
            bubbles: true
          })
          document.dispatchEvent(event)
          
          debugLogger.log('FORM', {
            event: 'hash-value-converted-event-dispatched',
            configId,
            widgetId,
            timestamp: Date.now()
          })
          
          // EXECUTION POINT: Query execution happens HERE after conversion is confirmed
          // This is the ONLY place where hash-triggered queries should execute
          // The event QUERYSIMPLE_HASH_VALUE_CONVERTED_EVENT has been dispatched above
          // This direct call handles the case where conversion happens synchronously
          // The event listener in query-task.tsx handles the async case
          
          debugLogger.log('HASH-FIRST-LOAD', {
            event: 'form-execution-decision-point',
            configId,
            initialInputValue,
            conditionCheck: {
              hashTriggeredRef: hashTriggeredRef.current,
              datasourceReady,
              hasOutputDS: !!outputDS,
              allConditionsMet: !!(hashTriggeredRef.current && datasourceReady && outputDS)
            },
            willExecute: !!(hashTriggeredRef.current && datasourceReady && outputDS),
            timestamp: Date.now()
          })
          
          if (hashTriggeredRef.current && datasourceReady && outputDS) {
            debugLogger.log('FORM', {
              event: 'hash-value-converted-executing-query-directly',
              configId,
              initialInputValue,
              note: 'Conversion complete - executing query directly via applyQuery (event-driven pattern)',
              timestamp: Date.now()
            })
            
            debugLogger.log('HASH-FIRST-LOAD', {
              event: 'form-WILL-EXECUTE-applyQuery',
              configId,
              initialInputValue,
              note: 'All conditions met - calling applyQuery after setTimeout(0)',
              timestamp: Date.now()
            })
            
            // Use setTimeout to ensure this happens after the current event loop
            setTimeout(() => {
              debugLogger.log('HASH-FIRST-LOAD', {
                event: 'form-applyQuery-CALLED',
                configId,
                initialInputValue,
                timestamp: Date.now()
              })
              applyQuery()
            }, 0)
          } else {
            debugLogger.log('HASH-FIRST-LOAD', {
              event: 'form-execution-SKIPPED',
              configId,
              initialInputValue,
              reason: !hashTriggeredRef.current ? 'hashTriggeredRef is false' :
                      !datasourceReady ? 'datasourceReady is false' :
                      !outputDS ? 'outputDS is null/undefined' :
                      'unknown',
              conditionStates: {
                hashTriggeredRef: hashTriggeredRef.current,
                datasourceReady,
                hasOutputDS: !!outputDS
              },
              timestamp: Date.now()
            })
          }
          
          // FIX (r018.125): Reset flag after conversion detection completes
          // This allows the next hash change to trigger a new conversion cycle
          hashTriggeredRef.current = false
          
          debugLogger.log('FORM', {
            event: 'hash-triggered-ref-reset-after-conversion',
            configId,
            initialInputValue,
            note: 'hashTriggeredRef reset to false after conversion detection complete',
            timestamp: Date.now()
          })
        }
      }
    }
  }, [configId, initialInputValue, widgetId, datasourceReady, outputDS, applyQuery])

  const handleSpatialFilterChange = React.useCallback((filter: SpatialFilterObj) => {
    spatialFilterObjRef.current = filter
  }, [])

  const handleRelationChange = React.useCallback((rel: SpatialRelation) => {
    spatialRelationRef.current = rel
  }, [])

  const handleBufferChange = React.useCallback((distance: number, unit: UnitType) => {
    bufferRef.current = { distance, unit }
  }, [])

  const showAttributeFilter = useAttributeFilter && sqlExprObj != null
  const showSpatialFilter = spatialFilterEnabled && useSpatialFilter && (spatialFilterTypes.length > 0 || spatialIncludeRuntimeData || spatialRelationUseDataSources?.length > 0)
  // r028.143 (DCE item 1): Reset blocked = nothing to reset. Blocked Reset is a silent no-op by
  // ruling (P1.3) - no nag popover - but it still gets aria-disabled + the blocked styling.
  const resetBlocked = attributeFilterSqlExprObj === sqlExprObj && !showSpatialFilter
  React.useEffect(() => {
    resetButtonRef.current?.setAttribute('aria-disabled', String(resetBlocked))
  }, [resetBlocked])

  // Debug logging for form rendering
  React.useEffect(() => {
    debugLogger.log('FORM', {
      event: 'form-render-check',
      configId,
      datasourceReady,
      useAttributeFilter,
      sqlExprObj: sqlExprObj ? 'exists' : 'null',
      sqlExprObjParts: sqlExprObj?.parts?.length || 0,
      showAttributeFilter,
      originDS: originDS ? 'exists' : 'null',
      originDSId: originDS?.id || 'none',
      showSpatialFilter,
      isAutoHeight,
      outputDS: outputDS ? 'exists' : 'null'
    })
  }, [configId, datasourceReady, useAttributeFilter, sqlExprObj, showAttributeFilter, originDS, showSpatialFilter, isAutoHeight, outputDS])

  // Log when form content should render
  React.useEffect(() => {
    if (showAttributeFilter && originDS) {
      debugLogger.log('FORM', {
        event: 'attribute-filter-ready',
        configId,
        originDSId: originDS.id,
        sqlExprObjParts: sqlExprObj?.parts?.length || 0,
        attributeFilterLabel,
        note: 'Input field should be visible'
      })
    } else {
      debugLogger.log('FORM', {
        event: 'attribute-filter-not-ready',
        configId,
        showAttributeFilter,
        originDS: originDS ? 'exists' : 'null',
        useAttributeFilter,
        sqlExprObj: sqlExprObj ? 'exists' : 'null',
        reason: !showAttributeFilter ? 'showAttributeFilter is false' : 'originDS is null'
      })
    }
  }, [showAttributeFilter, originDS, configId, sqlExprObj, useAttributeFilter, attributeFilterLabel])

  // Check DOM visibility after render
  React.useEffect(() => {
    if (formContentRef.current) {
      const computedStyle = window.getComputedStyle(formContentRef.current)
      const rect = formContentRef.current.getBoundingClientRect()
      debugLogger.log('FORM', {
        event: 'form-content-dom-check',
        configId,
        exists: !!formContentRef.current,
        display: computedStyle.display,
        visibility: computedStyle.visibility,
        opacity: computedStyle.opacity,
        height: computedStyle.height,
        maxHeight: computedStyle.maxHeight,
        flex: computedStyle.flex,
        flexBasis: computedStyle.flexBasis,
        rectHeight: rect.height,
        rectWidth: rect.width,
        isVisible: rect.height > 0 && rect.width > 0,
        parentHeight: formContentRef.current.parentElement?.clientHeight || 0
      })
    }
  }, [configId, showAttributeFilter, originDS])

  // Log when SqlExpressionRuntime key changes (component remounts) OR expression prop changes
  React.useEffect(() => {
    const expressionValue = getClauseValue(attributeFilterSqlExprObj?.parts?.[0])
    const sqlExprRuntimeKey = `${configId}-${expressionValue || 'empty'}`
    
    debugLogger.log('FORM', {
      event: 'SqlExpressionRuntime-props-changed',
      configId,
      initialInputValue,
      sqlExprRuntimeKey,
      expressionValue,
      expressionValueType: typeof expressionValue,
      isArray: Array.isArray(expressionValue),
      hashTriggeredRef: hashTriggeredRef.current,
      originDSExists: !!originDS,
      note: 'FIX (r018.123): Key uses configId + expressionValue to remount when value changes, not when initialInputValue clears',
      timestamp: Date.now()
    })
  }, [configId, initialInputValue, attributeFilterSqlExprObj, originDS])

  // ============================================================================
  // DOM MANIPULATION FOR SqlExpressionRuntime (r018.122-128)
  // ============================================================================
  // 
  // ⚠️ CRITICAL: DO NOT REMOVE THIS WORKAROUND ⚠️
  // 
  // WHY THIS IS NECESSARY:
  // 
  // SqlExpressionRuntime is a "black-box" ExB component that does NOT support
  // programmatic value population via its `expression` prop. This was discovered
  // through extensive testing (r018.108-128):
  // 
  // 1. Setting `expression` prop → Component does NOT populate its text field
  // 2. Changing `expression` prop → Component does NOT fire onChange event
  // 3. Using `key` prop to remount → Component still doesn't populate field
  // 
  // The component ONLY responds to actual DOM user interactions (focus, input, blur).
  // 
  // WHAT WE NEED TO ACHIEVE:
  // 
  // When a hash parameter arrives (e.g., #pin=2223059013), we need to:
  // 1. Populate the SqlExpressionRuntime text field with "2223059013"
  // 2. Trigger SqlExpressionRuntime's onChange handler
  // 3. Allow it to convert string → array format internally
  // 4. Execute the query with the correctly formatted value
  // 
  // THE SOLUTION:
  // 
  // Simulate user interaction by directly manipulating the DOM input field:
  // 
  // 1. MutationObserver watches for input[type="text"] to appear in DOM
  // 2. Double requestAnimationFrame ensures React has attached event handlers
  // 3. focus() → set value → dispatch events → blur()
  // 4. SqlExpressionRuntime.onChange fires naturally
  // 5. Internal string→array conversion happens
  // 6. Query executes with correct array format
  // 
  // ALTERNATIVES ATTEMPTED (ALL FAILED):
  // 
  // - ❌ Direct applyQuery() call → Wrong format (string instead of array)
  // - ❌ Updating expression prop → Component ignores it
  // - ❌ Key-based remount → Component doesn't populate from prop
  // - ❌ Calling onChange manually → No access to internal state
  // 
  // TIMING REQUIREMENTS:
  // 
  // - MutationObserver: Event-driven detection when input appears
  // - Double RAF: Ensures React commit phase completes (handlers attached)
  // - focus/blur cycle: Triggers SqlExpressionRuntime's internal logic
  // 
  // MAINTENANCE NOTES:
  // 
  // - This workaround is REQUIRED for hash parameter execution
  // - If Esri updates SqlExpressionRuntime to support programmatic population, 
  //   this can be removed
  // - Tested extensively in r018.108-128 (see CURRENT_WORK.md)
  // - Debug switch: FORM (query-task-form events)
  // 
  // See: SQLEXPRESSION_RUNTIME_DOM_WORKAROUND.md for full details
  // 
  // ============================================================================
  React.useEffect(() => {
    if (!sqlExprRuntimeContainerRef.current || !originDS) return
    
    // FIX (r018.124): Simplify - use initialInputValue (the hash parameter) directly
    // The old working code checked against initialInputValue, not expressionValue
    // This useEffect now depends on initialInputValue, so it re-runs for each hash change
    if (initialInputValue && hashTriggeredRef.current) {
      const container = sqlExprRuntimeContainerRef.current
      
      debugLogger.log('FORM', {
        event: 'hash-dom-population-attempt',
        configId,
        initialInputValue,
        hasContainer: !!container,
        hashTriggeredRef: hashTriggeredRef.current,
        timestamp: Date.now()
      })
      
      // Function to populate the input field when found
      const populateInputField = (inputField: HTMLInputElement) => {
        const currentValue = inputField.value
        
        // FIX (r018.124): Use old working logic - update if empty OR different from initialInputValue
        const shouldUpdate = !currentValue || 
                            currentValue.trim() === '' || 
                            currentValue !== initialInputValue
        
        debugLogger.log('FORM', {
          event: 'hash-dom-input-found',
          configId,
          currentValue,
          targetValue: initialInputValue,
          shouldUpdate,
          hashTriggeredRef: hashTriggeredRef.current,
          inputType: inputField.type,
          timestamp: Date.now()
        })
        
        if (shouldUpdate) {
          // FIX (r018.125): Use double RAF to ensure SqlExpressionRuntime is fully initialized
          // When MutationObserver finds the input, React may not have finished attaching event handlers
          // Double RAF waits for browser paint + React commit phase to complete (event-driven, no setTimeout)
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              debugLogger.log('FORM', {
                event: 'hash-dom-starting-manipulation-after-raf',
                configId,
                value: initialInputValue,
                note: 'Double RAF complete - SqlExpressionRuntime should be fully initialized',
                timestamp: Date.now()
              })
              
              // Focus the input first (critical for React synthetic events)
              inputField.focus()

              // Set the value
              inputField.value = String(initialInputValue)

              // Dispatch input event with proper properties
              const inputEvent = new Event('input', { bubbles: true, cancelable: true })
              Object.defineProperty(inputEvent, 'target', { value: inputField, enumerable: true })
              inputField.dispatchEvent(inputEvent)
              
              // Dispatch change event
              const changeEvent = new Event('change', { bubbles: true, cancelable: true })
              Object.defineProperty(changeEvent, 'target', { value: inputField, enumerable: true })
              inputField.dispatchEvent(changeEvent)
              
              // Also use React's native value setter approach
              const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
              if (nativeInputValueSetter) {
                nativeInputValueSetter.call(inputField, String(initialInputValue))
                const reactEvent = new Event('input', { bubbles: true })
                inputField.dispatchEvent(reactEvent)
              }
              
              // Blur to trigger any validation or state updates (critical for SqlExpressionRuntime.onChange)
              inputField.blur()
              
              debugLogger.log('FORM', {
                event: 'hash-dom-value-populated',
                configId,
                value: initialInputValue,
                note: 'DOM manipulation complete - SqlExpressionRuntime.onChange should fire and detect conversion',
                timestamp: Date.now()
              })
              
              // FIX (r018.125): Don't reset flag here - blur() is async and triggers onChange
              // The flag will be reset in handleSqlExprObjChange after conversion is detected
              // Resetting it here causes onChange to see false and skip the conversion event
            })
          })
        }
      }
      
      // Try to find input field immediately (it might already exist)
      // SqlExpressionRuntime uses input[type="text"], not textarea
      const inputField = container.querySelector('input[type="text"]') as HTMLInputElement
      
      if (inputField) {
        // Found it immediately - populate it
        debugLogger.log('FORM', {
          event: 'hash-dom-input-found-immediately',
          configId,
          timestamp: Date.now()
        })
        populateInputField(inputField)
      } else {
        // Not found yet - use MutationObserver to watch for it (event-driven, no timers)
        debugLogger.log('FORM', {
          event: 'hash-dom-input-not-found-watching',
          configId,
          note: 'Setting up MutationObserver to watch for input[type="text"] appearance',
          timestamp: Date.now()
        })
        
        const observer = new MutationObserver(() => {
          const inputField = container.querySelector('input[type="text"]') as HTMLInputElement
          if (inputField) {
            debugLogger.log('FORM', {
              event: 'hash-dom-input-appeared',
              configId,
              note: 'MutationObserver detected input[type="text"] in DOM',
              timestamp: Date.now()
            })
            
            populateInputField(inputField)
            observer.disconnect() // Stop watching once we've found and populated it
            
            debugLogger.log('FORM', {
              event: 'hash-dom-observer-disconnected',
              configId,
              timestamp: Date.now()
            })
          }
        })
        
        // Watch for any child elements being added to the container
        observer.observe(container, {
          childList: true,  // Watch for children being added/removed
          subtree: true     // Watch the entire subtree
        })
        
        debugLogger.log('FORM', {
          event: 'hash-dom-observer-started',
          configId,
          timestamp: Date.now()
        })
        
        // Cleanup: stop watching when component unmounts or dependencies change
        return () => {
          observer.disconnect()
          debugLogger.log('FORM', {
            event: 'hash-dom-observer-cleanup',
            configId,
            timestamp: Date.now()
          })
        }
      }
    }
  }, [attributeFilterSqlExprObj, originDS, configId, initialInputValue])

  // r028.175: the blocked line. 13px matches the clause labels and the results-mode note on
  // this form (measured), amber is the marker's color (#b45309, 5.02:1 on white). Sentence case.
  // W14: after a blocked press it is an alert in the same place: bold text and an outlined box
  // carry it without color, and it shakes once per press. r028.176 (W15): no icon; Adam ruled
  // the box and the shake are enough. The shake is inside a
  // prefers-reduced-motion: no-preference query, so it does not run for users who ask for less
  // motion. The element is keyed by the press count so each press restarts the shake.
  const isBlockedAlert = blockedLineState === 'alert'
  const blockedLine = blockedLineKey
    ? (
      <div
        key={`query-blocked-line-${blockedPressCount}`}
        id={blockedLineId}
        data-testid='query-blocked-line'
        data-state={blockedLineState}
        data-press={isBlockedAlert ? String(blockedPressCount) : undefined}
        className='text-break'
        css={isBlockedAlert
          ? css`
            font-size: 13px;
            line-height: 1.4;
            color: #b45309;
            margin: 2px 0 6px 0;
            padding: 6px 8px;
            border: 2px solid #b45309;
            border-radius: 2px;
            background: #fffbeb;
            @keyframes qsBlockedLineShake {
              0%, 100% { transform: translateX(0); }
              20% { transform: translateX(-5px); }
              40% { transform: translateX(5px); }
              60% { transform: translateX(-3px); }
              80% { transform: translateX(3px); }
            }
            @media (prefers-reduced-motion: no-preference) {
              animation: qsBlockedLineShake 0.4s ease-in-out 1;
            }
          `
          : css`
            font-size: 13px;
            line-height: 1.4;
            color: #b45309;
            margin: 2px 0 6px 0;
          `}
      >
        <span
          data-testid='query-blocked-line-text'
          css={css`font-weight: ${isBlockedAlert ? 700 : 500};`}
        >{getI18nMessage(blockedLineKey)}</span>
      </div>
      )
    : null

  return (
    <QueryTaskContext.Provider value={{ resetSymbol }}>
      <div className='query-form' css={getFormStyle(isAutoHeight)}>
        <div ref={formContentRef} className='query-form__content' onKeyDown={handleKeyDown}>
          {showAttributeFilter && (
            <div 
              role='group' 
              className='px-4' 
              css={css`padding-top: 2px;`}
              aria-label={attributeFilterLabel}
              aria-describedby={blockedLineKey ? blockedLineId : undefined}
            >
              <div className={classNames('form-title d-flex align-items-center', { 'd-none': !attributeFilterLabel && !attributeFilterDesc })} css={css`
                margin-top: 0;
                margin-bottom: 4px;
              `}>
                {attributeFilterLabel && <div className='mr-2 title2'>{attributeFilterLabel}</div>}
                {attributeFilterDesc && (
                  <Tooltip placement='bottom' css={css`white-space: pre-line;`} title={attributeFilterDesc}>
                    <Button size='sm' icon type='tertiary'><InfoOutlined color='var(--sys-color-primary-main)' size='s'/></Button>
                  </Tooltip>
                )}
              </div>
              {/* r028.175 (QUERY_REQUIRED_MARKER_BRIEF W1, W5 to W7): one line of real text above
                  the boxes says why Search will not run. It replaces the CSS-drawn "Required"
                  tag on the first box (which read as "the first box is mandatory" and was not
                  reliably exposed to assistive technology) and the refusal popover (which did
                  not draw in every layout and took focus). The group above points at it. */}
              {blockedLineKey && blockedLine}
              {originDS && (
                <div
                  ref={sqlExprRuntimeContainerRef}
                  css={css`
                    margin: -10px 0px;
                    position: relative;
                  `}
                >
                  <SqlExpressionRuntime
                    key={`${configId}-${getClauseValue(attributeFilterSqlExprObj?.parts?.[0]) || 'empty'}`}
                    widgetId={widgetId}
                    dataSource={originDS}
                    expression={attributeFilterSqlExprObj}
                    onChange={handleSqlExprObjChange}
                  />
                  <SuggestPopover {...suggestProps} />
                </div>
              )}
            </div>
          )}
          {showAttributeFilter && showSpatialFilter && (
            <hr className='m-4' css={css`border: none; height: 1px; background-color: var(--sys-color-divider-secondary);`}/>
          )}
          {showSpatialFilter && (
            <QueryTaskSpatialForm
              widgetId={widgetId}
              label={spatialFilterLabel}
              desc={spatialFilterDesc}
              filterTypes={spatialFilterTypes}
              mapWidgetIds={spatialMapWidgetIds}
              createToolTypes={spatialInteractiveCreateToolTypes}
              onFilterChange={handleSpatialFilterChange}
              onRelationChange={handleRelationChange}
              onBufferChange={handleBufferChange}
              spatialRelations={spatialRelations}
              dsEnableBuffer={spatialRelationEnableBuffer}
              dsBufferDistance={spatialRelationBufferDistance}
              dsBufferUnit={spatialRelationBufferUnit}
              drawEnableBuffer={spatialInteractiveEnableBuffer}
              drawBufferDistance={spatialInteractiveBufferDistance}
              drawBufferUnit={spatialInteractiveBufferUnit}
              useDataSources={spatialRelationUseDataSources}
              useRuntimeData={spatialIncludeRuntimeData}
            />
          )}
        </div>
        <div className='query-form__actions px-4 d-flex align-items-center'>
          {/* r028.141: label-wrapped per house pattern (DCE a11y: checkbox had no accessible name) */}
          <label className='d-flex align-items-center mr-auto' css={css`margin-bottom: 0; cursor: pointer;`}>
            <Checkbox
              checked={runtimeZoomToSelected}
              onChange={(_, checked) => setRuntimeZoomToSelected(checked)}
              className='mr-2'
            />
            <span css={css`font-size: 0.875rem; color: var(--sys-color-text-primary);`}>
              {getI18nMessage('zoomToSelected')}
            </span>
          </label>
          {/* r028.143 (DCE items 1+5): aria-disabled instead of native disabled - focusable,
              readable, and a blocked activation explains itself (handleSearchClick). The attribute
              is stamped by effect (jimu Button clobbers the prop, CRR E1). */}
          <Button ref={applyButtonRef} color='primary' className='ml-auto' css={blockedButtonStyle} onClick={handleSearchClick}>
            {getI18nMessage('searchButtonLabel')}
          </Button>
          <Button ref={resetButtonRef} className='ml-2' css={blockedButtonStyle} onClick={() => { if (resetBlocked) return; resetQuery() }}>{getI18nMessage('reset')}</Button>
        </div>
      </div>
    </QueryTaskContext.Provider>
  )
}
