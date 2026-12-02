import { MEMBER_IDS, type MemberId } from './group'

/**
 * Pure ledger math shared by the LiveStore materializers, the optimized SQL path
 * and the unoptimized JS path. Sharing it is what guarantees both query modes
 * produce identical financial results.
 */

export type Share = { memberId: string; shareMinor: number }

/**
 * Equal split in integer paise. The remainder is distributed one paisa at a time
 * to participants in canonical member order, so the shares always sum to the total.
 */
export const splitEqually = (amountMinor: number, participantIds: readonly string[]): Share[] => {
  const n = participantIds.length
  if (n === 0) return []
  const base = Math.floor(amountMinor / n)
  const remainder = amountMinor - base * n
  return participantIds.map((memberId, i) => ({ memberId, shareMinor: base + (i < remainder ? 1 : 0) }))
}

export type MemberBalance = {
  memberId: MemberId
  paidMinor: number
  owedMinor: number
  /** Positive: the group owes this member. Negative: this member owes the group. */
  netMinor: number
}

export type BalanceInputs = {
  paid: Record<string, number>
  owed: Record<string, number>
  settlementsSent: Record<string, number>
  settlementsReceived: Record<string, number>
}

export const emptyBalanceInputs = (): BalanceInputs => ({ paid: {}, owed: {}, settlementsSent: {}, settlementsReceived: {} })

export const computeBalances = (inputs: BalanceInputs): MemberBalance[] =>
  MEMBER_IDS.map((memberId) => {
    const paidMinor = inputs.paid[memberId] ?? 0
    const owedMinor = inputs.owed[memberId] ?? 0
    const sent = inputs.settlementsSent[memberId] ?? 0
    const received = inputs.settlementsReceived[memberId] ?? 0
    return { memberId, paidMinor, owedMinor, netMinor: paidMinor - owedMinor + sent - received }
  })

export type SettlementSuggestion = { fromMemberId: MemberId; toMemberId: MemberId; amountMinor: number }

/** Greedy minimum-transfer plan. Deterministic: ties resolve by canonical member order. */
export const suggestSettlements = (balances: readonly MemberBalance[]): SettlementSuggestion[] => {
  const debtors = balances
    .filter((b) => b.netMinor < 0)
    .map((b) => ({ id: b.memberId, amount: -b.netMinor }))
    .sort((a, b) => b.amount - a.amount)
  const creditors = balances
    .filter((b) => b.netMinor > 0)
    .map((b) => ({ id: b.memberId, amount: b.netMinor }))
    .sort((a, b) => b.amount - a.amount)

  const result: SettlementSuggestion[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]!
    const creditor = creditors[j]!
    const amount = Math.min(debtor.amount, creditor.amount)
    if (amount > 0) result.push({ fromMemberId: debtor.id, toMemberId: creditor.id, amountMinor: amount })
    debtor.amount -= amount
    creditor.amount -= amount
    if (debtor.amount === 0) i++
    if (creditor.amount === 0) j++
  }
  return result
}

export type CategoryTotal = { category: string; totalMinor: number; count: number }

export type RecentExpense = {
  id: string
  title: string
  category: string
  amountMinor: number
  paidBy: string
  participantCount: number
  createdAt: number
}

/** The view model rendered by the dashboard. Both query modes must produce exactly this. */
export type DashboardModel = {
  totalMinor: number
  expenseCount: number
  balances: MemberBalance[]
  settlements: SettlementSuggestion[]
  categories: CategoryTotal[]
  recent: RecentExpense[]
}

export const RECENT_LIMIT = 20

/** Category ordering shared by both modes: biggest spend first, then id for stable ties. */
export const compareCategories = (a: CategoryTotal, b: CategoryTotal) =>
  b.totalMinor - a.totalMinor || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0)

/** Recent ordering shared by both modes: newest first, then id descending. */
export const compareRecent = (a: { createdAt: number; id: string }, b: { createdAt: number; id: string }) =>
  b.createdAt - a.createdAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)

/** Stable fingerprint used by the benchmark to assert both modes agree. */
export const fingerprintModel = (m: DashboardModel): string =>
  JSON.stringify([
    m.totalMinor,
    m.expenseCount,
    m.balances.map((b) => [b.memberId, b.paidMinor, b.owedMinor, b.netMinor]),
    m.settlements.map((s) => [s.fromMemberId, s.toMemberId, s.amountMinor]),
    m.categories.map((c) => [c.category, c.totalMinor, c.count]),
    m.recent.map((r) => [r.id, r.amountMinor, r.participantCount]),
  ])
