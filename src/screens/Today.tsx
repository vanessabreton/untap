import { useState } from 'react'
import { db, emptyDay, updateDay } from '../lib/db'
import { addDays, damageLabel, daysBetween, formatLong, formatNumber, monthKey, todayISO, weekStart } from '../lib/dates'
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
  bossState,
  sessionDaysInWeek,
  streak,
  WEEKLY_AIM,
  WEEKLY_GOAL,
  XP,
} from '../lib/game'
import type { Go } from '../App'
import { bossFor, minionFor } from '../lib/cards'
import { daysSinceExport, exportData } from '../lib/backup'
import { BACKS, conditionsFor, ENERGIES, MOODS, suggestedFor, type Condition } from '../lib/character'
import { duel, workoutStarted } from '../lib/combat'
import { MORNING_ROUTINE, ROUTINES, type RoutineId } from '../lib/program'
import type { Checkin, DayLog, GameData, SessionType } from '../lib/types'
import { Glyph } from '../components/Glyph'
import { ART } from '../lib/art.generated'

const OTHER_ACTIVITIES: { id: SessionType; label: string }[] = [
  { id: 'ski', label: 'Ski' },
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
  go: Go
}

export function Today({ data, date, setDate, go }: Props) {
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

  const reanimated = reanimateDates(data.days).has(date)
  const lastActive = lastActiveBefore(data.days, date)
  const gap = lastActive ? daysBetween(lastActive, date) - 1 : 0
  const unopened = unopenedBoosters(data.days, data.boosters).length
  const [exported, setExported] = useState(false)
  const sinceExport = daysSinceExport(today)
  const needsBackup = !exported && data.days.length > 0 && (sinceExport == null || sinceExport > 7)
  const suggestion = suggestedFor(date, data)
  const conditions = conditionsFor(day)
  const month = monthKey(date)
  const boss = bossFor(month)
  const bossNow = bossState(data.days, month, data.workouts)
  const saveCheckin = (patch: Partial<Checkin>) => save({ checkin: { ...day.checkin, ...patch } })

  return (
    <div className="screen">
      <nav className="day-nav">
        <button className="icon-btn day-arrow" aria-label="Jour précédent" onClick={() => setDate(addDays(date, -1))}>{ART.manicule ? <Glyph art="manicule" className="manicule manicule-prev" /> : <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>}</button>
        <div>
          <p className="eyebrow">{date === today ? 'Ton tour' : date === addDays(today, -1) ? 'Hier' : 'Tour passé'}</p>
          <h1>{formatLong(date)}</h1>
        </div>
        <button className="icon-btn day-arrow" aria-label="Jour suivant" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>{ART.manicule ? <Glyph art="manicule" className="manicule" /> : <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>}</button>
      </nav>

      {reanimated && (
        <div className="banner banner-reanimate"><Glyph art="🪦" className="inline-glyph" /> <strong>Reanimate !</strong> Tu reviens en jeu : +{REANIMATE_BONUS} XP.</div>
      )}
      {!reanimated && gap >= REANIMATE_MIN_GAP && (
        <div className="banner banner-reanimate">
          <Glyph art="🪦" className="inline-glyph" /> Ça fait {gap} jours. Accomplis n'importe quelle quête aujourd'hui pour un <strong>Reanimate</strong> (+{REANIMATE_BONUS} XP), sans rien rattraper.
        </div>
      )}
      {needsBackup && (
        <div className="banner banner-backup">
          <span><Glyph art="💾" className="inline-glyph" /> {sinceExport == null ? 'Ta partie n\'a jamais été sauvegardée.' : `Dernière sauvegarde il y a ${sinceExport} jours.`} Tes données vivent seulement dans ce navigateur.</span>
          <button className="ghost-btn small" onClick={() => { exportData(data); setExported(true) }}>Sauvegarder</button>
        </div>
      )}
      {unopened > 0 && (
        <button className="banner banner-booster" onClick={() => go('binder')}>
          <Glyph art="🎁" className="inline-glyph" /> {unopened === 1 ? 'Un booster t\'attend. Ouvre-le' : `${unopened} boosters t'attendent. Ouvre-les`} dans le Classeur ›
        </button>
      )}

      <section className="panel">
        <h2><Glyph art="🔥" className="h2-glyph" /> Semaine <small>{weekCount} / {WEEKLY_AIM} séances{weekCount >= WEEKLY_GOAL ? ' · semaine réussie ✓' : ` · réussie dès ${WEEKLY_GOAL}`}</small></h2>
        <ol className="week">
          {WEEKDAYS.map((label, i) => {
            const d = addDays(ws, i)
            const log = data.days.find((x) => x.date === d)
            const done = !!log && log.sessions.length > 0
            return (
              <li key={d} className={`${done ? 'done' : log?.rest ? 'rest' : ''}${d === date ? ' current' : ''}`}>
                <button onClick={() => d <= today && setDate(d)} disabled={d > today} aria-label={formatLong(d)}>
                  <span>{label}</span>
                  <i aria-hidden="true">{done ? <Glyph art="⚔️" /> : log?.rest ? <Glyph art="🌙" /> : null}</i>
                </button>
              </li>
            )
          })}
        </ol>
        <p className="streak">
          Constance : <strong>{currentStreak} {currentStreak > 1 ? 'semaines' : 'semaine'}</strong>
          {isMulliganed(ws) && ' · semaine sauvée par un mulligan'}
        </p>
        {mulliganTarget && canMulligan && (
          <button className="ghost-btn" onClick={() => db.mulligans.put({ weekStart: mulliganTarget, date })}>
            <span><Glyph art="🔄" className="inline-glyph" /> {mulliganTarget === prevWs ? 'Mulligan sur la semaine dernière' : 'Semaine difficile ? Prends un mulligan'}</span>
            <small>{left.free ? 'gratuit ce mois-ci · garde ta constance' : `${left.banked} en réserve · garde ta constance`}</small>
          </button>
        )}
      </section>

      <CheckinPanel key={date} day={day} conditions={conditions} onSave={saveCheckin} />

      <section className="panel">
        <h2><Glyph art="⚔️" className="h2-glyph" /> Séance <small>+{XP.session} XP</small></h2>
        {suggestion.because && (
          <p className="condition-note"><span className={`condition condition-${suggestion.because.id}`}>{suggestion.because.label}</span> {suggestion.because.effect}.</p>
        )}
        <FightCard data={data} date={date} type={suggestion.type} onOpen={() => go('duel')} />
        <div className="other-activities">
          {suggestion.type !== 'cardio' && (
            <button className="chip small" aria-pressed={day.sessions.includes('cardio')} onClick={() => go('duel', 'cardio')}>
              Course facile ›
            </button>
          )}
          {OTHER_ACTIVITIES.map((s) => (
            <button key={s.id} className="chip small" aria-pressed={day.sessions.includes(s.id)} onClick={() => toggleSession(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <button className={`boss-line color-${boss.color}${bossNow.defeatedOn ? ' defeated' : ''}`} onClick={() => go('boss')}>
          <Glyph art={boss.art} className="boss-line-art" />
          <span className="boss-line-body">
            <span><strong>{boss.name}</strong> {bossNow.defeatedOn ? '· vaincu ✓' : `· ${formatNumber(bossNow.hp, 2)} / ${bossNow.maxHp} PV`}</span>
            <span className="hp"><span className="hp-fill" style={{ width: `${(bossNow.hp / bossNow.maxHp) * 100}%` }} /></span>
          </span>
          <span className="boss-line-more" aria-hidden="true">›</span>
        </button>
      </section>

      <section className="panel">
        <h2><Glyph art="📜" className="h2-glyph" /> Quêtes du jour</h2>
        <div className="spells">
          {SPELLS.map((s) => {
            const disabled = s.id === 'rest' && day.sessions.length > 0
            return (
              <button key={s.id} className="spell" aria-pressed={day[s.id]} disabled={disabled} onClick={() => save({ [s.id]: !day[s.id] })}>
                <Glyph art={s.art} className="spell-art" />
                <span className="spell-label">{s.label}{s.detail && <small>{s.detail}</small>}</span>
                <span className="spell-xp">+{s.xp}</span>
              </button>
            )
          })}
        </div>
      </section>

      <p className="day-total">
        <strong>+{dayXp(day) + (reanimated ? REANIMATE_BONUS : 0)} XP</strong> ce tour-ci · <strong>{damageLabel(bossDamage(day, data.workouts))}</strong> au boss
        <br />
        <small>Niveau {level.level + 1} dans {level.needed - level.into} XP : un booster{nextGivesMulligan ? ' et un mulligan en réserve' : ''}</small>
      </p>

      {ART.alembic && (
        <div className="tailpiece" aria-hidden="true">
          {ART.fleuron && <Glyph art="fleuron" className="fleuron" />}
          <Glyph art="alembic" className="lab" />
        </div>
      )}

    </div>
  )
}

const isComplete = (c: Checkin) => c.mood != null && c.energy != null && c.back != null

function CheckinPanel({ day, conditions, onSave: save }: { day: DayLog; conditions: Condition[]; onSave: (patch: Partial<Checkin>) => void }) {
  const c = day.checkin ?? {}
  const [open, setOpen] = useState(!isComplete(c))
  // The panel folds itself away once the third answer is in.
  const onSave = (patch: Partial<Checkin>) => {
    save(patch)
    if (!isComplete(c) && isComplete({ ...c, ...patch })) setTimeout(() => setOpen(false), 450)
  }
  const summary = [
    c.mood != null && `Humeur ${MOODS[c.mood - 1].toLowerCase()}`,
    c.energy != null && `énergie ${ENERGIES[c.energy - 1].toLowerCase()}`,
    c.back && `dos ${BACKS.find((b) => b.id === c.back)!.label.toLowerCase()}`,
  ].filter(Boolean).join(' · ')
  return (
    <section className="panel">
      <h2><Glyph art="lotus" className="h2-glyph" /> Au réveil <small>3 taps, pour ta fiche</small></h2>
      {open ? (
        <div className="checkin-form">
          <div className="checkin-row">
            <span className="checkin-label">Humeur<em>{c.mood != null ? MOODS[c.mood - 1] : '·'}</em></span>
            <div className="moons" role="group" aria-label="Humeur">
              {MOODS.map((m, i) => (
                <button key={m} aria-label={m} aria-pressed={c.mood === i + 1} onClick={() => onSave({ mood: i + 1 })}>
                  <Moon phase={i / 4} />
                </button>
              ))}
            </div>
          </div>
          <div className="checkin-row">
            <span className="checkin-label">Énergie<em>{c.energy != null ? ENERGIES[c.energy - 1] : '·'}</em></span>
            <div className="candles" role="group" aria-label="Énergie">
              {ENERGIES.map((e, i) => (
                <button key={e} aria-label={e} aria-pressed={c.energy === i + 1} className={c.energy != null && i < c.energy ? 'lit' : ''} onClick={() => onSave({ energy: i + 1 })}>
                  <Glyph art="candle" />
                </button>
              ))}
            </div>
          </div>
          <div className="checkin-row">
            <span className="checkin-label">Dos<em>{c.back ? BACKS.find((b) => b.id === c.back)!.label : '·'}</em></span>
            <div className="tokens" role="group" aria-label="Dos">
              {BACKS.map((b) => (
                <button key={b.id} className={`token token-${b.id}`} aria-pressed={c.back === b.id} onClick={() => onSave({ back: b.id })}>{b.label}</button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <button className="checkin-summary" onClick={() => setOpen(true)}>
          <span>{summary}</span>
          <small>modifier</small>
        </button>
      )}
      {!open && conditions.length > 0 && (
        <p className="conditions">
          {conditions.map((k) => <span key={k.id} className={`condition condition-${k.id}`}>{k.label}</span>)}
        </p>
      )}
    </section>
  )
}

// The day's fight: what was started today, else the suggested session. Sessions only count through Combat.
function FightCard({ data, date, type, onOpen }: { data: GameData; date: string; type?: RoutineId; onOpen: () => void }) {
  const started = data.workouts.filter((w) => w.date === date && workoutStarted(w))
  if (!type) {
    return (
      <button className="fight-card" onClick={onOpen}>
        <Glyph art="🌙" className="fight-art" />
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
      <Glyph art={opponent.art} className="fight-art" />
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

// A moon from new (0) to full (1), lit from the right, for the mood scale.
function Moon({ phase }: { phase: number }) {
  const rx = 10 * Math.abs(1 - 2 * phase)
  const lit = phase <= 0 ? null : phase >= 1
    ? <circle cx="12" cy="12" r="10" className="moon-lit" />
    : <path className="moon-lit" d={`M12 2 A10 10 0 0 1 12 22 A${rx} 10 0 0 ${phase < 0.5 ? 0 : 1} 12 2 Z`} />
  return (
    <svg className="moon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" className="moon-dark" />
      {lit}
      <circle cx="12" cy="12" r="10" className="moon-rim" />
    </svg>
  )
}
