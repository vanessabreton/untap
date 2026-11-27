import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Art } from '../components/Art'
import { Glyph } from '../components/Glyph'
import { bossFor, minionFor } from '../lib/cards'
import { suggestedFor } from '../lib/character'
import { duel, setsDone, workoutDamage, workoutId } from '../lib/combat'
import { addDays, formatLong, formatNumber, monthKey, weekStart } from '../lib/dates'
import { saveWorkout } from '../lib/db'
import { bossState, sessionDaysInWeek, WEEKLY_AIM, WEEKLY_GOAL, XP } from '../lib/game'
import { DEFAULT_CARDIO_MINUTES, exercisesFor, rampFor, routinesFor, ROUTINES, type Exercise, type RoutineId } from '../lib/program'
import type { GameData, Workout } from '../lib/types'

interface Props {
  data: GameData
  date: string
  initialType?: RoutineId
  onExit: () => void
}

interface Group {
  name: string
  items: Exercise[]
}

function groupsOf(list: Exercise[]): Group[] {
  const groups: Group[] = []
  for (const e of list) {
    const last = groups.at(-1)
    if (last && last.name === e.group) last.items.push(e)
    else groups.push({ name: e.group, items: [e] })
  }
  return groups
}

const isDone = (e: Exercise, w: Workout) => setsDone(w, e) >= e.sets

