import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { CATEGORIES, MEMBERS, MEMBER_IDS, sortMemberIds, type CategoryId } from '../domain/group'
import { splitEqually } from '../domain/ledger'
import { formatMinor, minorToInput, parseToMinor } from '../domain/money'
import { createExpense, updateExpense } from '../livestore/actions'
import { expenseByIdQuery } from '../livestore/queries'
import { useAppStore } from '../livestore/store'
import { Avatar, Button, Chip, IconButton } from '../ui/components/primitives'
import { colors, radius, space, type } from '../ui/theme'

/** Screen 2 — Add (or edit) Expense. */
export default function AddExpenseScreen() {
  const store = useAppStore()
  const insets = useSafeAreaInsets()
  const { id } = useLocalSearchParams<{ id?: string }>()

  // One-off, non-reactive read to prefill the form when editing.
  const [existing] = useState(() => (id ? store.query(expenseByIdQuery(id)) : undefined))
  const [amountText, setAmountText] = useState(existing ? minorToInput(existing.amountMinor) : '')
  const [title, setTitle] = useState(existing?.title ?? '')
  const [category, setCategory] = useState<string>(existing?.category ?? 'food')
  const [paidBy, setPaidBy] = useState<string>(existing?.paidBy ?? MEMBER_IDS[0]!)
  const [participants, setParticipants] = useState<string[]>(existing ? [...existing.participants] : [...MEMBER_IDS])

  const amountMinor = parseToMinor(amountText)
  const orderedParticipants = sortMemberIds(participants)
  const shares = useMemo(
    () => (amountMinor ? splitEqually(amountMinor, orderedParticipants) : []),
    [amountMinor, orderedParticipants.join(',')], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const canSave = amountMinor !== null && title.trim().length > 0 && orderedParticipants.length > 0

  const toggleParticipant = (memberId: string) =>
    setParticipants((prev) => (prev.includes(memberId) ? prev.filter((p) => p !== memberId) : [...prev, memberId]))

  const onSave = () => {
    if (!canSave || amountMinor === null) return
    const input = { title, category, amountMinor, paidBy, participants: orderedParticipants }
    if (existing) updateExpense(store, existing.id, input)
    else createExpense(store, input)
    router.back()
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.topBar, { paddingTop: insets.top + space.sm }]}>
        <IconButton icon="close" accessibilityLabel="Close" onPress={() => router.back()} />
        <Text style={type.heading}>{existing ? 'Edit expense' : 'New expense'}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Amount */}
        <Animated.View entering={FadeIn.duration(350)} style={styles.amountBlock}>
          <Text style={type.label}>Amount</Text>
          <View style={styles.amountRow}>
            <Text style={styles.currency}>₹</Text>
            <TextInput
              value={amountText}
              onChangeText={setAmountText}
              placeholder="0"
              placeholderTextColor={colors.textFaint}
              keyboardType="decimal-pad"
              style={styles.amountInput}
              autoFocus={!existing}
              maxLength={10}
            />
          </View>
          {amountText.length > 0 && amountMinor === null ? <Text style={[type.caption, { color: colors.negative }]}>Enter a valid amount</Text> : null}
        </Animated.View>

        {/* Title */}
        <Field label="Title" delay={40}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Dinner at the beach shack"
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            maxLength={80}
          />
        </Field>

        {/* Category */}
        <Field label="Category" delay={80}>
          <View style={styles.wrap}>
            {CATEGORIES.map((c) => (
              <Chip
                key={c.id}
                label={c.label}
                icon={c.icon}
                color={c.color}
                selected={category === c.id}
                onPress={() => setCategory(c.id as CategoryId)}
              />
            ))}
          </View>
        </Field>

        {/* Paid by */}
        <Field label="Paid by" delay={120}>
          <View style={styles.memberRow}>
            {MEMBERS.map((m) => (
              <MemberToggle key={m.id} memberId={m.id} name={m.name} selected={paidBy === m.id} onPress={() => setPaidBy(m.id)} />
            ))}
          </View>
        </Field>

        {/* Split between */}
        <Field
          label="Split equally between"
          delay={160}
          right={
            <Pressable onPress={() => setParticipants(orderedParticipants.length === MEMBERS.length ? [paidBy] : [...MEMBER_IDS])}>
              <Text style={styles.link}>{orderedParticipants.length === MEMBERS.length ? 'Only payer' : 'Everyone'}</Text>
            </Pressable>
          }
        >
          <View style={styles.memberRow}>
            {MEMBERS.map((m) => (
              <MemberToggle
                key={m.id}
                memberId={m.id}
                name={m.name}
                selected={orderedParticipants.includes(m.id)}
                multi
                onPress={() => toggleParticipant(m.id)}
              />
            ))}
          </View>

          {/* Live equal-split preview (integer paise, remainder distributed deterministically) */}
          <Animated.View layout={LinearTransition} style={styles.splitBox}>
            {shares.length === 0 ? (
              <Text style={type.caption}>{orderedParticipants.length === 0 ? 'Pick at least one person.' : 'Enter an amount to see the split.'}</Text>
            ) : (
              shares.map((s) => (
                <View key={s.memberId} style={styles.splitRow}>
                  <Avatar memberId={s.memberId} size={24} />
                  <Text style={[type.body, { flex: 1 }]}>{MEMBERS.find((m) => m.id === s.memberId)?.name}</Text>
                  <Text style={type.amount}>{formatMinor(s.shareMinor)}</Text>
                </View>
              ))
            )}
          </Animated.View>
        </Field>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button label={existing ? 'Save changes' : 'Save expense'} icon="checkmark" disabled={!canSave} onPress={onSave} />
      </View>
    </KeyboardAvoidingView>
  )
}

