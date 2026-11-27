import { CARDIO_PER_MINUTE, DEFAULT_CARDIO_MINUTES, exercisesFor, ROUTINES, type Exercise, type Phase } from './program'
import type { SessionType, Workout } from './types'

// Boss damage is in whole points: a full session is 8, a crit 1.
export const SHOW_UP = 1
export const CRIT = 1
export const MAX_CRIT = 4
export const MAX_CARDIO = 10
// Activities without a fight (ski, other), and sessions ticked before Combat became the only path.
export const QUICK: Record<SessionType, number> = {
  jambesA: 6,
  jambesB: 6,
  hautA: 6,
  hautB: 6,
  flow: 6,
  cardio: 6,
  minimum: 3,
  fullA: 6,
  fullB: 6,
  dos: 3,
  ski: 8,
  autre: 6,
}

const PHASE_WEIGHT: Record<Phase, number> = { warmup: 0.1, core: 0.2, main: 0.6, after: 0.1 }

export const workoutId = (date: string, type: Workout['type']) => `${date}:${type}`

export const isCardio = (w: Workout) => w.type === 'cardio'

const exercisesOf = (w: Workout) => exercisesFor(w.type, w.date)

export const setsDone = (w: Workout, e: Exercise) => (w.sets[e.id] ?? []).slice(0, e.sets).filter((v) => v > 0).length

const total = (w: Workout, e: Exercise) => (w.sets[e.id] ?? []).reduce((n, v) => n + v, 0)

export function workoutStarted(w: Workout) {
  return (w.minutes ?? 0) > 0 || Object.values(w.sets).some((s) => s.some((v) => v > 0))
}

// Optional items (the jog before 16 Nov., the cardio finisher) never lower completion.
export function completion(w: Workout) {
  if (isCardio(w)) return (w.minutes ?? 0) > 0 ? 1 : 0
  let sum = 0
  let weights = 0
  for (const phase of Object.keys(PHASE_WEIGHT) as Phase[]) {
    const list = exercisesOf(w).filter((e) => e.phase === phase && !e.optional)
    if (list.length === 0) continue
    const sets = list.reduce((n, e) => n + e.sets, 0)
    const done = list.reduce((n, e) => n + setsDone(w, e), 0)
    sum += PHASE_WEIGHT[phase] * (done / sets)
    weights += PHASE_WEIGHT[phase]
  }
  return sum / weights
}

// Matched by exercise, not by session, so loads carry over when a block reshuffles the sessions.
export function previous(w: Workout, e: Exercise, history: Workout[]) {
  return history
    .filter((h) => h.id !== w.id && h.location === w.location && h.date < w.date && (h.sets[e.id] ?? []).some((v) => v > 0))
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1)
}

// Double progression: a heavier load, or more total reps (or seconds) at the same load,
// beats last time. Never at failure (RIR 0), and only once the solid block is done.
export function crits(w: Workout, history: Workout[]) {
  if (isCardio(w)) return []
  const exercises = exercisesOf(w)
  const solidDone = exercises.filter((e) => e.phase === 'core').every((e) => setsDone(w, e) >= e.sets)
  if (!solidDone) return []
  return exercises.filter((e) => {
    if (e.measure === 'tick' && !e.load) return false
    if (setsDone(w, e) === 0 || w.rir[e.id] === 0) return false
    const prev = previous(w, e, history)
    if (!prev) return false
    const load = w.loads[e.id] ?? 0
    const prevLoad = prev.loads[e.id] ?? 0
    if (load !== prevLoad) return load > prevLoad
    return e.measure !== 'tick' && setsDone(w, e) >= e.sets && total(w, e) > total(prev, e)
  })
}

// Chaining sets without skipping builds a combo: +1 boss damage per 4, at most +3 a session.
export const COMBO_STEP = 4
export const MAX_COMBO_BONUS = 3
export const comboBonus = (best = 0) => Math.min(MAX_COMBO_BONUS, Math.floor(best / COMBO_STEP))

export function workoutDamage(w: Workout, history: Workout[]) {
  const pct = completion(w)
  if (isCardio(w)) {
    const minutes = w.minutes ?? 0
    const finisher = (w.sets.finisher?.[0] ?? 0) > 0 ? CRIT : 0
    const base = minutes > 0 ? Math.min(MAX_CARDIO, Math.round(SHOW_UP + CARDIO_PER_MINUTE * minutes)) : 0
    return { base, crit: finisher, combo: 0, total: base + finisher, completion: pct, crits: [] as Exercise[] }
  }
  const full = ROUTINES[w.type].fullDamage
  const hits = crits(w, history)
  const base = pct > 0 ? Math.round(SHOW_UP + (full - SHOW_UP) * pct) : 0
  const crit = Math.min(hits.length * CRIT, MAX_CRIT)
  const combo = comboBonus(w.combo)
  return { base, crit, combo, total: base + crit + combo, completion: pct, crits: hits }
}

// The fight against the boss's creature: every set lands a hit, a crit a bigger one.
// Its HP is the whole session, so finishing it is a K.O. even without crits.
export const SET_HIT: Record<Phase, number> = { warmup: 1, core: 1, main: 2, after: 1 }
export const CRIT_HIT = 3

export function duel(w: Workout, history: Workout[]) {
  if (isCardio(w)) {
    const hp = w.target ?? DEFAULT_CARDIO_MINUTES
    const dealt = w.minutes ?? 0
    return { hp, dealt, ko: dealt >= hp }
  }
  const exercises = exercisesOf(w)
  const hp = exercises.filter((e) => !e.optional).reduce((n, e) => n + e.sets * SET_HIT[e.phase], 0)
  const sets = exercises.reduce((n, e) => n + setsDone(w, e) * SET_HIT[e.phase], 0)
  const dealt = sets + crits(w, history).length * CRIT_HIT
  return { hp, dealt, ko: dealt >= hp }
}
