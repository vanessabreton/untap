import { useState } from 'react'
import { db, emptyDay, updateDay } from '../lib/db'
import { addDays, daysBetween, formatLong, formatNumber, formatWeight, monthKey, todayISO, weekStart } from '../lib/dates'
import {
  bossDamage,
  dayXp,
  lastActiveBefore,
  levelFromXp,
  levelRewards,
  mulliganAvailable,
  mulligansLeft,
  JOKER_EVERY,
  totalXp,
  unopenedBoosters,
  reanimateDates,
  REANIMATE_BONUS,
  REANIMATE_MIN_GAP,
  sessionDaysInWeek,
  streak,
  WEEKLY_AIM,
  WEEKLY_GOAL,
  XP,
} from '../lib/game'
import type { Tab } from '../App'
import { minionFor } from '../lib/cards'
import { duel, workoutStarted } from '../lib/combat'
import { MORNING_ROUTINE, plannedFor, ROUTINES } from '../lib/program'
import type { DayLog, GameData, SessionType } from '../lib/types'
import { cycleInfo } from '../lib/weight'

const OTHER_ACTIVITIES: { id: SessionType; label: string }[] = [
  { id: 'ski', label: 'Ski ⛷️' },
  { id: 'autre', label: 'Autre activité' },
]

type Toggle = 'wake' | 'walk' | 'sleep' | 'rest'

const SPELLS: { id: Toggle; art: string; label: string; detail?: string; xp: number }[] = [
  { id: 'wake', art: '🌅', label: 'Routine du matin', detail: MORNING_ROUTINE, xp: XP.wake },
  { id: 'walk', art: '🐕', label: 'Marches avec Léon', detail: '3-4 km', xp: XP.walk },
  { id: 'sleep', art: '🛏️', label: 'Sommeil 7 h 30+', xp: XP.sleep },
  { id: 'rest', art: '🌙', label: 'Jour de repos assumé', detail: 'ou ski avec ton best', xp: XP.rest },
]

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

interface Props {
  data: GameData
  date: string
  setDate: (date: string) => void
  goTo: (tab: Tab) => void
}

