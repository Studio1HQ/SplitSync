import { useEffect } from 'react'

import { signal } from '@livestore/livestore'
import { Effect, Fiber, Stream } from 'effect'

import { startTrace, trackEvent, type Trace } from '../instrumentation'
import { SYNC_ENABLED, type AppStore } from './store'

/**
 * Sync observability. LiveStore exposes backend reachability as
 * `store.networkStatus` (an Effect Subscribable). We mirror it into a LiveStore
 * signal so any component can render it reactively, and turn transitions into
 * Measure telemetry:
 *
 *   connected → disconnected : `sync_failed` event, start `sync_recovery` trace
 *   disconnected → connected : end `sync_recovery`, `sync_completed` event
 */

export type SyncState = {
  enabled: boolean
  /** null until the first status arrives. */
  connected: boolean | null
  lastChangeAt: number | null
}

export const syncState$ = signal<SyncState>({ enabled: SYNC_ENABLED, connected: null, lastChangeAt: null }, { label: 'syncState$' })

let recoveryTrace: Trace | null = null
let disconnectedAt: number | null = null

const onNetworkStatus = (store: AppStore, isConnected: boolean, timestampMs: number) => {
  const previous = store.query(syncState$).connected
  if (previous === isConnected) return
  store.setSignal(syncState$, { enabled: true, connected: isConnected, lastChangeAt: timestampMs })

  if (!isConnected) {
    disconnectedAt = Date.now()
    recoveryTrace ??= startTrace('sync_recovery', { pending_events_at_disconnect: store.syncStatus().pendingCount })
    // `previous === null` means the backend was never reachable since launch.
    trackEvent('sync_failed', { error_category: previous === null ? 'backend_unreachable_at_start' : 'connection_lost' })
  } else {
    const offlineMs = disconnectedAt === null ? 0 : Date.now() - disconnectedAt
    recoveryTrace?.end({ offline_ms: offlineMs })
    recoveryTrace = null
    disconnectedAt = null
    trackEvent('sync_completed', { offline_ms: offlineMs, pending_events: store.syncStatus().pendingCount })
  }
}

/** Mount once inside the store context. */
export const useSyncMonitor = (store: AppStore) => {
  useEffect(() => {
    if (!SYNC_ENABLED) return
    const fiber = Effect.runFork(
      Stream.runForEach(store.networkStatus.changes, (status) =>
        Effect.sync(() => onNetworkStatus(store, status.isConnected, status.timestampMs)),
      ),
    )
    return () => {
      Effect.runFork(Fiber.interrupt(fiber))
    }
  }, [store])
}
