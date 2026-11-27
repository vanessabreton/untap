import Dexie, { type EntityTable } from 'dexie'
import { workoutStarted } from './combat'
import type { Booster, Claim, DayLog, GameData, Mulligan, Workout } from './types'

class UntapDB extends Dexie {
  days!: EntityTable<DayLog, 'date'>
  boosters!: EntityTable<Booster, 'weekStart'>
  mulligans!: EntityTable<Mulligan, 'weekStart'>
  claims!: EntityTable<Claim, 'cardId'>
  workouts!: EntityTable<Workout, 'id'>

  constructor() {
    super('untap')
    this.version(1).stores({
      days: '&date',
      boosters: '&weekStart',
      mulligans: '&weekStart',
      claims: '&cardId',
    })
    this.version(2).stores({ workouts: '&id, date' })
    // Bloc 1 replaced the routines: workouts logged against the old programme no longer map to anything.
    this.version(3).stores({ workouts: '&id, date' }).upgrade((tx) => tx.table('workouts').clear())
  }
}

export const db = new UntapDB()

export const emptyDay = (date: string): DayLog => ({
  date,
  sessions: [],
  wake: false,
  walk: false,
  sleep: false,
  rest: false,
  periodStart: false,
})

export async function updateDay(date: string, patch: Partial<DayLog>) {
  await db.transaction('rw', db.days, async () => {
    const current = (await db.days.get(date)) ?? emptyDay(date)
    await db.days.put({ ...current, ...patch, date })
  })
}

// The detailed workout drives the day's session tick, so the Tour screen stays in sync.
export async function saveWorkout(w: Workout) {
  await db.transaction('rw', db.workouts, db.days, async () => {
    await db.workouts.put(w)
    const day = (await db.days.get(w.date)) ?? emptyDay(w.date)
    const started = workoutStarted(w)
    day.sessions = started ? [...new Set([...day.sessions, w.type])] : day.sessions.filter((s) => s !== w.type)
    if (started) day.rest = false
    await db.days.put(day)
  })
}

export async function loadAll(): Promise<GameData> {
  const [days, boosters, mulligans, claims, workouts] = await Promise.all([
    db.days.orderBy('date').toArray(),
    db.boosters.toArray(),
    db.mulligans.toArray(),
    db.claims.toArray(),
    db.workouts.toArray(),
  ])
  return { days, boosters, mulligans, claims, workouts }
}

export async function importAll(data: GameData) {
  await db.transaction('rw', [db.days, db.boosters, db.mulligans, db.claims, db.workouts], async () => {
    await Promise.all([db.days.clear(), db.boosters.clear(), db.mulligans.clear(), db.claims.clear(), db.workouts.clear()])
    await db.days.bulkPut(data.days.map((d) => ({ ...emptyDay(d.date), ...d })))
    await db.boosters.bulkPut(data.boosters ?? [])
    await db.mulligans.bulkPut(data.mulligans ?? [])
    await db.claims.bulkPut(data.claims ?? [])
    await db.workouts.bulkPut(data.workouts ?? [])
  })
}
