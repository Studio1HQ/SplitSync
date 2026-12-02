import { unstable_batchedUpdates as batchUpdates } from 'react-native'

import { makePersistedAdapter } from '@livestore/adapter-expo'
import { useStore } from '@livestore/react'
import { makeWsSync } from '@livestore/sync-cf/client'

import { startTrace, type Trace } from '../instrumentation'
import { schema, tables } from './schema'
import { starterExpenseEvents } from './starter-data'

/** Optional sync backend. Without it LiveStore runs fully local (still persisted + reactive). */
export const SYNC_URL = process.env.EXPO_PUBLIC_LIVESTORE_SYNC_URL?.trim() || undefined
export const SYNC_ENABLED = SYNC_URL !== undefined

export const STORE_ID = 'splitsync-goa-trip'

/**
 * LiveStore devtools are opt-in (EXPO_PUBLIC_LIVESTORE_DEVTOOLS=true). Keeping them off by
 * default means LiveStore's devtools WebSocket traffic to Metro doesn't run in normal sessions.
 */
const DEVTOOLS_ENABLED = process.env.EXPO_PUBLIC_LIVESTORE_DEVTOOLS === 'true'

const adapter = makePersistedAdapter({
  storage: { subDirectory: 'splitsync' },
  ...(SYNC_URL ? { sync: { backend: makeWsSync({ url: SYNC_URL }) } } : {}),
  resetPersistence: process.env.EXPO_PUBLIC_LIVESTORE_RESET === 'true',
})

// `livestore_initialization` spans from the first store request until `boot` runs
// (adapter opened SQLite, eventlog + state are ready, before the first render).
let initTrace: Trace | null = null

export const useAppStore = () => {
  initTrace ??= startTrace('livestore_initialization', { sync_enabled: SYNC_ENABLED })
  return useStore({
    storeId: STORE_ID,
    schema,
    adapter,
    batchUpdates,
    disableDevtools: !DEVTOOLS_ENABLED,
    boot: (store) => {
      const existing = store.query(tables.expenses.count())
      if (existing === 0) store.commit(...starterExpenseEvents())
      initTrace?.end({ expense_rows: existing, seeded_starter_data: existing === 0 })
    },
  })
}

export type AppStore = ReturnType<typeof useAppStore>
