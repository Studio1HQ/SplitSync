import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { LinearTransition, useAnimatedStyle, withTiming } from 'react-native-reanimated'

import { getMember } from '../../domain/group'
import type { MemberBalance } from '../../domain/ledger'
import { formatMinor } from '../../domain/money'
import { colors, radius, space, type } from '../theme'
import { Avatar, Card, SectionHeader } from './primitives'

export const BalancesCard = memo(({ balances }: { balances: readonly MemberBalance[] }) => {
  const maxAbs = Math.max(1, ...balances.map((b) => Math.abs(b.netMinor)))
  return (
    <Card delay={60}>
      <SectionHeader title="Balances" />
      {balances.map((b) => (
        <BalanceRow key={b.memberId} balance={b} ratio={Math.abs(b.netMinor) / maxAbs} />
      ))}
    </Card>
  )
})

const BalanceRow = ({ balance, ratio }: { balance: MemberBalance; ratio: number }) => {
  const m = getMember(balance.memberId)
  const settled = balance.netMinor === 0
  const positive = balance.netMinor > 0
  const tint = settled ? colors.textMuted : positive ? colors.positive : colors.negative
  const barStyle = useAnimatedStyle(() => ({ width: withTiming(`${Math.max(4, ratio * 100)}%`, { duration: 450 }) }), [ratio])

  return (
    <Animated.View layout={LinearTransition} style={styles.row}>
      <Avatar memberId={m.id} />
      <View style={styles.middle}>
        <View style={styles.line}>
          <Text style={type.body}>{m.name}</Text>
          <Text style={[type.amount, { color: tint }]}>
            {settled ? 'Settled' : `${positive ? '+' : '−'}${formatMinor(Math.abs(balance.netMinor))}`}
          </Text>
        </View>
        <View style={styles.track}>
          <Animated.View style={[styles.bar, { backgroundColor: tint }, barStyle]} />
        </View>
        <Text style={type.caption}>
          Paid {formatMinor(balance.paidMinor)} · Share {formatMinor(balance.owedMinor)}
        </Text>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  middle: { flex: 1, gap: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  track: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surfaceSunken, overflow: 'hidden' },
  bar: { height: 6, borderRadius: radius.pill },
})
