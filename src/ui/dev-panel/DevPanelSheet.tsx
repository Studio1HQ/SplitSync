import { BottomSheetBackdrop, BottomSheetModal, BottomSheetScrollView, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet'
import { queryDb } from '@livestore/livestore'
import { useCallback, useState, type RefObject } from 'react'
import { Alert, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { reportHandledError } from '../../instrumentation'
import { resetDemoData, setQueryMode } from '../../livestore/actions'
import { parseBenchmark, runBenchmark, type BenchmarkResult, type ModeMetrics } from '../../livestore/benchmark'
import { DATASET_SIZES, generateDataset } from '../../livestore/dataset'
import { devPanel$ } from '../../livestore/queries'
import { tables, type QueryMode } from '../../livestore/schema'
import { useAppStore } from '../../livestore/store'
import { Button, Chip, Pill } from '../components/primitives'
import { colors, radius, space, type } from '../theme'

const activeCount$ = queryDb(tables.expenses.where({ deletedAt: null }).count(), { label: 'devPanel:activeCount' })
const storedCount$ = queryDb(tables.expenses.count(), { label: 'devPanel:storedCount' })

type Busy = null | { kind: 'generate'; done: number; total: number } | { kind: 'benchmark' }

export const DevPanelSheet = ({ sheetRef }: { sheetRef: RefObject<BottomSheetModal | null> }) => {
  const insets = useSafeAreaInsets()
  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />,
    [],
  )
  return (
    <BottomSheetModal
      ref={sheetRef}
      snapPoints={['90%']}
      enableDynamicSizing={false}
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.sheetBg}
      handleIndicatorStyle={styles.handle}
    >
      <BottomSheetScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}>
        <DevPanelContent />
      </BottomSheetScrollView>
    </BottomSheetModal>
  )
}

const DevPanelContent = () => {
  const store = useAppStore()
  const { queryMode, lastGeneration, lastBenchmark } = store.useQuery(devPanel$)
  const activeCount = store.useQuery(activeCount$)
  const storedCount = store.useQuery(storedCount$)
  const [size, setSize] = useState<number>(1_000)
  const [busy, setBusy] = useState<Busy>(null)
  const benchmark = parseBenchmark(lastBenchmark)

  const onGenerate = async () => {
    setBusy({ kind: 'generate', done: 0, total: size })
    try {
      await generateDataset(store, size, (done, total) => setBusy({ kind: 'generate', done, total }))
    } catch {
      Alert.alert('Generation failed', 'The error was reported to Measure.')
    } finally {
      setBusy(null)
    }
  }

  const onBenchmark = async () => {
    setBusy({ kind: 'benchmark' })
    try {
      await runBenchmark(store)
    } catch {
      Alert.alert('Benchmark failed', 'The error was reported to Measure.')
    } finally {
      setBusy(null)
    }
  }

  const onReset = () =>
    Alert.alert('Reset demo data?', 'Clears all expenses and settlements, then restores the starter Goa Trip.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => resetDemoData(store) },
    ])

  return (
    <>
      <View style={{ gap: 4 }}>
        <Text style={type.title}>Developer experiments</Text>
        <Text style={type.caption}>LiveStore performance lab · every action is traced in Measure</Text>
      </View>

      {/* Query mode */}
      <Section title="Query mode">
        <View style={styles.segment}>
          {(['optimized', 'unoptimized'] as const).map((mode) => (
            <Segment key={mode} mode={mode} selected={queryMode === mode} onPress={() => setQueryMode(store, mode)} />
          ))}
        </View>
        <Text style={type.caption}>
          {queryMode === 'optimized'
            ? 'Focused reactive queries · SQL SUM/GROUP BY on indexed columns · 20-row LIMIT · memoized rows.'
            : 'Subscribes to every expense row (incl. deleted + JSON) · splits, totals and sorting in JS · no memoization.'}
        </Text>
      </Section>

      {/* Dataset generator */}
      <Section title="Dataset generator">
        <View style={styles.chips}>
          {DATASET_SIZES.map((n) => (
            <Chip key={n} label={n >= 1000 ? `${n / 1000}k` : String(n)} selected={size === n} onPress={() => setSize(n)} />
          ))}
        </View>
        <Button
          label={busy?.kind === 'generate' ? `Committing ${busy.done.toLocaleString()} / ${busy.total.toLocaleString()}` : `Generate ${size.toLocaleString()} events`}
          icon="flash"
          loading={busy?.kind === 'generate'}
          disabled={busy !== null}
          onPress={onGenerate}
        />
        {busy?.kind === 'generate' ? (
          <View style={styles.progressTrack}>
            <View style={[styles.progressBar, { width: `${(busy.done / busy.total) * 100}%` }]} />
          </View>
        ) : null}
        <Text style={type.caption}>
          Deterministic data, committed in batches of 250 events per transaction with deferred refresh. Replaces previously
          generated data; your own expenses stay.
        </Text>
      </Section>

      {/* Counters */}
      <View style={styles.stats}>
        <Stat label="Active expenses" value={activeCount.toLocaleString('en-IN')} />
        <Stat label="Stored rows" value={storedCount.toLocaleString('en-IN')} />
        <Stat label="Generated events" value={lastGeneration ? lastGeneration.eventCount.toLocaleString('en-IN') : '—'} />
        <Stat label="Generation time" value={lastGeneration ? fmtMs(lastGeneration.totalMs) : '—'} />
        <Stat label="Commit time" value={lastGeneration ? fmtMs(lastGeneration.commitMs) : '—'} />
        <Stat label="Refresh time" value={lastGeneration ? fmtMs(lastGeneration.refreshMs) : '—'} />
      </View>

      {/* Benchmark */}
      <Section
        title="Benchmark"
        right={benchmark ? <Pill label={benchmark.resultsMatch ? 'Results identical' : 'Results differ'} tone={benchmark.resultsMatch ? 'lime' : 'danger'} icon={benchmark.resultsMatch ? 'checkmark-circle' : 'alert-circle'} /> : null}
      >
        <Button
          label={busy?.kind === 'benchmark' ? 'Running both modes…' : 'Run benchmark'}
          icon="speedometer"
          variant="secondary"
          loading={busy?.kind === 'benchmark'}
          disabled={busy !== null}
          onPress={onBenchmark}
        />
        {benchmark ? <BenchmarkTable result={benchmark} /> : <Text style={type.caption}>Median of 5 runs per mode on the current dataset.</Text>}
      </Section>

      {/* Observability checks */}
      <Section title="Observability checks">
        <View style={styles.row}>
          <Button
            style={{ flex: 1 }}
            label="Handled error"
            icon="bug"
            variant="secondary"
            onPress={() => {
              reportHandledError(new Error('Demo handled error from dev panel'), 'demo_handled_error')
              Alert.alert('Sent', 'A handled error was reported to Measure.')
            }}
          />
          <Button
            style={{ flex: 1 }}
            label="JS crash"
            icon="skull"
            variant="danger"
            onPress={() =>
              Alert.alert('Crash the app?', 'Throws an uncaught JS error so Measure records a crash + session replay.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Crash',
                  style: 'destructive',
                  onPress: () => {
                    setTimeout(() => {
                      throw new Error('SplitSync demo crash (triggered from dev panel)')
                    }, 0)
                  },
                },
              ])
            }
          />
        </View>
      </Section>

      <Button label="Reset demo data" icon="refresh" variant="danger" disabled={busy !== null} onPress={onReset} />
    </>
  )
}

