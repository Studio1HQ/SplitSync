import { queryDb, Schema, sql } from '@livestore/livestore'

import {
  compareCategories,
  compareRecent,
  computeBalances,
  emptyBalanceInputs,
  RECENT_LIMIT,
  splitEqually,
  suggestSettlements,
  type CategoryTotal,
  type DashboardModel,
  type RecentExpense,
} from '../domain/ledger'
import { tables, type ExpenseRow, type SettlementRow } from './schema'

/**
 * Two ways to build the same DashboardModel:
 *
 *  OPTIMIZED   – focused reactive queries. SQLite does the aggregation (backed by
 *                indexes), JS only receives a few dozen small rows.
 *  UNOPTIMIZED – a common anti-pattern: subscribe to *every* expense row (incl.
 *                soft-deleted ones and the JSON participants column) and derive
 *                totals, categories, splits and balances in JavaScript.
 *
 * Both share the same ledger math (src/domain/ledger.ts), so results are identical.
 * Raw query inputs are exported so the benchmark can execute the exact same SQL
 * non-reactively via `store.query`.
 */

export const devPanel$ = queryDb(tables.devPanel.get(), { label: 'devPanel$' })

// ── Optimized: SQL aggregation ──────────────────────────────────────────────

const TotalsRow = Schema.Struct({ totalMinor: Schema.Number, expenseCount: Schema.Number })

export const totalsQuery = {
  query: sql`SELECT COALESCE(SUM(amountMinor), 0) AS totalMinor, COUNT(*) AS expenseCount
             FROM expenses WHERE deletedAt IS NULL`,
  schema: Schema.Array(TotalsRow),
  queriedTables: new Set(['expenses']),
}

export const totals$ = queryDb(totalsQuery, {
  label: 'totals$',
  map: (rows) => rows[0] ?? { totalMinor: 0, expenseCount: 0 },
})

const CategoryRow = Schema.Struct({ category: Schema.String, totalMinor: Schema.Number, count: Schema.Number })

export const categoryTotalsQuery = {
  query: sql`SELECT category, SUM(amountMinor) AS totalMinor, COUNT(*) AS count
             FROM expenses WHERE deletedAt IS NULL
             GROUP BY category ORDER BY totalMinor DESC, category ASC`,
  schema: Schema.Array(CategoryRow),
  queriedTables: new Set(['expenses']),
}

export const categoryTotals$ = queryDb(categoryTotalsQuery, { label: 'categoryTotals$' })

const BalanceInputRow = Schema.Struct({
  kind: Schema.Literals(['paid', 'owed', 'sent', 'received']),
  memberId: Schema.String,
  amountMinor: Schema.Number,
})

/** Everything needed for balances in one indexed, aggregated query (≤ 16 rows). */
export const balanceInputsQuery = {
  query: sql`
    SELECT 'paid' AS kind, paidBy AS memberId, SUM(amountMinor) AS amountMinor
      FROM expenses WHERE deletedAt IS NULL GROUP BY paidBy
    UNION ALL
    SELECT 'owed', memberId, SUM(shareMinor) FROM expense_shares GROUP BY memberId
    UNION ALL
    SELECT 'sent', fromMemberId, SUM(amountMinor) FROM settlements GROUP BY fromMemberId
    UNION ALL
    SELECT 'received', toMemberId, SUM(amountMinor) FROM settlements GROUP BY toMemberId`,
  schema: Schema.Array(BalanceInputRow),
  queriedTables: new Set(['expenses', 'expense_shares', 'settlements']),
}

export const balanceInputs$ = queryDb(balanceInputsQuery, { label: 'balanceInputs$' })

export const recentExpensesQuery = tables.expenses
  .select('id', 'title', 'category', 'amountMinor', 'paidBy', 'participants', 'createdAt')
  .where({ deletedAt: null })
  .orderBy([
    { col: 'createdAt', direction: 'desc' },
    { col: 'id', direction: 'desc' },
  ])
  .limit(RECENT_LIMIT)

export const recentExpenses$ = queryDb(recentExpensesQuery, { label: 'recentExpenses$' })

