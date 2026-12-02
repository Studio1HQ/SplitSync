import { Platform, StyleSheet } from 'react-native'

/** SplitSync design tokens: dark forest greens, muted lime accents. */
export const colors = {
  bg: '#0B1F17',
  bgDeep: '#07150F',
  surface: '#11271D',
  surfaceRaised: '#163226',
  surfaceSunken: '#0E2219',
  border: 'rgba(197, 232, 108, 0.10)',
  borderStrong: 'rgba(197, 232, 108, 0.22)',
  lime: '#C5E86C',
  limeSoft: 'rgba(197, 232, 108, 0.14)',
  limeInk: '#13230A',
  text: '#ECF3E6',
  textMuted: '#93A99B',
  textFaint: '#5F7868',
  positive: '#C5E86C',
  negative: '#F2A27F',
  negativeSoft: 'rgba(242, 162, 127, 0.14)',
  warning: '#F2C879',
  info: '#79C3F2',
} as const

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' })

export const type = StyleSheet.create({
  display: { color: colors.text, fontSize: 40, fontWeight: '700', letterSpacing: -1.2 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  heading: { color: colors.text, fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  body: { color: colors.text, fontSize: 15, fontWeight: '500' },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
  caption: { color: colors.textMuted, fontSize: 13, fontWeight: '500' },
  mono: { color: colors.text, fontFamily: mono, fontSize: 12 },
  amount: { color: colors.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
})
