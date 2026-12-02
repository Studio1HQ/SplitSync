import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'

import { colors, radius } from '../theme'

export type SyncChipProps = {
  /** Sync backend configured at all. */
  enabled: boolean
  /** Backend reachable (null = connecting). */
  connected: boolean | null
  /** Events committed locally but not yet pushed by the client session. */
  pendingCount: number
}

/** Live synchronization status. Local-first: offline is a normal state, not an error. */
export const SyncChip = ({ enabled, connected, pendingCount }: SyncChipProps) => {
  const pulse = useSharedValue(1)
  useEffect(() => {
    pulse.value = withRepeat(withTiming(0.35, { duration: 900 }), -1, true)
  }, [pulse])
  const dotStyle = useAnimatedStyle(() => ({ opacity: pulse.value }))

  const { label, color } = !enabled
    ? { label: 'Local-first', color: colors.lime }
    : connected === null
      ? { label: 'Connecting', color: colors.warning }
      : connected
        ? { label: pendingCount > 0 ? `Syncing ${pendingCount}` : 'Live sync', color: colors.lime }
        : { label: pendingCount > 0 ? `Offline · ${pendingCount} queued` : 'Offline', color: colors.negative }

  return (
    <View style={styles.chip} accessibilityLabel={`Sync status: ${label}`}>
      <Animated.View style={[styles.dot, { backgroundColor: color }, dotStyle]} />
      <Text style={[styles.label, { color }]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(7, 21, 15, 0.55)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  label: { fontSize: 12, fontWeight: '700' },
})
