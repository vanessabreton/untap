import { QUICK, workoutDamage, workoutId } from './combat'
import { addDays, daysBetween, daysInMonth, monthKey, weekStart } from './dates'
import { DELOAD } from './program'
import type { Booster, DayLog, Mulligan, SessionType, Workout } from './types'

// The game rewards gestures she chooses (training, recovery, sleep), never a number on the scale or what is eaten.
// Weighing in and the morning check-in are logged on the character sheet, outside the game.
export const XP = { wake: 10, walk: 10, session: 30, sleep: 10, rest: 15 }
export const DAILY_CAP = 100
export const REANIMATE_BONUS = 50
export const REANIMATE_MIN_GAP = 4
// Bloc 2: a week counts from 2 sessions (the floor); 3 is the aim, shown but never required.
export const WEEKLY_GOAL = 2
export const WEEKLY_AIM = 3
// A successful week (two full sessions, about 16) plus a few morning routines beats a week of boss HP.
// Holiday days don't count toward the HP, so December stays winnable at the floor.
export const BOSS_HP_PER_WEEK = 18
export const DAMAGE = { wake: 1 }

export const isActive = (d: DayLog) =>
  d.wake || d.walk || d.sessions.length > 0 || d.sleep || d.rest

// Only one session per day earns XP, and rest only counts on a day without one:
// training twice never beats recovering.
export function dayXp(d: DayLog) {
  let xp = 0
  if (d.wake) xp += XP.wake
  if (d.sessions.length > 0) xp += XP.session
  else if (d.rest) xp += XP.rest
  if (d.walk) xp += XP.walk
  if (d.sleep) xp += XP.sleep
  return Math.min(xp, DAILY_CAP)
}

// Only the best session of the day hits the boss, for the same reason as dayXp.
// A session ticked on the Tour screen without details deals QUICK damage.
export function bossDamage(d: DayLog, workouts: Workout[]) {
  const hit = (type: SessionType) => {
    const w = workouts.find((x) => x.id === workoutId(d.date, type as Workout['type']))
    return w ? workoutDamage(w, workouts).total : QUICK[type] ?? QUICK.autre
  }
  let dmg = Math.max(0, ...d.sessions.map(hit))
  if (d.wake) dmg += DAMAGE.wake
  return dmg
}

const activeDates = (days: DayLog[]) => days.filter(isActive).map((d) => d.date).sort()

export function reanimateDates(days: DayLog[]) {
  const dates = activeDates(days)
  const result = new Set<string>()
  for (let i = 1; i < dates.length; i++) {
    if (daysBetween(dates[i - 1], dates[i]) - 1 >= REANIMATE_MIN_GAP) result.add(dates[i])
  }
  return result
}

export function lastActiveBefore(days: DayLog[], date: string) {
  const dates = activeDates(days).filter((d) => d < date)
  return dates.at(-1)
}

export function totalXp(days: DayLog[]) {
  return days.reduce((sum, d) => sum + dayXp(d), 0) + reanimateDates(days).size * REANIMATE_BONUS
}

const LEVEL_TITLES: [number, string][] = [
  [10, 'Planeswalker'],
  [6, 'Archimage'],
  [3, 'Mage'],
  [1, 'Apprentie'],
]

export function levelFromXp(xp: number) {
  let level = 1
  let needed = 200
  let into = xp
  while (into >= needed) {
    into -= needed
    level++
    needed = 200 + 100 * (level - 1)
  }
  const title = LEVEL_TITLES.find(([min]) => level >= min)![1]
  return { level, into, needed, title }
}

export function sessionDaysInWeek(days: DayLog[], ws: string) {
  const end = addDays(ws, 7)
  return days.filter((d) => d.date >= ws && d.date < end && d.sessions.length > 0).length
}

export function completedWeeks(days: DayLog[]) {
  const counts = new Map<string, number>()
  for (const d of days) {
    if (d.sessions.length === 0) continue
    const ws = weekStart(d.date)
    counts.set(ws, (counts.get(ws) ?? 0) + 1)
  }
  return [...counts].filter(([, n]) => n >= WEEKLY_GOAL).map(([ws]) => ws).sort()
}

