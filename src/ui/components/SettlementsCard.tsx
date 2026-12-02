import Ionicons from '@expo/vector-icons/Ionicons'
import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated'

import { getMember } from '../../domain/group'
import type { SettlementSuggestion } from '../../domain/ledger'
import { formatMinor } from '../../domain/money'
import { colors, radius, space, type } from '../theme'
import { Avatar, Card, Pill, SectionHeader } from './primitives'

export const SettlementsCard = memo(
  ({ settlements, onSettle }: { settlements: readonly SettlementSuggestion[]; onSettle: (s: SettlementSuggestion) => void }) => (
    <Card delay={120}>
      <SectionHeader
        title="Outstanding settlements"
        right={<Pill label={settlements.length === 0 ? 'All square' : `${settlements.length} to settle`} tone={settlements.length ? 'warn' : 'lime'} />}
      />
      {settlements.length === 0 ? (
        <Text style={type.caption}>Everyone is settled up. 🎉</Text>
      ) : (
        settlements.map((s) => (
          <Animated.View
            key={`${s.fromMemberId}-${s.toMemberId}`}
            entering={FadeIn}
            exiting={FadeOut}
            layout={LinearTransition}
            style={styles.row}
          >
            <Avatar memberId={s.fromMemberId} size={28} />
            <Ionicons name="arrow-forward" size={14} color={colors.textFaint} />
            <Avatar memberId={s.toMemberId} size={28} />
            <View style={{ flex: 1 }}>
              <Text style={type.body} numberOfLines={1}>
                {getMember(s.fromMemberId).name} pays {getMember(s.toMemberId).name}
              </Text>
              <Text style={[type.caption, { fontVariant: ['tabular-nums'] }]}>{formatMinor(s.amountMinor)}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => onSettle(s)}
              style={({ pressed }) => [styles.settle, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.settleLabel}>Settle</Text>
            </Pressable>
          </Animated.View>
        ))
      )}
    </Card>
  ),
)

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  settle: { backgroundColor: colors.limeSoft, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  settleLabel: { color: colors.lime, fontWeight: '700', fontSize: 13 },
})
