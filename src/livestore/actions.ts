import { sortMemberIds } from '../domain/group'
import { reportHandledError, startTrace, trackEvent, traceSync, type Trace } from '../instrumentation'
import { starterExpenseEvents } from './starter-data'
import { events, tables, type QueryMode } from './schema'
import type { AppStore } from './store'

/**
 * Every write in the app goes through here: one LiveStore event per user
 * intent, wrapped in an `expense_commit` trace, followed by a privacy-safe
 * Measure event (no amounts, titles or names).
 */

export type ExpenseInput = {
  title: string
  category: string
  amountMinor: number
  paidBy: string
  participants: readonly string[]
}

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const currentMode = (store: AppStore): QueryMode => store.query(tables.devPanel.get()).queryMode

// ── reactive_update probe ───────────────────────────────────────────────────
// Started right before a user commit; ended by the dashboard in a useEffect once
// React has committed the re-render that reflects the new data.
let pendingReactiveTrace: Trace | null = null

const beginReactiveProbe = (operation: string, mode: QueryMode) => {
  pendingReactiveTrace?.end({ superseded: true })
  pendingReactiveTrace = startTrace('reactive_update', { operation, query_mode: mode, source: 'ui' })
}

/** Called by the dashboard after it rendered a new model. */
export const completeReactiveProbe = (expenseCount: number) => {
  if (!pendingReactiveTrace) return
  pendingReactiveTrace.end({ expense_count: expenseCount })
  pendingReactiveTrace = null
}

const commitTraced = (store: AppStore, operation: string, commit: () => void) => {
  const mode = currentMode(store)
  beginReactiveProbe(operation, mode)
  try {
    return traceSync('expense_commit', { operation, query_mode: mode }, commit).durationMs
  } catch (error) {
    pendingReactiveTrace = null
    reportHandledError(error, 'commit_failed', { operation })
    throw error
  }
}

// ── Expense lifecycle ───────────────────────────────────────────────────────

export const createExpense = (store: AppStore, input: ExpenseInput) => {
  const participants = sortMemberIds(input.participants)
  const id = newId('exp')
  const durationMs = commitTraced(store, 'create', () =>
    store.commit(
      events.expenseCreated({
        id,
        title: input.title.trim(),
        category: input.category,
        amountMinor: input.amountMinor,
        paidBy: input.paidBy,
        participants,
        createdAt: Date.now(),
        isSeed: false,
      }),
    ),
  )
  trackEvent('expense_created', { category: input.category, participant_count: participants.length, commit_ms: durationMs })
  return id
}

export const updateExpense = (store: AppStore, id: string, input: ExpenseInput) => {
  const participants = sortMemberIds(input.participants)
  const durationMs = commitTraced(store, 'update', () =>
    store.commit(
      events.expenseUpdated({
        id,
        title: input.title.trim(),
        category: input.category,
        amountMinor: input.amountMinor,
        paidBy: input.paidBy,
        participants,
        updatedAt: Date.now(),
      }),
    ),
  )
  trackEvent('expense_updated', { category: input.category, participant_count: participants.length, commit_ms: durationMs })
}

export const deleteExpense = (store: AppStore, id: string) => {
  const durationMs = commitTraced(store, 'delete', () => store.commit(events.expenseDeleted({ id, deletedAt: Date.now() })))
  trackEvent('expense_deleted', { commit_ms: durationMs })
}

export const recordSettlement = (store: AppStore, fromMemberId: string, toMemberId: string, amountMinor: number) => {
  const durationMs = commitTraced(store, 'settle', () =>
    store.commit(
      events.settlementRecorded({ id: newId('stl'), fromMemberId, toMemberId, amountMinor, createdAt: Date.now() }),
    ),
  )
  trackEvent('settlement_recorded', { commit_ms: durationMs })
}

// ── Dev panel ───────────────────────────────────────────────────────────────

export const setQueryMode = (store: AppStore, queryMode: QueryMode) => {
  const previous = currentMode(store)
  if (previous === queryMode) return
  store.commit(events.devPanelSet({ queryMode }))
  const expenseCount = store.query(tables.expenses.where({ deletedAt: null }).count())
  trackEvent('query_mode_changed', { from_mode: previous, to_mode: queryMode, expense_count: expenseCount })
}

/** Clears the ledger (expenses, shares, settlements) and restores the starter trip in one transaction. */
export const resetDemoData = (store: AppStore) => {
  const trace = startTrace('expense_commit', { operation: 'reset' })
  store.commit(events.demoDataReset({ resetAt: Date.now() }), ...starterExpenseEvents())
  store.commit(events.devPanelSet({ lastGeneration: null, lastBenchmark: null }))
  const durationMs = trace.end()
  trackEvent('demo_data_reset', { commit_ms: durationMs })
}
