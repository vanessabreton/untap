import { describe, expect, it } from 'vitest'
import { MILESTONES, milestoneLevel } from './cards'
import { crits, duel, workoutDamage, workoutId } from './combat'
import { emptyDay } from './db'
import {
  bestStreak,
  bossHp,
  bossState,
  dayXp,
  levelFromXp,
  levelRewards,
  mulliganAvailable,
  reanimateDates,
  streak,
  totalXp,
} from './game'
import { plannedFor, ROUTINES, type RoutineId } from './program'
import type { DayLog, GameData, Workout } from './types'
import { computeTrend, cycleInfo } from './weight'

const day = (date: string, patch: Partial<DayLog> = {}): DayLog => ({ ...emptyDay(date), ...patch })
const session = (date: string) => day(date, { sessions: ['jambesA'] })

const allSets = (type: RoutineId, reps = 8) =>
  Object.fromEntries(ROUTINES[type].exercises.filter((e) => !e.optional).map((e) => [e.id, Array(e.sets).fill(e.measure === 'tick' ? 1 : reps)]))

const legs = (date: string, patch: Partial<Workout> = {}): Workout => ({
  id: workoutId(date, 'jambesA'), date, type: 'jambesA', location: 'mtl', sets: allSets('jambesA'), loads: {}, rir: {}, ...patch,
})

describe('dayXp', () => {
  it('counts a single session even when two are logged', () => {
    expect(dayXp(day('2026-11-02', { sessions: ['jambesA', 'cardio'] }))).toBe(30)
  })

  it('ignores rest on a training day', () => {
    expect(dayXp(day('2026-11-02', { sessions: ['cardio'], rest: true }))).toBe(30)
    expect(dayXp(day('2026-11-02', { rest: true }))).toBe(15)
  })

  it('caps a perfect day', () => {
    const perfect = day('2026-11-02', { weight: 140, wake: true, walk: true, sessions: ['jambesA'], sleep: true })
    expect(dayXp(perfect)).toBeLessThanOrEqual(100)
  })
})

describe('reanimate', () => {
  it('triggers after 4 empty days, not 3', () => {
    const days = [day('2026-11-01', { sleep: true }), day('2026-11-05', { sleep: true }), day('2026-11-10', { sleep: true })]
    expect([...reanimateDates(days)]).toEqual(['2026-11-10'])
    expect(totalXp(days)).toBe(3 * 10 + 50)
  })
})

describe('levels', () => {
  it('rewards a booster per level and a mulligan every third level', () => {
    expect(levelRewards(1)).toEqual({ boosters: 0, mulligans: 0 })
    expect(levelRewards(3)).toEqual({ boosters: 2, mulligans: 1 })
    expect(levelRewards(6)).toEqual({ boosters: 5, mulligans: 2 })
  })

  it('needs 200 then 300 XP', () => {
    expect(levelFromXp(199).level).toBe(1)
    expect(levelFromXp(200).level).toBe(2)
    expect(levelFromXp(499).level).toBe(2)
    expect(levelFromXp(500)).toMatchObject({ level: 3, into: 0, title: 'Mage' })
  })
})

describe('weekly streak', () => {
  const twoWeeks = ['2026-10-19', '2026-10-21', '2026-10-24', '2026-10-26', '2026-10-28', '2026-10-31'].map(session)

  it('does not break on the week in progress', () => {
    expect(streak(twoWeeks, [], '2026-11-03')).toBe(2)
  })

  it('breaks on an incomplete past week unless it was mulliganed', () => {
    const days = [...twoWeeks, session('2026-11-02'), ...['2026-11-09', '2026-11-11', '2026-11-13'].map(session)]
    expect(streak(days, [], '2026-11-14')).toBe(1)
    expect(streak(days, [{ weekStart: '2026-11-02', date: '2026-11-08' }], '2026-11-14')).toBe(4)
    expect(bestStreak(days, [{ weekStart: '2026-11-02', date: '2026-11-08' }])).toBe(4)
  })

  it('spends banked mulligans once the free one of the month is used', () => {
    const used = [{ weekStart: '2026-11-02', date: '2026-11-08' }]
    expect(mulliganAvailable(used, '2026-11-20', 0)).toBe(false)
    expect(mulliganAvailable(used, '2026-11-20', 1)).toBe(true)
    expect(mulliganAvailable([...used, { weekStart: '2026-11-09', date: '2026-11-15' }], '2026-11-20', 1)).toBe(false)
  })

  it('allows one mulligan per calendar month', () => {
    const used = [{ weekStart: '2026-11-02', date: '2026-11-08' }]
    expect(mulliganAvailable(used, '2026-11-20')).toBe(false)
    expect(mulliganAvailable(used, '2026-12-01')).toBe(true)
  })
})

describe('boss', () => {
  // Two full sessions a week (Mon, Thu), the morning routine four days out of seven, no weigh-in.
  const month = (m = '2026-11', len = 30) => {
    const days: DayLog[] = []
    const workouts: Workout[] = []
    for (let d = 1; d <= len; d++) {
      const date = `${m}-${String(d).padStart(2, '0')}`
      const dow = (new Date(`${date}T12:00`).getDay() + 6) % 7
      const trains = dow === 0 || dow === 3
      if (trains) workouts.push(legs(date))
      days.push(day(date, { sessions: trains ? ['jambesA'] : [], wake: dow < 4 }))
    }
    return { days, workouts }
  }

  it('falls to a month of successful weeks in the last week', () => {
    const { days, workouts } = month()
    const state = bossState(days, '2026-11', workouts)
    expect(state.defeatedOn).toBeDefined()
    expect(state.defeatedOn! >= '2026-11-23').toBe(true)
  })

  it('gives no HP for holiday days', () => {
    expect(bossHp('2026-12')).toBeLessThan(bossHp('2026-11'))
    const { days, workouts } = month('2026-12', 31)
    expect(bossState(days, '2026-12', workouts).defeatedOn).toBeDefined()
  })

  it('ignores the weigh-in', () => {
    expect(dayXp(day('2026-11-02', { weight: 140 }))).toBe(0)
  })

  it('hits softer when sessions are only ticked', () => {
    const { days, workouts } = month()
    expect(bossState(days, '2026-11', []).dealt).toBeLessThan(bossState(days, '2026-11', workouts).dealt)
  })
})

