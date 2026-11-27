import { addDays } from './dates'
import { plannedFor, routinesFor, type RoutineId } from './program'
import { workoutStarted } from './combat'
import type { Back, DayLog, GameData } from './types'

export const MOODS = ['Sombre', 'Bof', 'Correcte', 'Bien', 'Rayonnante']
export const ENERGIES = ['À plat', 'Basse', 'Moyenne', 'Bonne', 'Débordante']
export const BACKS: { id: Back; label: string }[] = [
  { id: 'ok', label: 'Correct' },
  { id: 'sensible', label: 'Sensible' },
  { id: 'douleur', label: 'Douloureux' },
]

export type ConditionId = 'dos' | 'epuisee' | 'inspiree'

export interface Condition {
  id: ConditionId
  label: string
  effect: string
}

// D&D-style conditions from the morning check-in. They change what the day proposes, never what it rewards.
export function conditionsFor(day?: DayLog): Condition[] {
  const c = day?.checkin
  if (!c) return []
  const out: Condition[] = []
  if (c.back === 'sensible' || c.back === 'douleur') {
    out.push({ id: 'dos', label: 'Dos sensible', effect: 'une séance douce pour le dos remplace la séance prévue' })
  }
  if (c.energy != null && c.energy <= 2) {
    out.push({ id: 'epuisee', label: 'Épuisée', effect: 'la version minimum compte comme ta séance' })
  }
  if (c.mood != null && c.mood >= 4 && c.energy != null && c.energy >= 4) {
    out.push({ id: 'inspiree', label: 'Inspirée', effect: 'bonne journée pour viser une coche de plus' })
  }
  return out
}

// What the day proposes: a session already started, else what the conditions call for, else the next one in the queue.
export function suggestedFor(date: string, data: GameData): { type?: RoutineId; because?: Condition } {
  const started = data.workouts.filter((w) => w.date === date && workoutStarted(w)).at(-1)
  if (started) return { type: started.type }
  const conditions = conditionsFor(data.days.find((d) => d.date === date))
  const available = routinesFor(date)
  const back = conditions.find((c) => c.id === 'dos')
  if (back) return { type: available.includes('dos') ? 'dos' : 'minimum', because: back }
  const tired = conditions.find((c) => c.id === 'epuisee')
  if (tired) return { type: 'minimum', because: tired }
  return { type: plannedFor(date, data.workouts) ?? undefined }
}

const MUSCU = new Set(['fullA', 'fullB', 'jambesA', 'jambesB', 'hautA', 'hautB'])
const WINDOW = 84

export interface Ability {
  abbr: string
  name: string
  hint: string
  score: number
  mod: number
}

interface Tally {
  muscu: number
  flow: number
  wake: number
  cardio: number
  ski: number
  walk: number
  sleep: number
  rest: number
  dos: number
  logged: number
}

function tally(data: GameData, end: string): Tally {
  const start = addDays(end, -(WINDOW - 1))
  const days = data.days.filter((d) => d.date >= start && d.date <= end)
  const has = (d: DayLog, s: string) => d.sessions.includes(s as DayLog['sessions'][number])
  return {
    muscu: days.filter((d) => d.sessions.some((s) => MUSCU.has(s))).length,
    flow: days.filter((d) => has(d, 'flow')).length,
    wake: days.filter((d) => d.wake).length,
    cardio: days.filter((d) => has(d, 'cardio')).length,
    ski: days.filter((d) => has(d, 'ski')).length,
    walk: days.filter((d) => d.walk).length,
    sleep: days.filter((d) => d.sleep).length,
    rest: days.filter((d) => d.rest).length,
    dos: days.filter((d) => has(d, 'dos')).length,
    logged:
      days.filter((d) => d.checkin && (d.checkin.mood != null || d.checkin.energy != null || d.checkin.back || d.checkin.note)).length +
      data.workouts.filter((w) => w.date >= start && w.date <= end && workoutStarted(w)).length,
  }
}

// Each ability fills from 8 to 20 as its gestures add up over 12 weeks. Targets match a steady two-sessions-a-week life.
const ABILITIES: { abbr: string; name: string; hint: string; value: (t: Tally) => number; target: number }[] = [
  { abbr: 'FOR', name: 'Force', hint: 'séances de muscu', value: (t) => t.muscu, target: 24 },
  { abbr: 'DEX', name: 'Dextérité', hint: 'routine du matin, flow, souplesse', value: (t) => t.wake + 3 * t.flow, target: 60 },
  { abbr: 'CON', name: 'Constitution', hint: 'courses, ski, marches', value: (t) => 3 * (t.cardio + t.ski) + t.walk, target: 70 },
  { abbr: 'INT', name: 'Intelligence', hint: 'séances notées en détail, journal tenu', value: (t) => t.logged, target: 50 },
  { abbr: 'SAG', name: 'Sagesse', hint: 'sommeil, repos assumé, écouter ton dos', value: (t) => t.sleep + 2 * (t.rest + t.dos), target: 60 },
  { abbr: 'CHA', name: 'Charisme', hint: 'marches avec Léon, ski avec ton best', value: (t) => t.walk + 3 * t.ski, target: 50 },
]

const scoreOf = (v: number, target: number) => Math.round(8 + 12 * Math.min(1, v / target))

// Scores never go down: the best value reached at any week's end so far, like a character who keeps her levels after a break.
export function abilities(data: GameData, asOf: string): Ability[] {
  const first = data.days.map((d) => d.date).sort()[0]
  const checkpoints = [asOf]
  if (first) for (let d = addDays(asOf, -7); d >= first; d = addDays(d, -7)) checkpoints.push(d)
  const tallies = checkpoints.map((end) => tally(data, end))
  return ABILITIES.map((a) => {
    const score = Math.max(...tallies.map((t) => scoreOf(a.value(t), a.target)))
    return { abbr: a.abbr, name: a.name, hint: a.hint, score, mod: Math.floor((score - 10) / 2) }
  })
}

export const formatMod = (mod: number) => (mod > 0 ? `+${mod}` : mod < 0 ? `−${-mod}` : '+0')