const Section = ({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) => (
  <View style={styles.section}>
    <View style={styles.sectionHeader}>
      <Text style={type.label}>{title}</Text>
      {right}
    </View>
    {children}
  </View>
)

const Segment = ({ mode, selected, onPress }: { mode: QueryMode; selected: boolean; onPress: () => void }) => (
  <View style={{ flex: 1 }}>
    <Chip label={mode === 'optimized' ? 'Optimized' : 'Unoptimized'} icon={mode === 'optimized' ? 'rocket' : 'hourglass'} selected={selected} onPress={onPress} />
  </View>
)

const Stat = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.stat}>
    <Text style={styles.statValue}>{value}</Text>
    <Text style={type.caption}>{label}</Text>
  </View>
)

const METRICS: { key: keyof ModeMetrics; label: string; unit: 'ms' | 'rows' }[] = [
  { key: 'queryMs', label: 'Query', unit: 'ms' },
  { key: 'balanceMs', label: 'Balance calc', unit: 'ms' },
  { key: 'commitMs', label: 'Event commit', unit: 'ms' },
  { key: 'reactiveMs', label: 'Reactive update', unit: 'ms' },
  { key: 'rowsFetched', label: 'Rows to JS', unit: 'rows' },
]

const BenchmarkTable = ({ result }: { result: BenchmarkResult }) => (
  <View style={styles.table}>
    <View style={[styles.tr, styles.thead]}>
      <Text style={[styles.th, { flex: 1.4, textAlign: 'left' }]}>
        {result.expenseCount.toLocaleString('en-IN')} expenses
      </Text>
      <Text style={styles.th}>Unopt.</Text>
      <Text style={styles.th}>Opt.</Text>
      <Text style={styles.th}>Gain</Text>
    </View>
    {METRICS.map(({ key, label, unit }) => {
      const u = result.unoptimized[key]
      const o = result.optimized[key]
      const ratio = o > 0 && Number.isFinite(u / o) ? u / o : null
      return (
        <View key={key} style={styles.tr}>
          <Text style={[styles.td, { flex: 1.4, textAlign: 'left', color: colors.text }]}>{label}</Text>
          <Text style={styles.td}>{unit === 'ms' ? fmtMs(u) : u.toLocaleString('en-IN')}</Text>
          <Text style={[styles.td, { color: colors.lime }]}>{unit === 'ms' ? fmtMs(o) : o.toLocaleString('en-IN')}</Text>
          <Text style={[styles.td, { color: ratio && ratio >= 1.1 ? colors.lime : colors.textMuted }]}>
            {ratio === null ? '—' : `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}×`}
          </Text>
        </View>
      )
    })}
    <Text style={[type.caption, { marginTop: space.sm }]}>
      Median of {result.iterations} runs · {new Date(result.at).toLocaleTimeString()}
    </Text>
  </View>
)

const fmtMs = (ms: number) => (!Number.isFinite(ms) ? '—' : ms < 10 ? `${ms.toFixed(2)} ms` : ms < 1000 ? `${ms.toFixed(1)} ms` : `${(ms / 1000).toFixed(2)} s`)

const styles = StyleSheet.create({
  sheetBg: { backgroundColor: colors.bgDeep, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  handle: { backgroundColor: colors.borderStrong, width: 44 },
  content: { padding: space.xl, gap: space.xl },
  section: { gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  segment: { flexDirection: 'row', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  progressTrack: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surfaceSunken, overflow: 'hidden' },
  progressBar: { height: 6, backgroundColor: colors.lime },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stat: {
    flexBasis: '31%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: space.md,
    gap: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: { color: colors.text, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  table: { gap: 2 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  thead: { paddingVertical: 4 },
  th: { flex: 1, color: colors.textMuted, fontSize: 11, fontWeight: '700', textAlign: 'right', textTransform: 'uppercase', letterSpacing: 0.6 },
  td: { flex: 1, color: colors.textMuted, fontSize: 13, fontWeight: '600', textAlign: 'right', fontVariant: ['tabular-nums'] },
})
