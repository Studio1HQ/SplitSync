import { CATEGORIES, MEMBER_IDS } from '../domain/group'
import { reportHandledError, startTrace, trackEvent } from '../instrumentation'
import { events, tables } from './schema'
import type { AppStore } from './store'

/**
 * Deterministic synthetic dataset generator for Experiment B.
 *
 * - Same size ⇒ same events (seeded PRNG, fixed timestamps), so runs are reproducible.
 * - Generating replaces the previous synthetic data (`v1.SeedDataCleared`) but
 *   keeps real expenses.
 * - Events are committed in batches: each `store.commit(...batch)` is a single
 *   SQLite transaction, and `skipRefresh` defers reactive query refresh until a
 *   single `store.manualRefresh()` at the end (the documented bulk-commit path).
 * - Telemetry is aggregated: one span + one event per run, never per expense.
 */

export const DATASET_SIZES = [100, 500, 1_000, 5_000, 10_000] as const
export const BATCH_SIZE = 250

export type GenerationResult = {
  datasetSize: number
  eventCount: number
  batchSize: number
  totalMs: number
  /** Sum of time spent inside store.commit (excludes UI yields between batches). */
  commitMs: number
  refreshMs: number
  at: number
}

/** mulberry32: tiny, fast, deterministic PRNG. */
const prng = (seed: number) => () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const TITLES: Record<string, readonly string[]> = {
  food: ['Breakfast at the café', 'Seafood thali', 'Late-night pizza', 'Bakery run', 'Fish curry lunch'],
  stay: ['Hostel top-up', 'Late checkout fee', 'Room service', 'Extra mattress'],
  travel: ['Auto rickshaw', 'Fuel refill', 'Ferry tickets', 'Cab to Panjim', 'Bike rental extension'],
  activities: ['Dolphin cruise', 'Scuba intro dive', 'Fort entry tickets', 'Kayaking session'],
  drinks: ['Coconut water round', 'Shack cocktails', 'Coffee stop', 'Juice bar'],
  shopping: ['Souvenirs', 'Cashew nuts', 'Beachwear', 'Sunscreen + snacks'],
}

const SEED_EPOCH = Date.UTC(2026, 10, 1, 8, 0, 0)

const syntheticExpense = (i: number, rand: () => number) => {
  const category = CATEGORIES[Math.floor(rand() * CATEGORIES.length)]!.id
  const titles = TITLES[category]!
  const payer = MEMBER_IDS[Math.floor(rand() * MEMBER_IDS.length)]!
  // 2–4 participants, always in canonical order.
  const participants = MEMBER_IDS.filter(() => rand() < 0.75)
  const finalParticipants = participants.length >= 2 ? participants : [...MEMBER_IDS]
  // ₹50 – ₹6,000, with paise so equal-split remainders are exercised.
  const amountMinor = 5_000 + Math.floor(rand() * 595_000)
  return events.expenseCreated({
    id: `seed-${String(i).padStart(5, '0')}`,
    title: `${titles[Math.floor(rand() * titles.length)]} #${i + 1}`,
    category,
    amountMinor,
    paidBy: payer,
    participants: finalParticipants,
    createdAt: SEED_EPOCH + i * 60_000,
    isSeed: true,
  })
}

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export const generateDataset = async (
  store: AppStore,
  datasetSize: number,
  onProgress?: (committed: number, total: number) => void,
): Promise<GenerationResult> => {
  const trace = startTrace('dataset_generation', { dataset_size: datasetSize, batch_size: BATCH_SIZE })
  const rand = prng(0x5eed + datasetSize)
  const t0 = performance.now()
  let commitMs = 0

  try {
    let c0 = performance.now()
    store.commit({ skipRefresh: true }, events.seedDataCleared({ clearedAt: Date.now() }))
    commitMs += performance.now() - c0

    for (let start = 0; start < datasetSize; start += BATCH_SIZE) {
      const end = Math.min(start + BATCH_SIZE, datasetSize)
      const batch = []
      for (let i = start; i < end; i++) batch.push(syntheticExpense(i, rand))

      c0 = performance.now()
      store.commit({ skipRefresh: true }, ...batch)
      commitMs += performance.now() - c0

      onProgress?.(end, datasetSize)
      await yieldToUi() // keep the progress indicator alive; excluded from commitMs
    }

    const r0 = performance.now()
    store.manualRefresh({ label: 'dataset_generation' })
    const refreshMs = performance.now() - r0

    const eventCount = datasetSize + 1
    const totalMs = performance.now() - t0
    const result: GenerationResult = {
      datasetSize,
      eventCount,
      batchSize: BATCH_SIZE,
      totalMs,
      commitMs,
      refreshMs,
      at: Date.now(),
    }

    store.commit(events.devPanelSet({ lastGeneration: result }))
    const batches = Math.ceil(datasetSize / BATCH_SIZE)
    trace.end({ event_count: eventCount, batches, commit_ms: commitMs, refresh_ms: refreshMs })
    trackEvent('dataset_generated', {
      dataset_size: datasetSize,
      event_count: eventCount,
      batch_size: BATCH_SIZE,
      batches,
      duration_ms: totalMs,
      commit_ms: commitMs,
      refresh_ms: refreshMs,
      query_mode: store.query(tables.devPanel.get()).queryMode,
    })
    return result
  } catch (error) {
    store.manualRefresh({ label: 'dataset_generation_failed' })
    trace.end({ error_category: 'dataset_generation_failed' }, 'error')
    reportHandledError(error, 'dataset_generation_failed', { dataset_size: datasetSize })
    throw error
  }
}
