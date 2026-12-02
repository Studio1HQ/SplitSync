import Ionicons from '@expo/vector-icons/Ionicons'
import type { BottomSheetModal } from '@gorhom/bottom-sheet'
import { router } from 'expo-router'
import { useCallback, useEffect, useRef } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeInUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { getMember } from '../domain/group'
import type { DashboardModel, RecentExpense, SettlementSuggestion } from '../domain/ledger'
import { formatMinor } from '../domain/money'
import { completeReactiveProbe, deleteExpense, recordSettlement } from '../livestore/actions'
import { useOptimizedModel, useUnoptimizedModel } from '../livestore/hooks'
import { devPanel$ } from '../livestore/queries'
import type { QueryMode } from '../livestore/schema'
import { useAppStore, type AppStore } from '../livestore/store'
import { syncState$ } from '../livestore/sync'
import { BalancesCard } from '../ui/components/BalancesCard'
import { CategoryBreakdown } from '../ui/components/CategoryBreakdown'
import { HeroCard } from '../ui/components/HeroCard'
import { IconButton, Pill } from '../ui/components/primitives'
import { RecentExpenses } from '../ui/components/RecentExpenses'
import { SettlementsCard } from '../ui/components/SettlementsCard'
import { DevPanelSheet } from '../ui/dev-panel/DevPanelSheet'
import { colors, radius, space } from '../ui/theme'

/** Screen 1 — Expense Dashboard. */
export default function DashboardScreen() {
  const store = useAppStore()
  const insets = useSafeAreaInsets()
  const sheetRef = useRef<BottomSheetModal>(null)
  const { queryMode } = store.useQuery(devPanel$)

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Ionicons name="git-merge" size={16} color={colors.limeInk} />
            </View>
            <Text style={styles.brandText}>SplitSync</Text>
          </View>
          <View style={styles.headerRight}>
            <Pill
              label={queryMode === 'optimized' ? 'Optimized' : 'Unoptimized'}
              tone={queryMode === 'optimized' ? 'lime' : 'warn'}
              icon={queryMode === 'optimized' ? 'rocket' : 'hourglass'}
            />
            <IconButton icon="flask" tone="lime" accessibilityLabel="Open developer experiments" onPress={() => sheetRef.current?.present()} />
          </View>
        </View>

        {/* Each mode mounts its own live-query subscriptions. */}
        {queryMode === 'optimized' ? <OptimizedDashboard store={store} /> : <UnoptimizedDashboard store={store} />}
      </ScrollView>

      <Animated.View entering={FadeInUp.delay(300).duration(400)} style={[styles.fabWrap, { bottom: insets.bottom + space.lg }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/add-expense')}
          style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.97 }] }]}
        >
          <Ionicons name="add" size={22} color={colors.limeInk} />
          <Text style={styles.fabLabel}>Add expense</Text>
        </Pressable>
      </Animated.View>

      <DevPanelSheet sheetRef={sheetRef} />
    </View>
  )
}

const OptimizedDashboard = ({ store }: { store: AppStore }) => (
  <DashboardBody store={store} mode="optimized" model={useOptimizedModel(store)} />
)

const UnoptimizedDashboard = ({ store }: { store: AppStore }) => (
  <DashboardBody store={store} mode="unoptimized" model={useUnoptimizedModel(store)} />
)

const DashboardBody = ({ store, mode, model }: { store: AppStore; mode: QueryMode; model: DashboardModel }) => {
  const syncState = store.useQuery(syncState$)
  const { pendingCount } = store.useSyncStatus()

  // Closes the `reactive_update` trace started by the last user commit, after React rendered the new model.
  useEffect(() => completeReactiveProbe(model.expenseCount), [model])

  const onEdit = useCallback((id: string) => router.push({ pathname: '/add-expense', params: { id } }), [])

  const onDelete = useCallback(
    (expense: RecentExpense) =>
      Alert.alert('Delete expense?', `“${expense.title}” · ${formatMinor(expense.amountMinor)}`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteExpense(store, expense.id) },
      ]),
    [store],
  )

  const onSettle = useCallback(
    (s: SettlementSuggestion) =>
      Alert.alert(
        'Record settlement?',
        `${getMember(s.fromMemberId).name} pays ${getMember(s.toMemberId).name} ${formatMinor(s.amountMinor)}`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Settle', onPress: () => recordSettlement(store, s.fromMemberId, s.toMemberId, s.amountMinor) },
        ],
      ),
    [store],
  )

  return (
    <View style={styles.body}>
      <HeroCard
        totalMinor={model.totalMinor}
        expenseCount={model.expenseCount}
        sync={{ enabled: syncState.enabled, connected: syncState.connected, pendingCount }}
      />
      <BalancesCard balances={model.balances} />
      <SettlementsCard settlements={model.settlements} onSettle={onSettle} />
      <CategoryBreakdown categories={model.categories} totalMinor={model.totalMinor} />
      <RecentExpenses
        expenses={model.recent}
        totalCount={model.expenseCount}
        memoizedRows={mode === 'optimized'}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space.lg, gap: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  logo: { width: 28, height: 28, borderRadius: 9, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  brandText: { color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  body: { gap: space.lg },
  fabWrap: { position: 'absolute', alignSelf: 'center' },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.lime,
    paddingHorizontal: space.xxl,
    height: 56,
    borderRadius: radius.pill,
    shadowColor: colors.lime,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  fabLabel: { color: colors.limeInk, fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
})
