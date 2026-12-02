/** Static demo fixtures: one group, four members, a fixed set of categories. */

export const GROUP = {
  id: 'goa-trip',
  name: 'Goa Trip',
  subtitle: 'Nov 2026 · 4 friends',
  currency: 'INR',
} as const

export const MEMBERS = [
  { id: 'aarav', name: 'Aarav', initials: 'AA', color: '#C5E86C' },
  { id: 'diya', name: 'Diya', initials: 'DI', color: '#7FD6B0' },
  { id: 'kabir', name: 'Kabir', initials: 'KA', color: '#F2C879' },
  { id: 'meera', name: 'Meera', initials: 'ME', color: '#B7A6F5' },
] as const

export type Member = (typeof MEMBERS)[number]
export type MemberId = Member['id']

export const MEMBER_IDS: readonly MemberId[] = MEMBERS.map((m) => m.id)

const memberIndex = new Map<string, number>(MEMBERS.map((m, i) => [m.id, i]))

export const getMember = (id: string): Member => MEMBERS[memberIndex.get(id) ?? 0]!

/** Canonical ordering keeps equal-split remainders deterministic across devices. */
export const sortMemberIds = (ids: readonly string[]): string[] =>
  [...new Set(ids)].filter((id) => memberIndex.has(id)).sort((a, b) => memberIndex.get(a)! - memberIndex.get(b)!)

export const CATEGORIES = [
  { id: 'food', label: 'Food', icon: 'restaurant', color: '#C5E86C' },
  { id: 'stay', label: 'Stay', icon: 'bed', color: '#7FD6B0' },
  { id: 'travel', label: 'Travel', icon: 'car-sport', color: '#F2C879' },
  { id: 'activities', label: 'Activities', icon: 'boat', color: '#B7A6F5' },
  { id: 'drinks', label: 'Drinks', icon: 'wine', color: '#F29B7F' },
  { id: 'shopping', label: 'Shopping', icon: 'bag-handle', color: '#79C3F2' },
] as const

export type Category = (typeof CATEGORIES)[number]
export type CategoryId = Category['id']

const categoryById = new Map<string, Category>(CATEGORIES.map((c) => [c.id, c]))

export const getCategory = (id: string): Category => categoryById.get(id) ?? CATEGORIES[0]
