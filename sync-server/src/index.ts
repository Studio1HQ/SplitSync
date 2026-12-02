import type { CfTypes } from '@livestore/sync-cf/cf-worker'
import * as SyncBackend from '@livestore/sync-cf/cf-worker'

/**
 * Minimal LiveStore sync backend (Cloudflare Worker + Durable Object, SQLite storage).
 * Adapted from LiveStore's official `web-todomvc-sync-cf` example (v0.5.1).
 *
 * Demo only: no auth. Every device using the same storeId (`splitsync-goa-trip`)
 * shares one append-only eventlog.
 */
export class SyncBackendDO extends SyncBackend.makeDurableObject({}) {}

export default {
  async fetch(request: CfTypes.Request, _env: SyncBackend.Env, ctx: CfTypes.ExecutionContext) {
    const searchParams = SyncBackend.matchSyncRequest(request)
    if (searchParams !== undefined) {
      return SyncBackend.handleSyncRequest({
        request,
        searchParams,
        ctx,
        syncBackendBinding: 'SYNC_BACKEND_DO',
      })
    }
    return new Response('SplitSync LiveStore sync backend', { status: 200 })
  },
}