describe('fight', () => {
  it('is a K.O. when every set is done, optional items aside', () => {
    expect(duel(legs('2026-11-02'), [])).toMatchObject({ ko: true })
    expect(duel(legs('2026-11-02', { sets: { rdl: [8, 8, 8] } }), [])).toMatchObject({ ko: false, dealt: 6 })
  })

  it('scales boss damage with completion', () => {
    expect(workoutDamage(legs('2026-11-02'), []).total).toBe(8)
    expect(workoutDamage(legs('2026-11-02', { sets: {} }), []).total).toBe(0)
  })

  it('crits on double progression once the solid block is done', () => {
    const before = legs('2026-11-02', { loads: { rdl: 30 }, sets: { ...allSets('jambesA'), rdl: [8, 8, 8] } })
    const heavier = legs('2026-11-09', { loads: { rdl: 35 }, sets: { ...allSets('jambesA'), rdl: [6, 6, 6] } })
    const moreReps = legs('2026-11-09', { loads: { rdl: 30 }, sets: { ...allSets('jambesA'), rdl: [9, 9, 8] } })
    expect(crits(heavier, [before]).map((e) => e.id)).toEqual(['rdl'])
    expect(crits(moreReps, [before]).map((e) => e.id)).toEqual(['rdl'])
    expect(crits({ ...moreReps, location: 'chalet' }, [before])).toEqual([])
    expect(crits({ ...heavier, sets: { ...heavier.sets, 'side-plank': [30] } }, [before])).toEqual([])
  })

  it('never crits at failure', () => {
    const before = legs('2026-11-02', { loads: { rdl: 30 } })
    const now = legs('2026-11-09', { loads: { rdl: 35 }, rir: { rdl: 0 } })
    expect(crits(now, [before])).toEqual([])
  })

  it('expects 2 sets instead of 3 during the Christmas deload', () => {
    const deload = legs('2026-12-22', { id: workoutId('2026-12-22', 'jambesA'), sets: { ...allSets('jambesA'), rdl: [8, 8], squat_bulgare: [8, 8], squat_front_rack: [8, 8], hip_thrust: [8, 8], marche_fermier: [1, 1] } })
    expect(duel(deload, [])).toMatchObject({ ko: true })
  })

  it('scores cardio by minutes', () => {
    const cardio: Workout = { id: workoutId('2026-11-07', 'cardio'), date: '2026-11-07', type: 'cardio', location: 'mtl', sets: {}, loads: {}, rir: {}, minutes: 30 }
    expect(duel(cardio, [])).toMatchObject({ hp: 30, ko: true })
    expect(workoutDamage(cardio, []).total).toBe(7)
  })
})

describe('milestones', () => {
  it('levels the RDL from logged sets of 10', () => {
    const rdl = MILESTONES.find((m) => m.id === 'rdl')!
    const data: GameData = { days: [], boosters: [], mulligans: [], claims: [], workouts: [legs('2026-11-02', { loads: { rdl: 45 }, sets: { rdl: [10, 10, 9] } })] }
    expect(milestoneLevel(rdl, data)).toBe(2)
    expect(milestoneLevel(rdl, { ...data, claims: [{ cardId: 'jalon:rdl:3', date: '2026-11-03' }] })).toBe(3)
  })
})

describe('trend', () => {
  it('moves 10 % toward a new weigh-in per day', () => {
    const points = computeTrend([day('2026-11-01', { weight: 140 }), day('2026-11-02', { weight: 150 })])
    expect(points[1].trend).toBeCloseTo(141)
  })

  it('finds the same cycle day in the previous cycle', () => {
    const days = [day('2026-10-01', { periodStart: true }), day('2026-10-29', { periodStart: true })]
    expect(cycleInfo(days, '2026-11-03')).toEqual({ start: '2026-10-29', day: 6, sameDayLastCycle: '2026-10-06' })
  })
})

describe('bloc 2 queue', () => {
  const started = (date: string, type: Workout['type']): Workout => ({ id: workoutId(date, type), date, type, location: 'mtl', sets: { rdl: [8] }, loads: {}, rir: {} })

  it('keeps the fixed weekdays before bloc 2', () => {
    expect(plannedFor('2026-11-23', [])).toBe('jambesA')
    expect(plannedFor('2026-11-22', [])).toBe(null)
  })

  it('starts with full A, then alternates whatever the weekday', () => {
    expect(plannedFor('2026-11-30', [])).toBe('fullA')
    expect(plannedFor('2026-12-03', [started('2026-11-30', 'fullA')])).toBe('fullB')
    expect(plannedFor('2026-12-10', [started('2026-11-30', 'fullA'), started('2026-12-02', 'cardio'), started('2026-12-04', 'fullB')])).toBe('fullA')
  })

  it('ignores a full body opened but not started', () => {
    const empty = { ...started('2026-12-01', 'fullA'), sets: {} }
    expect(plannedFor('2026-12-02', [empty])).toBe('fullA')
  })
})
