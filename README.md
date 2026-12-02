# SplitSync · LiveStore × Measure.sh

An offline-first group expense splitter built with **React Native (Expo)**, **[LiveStore](https://docs.livestore.dev/)** and **[Measure.sh](https://measure.sh/docs)**.

SplitSync tracks shared costs for one trip ("Goa Trip", four friends). Every change is stored as an event, balances are derived on the device, and the UI updates reactively with no network required. Measure records crashes, sessions, custom traces and events, so you can see what the app is doing while it runs.

<p align="center">
  <img src="docs/images/dashboard.png" alt="Expense dashboard" width="240">
  &nbsp;&nbsp;
  <img src="docs/images/add-expense.png" alt="Add expense screen" width="240">
  &nbsp;&nbsp;
  <img src="docs/images/benchmark-panel.png" alt="Developer experiments panel" width="240">
</p>

> This is a technical demo, not a product. It has no auth, onboarding, payments or invites.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [How LiveStore is used](#how-livestore-is-used)
- [How Measure is used](#how-measure-is-used)
- [Experiments](#experiments)
- [Results](#results)
- [Scripts](#scripts)
- [Implementation notes](#implementation-notes)

## Features

- **Expense dashboard:** group total, per-person balances, suggested settlements, category breakdown and recent expenses.
- **Add / edit expense:** payer, participants, category and a live preview of the equal split.
- **Event sourcing:** every action is an immutable, versioned LiveStore event, materialized into SQLite.
- **Reactive queries:** one commit updates every card on the dashboard. No Redux, no Zustand, no manual refresh.
- **Developer experiments panel:** generate up to 10k events, switch between optimized and unoptimized queries, and run a side-by-side benchmark.
- **Observability:** 7 custom traces and a set of custom events in Measure, with a privacy-safe attribute sanitizer.
- **Optional sync:** a Cloudflare Worker sync backend for cross-device replication.

## Architecture

<p align="center">
  <img src="docs/images/architecture.png" alt="Architecture: UI, LiveStore and Measure" width="820">
</p>

```
src/
  app/              Expo Router screens: _layout (providers), index (dashboard), add-expense
  domain/           Pure fixtures and math: members, categories, money formatting, split/balance ledger
  livestore/        LiveStore only: schema, store, queries, actions, dataset generator, benchmark, sync
  instrumentation/  Measure only: init, traces, custom events, handled errors, attribute sanitizer
  ui/               Theme, presentational components, developer panel
  polyfills.ts      crypto.getRandomValues / randomUUID for Hermes (via expo-crypto)
patches/            patch-package fix for @livestore/adapter-expo 0.5.1
sync-server/        Optional Cloudflare Worker for LiveStore sync
```

LiveStore and Measure code live in separate folders and never import each other's internals. The UI talks to LiveStore through queries and actions. Instrumentation wraps those actions from the outside.

## Tech stack

| | Version | Notes |
|---|---|---|
| Expo SDK | 54 (React Native 0.81, React 19.1, New Architecture) | SDK 54 ships `expo-sqlite` 16, which `@livestore/adapter-expo` 0.5.1 requires |
| LiveStore | 0.5.1 | `@livestore/adapter-expo`, `@livestore/react`, optional `@livestore/sync-cf` |
| Measure | `@measuresh/react-native` 0.6.0 | Expo config plugin; native Android SDK 0.24.0, iOS SDK 0.18.0 |
| UI | Expo Router 6, Reanimated 4, `@gorhom/bottom-sheet` 5 | |

## Getting started

### Requirements

- Node.js 20 or newer
- Android Studio with an emulator or device (Android), or Xcode (iOS, macOS only)
- A [Measure](https://measure.sh) account, if you want telemetry (optional)

**Expo Go is not supported.** LiveStore and Measure both ship native code, so the app runs as a development or release build.

### Install and run

```bash
git clone https://github.com/kathankraithatha/SplitSync---Measure.sh-X-LiveStore.git splitsync
cd splitsync
npm install                 # also applies the LiveStore patch via patch-package
cp .env.example .env        # add your Measure keys (optional)
npm run prebuild            # generates ./android and ./ios with the Measure + LiveStore config
npm run android             # or: npm run ios
```

For later sessions, `npm start` launches Metro for the installed development build.

> **Windows:** keep the project in a short path without spaces or `&` (for example `C:\dev\splitsync`). Native Android builds can fail on long or unusual paths.

### Measure credentials

1. In the Measure dashboard, create **one app per platform** and copy each **API key** and **API URL** into `.env`:
   `MEASURE_ANDROID_API_KEY`, `MEASURE_ANDROID_API_URL`, `MEASURE_IOS_API_KEY`, `MEASURE_IOS_API_URL`.
2. Re-run `npm run prebuild` after any change. The config plugin injects the keys into the native projects.

Without keys, the app still builds and runs; the plugin skips native initialization. Never commit `.env`.

### Optional: cross-device sync

Sync is off by default. To try it:

```bash
cd sync-server && npm install && npm run dev      # ws://localhost:8787
```

Then set `EXPO_PUBLIC_LIVESTORE_SYNC_URL` in `.env`: `ws://10.0.2.2:8787` for the Android emulator, or `ws://<your-LAN-IP>:8787` for a physical device. Run the app on two devices and an expense added on one appears on the other. Toggling airplane mode moves the sync chip to **Offline · N queued** and back, and emits `sync_failed`, `sync_recovery` and `sync_completed` to Measure.

### Other environment flags

| Variable | Default | Purpose |
|---|---|---|
| `EXPO_PUBLIC_LIVESTORE_RESET` | `false` | Wipes the local eventlog and state database on the next launch |
| `EXPO_PUBLIC_LIVESTORE_DEVTOOLS` | `false` | Enables LiveStore devtools (press `shift + m` in the Expo CLI) |
| `MEASURE_ENABLE_LOGGING` | `false` | Verbose Measure SDK logs |

## How LiveStore is used

**Event sourcing** ([schema.ts](src/livestore/schema.ts)). Every user intent is a versioned event:

`v1.ExpenseCreated` · `v1.ExpenseUpdated` · `v1.ExpenseDeleted` · `v1.SettlementRecorded` · `v1.SeedDataCleared` · `v1.DemoDataReset`

**Materialization.** Materializers project events into SQLite tables: `expenses`, `expense_shares` (one row per participant) and `settlements`. Amounts are stored as **integer paise**. Equal-split shares are derived deterministically inside the materializer, with any remainder assigned one paisa at a time in a fixed member order, so every device that replays the same events produces the same ledger. Deletes are soft deletes.

**Reactive queries** ([queries.ts](src/livestore/queries.ts)). The dashboard subscribes with `store.useQuery(queryDb(...))`. Any commit that touches those tables re-runs the affected queries and re-renders the cards that depend on them. Local UI state (query mode, last results) lives in a LiveStore `clientDocument`, and sync status in a LiveStore `signal`.

**Batching.** The dataset generator commits 250 events per `store.commit({ skipRefresh: true }, ...events)`, one SQLite transaction each, then calls `store.manualRefresh()` once at the end.

## How Measure is used

**Automatic** (SDK and config plugin): JS and native crashes, unhandled errors, session timelines, CPU and memory, app launch, Android ANRs, HTTP requests and gesture events. Screen views are tracked from the Expo Router pathname.

**Custom traces** ([traces.ts](src/instrumentation/traces.ts)). Each trace wraps a real operation boundary, timed with `performance.now()` and emitted with explicit start and end timestamps.

| Trace | Boundary |
|---|---|
| `livestore_initialization` | First store request → LiveStore `boot` callback (SQLite open, state ready) |
| `expense_commit` | `store.commit(...)` for create, update, delete, settle, reset and benchmark probes |
| `expense_query` | Running a query mode's SQL via `store.query` (benchmark) |
| `balance_calculation` | Building the dashboard model from query rows |
| `reactive_update` | Just before a commit → dashboard re-rendered with the new data |
| `dataset_generation` | A full generator run, with batch and commit attributes |
| `sync_recovery` | Sync backend disconnect → reconnect |

**Custom events:** `expense_created`, `expense_updated`, `expense_deleted`, `settlement_recorded`, `dataset_generated`, `benchmark_completed`, `query_mode_changed`, `sync_completed`, `sync_failed`, `demo_data_reset`.

**Privacy.** Telemetry carries aggregated, non-financial data only:

- [attributes.ts](src/instrumentation/attributes.ts) allows only primitive values and drops keys that look like amounts, titles, names or contact details.
- Handled errors are sent with a sanitized message (`[category]`) that keeps the stack.
- Stress runs send one aggregated span and event per run, never one per generated expense.
- Measure's tap events include the visible text of the tapped view as a label. Expense rows and member pickers place their tap target on a transparent overlay, so titles and names stay on the device.

The developer panel also has **Handled error** and **JS crash** buttons to demonstrate error reporting on demand.

## Experiments

### A. Reactive queries

1. Add an expense. The total, balances, settlements, category bar and recent list all update from one commit.
2. Tap an expense to edit it (for example, change the payer). Balances and settlements recompute.
3. Delete an expense or tap **Settle** on a suggested transfer. The suggestion disappears as balances net out.
4. In Measure, open the session timeline to see `expense_*` events next to `expense_commit` and `reactive_update` spans.

### B. Performance at scale

Open the flask icon (**Developer experiments**):

1. **Generate** 100 to 10k events. Each run replaces earlier synthetic data and keeps your own expenses. The panel shows event count, total time, time inside `commit`, and refresh time.
2. Switch the **query mode**:
   - **Unoptimized** subscribes to every expense row and recomputes splits, totals and sorting in JavaScript.
   - **Optimized** uses four focused queries: `SUM` / `GROUP BY` on covering indexes, `LIMIT 20` for the recent list, and memoized rows.
3. Tap **Run benchmark**. Both modes run on the live store, and the panel shows the median of 5 runs for query, balance calculation, commit, reactive update and rows sent to JavaScript. A **Results identical** badge confirms both modes produce the same financial results.
4. In Measure, compare `expense_query`, `balance_calculation` and `reactive_update` filtered by the `query_mode` attribute.

### C. Debugging with Claude Code and the Measure MCP server

Connect the Measure MCP server to Claude Code:

```bash
claude mcp add --transport http measure https://agent.measure.sh/mcp
```

Then generate data, switch modes, run the benchmark, and ask Claude Code to analyse the app through Measure. Useful tools include `get_sessions`, `get_session`, `get_root_span_names`, `get_span_metrics_over_time`, `get_span_instances`, `get_trace` and `get_errors`. Slow spans with `query_mode=unoptimized` map back to `buildUnoptimizedModel` and `allExpenses$` in [queries.ts](src/livestore/queries.ts).

## Results

Measured on an Android 12 emulator with a debug build and 1,008 expenses (median of 5 runs):

| Metric | Unoptimized | Optimized |
|---|---|---|
| Query | 99.96 ms | 2.39 ms |
| Balance calculation | 10.83 ms | 0.08 ms |
| Event commit | 224.01 ms | 34.35 ms |
| Reactive update | 212.17 ms | 20.71 ms |
| Rows sent to JS | 1,008 | 35 |

Both modes produced identical balances. LiveStore was ready in about 770 ms on launch. Treat these as a comparison between modes, not as absolute numbers; use a release build (`npm run android:release`) for representative timings.

## Scripts

| Command | What it does |
|---|---|
| `npm run prebuild` | Regenerates the native projects (`expo prebuild --clean`) |
| `npm run android` / `npm run ios` | Builds and runs a development build |
| `npm run android:release` / `npm run ios:release` | Builds and runs a release build |
| `npm start` | Starts Metro for the development build |
| `npm run typecheck` | Runs `tsc --noEmit` |
| `npm run doctor` | Runs `expo-doctor` |

The scripts call `node node_modules/expo/bin/cli` directly, so they work even in folders whose path breaks npm's `.cmd` shims on Windows.

## Implementation notes

- **LiveStore patch.** On a fresh install, `@livestore/adapter-expo` 0.5.1 passes a database object to `import()`, which the Expo adapter rejects. [The patch](patches/@livestore+adapter-expo+0.5.1.patch) exports the database to bytes first. It is applied automatically by `patch-package` on `npm install`.
- **`nanoid` resolution.** LiveStore uses `nanoid` 5, whose default export targets Node. [metro.config.js](metro.config.js) resolves the browser build on native, and [polyfills.ts](src/polyfills.ts) provides `crypto.getRandomValues` through `expo-crypto`.
- **Native folders.** `android/` and `ios/` are generated by `expo prebuild` and are not committed. Configure native behaviour in [app.config.ts](app.config.ts).
- **Expo Web** is not supported by LiveStore's Expo adapter.
