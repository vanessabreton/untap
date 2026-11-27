import type { Location, RoutineId } from './program'

export type SessionType = RoutineId | 'ski' | 'autre'

export interface DayLog {
  date: string
  weight?: number
  sessions: SessionType[]
  wake: boolean
  walk: boolean
  sleep: boolean
  rest: boolean
  periodStart: boolean
}

export interface Booster {
  // A completed week's Monday, or `niveau-N` for a level-up booster.
  weekStart: string
  openedAt: string
  cards: string[]
}

export interface Mulligan {
  weekStart: string
  date: string
}

export interface Claim {
  cardId: string
  date: string
}

export interface Workout {
  id: string
  date: string
  type: RoutineId
  location: Location
  // Per exercise, one value per set: reps, seconds, or 1 for a ticked set. 0 = not done.
  sets: Record<string, number[]>
  loads: Record<string, number>
  rir: Record<string, number>
  minutes?: number
  target?: number
}

export interface GameData {
  days: DayLog[]
  boosters: Booster[]
  mulligans: Mulligan[]
  claims: Claim[]
  workouts: Workout[]
}
