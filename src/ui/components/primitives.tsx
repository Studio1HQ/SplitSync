import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import type { ComponentProps, ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'

import { getMember } from '../../domain/group'
import { colors, radius, space, type } from '../theme'

export type IconName = ComponentProps<typeof Ionicons>['name']

export const Card = ({
  children,
  style,
  delay = 0,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  delay?: number
}) => (
  <Animated.View entering={FadeInDown.duration(380).delay(delay)} style={[styles.card, style]}>
    {children}
  </Animated.View>
)

export const SectionHeader = ({ title, right }: { title: string; right?: ReactNode }) => (
  <View style={styles.sectionHeader}>
    <Text style={type.label}>{title}</Text>
    {right}
  </View>
)

export const Avatar = ({ memberId, size = 34, ring = false }: { memberId: string; size?: number; ring?: boolean }) => {
  const m = getMember(memberId)
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: m.color },
        ring && styles.avatarRing,
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: size * 0.36 }]}>{m.initials}</Text>
    </View>
  )
}

export const IconButton = ({
  icon,
  onPress,
  tone = 'default',
  size = 40,
  accessibilityLabel,
}: {
  icon: IconName
  onPress: () => void
  tone?: 'default' | 'lime' | 'danger'
  size?: number
  accessibilityLabel: string
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    hitSlop={8}
    onPress={() => {
      void Haptics.selectionAsync()
      onPress()
    }}
    style={({ pressed }) => [
      styles.iconButton,
      { width: size, height: size, borderRadius: size / 2 },
      tone === 'lime' && { backgroundColor: colors.limeSoft },
      tone === 'danger' && { backgroundColor: colors.negativeSoft },
      pressed && styles.pressed,
    ]}
  >
    <Ionicons
      name={icon}
      size={size * 0.45}
      color={tone === 'lime' ? colors.lime : tone === 'danger' ? colors.negative : colors.text}
    />
  </Pressable>
)

export const Button = ({
  label,
  onPress,
  icon,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
}: {
  label: string
  onPress: () => void
  icon?: IconName
  variant?: 'primary' | 'secondary' | 'danger'
  disabled?: boolean
  loading?: boolean
  style?: StyleProp<ViewStyle>
}) => {
  const fg = variant === 'primary' ? colors.limeInk : variant === 'danger' ? colors.negative : colors.text
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        onPress()
      }}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && { backgroundColor: colors.lime },
        variant === 'secondary' && { backgroundColor: colors.surfaceRaised, borderColor: colors.border, borderWidth: 1 },
        variant === 'danger' && { backgroundColor: colors.negativeSoft },
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={[styles.buttonLabel, { color: fg }]}>{label}</Text>
    </Pressable>
  )
}

export const Chip = ({
  label,
  selected,
  onPress,
  icon,
  color,
}: {
  label: string
  selected: boolean
  onPress: () => void
  icon?: IconName
  color?: string
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ selected }}
    onPress={() => {
      void Haptics.selectionAsync()
      onPress()
    }}
    style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
  >
    {icon ? <Ionicons name={icon} size={15} color={selected ? colors.limeInk : (color ?? colors.textMuted)} /> : null}
    <Text style={[styles.chipLabel, selected && { color: colors.limeInk }]}>{label}</Text>
  </Pressable>
)

export const Pill = ({ label, tone = 'muted', icon }: { label: string; tone?: 'muted' | 'lime' | 'warn' | 'danger'; icon?: IconName }) => {
  const fg = tone === 'lime' ? colors.lime : tone === 'warn' ? colors.warning : tone === 'danger' ? colors.negative : colors.textMuted
  const bg =
    tone === 'lime'
      ? colors.limeSoft
      : tone === 'warn'
        ? 'rgba(242, 200, 121, 0.12)'
        : tone === 'danger'
          ? colors.negativeSoft
          : 'rgba(255,255,255,0.05)'
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={fg} /> : null}
      <Text style={[styles.pillLabel, { color: fg }]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarRing: { borderWidth: 2, borderColor: colors.surface },
  avatarText: { color: colors.limeInk, fontWeight: '800' },
  iconButton: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised },
  button: {
    height: 52,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonLabel: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: { backgroundColor: colors.lime, borderColor: colors.lime },
  chipLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  pillLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.2 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
})
