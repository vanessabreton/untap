import { daysBetween, todayISO } from './dates'
import type { GameData } from './types'

const KEY = 'untap:lastExport'

export function lastExport(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

// Days since the last export, or null when the game has never been saved.
export function daysSinceExport(today = todayISO()) {
  const last = lastExport()
  return last ? daysBetween(last, today) : null
}

export function exportData(data: GameData) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `untap-${todayISO()}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  try {
    localStorage.setItem(KEY, todayISO())
  } catch {
    // Private mode: the reminder simply keeps showing.
  }
}
