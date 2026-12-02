import Ionicons from '@expo/vector-icons/Ionicons'
import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { LinearTransition } from 'react-native-reanimated'

import { getCategory } from '../../domain/group'
import type { CategoryTotal } from '../../domain/ledger'
import { formatMinorCompact } from '../../domain/money'
import { colors, radius, space, type } from '../theme'
import { Card, SectionHeader } from './primitives'

export const CategoryBreakdown = memo(({ categories, totalMinor }: { categories: readonly CategoryTotal[]; totalMinor: number }) => (
  <Card delay={180}>
    <SectionHeader title="By category" />
    {/* Stacked bar */}
    <View style={styles.stack}>
      {categories.map((c) => (
        <Animated.View
          key={c.category}
          layout={LinearTransition}
          style={{ flex: Math.max(c.totalMinor, 1), backgroundColor: getCategory(c.category).color }}
        />
      ))}
    </View>
    <View style={styles.grid}>
      {categories.map((c) => {
        const cat = getCategory(c.category)
        const pct = totalMinor > 0 ? Math.round((c.totalMinor / totalMinor) * 100) : 0
        return (
          <Animated.View key={c.category} layout={LinearTransition} style={styles.item}>
            <View style={[styles.icon, { backgroundColor: `${cat.color}22` }]}>
              <Ionicons name={cat.icon} size={15} color={cat.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{cat.label}</Text>
              <Text style={type.caption}>
                {c.count.toLocaleString('en-IN')} · {pct}%
              </Text>
            </View>
            <Text style={styles.amount}>{formatMinorCompact(c.totalMinor)}</Text>
          </Animated.View>
        )
      })}
      {categories.length === 0 ? <Text style={type.caption}>No expenses yet.</Text> : null}
    </View>
  </Card>
))

const styles = StyleSheet.create({
  stack: { flexDirection: 'row', height: 10, borderRadius: radius.pill, overflow: 'hidden', gap: 2, backgroundColor: colors.surfaceSunken },
  grid: { gap: space.md },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, fontSize: 14, fontWeight: '600' },
  amount: { color: colors.text, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
})