const Field = ({
  label,
  right,
  delay,
  children,
}: {
  label: string
  right?: React.ReactNode
  delay: number
  children: React.ReactNode
}) => (
  <Animated.View entering={FadeInDown.duration(350).delay(delay)} style={styles.field}>
    <View style={styles.fieldHeader}>
      <Text style={type.label}>{label}</Text>
      {right}
    </View>
    {children}
  </Animated.View>
)

const MemberToggle = ({
  memberId,
  name,
  selected,
  multi = false,
  onPress,
}: {
  memberId: string
  name: string
  selected: boolean
  multi?: boolean
  onPress: () => void
}) => (
  <View style={[styles.member, selected && styles.memberSelected]}>
    <View style={{ opacity: selected ? 1 : 0.45 }}>
      <Avatar memberId={memberId} size={40} />
    </View>
    <Text style={[styles.memberName, selected && { color: colors.text }]}>{name}</Text>
    {/*
      Privacy: Measure's tap tracking labels a tap with the first text inside the tapped view
      (here: the member's initials). An overlay with no text is the tap target instead
      (Measure then records no gesture_click for it — an accepted trade-off).
    */}
    <Pressable
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      accessibilityLabel={multi ? 'Participant' : 'Payer'}
      onPress={onPress}
      style={({ pressed }) => [StyleSheet.absoluteFill, styles.memberOverlay, pressed && styles.memberOverlayPressed]}
    />
  </View>
)

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.sm },
  content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl },
  amountBlock: { alignItems: 'center', gap: space.xs, paddingVertical: space.md },
  amountRow: { flexDirection: 'row', alignItems: 'center' },
  currency: { color: colors.lime, fontSize: 40, fontWeight: '600', marginRight: 4 },
  amountInput: { color: colors.text, fontSize: 52, fontWeight: '700', letterSpacing: -1.5, minWidth: 80, textAlign: 'center', fontVariant: ['tabular-nums'] },
  field: { gap: space.md },
  fieldHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: space.lg,
    height: 52,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  memberRow: { flexDirection: 'row', gap: space.sm },
  member: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  memberSelected: { borderColor: colors.lime, backgroundColor: colors.surfaceRaised },
  memberOverlay: { borderRadius: radius.md },
  memberOverlayPressed: { backgroundColor: 'rgba(255, 255, 255, 0.06)' },
  memberName: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  link: { color: colors.lime, fontSize: 13, fontWeight: '700' },
  splitBox: { backgroundColor: colors.surfaceSunken, borderRadius: radius.md, padding: space.md, gap: space.sm },
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border },
})
