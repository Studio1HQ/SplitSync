import { LinearGradient } from 'expo-linear-gradient'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'

import { GROUP, MEMBERS } from '../../domain/group'
import { formatMinorCompact } from '../../domain/money'
import { colors, radius, space, type } from '../theme'
import { Avatar } from './primitives'
import { SyncChip, type SyncChipProps } from './SyncChip'

export const HeroCard = ({
  totalMinor,
  expenseCount,
  sync,
}: {
  totalMinor: number
  expenseCount: number
  sync: SyncChipProps
}) => (
  <Animated.View entering={FadeIn.duration(500)} style={styles.wrap}>
    <LinearGradient
      colors={['#1D3F2E', '#122A1F', '#0D2118']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={styles.glow} />
      <View style={styles.topRow}>
        <View>
          <Text style={type.title}>{GROUP.name}</Text>
          <Text style={type.caption}>{GROUP.subtitle}</Text>
        </View>
        <SyncChip {...sync} />
      </View>

      <View style={{ gap: 2 }}>
        <Text style={type.label}>Total group spend</Text>
        {/* Keyed by value so every reactive update gets a subtle fade. */}
        <Animated.Text key={totalMinor} entering={FadeIn.duration(260)} style={type.display}>
          {formatMinorCompact(totalMinor)}
        </Animated.Text>
      </View>

      <View style={styles.bottomRow}>
        <View style={styles.avatars}>
          {MEMBERS.map((m, i) => (
            <View key={m.id} style={{ marginLeft: i === 0 ? 0 : -10 }}>
              <Avatar memberId={m.id} size={30} ring />
            </View>
          ))}
        </View>
        <View style={styles.stats}>
          <Stat label="Expenses" value={expenseCount.toLocaleString('en-IN')} />
          <View style={styles.divider} />
          <Stat label="Per person" value={formatMinorCompact(Math.round(totalMinor / MEMBERS.length))} />
        </View>
      </View>
    </LinearGradient>
  </Animated.View>
)

const Stat = ({ label, value }: { label: string; value: string }) => (
  <View style={{ alignItems: 'flex-end' }}>
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
)

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.xl, overflow: 'hidden' },
  card: { padding: space.xl, gap: space.xl, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderStrong },
  glow: {
    position: 'absolute',
    right: -60,
    top: -60,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(197, 232, 108, 0.10)',
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  avatars: { flexDirection: 'row' },
  stats: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  statValue: { color: colors.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  divider: { width: 1, height: 26, backgroundColor: colors.border },
})
