import { Measure } from '@measuresh/react-native'

import { sanitizeAttributes, type TelemetryAttributes } from './attributes'
import { whenMeasureReady } from './measure'

/** The custom events this demo emits. Never include amounts, titles or personal data. */
export type CustomEventName =
  | 'expense_created'
  | 'expense_updated'
  | 'expense_deleted'
  | 'settlement_recorded'
  | 'dataset_generated'
  | 'benchmark_completed'
  | 'query_mode_changed'
  | 'sync_completed'
  | 'sync_failed'
  | 'demo_data_reset'

export const trackEvent = (name: CustomEventName, attributes?: TelemetryAttributes) => {
  const safe = sanitizeAttributes(attributes)
  whenMeasureReady(() => Measure.trackEvent({ name, attributes: safe }))
}

export const trackScreen = (screenName: string) => {
  whenMeasureReady(() => Measure.trackScreenView({ screenName }))
}

export type ErrorCategory = 'commit_failed' | 'benchmark_failed' | 'dataset_generation_failed' | 'sync_error' | 'demo_handled_error'

/**
 * Reports a handled error with a sanitized category. The original message is
 * replaced (it may embed SQL bind values or user input); name + stack are kept
 * so the error remains debuggable.
 */
export const reportHandledError = (error: unknown, category: ErrorCategory, attributes?: TelemetryAttributes) => {
  const safe = new Error(`[${category}]`)
  if (error instanceof Error) {
    safe.name = error.name
    if (error.stack) safe.stack = `${safe.name}: [${category}]\n${error.stack.split('\n').slice(1).join('\n')}`
  }
  const attrs = sanitizeAttributes({ ...attributes, error_category: category })
  whenMeasureReady(() => Measure.trackError({ error: safe, attributes: attrs }))
}
