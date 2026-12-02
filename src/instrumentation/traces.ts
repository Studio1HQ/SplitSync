import { Measure, SpanStatus } from '@measuresh/react-native'

import { sanitizeAttributes, type TelemetryAttributes } from './attributes'
import { measureNow, whenMeasureReady } from './measure'

/** The custom performance traces this demo emits. */
export type TraceName =
  | 'livestore_initialization'
  | 'expense_commit'
  | 'expense_query'
  | 'balance_calculation'
  | 'reactive_update'
  | 'dataset_generation'
  | 'sync_recovery'

export type Trace = {
  /** Ends the trace, emits it to Measure and returns the measured duration in ms (sub-ms precision). */
  end: (extra?: TelemetryAttributes, status?: 'ok' | 'error') => number
}

/**
 * Starts a trace at the real operation boundary. Timing uses `performance.now()`
 * for sub-millisecond precision; the span is emitted with explicit start/end
 * timestamps, so traces started before Measure finished initialising (e.g.
 * `livestore_initialization`) are still recorded accurately.
 */
export const startTrace = (name: TraceName, attrs?: TelemetryAttributes): Trace => {
  const startEpochMs = measureNow()
  const t0 = performance.now()
  let ended = false
  return {
    end: (extra, status = 'ok') => {
      const durationMs = performance.now() - t0
      if (ended) return durationMs
      ended = true
      const endEpochMs = Math.max(startEpochMs + Math.round(durationMs), measureNow())
      const attributes = sanitizeAttributes({ ...attrs, ...extra, duration_ms: durationMs })
      whenMeasureReady(() => {
        Measure.startSpanWithTimestamp({ name, timestampMs: startEpochMs })
          .setAttributes(attributes)
          .setStatus(status === 'ok' ? SpanStatus.Ok : SpanStatus.Error)
          .end(endEpochMs)
      })
      return durationMs
    },
  }
}

/** Wraps a synchronous operation in a trace and returns its result plus duration. */
export const traceSync = <T>(name: TraceName, attrs: TelemetryAttributes, fn: () => T): { result: T; durationMs: number } => {
  const trace = startTrace(name, attrs)
  try {
    const result = fn()
    return { result, durationMs: trace.end() }
  } catch (error) {
    trace.end({ error_category: errorCategoryOf(error) }, 'error')
    throw error
  }
}

const errorCategoryOf = (error: unknown) => (error instanceof Error ? error.name : 'unknown')
