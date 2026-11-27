import { useState } from 'react'
import { Glyph } from '../components/Glyph'
import { ownedTrophies, unlockedAchievements } from '../lib/cards'
import { abilities, BACKS, conditionsFor, ENERGIES, formatMod, MOODS } from '../lib/character'
import { addDays, daysBetween, formatShort, formatWeight, todayISO } from '../lib/dates'
import { emptyDay, updateDay } from '../lib/db'
import { bestStreak, levelFromXp, streak, totalXp } from '../lib/game'
import type { GameData, Measures } from '../lib/types'
import { computeTrend, cycleInfo, trendAt } from '../lib/weight'
import { Trend } from './Trend'

const MEASURES: { id: keyof Measures; label: string }[] = [
  { id: 'waist', label: 'Taille' },
  { id: 'hips', label: 'Hanches' },
  { id: 'thigh', label: 'Cuisse' },
  { id: 'arm', label: 'Bras' },
]

const EQUIPMENT = [
  'Haltères ajustables, jusqu\'à 52,5 lb chacun',
  'Tapis de course',
  'Tapis de yoga',
  'Divan (banc improvisé)',
  'Skis',
]

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${formatWeight(Math.abs(n))} lb`

export function Character({ data }: { data: GameData }) {
  const today = todayISO()
  const day = data.days.find((d) => d.date === today) ?? emptyDay(today)
  const level = levelFromXp(totalXp(data.days))
  const stats = abilities(data, today)
  const conditions = conditionsFor(day)
  const c = day.checkin ?? {}

  const points = computeTrend(data.days)
  const trend = trendAt(points, today)
  const trendWeek = trendAt(points, addDays(today, -7))
  const cycle = cycleInfo(data.days, today)
  const lastMeasured = [...data.days].reverse().find((d) => d.measures && Object.values(d.measures).some((v) => v != null))
  const measureDue = !lastMeasured || daysBetween(lastMeasured.date, today) >= 28

  const journal = [...data.days]
    .filter((d) => d.checkin && (d.checkin.mood != null || d.checkin.energy != null || d.checkin.back || d.checkin.note))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 14)

  return (
    <div className="screen sheet">
      <header className="panel sheet-head">
        <Glyph art="monk" className="sheet-portrait" />
        <div className="sheet-id">
          <p className="eyebrow">Fiche de personnage</p>
          <h1>Moine, niveau {level.level}</h1>
          <p className="sheet-sub">{level.title} · {level.into} / {level.needed} XP</p>
          <p className="sheet-sub">Constance {streak(data.days, data.mulligans, today)} sem. · record {bestStreak(data.days, data.mulligans)} sem.</p>
        </div>
      </header>

      <section className="panel">
        <h2><Glyph art="brain" className="h2-glyph" /> Caractéristiques <small>sur 12 semaines · ne redescendent jamais</small></h2>
        <div className="abilities">
          {stats.map((a) => (
            <div key={a.abbr} className="ability" title={`${a.name} : ${a.hint}`}>
              <span className="ability-abbr">{a.abbr}</span>
              <span className="ability-mod">{formatMod(a.mod)}</span>
              <span className="ability-score">{a.score}</span>
              <small className="ability-hint">{a.hint}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2><Glyph art="lotus" className="h2-glyph" /> Aujourd'hui <small>points de vie et conditions</small></h2>
        {c.energy == null && c.mood == null && !c.back ? (
          <p className="note">Pas encore de check-in. Il se fait au réveil, dans Tour.</p>
        ) : (
          <>
            <div className="hp-row">
              <span className="hp-label-small">Points de vie</span>
              <span className="hp-pips" aria-label={`${c.energy ?? 0} sur 5`}>
                {ENERGIES.map((e, i) => <i key={e} className={c.energy != null && i < c.energy ? 'lit' : ''} />)}
              </span>
              <span className="note">{c.energy != null ? ENERGIES[c.energy - 1] : ''}</span>
            </div>
            <p className="note">
              {c.mood != null && <>Humeur : <strong>{MOODS[c.mood - 1].toLowerCase()}</strong>. </>}
              {c.back && <>Dos : <strong>{BACKS.find((b) => b.id === c.back)!.label.toLowerCase()}</strong>.</>}
            </p>
            {conditions.length > 0 ? (
              <ul className="condition-list">
                {conditions.map((k) => (
                  <li key={k.id}><span className={`condition condition-${k.id}`}>{k.label}</span> {k.effect}.</li>
                ))}
              </ul>
            ) : (
              <p className="note">Aucune condition. La séance prévue tient.</p>
            )}
          </>
        )}
      </section>

      <section className="panel">
        <h2><Glyph art="quill" className="h2-glyph" /> Journal de campagne</h2>
        <NoteInput key={today} initial={c.note} onSave={(note) => updateDay(today, { checkin: { ...day.checkin, note: note || undefined } })} />
        {journal.length > 0 && (
          <ol className="journal">
            {journal.map((d) => {
              const k = d.checkin!
              const facts = [
                k.mood != null && MOODS[k.mood - 1],
                k.energy != null && `énergie ${ENERGIES[k.energy - 1].toLowerCase()}`,
                k.back && k.back !== 'ok' && `dos ${BACKS.find((b) => b.id === k.back)!.label.toLowerCase()}`,
              ].filter(Boolean).join(' · ')
              return (
                <li key={d.date}>
                  <span className="journal-date">{formatShort(d.date)}</span>
                  <span className="journal-body">
                    {facts && <span>{facts}</span>}
                    {k.note && <q>{k.note}</q>}
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </section>

      <section className="panel">
        <h2><Glyph art="measure" className="h2-glyph" /> Description physique <small>consignée, jamais notée</small></h2>
        <div className="weigh-in">
          <span className="checkin-label">Pesée du jour <small>facultative</small></span>
          <WeightInput key={today} initial={day.weight} onSave={(weight) => updateDay(today, { weight })} />
        </div>
        <dl className="sheet-facts">
          <div><dt>Poids (tendance)</dt><dd>{trend != null ? `${formatWeight(trend)} lb` : '·'}{trend != null && trendWeek != null && <small> {signed(trend - trendWeek)} en 7 jours</small>}</dd></div>
          <div><dt>Cycle</dt><dd>{cycle ? `jour ${cycle.day}` : '·'}</dd></div>
          {lastMeasured && MEASURES.map((m) => lastMeasured.measures![m.id] != null && (
            <div key={m.id}><dt>{m.label}</dt><dd>{formatWeight(lastMeasured.measures![m.id]!)} po</dd></div>
          ))}
        </dl>
        {lastMeasured && <p className="note">Mensurations du {formatShort(lastMeasured.date)}.</p>}
        <details className="measure-form" open={measureDue}>
          <summary>{measureDue ? 'Prendre tes mensurations du mois' : 'Mettre à jour les mensurations'}</summary>
          <div className="measure-grid">
            {MEASURES.map((m) => (
              <MeasureInput
                key={m.id}
                label={m.label}
                initial={day.measures?.[m.id]}
                onSave={(v) => updateDay(today, { measures: { ...day.measures, [m.id]: v } })}
              />
            ))}
          </div>
          <p className="note">Une fois par mois suffit, toujours au même endroit, le matin. Elles montrent mieux que la balance ce que la muscu change.</p>
        </details>
      </section>

      <details className="panel ledger">
        <summary>Registre des pesées et du cycle</summary>
        <Trend data={data} embedded />
      </details>

      <section className="panel">
        <h2><Glyph art="pack" className="h2-glyph" /> Dons et équipement</h2>
        <p className="note">
          <strong>{unlockedAchievements(data).size}</strong> exploits débloqués · <strong>{ownedTrophies(data).length}</strong> boss vaincus. Les cartes sont dans le Classeur.
        </p>
        <ul className="equipment">
          {EQUIPMENT.map((e) => <li key={e}>{e}</li>)}
        </ul>
      </section>
    </div>
  )
}

function NoteInput({ initial, onSave }: { initial?: string; onSave: (note: string) => void }) {
  const [value, setValue] = useState(initial ?? '')
  return (
    <label className="note-input">
      <span>La note du jour</span>
      <textarea rows={3} placeholder="Comment ça va, vraiment ? Une victoire, une douleur, une envie…" value={value} onChange={(e) => setValue(e.target.value)} onBlur={() => onSave(value.trim())} />
    </label>
  )
}

function MeasureInput({ label, initial, onSave }: { label: string; initial?: number; onSave: (v: number | undefined) => void }) {
  const [value, setValue] = useState(initial != null ? formatWeight(initial) : '')
  const commit = () => {
    const parsed = Number.parseFloat(value.replace(',', '.'))
    onSave(Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 10) / 10 : undefined)
  }
  return (
    <label className="number-field">
      <span>{label}</span>
      <span className="number-input">
        <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} onBlur={commit} aria-label={`${label} en pouces`} />
        <small>po</small>
      </span>
    </label>
  )
}

function WeightInput({ initial, onSave }: { initial?: number; onSave: (w: number | undefined) => void }) {
  const [value, setValue] = useState(initial != null ? formatWeight(initial) : '')
  const commit = () => {
    const parsed = Number.parseFloat(value.replace(',', '.'))
    onSave(Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 10) / 10 : undefined)
  }
  return (
    <form className="weight" onSubmit={(e) => { e.preventDefault(); commit(); (document.activeElement as HTMLElement)?.blur() }}>
      <input
        inputMode="decimal"
        placeholder="lb"
        aria-label="Poids en livres"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
      />
      <span>lb</span>
    </form>
  )
}
