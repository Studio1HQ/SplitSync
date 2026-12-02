import { fingerprintModel, type DashboardModel } from '../domain/ledger'
import { MEMBER_IDS } from '../domain/group'
import { reportHandledError, startTrace, trackEvent, traceSync } from '../instrumentation'
import {
  allExpenses$,
  allExpensesQuery,
  allSettlements$,
  allSettlementsQuery,
  balanceInputs$,
  balanceInputsQuery,
  buildOptimizedModel,
  buildUnoptimizedModel,
  categoryTotals$,
  categoryTotalsQuery,
  recentExpenses$,
  recentExpensesQuery,
  totals$,
  totalsQuery,
} from './queries'
import { events, tables, type QueryMode } from './schema'
import type { AppStore } from './store'

/**
 * Benchmark for Experiment B. For each query mode it measures, on the real store:
 *
 *  query     – executing the mode's SQL non-reactively (store.query, no cache)
 *  balance   – turning those rows into the DashboardModel in JS
 *  commit    – store.commit of a probe expense (includes LiveStore's synchronous
 *              materialization + refresh of the currently subscribed queries)
 *  reactive  – from just before the commit until a store.subscribe callback for
 *              that mode has received the new rows AND rebuilt the model
 *
 * Every measured operation is also a Measure span (expense_query,
 * balance_calculation, expense_commit, reactive_update), so the numbers in the
 * panel and in the Measure dashboard come from the same boundaries.
 * The probe rows are created and immediately deleted again.
 */

export type ModeMetrics = {
  queryMs: number
  balanceMs: number
  commitMs: number
  reactiveMs: number
  rowsFetched: number
}

export type BenchmarkResult = {
  at: number
  expenseCount: number
  storedRows: number
  iterations: number
  resultsMatch: boolean
  optimized: ModeMetrics
  unoptimized: ModeMetrics
}

const ITERATIONS = 5
const REACTIVE_TIMEOUT_MS = 5_000

const median = (values: number[]) => {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (v.length === 0) return Number.NaN
  const mid = Math.floor(v.length / 2)
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2
}

/** Lets React flush pending renders between samples. Not part of any measurement. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 16))

const runQueries = (store: AppStore, mode: QueryMode) => {
  if (mode === 'optimized') {
    const totals = store.query({ ...totalsQuery, bindValues: {} })[0] ?? { totalMinor: 0, expenseCount: 0 }
    const categories = store.query({ ...categoryTotalsQuery, bindValues: {} })
    const balanceInputs = store.query({ ...balanceInputsQuery, bindValues: {} })
    const recent = store.query(recentExpensesQuery)
    const rows = 1 + categories.length + balanceInputs.length + recent.length
    return { rows, build: () => buildOptimizedModel({ totals, categories, balanceInputs, recent }) }
  }
  const expenses = store.query(allExpensesQuery)
  const settlements = store.query(allSettlementsQuery)
  return { rows: expenses.length + settlements.length, build: () => buildUnoptimizedModel(expenses, settlements) }
}

/** Subscribes the way the dashboard does in this mode and rebuilds the model on every update. */
const subscribeMode = (store: AppStore, mode: QueryMode, onModel: (m: DashboardModel) => void) =>
  mode === 'optimized'
    ? store.subscribe(
        balanceInputs$,
        (balanceInputs) =>
          onModel(
            buildOptimizedModel({
              totals: store.query(totals$),
              categories: store.query(categoryTotals$),
              balanceInputs,
              recent: store.query(recentExpenses$),
            }),
          ),
        { skipInitialRun: true, label: 'benchmark:optimized' },
      )
    : store.subscribe(allExpenses$, (expenses) => onModel(buildUnoptimizedModel(expenses, store.query(allSettlements$))), {
        skipInitialRun: true,
        label: 'benchmark:unoptimized',
      })