export type OptimizedInputs = {
  totals: { totalMinor: number; expenseCount: number }
  categories: ReadonlyArray<CategoryTotal>
  balanceInputs: ReadonlyArray<typeof BalanceInputRow.Type>
  recent: ReadonlyArray<Pick<ExpenseRow, 'id' | 'title' | 'category' | 'amountMinor' | 'paidBy' | 'participants' | 'createdAt'>>
}

/** Cheap: combines a handful of pre-aggregated rows. */
export const buildOptimizedModel = ({ totals, categories, balanceInputs, recent }: OptimizedInputs): DashboardModel => {
  const inputs = emptyBalanceInputs()
  for (const row of balanceInputs) {
    const bucket =
      row.kind === 'paid'
        ? inputs.paid
        : row.kind === 'owed'
          ? inputs.owed
          : row.kind === 'sent'
            ? inputs.settlementsSent
            : inputs.settlementsReceived
    bucket[row.memberId] = (bucket[row.memberId] ?? 0) + row.amountMinor
  }
  const balances = computeBalances(inputs)
  return {
    totalMinor: totals.totalMinor,
    expenseCount: totals.expenseCount,
    balances,
    settlements: suggestSettlements(balances),
    categories: categories.map((c) => ({ category: c.category, totalMinor: c.totalMinor, count: c.count })).sort(compareCategories),
    recent: recent.map(toRecent),
  }
}

// ── Unoptimized: fetch everything, compute in JS ────────────────────────────

/** Every column of every expense row, including soft-deleted rows. */
export const allExpensesQuery = tables.expenses
export const allExpenses$ = queryDb(allExpensesQuery, { label: 'allExpenses$ (unoptimized)' })

export const allSettlementsQuery = tables.settlements
export const allSettlements$ = queryDb(allSettlementsQuery, { label: 'allSettlements$ (unoptimized)' })

/**
 * Deliberately naive, but realistic: filters, re-splits every expense from its
 * JSON participants, accumulates with object spreads and sorts the full list
 * just to show 20 rows. No artificial delays — the cost is genuine and grows
 * with the dataset.
 */
export const buildUnoptimizedModel = (
  expenses: ReadonlyArray<ExpenseRow>,
  settlements: ReadonlyArray<SettlementRow>,
): DashboardModel => {
  const active = expenses.filter((e) => e.deletedAt === null)

  const totalMinor = active.reduce((sum, e) => sum + e.amountMinor, 0)

  const byCategory = active.reduce<Record<string, CategoryTotal>>(
    (acc, e) => ({
      ...acc,
      [e.category]: {
        category: e.category,
        totalMinor: (acc[e.category]?.totalMinor ?? 0) + e.amountMinor,
        count: (acc[e.category]?.count ?? 0) + 1,
      },
    }),
    {},
  )

  const inputs = emptyBalanceInputs()
  for (const e of active) {
    inputs.paid = { ...inputs.paid, [e.paidBy]: (inputs.paid[e.paidBy] ?? 0) + e.amountMinor }
    for (const share of splitEqually(e.amountMinor, e.participants)) {
      inputs.owed = { ...inputs.owed, [share.memberId]: (inputs.owed[share.memberId] ?? 0) + share.shareMinor }
    }
  }
  for (const s of settlements) {
    inputs.settlementsSent[s.fromMemberId] = (inputs.settlementsSent[s.fromMemberId] ?? 0) + s.amountMinor
    inputs.settlementsReceived[s.toMemberId] = (inputs.settlementsReceived[s.toMemberId] ?? 0) + s.amountMinor
  }
  const balances = computeBalances(inputs)

  const recent = [...active].sort(compareRecent).slice(0, RECENT_LIMIT).map(toRecent)

  return {
    totalMinor,
    expenseCount: active.length,
    balances,
    settlements: suggestSettlements(balances),
    categories: Object.values(byCategory).sort(compareCategories),
    recent,
  }
}

const toRecent = (e: OptimizedInputs['recent'][number]): RecentExpense => ({
  id: e.id,
  title: e.title,
  category: e.category,
  amountMinor: e.amountMinor,
  paidBy: e.paidBy,
  participantCount: e.participants.length,
  createdAt: e.createdAt,
})

/** Single-row lookup used by the edit screen. */
export const expenseByIdQuery = (id: string) => tables.expenses.where({ id }).first({ behaviour: 'undefined' })
