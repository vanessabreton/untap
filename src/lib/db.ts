import Dexie, { type EntityTable } from 'dexie'
import { workoutId, workoutStarted } from './combat'
import { ROUTINES, type RoutineId } from './program'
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
    // Bloc 2 is full body only: the upper/lower days of the past become full body days, as if it had always been so.
    this.version(4).stores({ workouts: '&id, date' }).upgrade(async (tx) => {
      await tx.table('days').toCollection().modify((d: DayLog) => {
        d.sessions = [...new Set(d.sessions.map((s) => (s in TO_FULL ? TO_FULL[s as keyof typeof TO_FULL] : s)))]
      })
      const old = (await tx.table('workouts').toArray()) as Workout[]
      for (const w of old) {
        if (!(w.type in TO_FULL)) continue
        const type = TO_FULL[w.type as keyof typeof TO_FULL]
        await tx.table('workouts').delete(w.id)
        const id = workoutId(w.date, type)
        if (await tx.table('workouts').get(id)) continue
        await tx.table('workouts').put(toFullBody(w, type, id))
      }
    })
  }
}

const TO_FULL = { jambesA: 'fullA', hautA: 'fullB', jambesB: 'fullA', hautB: 'fullB' } as const

// Same share of sets done, carried over to the full body routine, so past fights keep their weight.
function toFullBody(w: Workout, type: RoutineId, id: string): Workout {
  const required = (t: RoutineId) => ROUTINES[t].exercises.filter((e) => !e.optional)
  const before = required(w.type)
  const total = before.reduce((n, e) => n + e.sets, 0)
  const done = before.reduce((n, e) => n + (w.sets[e.id] ?? []).slice(0, e.sets).filter((v) => v > 0).length, 0)
  const share = total ? done / total : 0
  const sets: Record<string, number[]> = {}
  for (const e of required(type)) {
    const n = Math.round(share * e.sets)
    if (n > 0) sets[e.id] = Array.from({ length: e.sets }, (_, i) => (i < n ? (e.measure === 'tick' ? 1 : e.range?.[0] ?? 1) : 0))
  }
  return { ...w, id, type, sets, loads: {}, rir: {} }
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