function weekCounter(days: DayLog[], mulligans: Mulligan[]) {
  const complete = new Set(completedWeeks(days))
  const saved = new Set(mulligans.map((m) => m.weekStart))
  return (ws: string) => complete.has(ws) || saved.has(ws)
}

// The week in progress extends the streak once it counts but never breaks it.
export function streak(days: DayLog[], mulligans: Mulligan[], today: string) {
  const counts = weekCounter(days, mulligans)
  let ws = weekStart(today)
  let n = counts(ws) ? 1 : 0
  ws = addDays(ws, -7)
  while (counts(ws)) {
    n++
    ws = addDays(ws, -7)
  }
  return n
}

export function bestStreak(days: DayLog[], mulligans: Mulligan[]) {
  const counts = weekCounter(days, mulligans)
  const weeks = [...new Set([...completedWeeks(days), ...mulligans.map((m) => m.weekStart)])].sort()
  let best = 0
  for (const ws of weeks) {
    if (counts(addDays(ws, -7))) continue
    let n = 0
    let w = ws
    while (counts(w)) {
      n++
      w = addDays(w, 7)
    }
    best = Math.max(best, n)
  }
  return best
}

// Every level gained opens a booster; every third one also banks a mulligan.
export const JOKER_EVERY = 3
export const levelRewards = (level: number) => ({ boosters: Math.max(0, level - 1), mulligans: Math.floor(level / JOKER_EVERY) })

// One free mulligan per calendar month; any extra one in a month spends a banked mulligan.
export function mulligansLeft(mulligans: Mulligan[], today: string, banked: number) {
  const months = new Set(mulligans.map((m) => monthKey(m.date)))
  return { free: !months.has(monthKey(today)), banked: Math.max(0, banked - (mulligans.length - months.size)) }
}

export const mulliganAvailable = (mulligans: Mulligan[], today: string, banked = 0) => {
  const left = mulligansLeft(mulligans, today, banked)
  return left.free || left.banked > 0
}

export function earnedBoosters(days: DayLog[]) {
  const { level } = levelFromXp(totalXp(days))
  return [
    ...completedWeeks(days).map((w) => ({ key: w, reason: 'semaine complète' })),
    ...Array.from({ length: levelRewards(level).boosters }, (_, i) => ({ key: `niveau-${i + 2}`, reason: `niveau ${i + 2}` })),
  ]
}

export const unopenedBoosters = (days: DayLog[], opened: Booster[]) =>
  earnedBoosters(days).filter((b) => !opened.some((o) => o.weekStart === b.key))

export function longestRun(days: DayLog[], pick: (d: DayLog) => boolean) {
  const dates = days.filter(pick).map((d) => d.date).sort()
  let best = 0
  let run = 0
  dates.forEach((date, i) => {
    run = i > 0 && daysBetween(dates[i - 1], date) === 1 ? run + 1 : 1
    best = Math.max(best, run)
  })
  return best
}

export function bossHp(month: string) {
  const length = daysInMonth(month)
  let counted = 0
  for (let i = 1; i <= length; i++) {
    const date = `${month}-${String(i).padStart(2, '0')}`
    if (date < DELOAD.start || date > DELOAD.end) counted++
  }
  return Math.round((BOSS_HP_PER_WEEK * counted) / 7)
}

export function bossState(days: DayLog[], month: string, workouts: Workout[]) {
  const maxHp = bossHp(month)
  const inMonth = days.filter((d) => monthKey(d.date) === month).sort((a, b) => a.date.localeCompare(b.date))
  let dealt = 0
  let defeatedOn: string | undefined
  for (const d of inMonth) {
    dealt += bossDamage(d, workouts)
    if (!defeatedOn && dealt >= maxHp) defeatedOn = d.date
  }
  return {
    dealt,
    hp: Math.max(0, maxHp - dealt),
    maxHp,
    defeatedOn,
    days: inMonth,
    length: daysInMonth(month),
  }
}

export function defeatedMonths(days: DayLog[], workouts: Workout[]) {
  const months = [...new Set(days.map((d) => monthKey(d.date)))].sort()
  return months.filter((m) => bossState(days, m, workouts).defeatedOn)
}