const benchmarkMode = async (store: AppStore, mode: QueryMode, expenseCount: number) => {
  const attrs = { query_mode: mode, expense_count: expenseCount, source: 'benchmark' }
  const queryMs: number[] = []
  const balanceMs: number[] = []
  const commitMs: number[] = []
  const reactiveMs: number[] = []
  let rowsFetched = 0
  let model: DashboardModel | null = null

  for (let i = 0; i < ITERATIONS; i++) {
    const q = traceSync('expense_query', attrs, () => runQueries(store, mode))
    queryMs.push(q.durationMs)
    rowsFetched = q.result.rows
    const b = traceSync('balance_calculation', attrs, q.result.build)
    balanceMs.push(b.durationMs)
    model = b.result
    await settle()
  }

  // Commit + reactive latency with a create→delete probe per iteration.
  let pending: { resolve: () => void; trace: ReturnType<typeof startTrace>; operation: string } | null = null
  const unsubscribe = subscribeMode(store, mode, () => {
    if (!pending) return
    const p = pending
    pending = null
    reactiveMs.push(p.trace.end())
    p.resolve()
  })

  const probe = async (operation: 'create' | 'delete', commit: () => void) => {
    const reacted = new Promise<void>((resolve) => {
      pending = { resolve, trace: startTrace('reactive_update', { ...attrs, operation }), operation }
    })
    commitMs.push(traceSync('expense_commit', { ...attrs, operation: `benchmark_${operation}` }, commit).durationMs)
    const timeout = new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), REACTIVE_TIMEOUT_MS))
    if ((await Promise.race([reacted, timeout])) === 'timeout' && pending) {
      ;(pending as { trace: ReturnType<typeof startTrace> }).trace.end({ timed_out: true }, 'error')
      pending = null
    }
    await settle()
  }

  try {
    for (let i = 0; i < ITERATIONS; i++) {
      const id = `bench-${mode}-${Date.now().toString(36)}-${i}`
      await probe('create', () =>
        store.commit(
          events.expenseCreated({
            id,
            title: 'Benchmark probe',
            category: 'food',
            amountMinor: 10_001,
            paidBy: MEMBER_IDS[i % MEMBER_IDS.length]!,
            participants: [...MEMBER_IDS],
            createdAt: Date.now(),
            isSeed: true,
          }),
        ),
      )
      await probe('delete', () => store.commit(events.expenseDeleted({ id, deletedAt: Date.now() })))
    }
  } finally {
    unsubscribe()
  }

  const metrics: ModeMetrics = {
    queryMs: median(queryMs),
    balanceMs: median(balanceMs),
    commitMs: median(commitMs),
    reactiveMs: median(reactiveMs),
    rowsFetched,
  }
  return { metrics, model: model! }
}

export const runBenchmark = async (store: AppStore): Promise<BenchmarkResult> => {
  try {
    const expenseCount = store.query(tables.expenses.where({ deletedAt: null }).count())
    const storedRows = store.query(tables.expenses.count())

    const unoptimized = await benchmarkMode(store, 'unoptimized', expenseCount)
    const optimized = await benchmarkMode(store, 'optimized', expenseCount)

    const result: BenchmarkResult = {
      at: Date.now(),
      expenseCount,
      storedRows,
      iterations: ITERATIONS,
      resultsMatch: fingerprintModel(optimized.model) === fingerprintModel(unoptimized.model),
      optimized: optimized.metrics,
      unoptimized: unoptimized.metrics,
    }

    store.commit(events.devPanelSet({ lastBenchmark: JSON.stringify(result) }))
    trackEvent('benchmark_completed', {
      expense_count: expenseCount,
      stored_rows: storedRows,
      iterations: ITERATIONS,
      results_match: result.resultsMatch,
      opt_query_ms: optimized.metrics.queryMs,
      unopt_query_ms: unoptimized.metrics.queryMs,
      opt_balance_ms: optimized.metrics.balanceMs,
      unopt_balance_ms: unoptimized.metrics.balanceMs,
      opt_commit_ms: optimized.metrics.commitMs,
      unopt_commit_ms: unoptimized.metrics.commitMs,
      opt_reactive_ms: optimized.metrics.reactiveMs,
      unopt_reactive_ms: unoptimized.metrics.reactiveMs,
      opt_rows_fetched: optimized.metrics.rowsFetched,
      unopt_rows_fetched: unoptimized.metrics.rowsFetched,
    })
    return result
  } catch (error) {
    reportHandledError(error, 'benchmark_failed')
    throw error
  }
}

export const parseBenchmark = (json: string | null): BenchmarkResult | null => {
  if (!json) return null
  try {
    return JSON.parse(json) as BenchmarkResult
  } catch {
    return null
  }
}
