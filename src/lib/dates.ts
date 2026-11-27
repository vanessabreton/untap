const pad = (n: number) => String(n).padStart(2, '0')

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const fromISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayISO = () => toISO(new Date())

export const addDays = (s: string, n: number) => {
  const d = fromISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

// Math.round absorbs the 1-hour shift on DST transitions.
export const daysBetween = (a: string, b: string) =>
  Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000)

export const weekStart = (s: string) => {
  const d = fromISO(s)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return toISO(d)
}

export const monthKey = (s: string) => s.slice(0, 7)

export const daysInMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export const formatLong = (s: string) =>
  fromISO(s).toLocaleDateString('fr-CA', { weekday: 'long', day: 'numeric', month: 'long' })

export const formatShort = (s: string) =>
  fromISO(s).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' })

export const formatMonth = (month: string) =>
  fromISO(`${month}-01`).toLocaleDateString('fr-CA', { month: 'long', year: 'numeric' })

export const formatNumber = (n: number, digits = 1) =>
  n.toLocaleString('fr-CA', { minimumFractionDigits: 0, maximumFractionDigits: digits })

export const damageLabel = (n: number) => `${formatNumber(n, 2)}\u00a0dégât${n >= 2 ? 's' : ''}`

export const formatWeight = (n: number) =>
  n.toLocaleString('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
