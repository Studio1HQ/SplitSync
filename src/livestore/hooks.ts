import { useMemo } from 'react'

import type { DashboardModel } from '../domain/ledger'
import { traceSync } from '../instrumentation'
import {
  allExpenses$,
  allSettlements$,
  balanceInputs$,
  buildOptimizedModel,
  buildUnoptimizedModel,
  categoryTotals$,
  recentExpenses$,
  totals$,
} from './queries'
import type { AppStore } from './store'

/**
 * Reactive dashboard models. `store.useQuery` subscribes the component to a live
 * query; when a commit touches the underlying tables LiveStore re-runs it and the
 * component re-renders. No manual refresh, no extra state library.
 *
 * Each mode is its own hook (and is mounted by its own component) so switching
 * modes swaps the actual subscriptions, not just the rendering.
 */

export const useOptimizedModel = (store: AppStore): DashboardModel => {
  const totals = store.useQuery(totals$)
  const categories = store.useQuery(categoryTotals$)
  const balanceInputs = store.useQuery(balanceInputs$)
  const recent = store.useQuery(recentExpenses$)

  return useMemo(
    () =>
      traceSync('balance_calculation', { query_mode: 'optimized', expense_count: totals.expenseCount, source: 'ui' }, () =>
        buildOptimizedModel({ totals, categories, balanceInputs, recent }),
      ).result,
    [totals, categories, balanceInputs, recent],
  )
}

export const useUnoptimizedModel = (store: AppStore): DashboardModel => {
  const expenses = store.useQuery(allExpenses$)
  const settlements = store.useQuery(allSettlements$)

  return useMemo(
    () =>
      traceSync('balance_calculation', { query_mode: 'unoptimized', stored_rows: expenses.length, source: 'ui' }, () =>
        buildUnoptimizedModel(expenses, settlements),
      ).result,
    [expenses, settlements],
  )
}
