import Ionicons from '@expo/vector-icons/Ionicons'
import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated'

import { getCategory, getMember } from '../../domain/group'
import type { RecentExpense } from '../../domain/ledger'
import { formatMinor } from '../../domain/money'
import { radius, space, type } from '../theme'
import { Card, IconButton, Pill, SectionHeader } from './primitives'

type Props = {
  expenses: readonly RecentExpense[]
  totalCount: number
  /** Optimized mode renders memoized rows; unoptimized re-renders every row on each update. */
  memoizedRows: boolean
  onEdit: (id: string) => void
  onDelete: (expense: RecentExpense) => void
}

export const RecentExpenses = ({ expenses, totalCount, memoizedRows, onEdit, onDelete }: Props) => {
  const Row = memoizedRows ? MemoExpenseRow : ExpenseRow
  return (
    <Card delay={240}>
      <SectionHeader
        title="Recent expenses"
        right={<Pill label={`${Math.min(expenses.length, totalCount)} of ${totalCount.toLocaleString('en-IN')}`} />}
      />
      {expenses.length === 0 ? <Text style={type.caption}>Tap “Add expense” to log the first one.</Text> : null}
      {expenses.map((e) => (
        <Row key={e.id} expense={e} onEdit={onEdit} onDelete={onDelete} />
      ))}
    </Card>
  )
}

type RowProps = { expense: RecentExpense; onEdit: (id: string) => void; onDelete: (e: RecentExpense) => void }

const ExpenseRow = ({ expense, onEdit, onDelete }: RowProps) => {
  const cat = getCategory(expense.category)
  return (
    <Animated.View entering={FadeInDown.duration(260)} exiting={FadeOut.duration(180)} layout={LinearTransition}>
      <View style={styles.row}>
        {/*
          Privacy: Measure's automatic tap tracking (Android SDK 0.24) labels a tap with the first
          TextView text inside the tapped view, ignoring accessibility labels. The tap target is
          therefore an overlay with no text, so expense titles, payers and amounts never become labels.
          Trade-off (verified via Measure MCP): Measure records no gesture_click for this overlay;
          the navigation still shows up as screen_view events.
        */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Expense"
          accessibilityHint="Opens the expense editor"
          onPress={() => onEdit(expense.id)}
          style={({ pressed }) => [StyleSheet.absoluteFill, styles.overlay, pressed && styles.overlayPressed]}
        />
        <View style={[styles.icon, { backgroundColor: `${cat.color}1F` }]}>
          <Ionicons name={cat.icon} size={18} color={cat.color} />
        </View>
        <View style={styles.middle}>
          <Text style={type.body} numberOfLines={1}>
            {expense.title || cat.label}
          </Text>
          <Text style={type.caption} numberOfLines={1}>
            {getMember(expense.paidBy).name} paid · split {expense.participantCount} ways · {formatDate(expense.createdAt)}
          </Text>
        </View>
        <Text style={type.amount}>{formatMinor(expense.amountMinor)}</Text>
        <View style={styles.actions}>
          <IconButton icon="trash-outline" size={32} tone="danger" accessibilityLabel="Delete expense" onPress={() => onDelete(expense)} />
        </View>
      </View>
    </Animated.View>
  )
}

const MemoExpenseRow = memo(ExpenseRow)

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const formatDate = (ms: number) => dateFmt.format(new Date(ms))

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, gap: 2 },
  // The overlay sits above the row's text (so it receives the tap); the delete button sits above the overlay.
  overlay: { zIndex: 1, borderRadius: radius.md },
  actions: { zIndex: 2 },
  overlayPressed: { backgroundColor: 'rgba(255, 255, 255, 0.05)' },
})
