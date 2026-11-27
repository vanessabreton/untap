import { addDays, daysBetween } from './dates'
import type { DayLog } from './types'

export interface TrendPoint {
  date: string
  weight: number
  trend: number
}

// Exponential moving average at 10 % per day, scaled by the gap between weigh-ins,
// so skipped days neither freeze nor jolt the trend.
export function computeTrend(days: DayLog[]): TrendPoint[] {
  const weighed = days.filter((d) => d.weight != null).sort((a, b) => a.date.localeCompare(b.date))
  const points: TrendPoint[] = []
  for (const d of weighed) {
    const prev = points.at(-1)
    const weight = d.weight!
    const trend = prev ? prev.trend + (1 - 0.9 ** daysBetween(prev.date, d.date)) * (weight - prev.trend) : weight
    points.push({ date: d.date, weight, trend })
  }
  return points
}

export function trendAt(points: TrendPoint[], date: string) {
  return points.filter((p) => p.date <= date).at(-1)?.trend
}

export function cycleInfo(days: DayLog[], date: string) {
  const starts = days.filter((d) => d.periodStart && d.date <= date).map((d) => d.date).sort()
  const start = starts.at(-1)
  if (!start) return null
  const day = daysBetween(start, date) + 1
  const prevStart = starts.at(-2)
  const sameDayLastCycle = prevStart ? addDays(prevStart, day - 1) : undefined
  return {
    start,
    day,
    sameDayLastCycle: sameDayLastCycle && sameDayLastCycle < start ? sameDayLastCycle : undefined,
  }
}