export function Today({ data, date, setDate, goTo }: Props) {
  const today = todayISO()
  const day = data.days.find((d) => d.date === date) ?? emptyDay(date)
  const save = (patch: Partial<DayLog>) => updateDay(date, patch)

  const toggleSession = (id: SessionType) =>
    save({ sessions: day.sessions.includes(id) ? day.sessions.filter((s) => s !== id) : [...day.sessions, id] })

  const ws = weekStart(date)
  const prevWs = addDays(ws, -7)
  const weekCount = sessionDaysInWeek(data.days, ws)
  const currentStreak = streak(data.days, data.mulligans, date)
  const isMulliganed = (w: string) => data.mulligans.some((m) => m.weekStart === w)
  const level = levelFromXp(totalXp(data.days))
  const banked = levelRewards(level.level).mulligans
  const left = mulligansLeft(data.mulligans, date, banked)
  const canMulligan = mulliganAvailable(data.mulligans, date, banked)
  const nextGivesMulligan = (level.level + 1) % JOKER_EVERY === 0
  const prevWeekBroken =
    sessionDaysInWeek(data.days, prevWs) < WEEKLY_GOAL &&
    !isMulliganed(prevWs) &&
    streak(data.days, data.mulligans, addDays(prevWs, -1)) > 0
  // Offered on the current week only from Saturday, so it isn't spent on a week still easy to finish.
  const weekendReached = daysBetween(ws, date) >= 5
  const mulliganTarget = prevWeekBroken
    ? prevWs
    : weekendReached && weekCount < WEEKLY_GOAL && !isMulliganed(ws) ? ws : null

  const cycle = cycleInfo(data.days, date)
  const reanimated = reanimateDates(data.days).has(date)
  const lastActive = lastActiveBefore(data.days, date)
  const gap = lastActive ? daysBetween(lastActive, date) - 1 : 0
  const unopened = unopenedBoosters(data.days, data.boosters).length

  return (
    <div className="screen">
      <nav className="day-nav">
        <button className="icon-btn" aria-label="Jour précédent" onClick={() => setDate(addDays(date, -1))}>‹</button>
        <div>
          <p className="eyebrow">{date === today ? 'Ton tour' : date === addDays(today, -1) ? 'Hier' : 'Tour passé'}</p>
          <h1>{formatLong(date)}</h1>
        </div>
        <button className="icon-btn" aria-label="Jour suivant" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>›</button>
      </nav>

      {reanimated && (
        <div className="banner banner-reanimate">🪦✨ <strong>Reanimate !</strong> Tu reviens en jeu : +{REANIMATE_BONUS} XP.</div>
      )}
      {!reanimated && gap >= REANIMATE_MIN_GAP && (
        <div className="banner banner-reanimate">
          🪦 Ça fait {gap} jours. Accomplis n'importe quelle quête aujourd'hui pour un <strong>Reanimate</strong> (+{REANIMATE_BONUS} XP).
        </div>
      )}
      {unopened > 0 && (
        <button className="banner banner-booster" onClick={() => goTo('binder')}>
          🎁 {unopened === 1 ? 'Un booster t\'attend. Ouvre-le' : `${unopened} boosters t'attendent. Ouvre-les`} dans le Classeur ›
        </button>
      )}

      <section className="panel">
        <h2><span aria-hidden="true">⛰️</span> Land drop <small>la pesée, une par jour</small></h2>
        <WeightInput key={date} initial={day.weight} onSave={(weight) => save({ weight })} />
        {cycle && <p className="cycle-day">🌗 Jour {cycle.day} du cycle</p>}
      </section>

      <section className="panel">
        <h2><span aria-hidden="true">⚔️</span> Séance <small>+{XP.session} XP</small></h2>
        <FightCard data={data} date={date} onOpen={() => goTo('duel')} />
        <div className="other-activities">
          {OTHER_ACTIVITIES.map((s) => (
            <button key={s.id} className="chip small" aria-pressed={day.sessions.includes(s.id)} onClick={() => toggleSession(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2><span aria-hidden="true">📜</span> Quêtes du jour</h2>
        <div className="spells">
          {SPELLS.map((s) => {
            const disabled = s.id === 'rest' && day.sessions.length > 0
            return (
              <button key={s.id} className="spell" aria-pressed={day[s.id]} disabled={disabled} onClick={() => save({ [s.id]: !day[s.id] })}>
                <span className="spell-art" aria-hidden="true">{s.art}</span>
                <span className="spell-label">{s.label}{s.detail && <small>{s.detail}</small>}</span>
                <span className="spell-xp">+{s.xp}</span>
              </button>
            )
          })}
        </div>
      </section>

      <p className="day-total">
        <strong>+{dayXp(day) + (reanimated ? REANIMATE_BONUS : 0)} XP</strong> ce tour-ci · <strong>{formatNumber(bossDamage(day, data.workouts), 2)}</strong> dégâts au boss
        <br />
        <small>Niveau {level.level + 1} dans {level.needed - level.into} XP : 🎁 un booster{nextGivesMulligan ? ' + 🔄 un mulligan en réserve' : ''}</small>
      </p>

      <section className="panel">
        <h2><span aria-hidden="true">🔥</span> Semaine <small>{weekCount} / {WEEKLY_AIM} séances{weekCount >= WEEKLY_GOAL ? ' · semaine réussie ✓' : ` · réussie dès ${WEEKLY_GOAL}`}</small></h2>
        <ol className="week">
          {WEEKDAYS.map((label, i) => {
            const d = addDays(ws, i)
            const log = data.days.find((x) => x.date === d)
            const done = !!log && log.sessions.length > 0
            return (
              <li key={d} className={`${done ? 'done' : ''}${d === date ? ' current' : ''}`}>
                <button onClick={() => d <= today && setDate(d)} disabled={d > today} aria-label={formatLong(d)}>
                  <span>{label}</span>
                  <i aria-hidden="true">{done ? '⚔️' : log?.rest ? '🌙' : ''}</i>
                </button>
              </li>
            )
          })}
        </ol>
        <p className="streak">
          Streak : <strong>{currentStreak} {currentStreak > 1 ? 'semaines' : 'semaine'}</strong>
          {isMulliganed(ws) && ' · semaine sauvée par un mulligan'}
        </p>
        {mulliganTarget && canMulligan && (
          <button className="ghost-btn" onClick={() => db.mulligans.put({ weekStart: mulliganTarget, date })}>
            🔄 {mulliganTarget === prevWs ? 'Mulligan sur la semaine dernière' : 'Semaine difficile ? Prends un mulligan'}
            <small>{left.free ? 'gratuit ce mois-ci · garde ta streak' : `${left.banked} en réserve · garde ta streak`}</small>
          </button>
        )}
      </section>

    </div>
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
        placeholder="141,2"
        aria-label="Poids en livres"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
      />
      <span>lb</span>
      {initial != null && <span className="played">Joué ✓</span>}
    </form>
  )
}

// The day's fight: what was started today, else the planned session. Sessions only count through Combat.
function FightCard({ data, date, onOpen }: { data: GameData; date: string; onOpen: () => void }) {
  const started = data.workouts.filter((w) => w.date === date && workoutStarted(w))
  const type = started.at(-1)?.type ?? plannedFor(date, data.workouts)
  if (!type) {
    return (
      <button className="fight-card" onClick={onOpen}>
        <span className="fight-art" aria-hidden="true">🌙</span>
        <span className="fight-body">
          <strong>Dimanche : repos, ou ski</strong>
          <small>Envie de bouger quand même ? Choisis une séance ›</small>
        </span>
      </button>
    )
  }
  const opponent = minionFor(monthKey(date), type)
  const workout = started.find((w) => w.type === type)
  const fight = workout ? duel(workout, data.workouts) : null
  const pct = fight ? Math.min(100, Math.round((fight.dealt / fight.hp) * 100)) : 0
  return (
    <button className={`fight-card color-${opponent.color}${fight?.ko ? ' ko' : ''}`} onClick={onOpen}>
      <span className="fight-art" aria-hidden="true">{opponent.art}</span>
      <span className="fight-body">
        <small>{ROUTINES[type].short} · {ROUTINES[type].minutes}</small>
        <strong>{opponent.name}</strong>
        {fight ? (
          <>
            <span className="hp"><span className="hp-fill" style={{ width: `${100 - pct}%` }} /></span>
            <small>{fight.ko ? 'K.O. ✓' : `En combat · ${pct} %`}</small>
          </>
        ) : (
          <small>Pas encore affrontée · lancer le combat ›</small>
        )}
      </span>
    </button>
  )
}
