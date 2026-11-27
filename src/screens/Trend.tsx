import { useState } from 'react'
import { WeightChart } from '../components/WeightChart'
import { addDays, formatShort, formatWeight, todayISO } from '../lib/dates'
import { updateDay } from '../lib/db'
import type { GameData } from '../lib/types'
import { computeTrend, cycleInfo, trendAt } from '../lib/weight'

const RANGES = [
  { days: 30, label: '30 j' },
  { days: 90, label: '90 j' },
  { days: 365, label: '1 an' },
]

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${formatWeight(Math.abs(n))} lb`

// Weight and cycle ledger, embedded in the character sheet. Logged, never rewarded.
export function Trend({ data, embedded = false }: { data: GameData; embedded?: boolean }) {
  const [range, setRange] = useState(30)
  const today = todayISO()
  const points = computeTrend(data.days)
  const current = trendAt(points, today)
  const weekAgo = trendAt(points, addDays(today, -7))
  const monthAgo = trendAt(points, addDays(today, -30))
  const cycle = cycleInfo(data.days, today)
  const sameCycleDay = cycle?.sameDayLastCycle ? trendAt(points, cycle.sameDayLastCycle) : undefined
  const periodStarts = data.days.filter((d) => d.periodStart).map((d) => d.date)
  const lastStart = [...periodStarts].sort().at(-1)
  // Correcting the date moves the latest cycle start; an empty value forgets it.
  const moveStart = async (date: string) => {
    if (lastStart) await updateDay(lastStart, { periodStart: false })
    if (date) await updateDay(date, { periodStart: true })
  }

  return (
    <div className={embedded ? 'ledger-body' : 'screen'}>
      {!embedded && (
        <header className="screen-head">
          <p className="eyebrow">Moyenne mobile</p>
          <h1>Tendance</h1>
        </header>
      )}

      {current == null ? (
        <section className="panel"><p className="empty">Aucune pesée pour l'instant. Elle se note au bas de Tour, si tu en as envie.</p></section>
      ) : (
        <>
          <section className="hero hero-quiet">
            <p className="hero-value">{formatWeight(current)} <small>lb</small></p>
            <p className="hero-label">Tendance aujourd'hui</p>
            <dl className="stats">
              {weekAgo != null && <div><dt>7 jours</dt><dd>{signed(current - weekAgo)}</dd></div>}
              {monthAgo != null && <div><dt>30 jours</dt><dd>{signed(current - monthAgo)}</dd></div>}
              {sameCycleDay != null && <div><dt>vs J{cycle!.day} du cycle précédent</dt><dd>{signed(current - sameCycleDay)}</dd></div>}
            </dl>
          </section>

          <section className="panel">
            <div className="segmented" role="group" aria-label="Période">
              {RANGES.map((r) => (
                <button key={r.days} aria-pressed={range === r.days} onClick={() => setRange(r.days)}>{r.label}</button>
              ))}
            </div>
            <WeightChart points={points} periodStarts={periodStarts} from={addDays(today, -range)} to={today} />
          </section>
        </>
      )}

      <section className="panel">
        <h2>Cycle <small>{cycle ? `jour$ ${cycle.day}` : 'inconnu pour l\'instant'}</small></h2>
        <p className="note">
          Sert seulement à comparer ta tendance au même jour du cycle précédent, plutôt qu'à la semaine dernière. Facultatif.
        </p>
        <label className="number-field cycle-start">
          <span>Début des dernières règles</span>
          <input type="date" max={today} value={lastStart ?? ''} onChange={(e) => moveStart(e.target.value)} />
        </label>
        <div className="row">
          {lastStart !== today && (
            <button className="ghost-btn small" onClick={() => updateDay(today, { periodStart: true })}>Nouveau cycle aujourd'hui</button>
          )}
          {lastStart && (
            <button className="ghost-btn small" onClick={() => moveStart('')}>Je ne sais pas</button>
          )}
        </div>
      </section>

      <p className="note center">La balance bouge tous les jours. La tendance, elle, dit la vérité.</p>

      {points.length > 0 && (
        <details className="panel table-view">
          <summary>Voir les pesées en tableau</summary>
          <table>
            <thead><tr><th>Date</th><th>Pesée</th><th>Tendance</th></tr></thead>
            <tbody>
              {[...points].reverse().slice(0, 60).map((p) => (
                <tr key={p.date}><td>{formatShort(p.date)}</td><td>{formatWeight(p.weight)}</td><td>{formatWeight(p.trend)}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  )
}