const spec = (e: Exercise) => {
  const unit = e.measure === 'sec' ? ' s' : ''
  const range = e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}${unit}` : `${e.range[0]}-${e.range[1]}${unit}`) : e.detail ?? ''
  const per = e.per ? ` / ${e.per}` : ''
  return e.sets > 1 ? `${e.sets} × ${range}${per}` : `${range}${per}`
}

const vibrate = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // No vibration on this device.
  }
}

const REST_SECONDS = 90
const clock = () => Date.now()

// The session is a plain list: tap a set when it's done. The creature at the top takes the blows.
export function Duel({ data, date, initialType, onExit }: Props) {
  const planned = suggestedFor(date, data).type
  const [type, setType] = useState<RoutineId>(() =>
    initialType ?? data.workouts.filter((w) => w.date === date).at(-1)?.type ?? planned ?? 'minimum',
  )
  const choices = [...routinesFor(date)].sort((a, b) => Number(b === planned) - Number(a === planned))
  const workout: Workout = data.workouts.find((w) => w.id === workoutId(date, type)) ?? {
    id: workoutId(date, type),
    date,
    type,
    location: 'mtl',
    sets: {},
    loads: {},
    rir: {},
  }
  const save = (patch: Partial<Workout>) => saveWorkout({ ...workout, ...patch })

  const routine = ROUTINES[type]
  const boss = bossFor(monthKey(date))
  const opponent = minionFor(monthKey(date), type)
  const fight = duel(workout, data.workouts)
  const damage = workoutDamage(workout, data.workouts)
  const hpLeft = Math.max(0, fight.hp - fight.dealt)
  const ramp = rampFor(date)
  const isRun = type === 'cardio'
  const list = exercisesFor(type, date)
  const groups = groupsOf(list)
  const current = list.find((e) => !e.optional && !isDone(e, workout))
  const weekCount = sessionDaysInWeek(data.days, weekStart(date))
  const bossNow = bossState(data.days, monthKey(date), data.workouts)

  // Each blow shows on the creature: a small shake, the number, a short buzz.
  const foeRef = useRef<HTMLDivElement>(null)
  const [hits, setHits] = useState<{ id: number; amount: number }[]>([])
  const lastDealt = useRef(fight.dealt)
  const hitCount = useRef(0)
  useEffect(() => {
    const diff = fight.dealt - lastDealt.current
    lastDealt.current = fight.dealt
    if (diff <= 0) return
    const id = ++hitCount.current
    setHits((h) => [...h, { id, amount: diff }])
    vibrate(20)
    foeRef.current?.animate(
      [{ transform: 'none' }, { transform: 'translateX(-5px) rotate(-6deg)', offset: 0.3 }, { transform: 'translateX(3px) rotate(3deg)', offset: 0.6 }, { transform: 'none' }],
      { duration: 360, easing: 'ease-out' },
    )
    setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 900)
  }, [fight.dealt])

  // Rest between sets: a quiet countdown, a buzz at zero. Nothing waits for it.
  const [restEnd, setRestEnd] = useState<number | null>(null)
  const [restLeft, setRestLeft] = useState(0)
  useEffect(() => {
    if (restEnd == null) return
    const tick = () => {
      const remaining = Math.max(0, Math.round((restEnd - clock()) / 1000))
      setRestLeft(remaining)
      if (remaining === 0) {
        setRestEnd(null)
        vibrate([60, 60, 60])
      }
    }
    const t = setInterval(tick, 500)
    const first = setTimeout(tick, 0)
    return () => {
      clearInterval(t)
      clearTimeout(first)
    }
  }, [restEnd])

  // The victory shows when the creature falls during this visit, not when reopening a finished fight.
  const [celebrate, setCelebrate] = useState(false)
  const wasKo = useRef(fight.ko)
  useEffect(() => {
    if (fight.ko && !wasKo.current) {
      setTimeout(() => setCelebrate(true), 400)
      vibrate([30, 50, 80, 50, 120])
    }
    wasKo.current = fight.ko
  }, [fight.ko])

  // Opening a session lands on the exercise in progress.
  useEffect(() => {
    document.querySelector('.sess-row.now')?.scrollIntoView({ block: 'center' })
  }, [type])

  const toggle = (e: Exercise, i: number) => {
    const values = Array.from({ length: e.sets }, (_, k) => workout.sets[e.id]?.[k] ?? 0)
    const on = values[i] > 0
    save({ sets: { ...workout.sets, [e.id]: values.map((v, k) => (k === i ? (on ? 0 : e.measure === 'tick' ? 1 : e.range?.[0] ?? 1) : v)) } })
    if (on) return
    const lastOfAll = list.filter((x) => !x.optional && x.id !== e.id).every((x) => isDone(x, workout)) && values.filter((v) => v > 0).length + 1 >= e.sets
    setRestEnd(e.phase === 'main' && !lastOfAll ? clock() + REST_SECONDS * 1000 : null)
    setRestLeft(REST_SECONDS)
  }

  const pick = (id: RoutineId) => {
    setType(id)
    setRestEnd(null)
  }

  const restText = `${Math.floor(restLeft / 60)}:${String(restLeft % 60).padStart(2, '0')}`

  return (
    <div className="screen session">
      <div className={`sess-foe color-${opponent.color}${fight.ko ? ' ko' : ''}`}>
        <div ref={foeRef} className="sess-foe-art">
          <Art id={opponent.name} icon={opponent.art} />
          {hits.map((h) => <span key={h.id} className="sess-hit" aria-hidden="true">−{formatNumber(h.amount)}</span>)}
        </div>
        <div className="sess-foe-body">
          <p className="sess-foe-name">{opponent.name}</p>
          <div className="sess-hp" role="img" aria-label={`${formatNumber(hpLeft)} points de vie sur ${formatNumber(fight.hp)}`} style={{ '--segments': Math.max(1, Math.round(fight.hp / 5)) } as CSSProperties}>
            <span style={{ width: `${(hpLeft / fight.hp) * 100}%` }} />
          </div>
        </div>
        <span className="sess-heart">
          <svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21 2.5 11.6A5.6 5.6 0 0 1 12 4.2a5.6 5.6 0 0 1 9.5 7.4Z" /></svg>
          <b>{fight.ko ? '✓' : formatNumber(hpLeft)}</b>
        </span>
      </div>

      <div className="routine-chips" role="group" aria-label="Séance">
        {choices.map((id) => (
          <button key={id} aria-pressed={type === id} onClick={() => pick(id)}>
            {ROUTINES[id].short}
            {id === planned && <i className="planned" aria-label="proposée aujourd'hui" />}
          </button>
        ))}
      </div>

      {isRun && (
        <section className="sess-group">
          <h2 className="sess-group-title">La course</h2>
          <div className="sess-run">
            <p className="sess-run-time"><b>{formatNumber(workout.minutes ?? 0)}</b> / {formatNumber(workout.target ?? DEFAULT_CARDIO_MINUTES)} min</p>
            <div className="sess-run-buttons">
              <button className="ghost-btn small" disabled={!workout.minutes} onClick={() => save({ minutes: Math.max(0, (workout.minutes ?? 0) - 5) })}>−5</button>
              <button className="primary-btn" onClick={() => save({ minutes: (workout.minutes ?? 0) + 5 })}>+5 min</button>
            </div>
            <p className="note">Une allure où tu peux parler.</p>
          </div>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.name} className="sess-group">
          <h2 className="sess-group-title">{g.name}</h2>
          <ul className="sess-list">
            {g.items.map((e) => {
              const values = Array.from({ length: e.sets }, (_, i) => workout.sets[e.id]?.[i] ?? 0)
              const done = isDone(e, workout)
              const now = current?.id === e.id
              return (
                <li key={e.id} className={`sess-row${done ? ' done' : ''}${now ? ' now' : ''}`}>
                  <div className="sess-row-text">
                    <p className="sess-name">
                      {e.name}
                      {e.superset && <span className="sess-tag">combo {e.superset}</span>}
                      {e.optional && <span className="sess-tag soft">optionnel</span>}
                    </p>
                    <p className="sess-spec">{spec(e)}</p>
                    {now && e.note && <p className="sess-note">{e.note}</p>}
                  </div>
                  <div className="sess-sets" role="group" aria-label={`Séries de ${e.name}`}>
                    {values.map((v, i) => (
                      <button key={i} className={`sess-set${v > 0 ? ' on' : ''}`} aria-pressed={v > 0} aria-label={`${e.name}, série ${i + 1}`} onClick={() => toggle(e, i)}>
                        {v > 0 ? <Glyph art="⚔️" /> : e.sets > 1 ? i + 1 : ''}
                      </button>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {fight.ko ? (
        <section className="sess-done">
          <p><strong>{opponent.name}</strong> est hors de combat.</p>
          <button className="primary-btn" onClick={onExit}>Retour au tour</button>
        </section>
      ) : (
        <p className="day-total">Ce combat blesse {boss.name} de <strong>{formatNumber(damage.total, 2)}</strong> PV</p>
      )}

      <details className="ramp">
        <summary><strong>{routine.name}</strong> · {routine.minutes} · {formatLong(date)}</summary>
        {ramp && <p className="note"><strong>{ramp.label}.</strong> {ramp.notes}</p>}
        {routine.footer && <p className="note">{routine.footer}</p>}
      </details>

      {restEnd && (
        <div className="sess-rest" role="status">
          <span>Repos <b>{restText}</b></span>
          <button className="ghost-btn small" onClick={() => setRestEnd(null)}>Passer</button>
        </div>
      )}

      {celebrate && (
        <Victory
          opponent={opponent}
          bossName={boss.name}
          damage={damage.total}
          bossHp={bossNow.hp}
          bossDefeated={!!bossNow.defeatedOn}
          weekCount={weekCount}
          days={Array.from({ length: 7 }, (_, i) => {
            const d = addDays(weekStart(date), i)
            return { date: d, done: d === date || data.days.some((x) => x.date === d && x.sessions.length > 0) }
          })}
          today={date}
          onExit={onExit}
          onStay={() => setCelebrate(false)}
        />
      )}
    </div>
  )
}

// Counts a number up from zero, for the victory tally.
function useCountUp(target: number, delay: number) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    const handle = { frame: 0 }
    const start = performance.now() + delay
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 700))
      setValue(Math.round(target * (1 - (1 - t) ** 3)))
      if (t < 1) handle.frame = requestAnimationFrame(step)
    }
    handle.frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(handle.frame)
  }, [target, delay])
  return value
}

interface VictoryProps {
  opponent: { name: string; art: string; color: string }
  bossName: string
  damage: number
  bossHp: number
  bossDefeated: boolean
  weekCount: number
  days: { date: string; done: boolean }[]
  today: string
  onExit: () => void
  onStay: () => void
}

const EMBERS = Array.from({ length: 18 }, (_, i) => ({
  '--x': `${((i * 37) % 60) - 30}px`,
  '--d': `${(i % 6) * 0.15}s`,
  '--s': `${4 + (i % 4) * 2}px`,
  left: `${8 + ((i * 53) % 84)}%`,
}))

function Victory({ opponent, bossName, damage, bossHp, bossDefeated, weekCount, days, today, onExit, onStay }: VictoryProps) {
  const xp = useCountUp(XP.session, 900)
  const dmg = useCountUp(Math.round(damage), 1150)
  return (
    <div className="victory-backdrop" role="dialog" aria-modal="true" aria-label="Victoire" onClick={onStay}>
      <div className="embers" aria-hidden="true">
        {EMBERS.map((s, i) => <i key={i} style={s as CSSProperties} />)}
      </div>
      <div className="victory-stage" onClick={(e) => e.stopPropagation()}>
        <p className="duel-headline victory-word">Victoire.</p>
        <div className={`victory-foe color-${opponent.color}`}>
          <span className="tear tear-a"><Art id={opponent.name} icon={opponent.art} className="foe-art" /></span>
          <span className="tear tear-b"><Art id={opponent.name} icon={opponent.art} className="foe-art" /></span>
          <span className="victory-stamp" aria-hidden="true">K.O.</span>
        </div>
        <p className="victory-sub">{opponent.name} est hors de combat.</p>
        <div className="victory-tally">
          <div><b>+{xp}</b><small>XP</small></div>
          <div><b>{dmg}</b><small>{bossDefeated ? `${bossName} vaincu !` : `dégâts à ${bossName} · reste ${formatNumber(bossHp, 2)}`}</small></div>
        </div>
        <div className="victory-week" aria-label={`${weekCount} séances sur ${WEEKLY_AIM} cette semaine`}>
          {days.map((d, i) => (
            <span key={d.date} className={`${d.done ? 'on' : ''}${d.date === today ? ' today' : ''}`} style={{ animationDelay: `${1.6 + i * 0.06}s` }}>
              {d.done && <Glyph art="⚔️" />}
            </span>
          ))}
        </div>
        <p className="victory-weekline">{weekCount >= WEEKLY_GOAL ? 'Semaine réussie ✓' : `${weekCount} / ${WEEKLY_AIM} · réussie dès ${WEEKLY_GOAL}`}</p>
        <button className="victory-go" onClick={onExit}>Retour au tour</button>
      </div>
    </div>
  )
}
