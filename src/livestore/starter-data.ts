import { MEMBER_IDS } from '../domain/group'
import { events } from './schema'

/**
 * A handful of hand-written Goa Trip expenses so the dashboard is never empty.
 * Fixed ids + timestamps make them idempotent across devices and resets.
 */
const DAY = 24 * 60 * 60 * 1000
const TRIP_START = Date.UTC(2026, 10, 20, 9, 0, 0)

const STARTER = [
  { id: 'starter-villa', title: 'Villa in Assagao (3 nights)', category: 'stay', amountMinor: 3_600_000, paidBy: 'aarav', day: 0 },
  { id: 'starter-cab', title: 'Airport cab to Assagao', category: 'travel', amountMinor: 185_000, paidBy: 'diya', day: 0.2 },
  { id: 'starter-thalassa', title: 'Sunset dinner at Thalassa', category: 'food', amountMinor: 684_000, paidBy: 'kabir', day: 0.6 },
  { id: 'starter-scooters', title: 'Scooter rentals', category: 'travel', amountMinor: 240_000, paidBy: 'meera', day: 1.1 },
  { id: 'starter-parasail', title: 'Parasailing at Calangute', category: 'activities', amountMinor: 520_000, paidBy: 'aarav', day: 1.4 },
  { id: 'starter-feni', title: 'Beach shack drinks', category: 'drinks', amountMinor: 213_050, paidBy: 'diya', day: 1.8 },
  { id: 'starter-market', title: 'Anjuna flea market', category: 'shopping', amountMinor: 156_000, paidBy: 'meera', day: 2.3 },
] as const

export const starterExpenseEvents = () =>
  STARTER.map((e) =>
    events.expenseCreated({
      id: e.id,
      title: e.title,
      category: e.category,
      amountMinor: e.amountMinor,
      paidBy: e.paidBy,
      participants: [...MEMBER_IDS],
      createdAt: TRIP_START + Math.round(e.day * DAY),
      isSeed: false,
    }),
  )
