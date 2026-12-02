import { Events, makeSchema, Schema, SessionIdSymbol, State } from '@livestore/livestore'

import { splitEqually } from '../domain/ledger'

/**
 * SplitSync event-sourced schema.
 *
 *   events (append-only eventlog)  ──materializers──▶  SQLite state (tables below)
 *
 * Money is always integer minor units (paise). Equal-split shares are derived
 * deterministically inside the materializer, so every device that replays the
 * same events ends up with exactly the same ledger.
 */

// ── State (SQLite tables) ───────────────────────────────────────────────────

export const tables = {
  expenses: State.SQLite.table({
    name: 'expenses',
    columns: {
      id: State.SQLite.text({ primaryKey: true }),
      title: State.SQLite.text({ default: '' }),
      category: State.SQLite.text({ default: 'food' }),
      amountMinor: State.SQLite.integer({ default: 0 }),
      paidBy: State.SQLite.text({ default: '' }),
      participants: State.SQLite.json({ schema: Schema.Array(Schema.String), default: [] }),
      createdAt: State.SQLite.integer({ default: 0 }),
      updatedAt: State.SQLite.integer({ default: 0 }),
      deletedAt: State.SQLite.integer({ nullable: true }),
      isSeed: State.SQLite.boolean({ default: false }),
    },
    // Indexes that back the optimized query mode (aggregations + "recent" list).
    indexes: [
      { name: 'idx_expenses_active_recent', columns: ['deletedAt', 'createdAt'] },
      { name: 'idx_expenses_active_payer', columns: ['deletedAt', 'paidBy', 'amountMinor'] },
      { name: 'idx_expenses_active_category', columns: ['deletedAt', 'category', 'amountMinor'] },
      { name: 'idx_expenses_seed', columns: ['isSeed'] },
    ],
  }),

  /** One row per (expense, participant). Lets SQL aggregate "owed" without touching JSON. */
  expenseShares: State.SQLite.table({
    name: 'expense_shares',
    columns: {
      id: State.SQLite.text({ primaryKey: true }),
      expenseId: State.SQLite.text(),
      memberId: State.SQLite.text(),
      shareMinor: State.SQLite.integer({ default: 0 }),
      isSeed: State.SQLite.boolean({ default: false }),
    },
    indexes: [
      { name: 'idx_shares_member', columns: ['memberId', 'shareMinor'] },
      { name: 'idx_shares_expense', columns: ['expenseId'] },
      { name: 'idx_shares_seed', columns: ['isSeed'] },
    ],
  }),

  settlements: State.SQLite.table({
    name: 'settlements',
    columns: {
      id: State.SQLite.text({ primaryKey: true }),
      fromMemberId: State.SQLite.text(),
      toMemberId: State.SQLite.text(),
      amountMinor: State.SQLite.integer({ default: 0 }),
      createdAt: State.SQLite.integer({ default: 0 }),
    },
  }),

  /** Local-only UI state (not synced): query mode and last experiment results. */
  devPanel: State.SQLite.clientDocument({
    name: 'devPanel',
    schema: Schema.Struct({
      queryMode: Schema.Literals(['optimized', 'unoptimized']),
      lastGeneration: Schema.NullOr(
        Schema.Struct({
          datasetSize: Schema.Number,
          eventCount: Schema.Number,
          batchSize: Schema.Number,
          totalMs: Schema.Number,
          commitMs: Schema.Number,
          refreshMs: Schema.Number,
          at: Schema.Number,
        }),
      ),
      lastBenchmark: Schema.NullOr(Schema.String),
    }),
    default: { id: SessionIdSymbol, value: { queryMode: 'optimized', lastGeneration: null, lastBenchmark: null } },
  }),
}

// ── Events ──────────────────────────────────────────────────────────────────

const ExpenseFields = {
  id: Schema.String,
  title: Schema.String,
  category: Schema.String,
  amountMinor: Schema.Number,
  paidBy: Schema.String,
  /** Canonically ordered member ids (see sortMemberIds). */
  participants: Schema.Array(Schema.String),
}

export const events = {
  expenseCreated: Events.synced({
    name: 'v1.ExpenseCreated',
    schema: Schema.Struct({ ...ExpenseFields, createdAt: Schema.Number, isSeed: Schema.Boolean }),
  }),
  expenseUpdated: Events.synced({
    name: 'v1.ExpenseUpdated',
    schema: Schema.Struct({ ...ExpenseFields, updatedAt: Schema.Number }),
  }),
  expenseDeleted: Events.synced({
    name: 'v1.ExpenseDeleted',
    schema: Schema.Struct({ id: Schema.String, deletedAt: Schema.Number }),
  }),
  settlementRecorded: Events.synced({
    name: 'v1.SettlementRecorded',
    schema: Schema.Struct({
      id: Schema.String,
      fromMemberId: Schema.String,
      toMemberId: Schema.String,
      amountMinor: Schema.Number,
      createdAt: Schema.Number,
    }),
  }),
  /** Removes generated (synthetic) expenses, leaving real ones untouched. */
  seedDataCleared: Events.synced({
    name: 'v1.SeedDataCleared',
    schema: Schema.Struct({ clearedAt: Schema.Number }),
  }),
  /** Clears the whole ledger. The eventlog itself stays append-only. */
  demoDataReset: Events.synced({
    name: 'v1.DemoDataReset',
    schema: Schema.Struct({ resetAt: Schema.Number }),
  }),
  devPanelSet: tables.devPanel.set,
}

// ── Materializers (events → SQLite state) ───────────────────────────────────

const shareRows = (expenseId: string, amountMinor: number, participants: readonly string[], isSeed: boolean) =>
  splitEqually(amountMinor, participants).map((share) =>
    tables.expenseShares
      .insert({ id: `${expenseId}:${share.memberId}`, expenseId, memberId: share.memberId, shareMinor: share.shareMinor, isSeed })
      .onConflict('id', 'replace'),
  )

const materializers = State.SQLite.materializers(events, {
  'v1.ExpenseCreated': ({ id, title, category, amountMinor, paidBy, participants, createdAt, isSeed }) => [
    // `ignore` keeps replays idempotent (e.g. two devices booting with the same starter data).
    tables.expenses
      .insert({ id, title, category, amountMinor, paidBy, participants, createdAt, updatedAt: createdAt, deletedAt: null, isSeed })
      .onConflict('id', 'ignore'),
    ...shareRows(id, amountMinor, participants, isSeed),
  ],
  'v1.ExpenseUpdated': ({ id, title, category, amountMinor, paidBy, participants, updatedAt }, ctx) => {
    const existing = ctx.query(tables.expenses.select('isSeed', 'deletedAt').where({ id }))[0]
    const isSeed = existing?.isSeed ?? false
    // An edit that races with a delete (e.g. from another device) must not resurrect shares.
    if (existing === undefined || existing.deletedAt !== null) {
      return tables.expenses.update({ title, category, amountMinor, paidBy, participants, updatedAt }).where({ id })
    }
    return [
      tables.expenses.update({ title, category, amountMinor, paidBy, participants, updatedAt }).where({ id }),
      tables.expenseShares.delete().where({ expenseId: id }),
      ...shareRows(id, amountMinor, participants, isSeed),
    ]
  },
  // Soft delete keeps history in state; shares are removed so aggregates stay simple.
  'v1.ExpenseDeleted': ({ id, deletedAt }) => [
    tables.expenses.update({ deletedAt }).where({ id }),
    tables.expenseShares.delete().where({ expenseId: id }),
  ],
  'v1.SettlementRecorded': ({ id, fromMemberId, toMemberId, amountMinor, createdAt }) =>
    tables.settlements.insert({ id, fromMemberId, toMemberId, amountMinor, createdAt }).onConflict('id', 'ignore'),
  'v1.SeedDataCleared': () => [
    tables.expenses.delete().where({ isSeed: true }),
    tables.expenseShares.delete().where({ isSeed: true }),
  ],
  'v1.DemoDataReset': () => [tables.expenses.delete(), tables.expenseShares.delete(), tables.settlements.delete()],
})

const state = State.SQLite.makeState({ tables, materializers })

export const schema = makeSchema({ events, state })

export type ExpenseRow = typeof tables.expenses.Type
export type SettlementRow = typeof tables.settlements.Type
export type QueryMode = (typeof tables.devPanel.Value)['queryMode']
