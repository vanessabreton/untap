import { useEffect, useRef, useState } from 'react'
import { Glyph } from '../components/Glyph'
import { bossFor, minionFor } from '../lib/cards'
import { suggestedFor } from '../lib/character'
import { duel, setsDone, workoutDamage, workoutId } from '../lib/combat'
import { damageLabel, formatLong, formatNumber, monthKey, weekStart } from '../lib/dates'
import { saveWorkout } from '../lib/db'
import { bossState, sessionDaysInWeek, WEEKLY_AIM, WEEKLY_GOAL, XP } from '../lib/game'
import { CARDIO_OPTIONS, exercisesFor, rampFor, routinesFor, ROUTINES, type Exercise, type RoutineId } from '../lib/program'
import type { GameData, Workout } from '../lib/types'

interface Props {
  data: GameData
  date: string
  initialType?: RoutineId
  onExit: () => void
}

// A turn is one thing to do: a single exercise, a superset played as a combo, or a run of simple ticks.
interface Turn {
  key: string
  title: string
  items: Exercise[]
  combo: boolean
}

const isTick = (e: Exercise) => e.measure === 'tick' && e.sets === 1

function buildTurns(list: Exercise[]): Turn[] {
  const turns: Turn[] = []
  for (const e of list) {
    const last = turns.at(-1)
    const sameGroup = !!last && last.items[0].group === e.group
    const tickRun = sameGroup && isTick(e) && last.items.every(isTick)
    const combo = sameGroup && !!e.superset && last.items[0].superset === e.superset
    if (last && (tickRun || combo)) {
      last.items.push(e)
      last.combo ||= combo
    } else {
      turns.push({ key: e.id, title: e.group, items: [e], combo: false })
    }
  }
  return turns
}

const turnDone = (t: Turn, w: Workout) => t.items.every((e) => e.optional || setsDone(w, e) >= e.sets)

const taunt = (left: number, hp: number) => {
  const pct = hp ? left / hp : 1
  if (pct > 0.66) return 'Le coup porte. Elle grogne.'
  if (pct > 0.33) return 'Elle vacille !'
  return 'Elle chancelle, encore un effort !'
}

const vibrate = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // No vibration on this device.
  }
}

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
  const turns = buildTurns(exercisesFor(type, date))
  const firstOpen = turns.findIndex((t) => !turnDone(t, workout))
  const [index, setIndex] = useState(firstOpen === -1 ? 0 : firstOpen)
  const turn = turns.length ? turns[Math.min(index, turns.length - 1)] : undefined
  const weekCount = sessionDaysInWeek(data.days, weekStart(date))
  const bossNow = bossState(data.days, monthKey(date), data.workouts)

  // Every blow shows on the creature: a shake, a floating number, a short buzz.
  const [hits, setHits] = useState<{ id: number; amount: number }[]>([])
  const lastDealt = useRef(fight.dealt)
  const hitCount = useRef(0)
  useEffect(() => {
    const diff = fight.dealt - lastDealt.current
    lastDealt.current = fight.dealt
    if (diff <= 0) return
    const id = ++hitCount.current
    setHits((h) => [...h, { id, amount: diff }])
    vibrate(18)
    setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 900)
  }, [fight.dealt])

  // A finished turn moves on by itself, after a beat to see the blow land.
  const done = turn ? turnDone(turn, workout) : false
  const seen = useRef({ key: '', done })
  useEffect(() => {
    const key = `${type}:${index}`
    const finished = seen.current.key === key && done && !seen.current.done
    seen.current = { key, done }
    if (!finished || index >= turns.length - 1) return
    const t = setTimeout(() => setIndex((i) => Math.min(i + 1, turns.length - 1)), 650)
    return () => clearTimeout(t)
  }, [done, index, type, turns.length])

  // The victory moment shows when the creature falls during this visit, not when reopening a finished fight.
  const [celebrate, setCelebrate] = useState(false)
  const wasKo = useRef(fight.ko)
  useEffect(() => {
    if (fight.ko && !wasKo.current) {
      setCelebrate(true)
      vibrate([30, 50, 80])
    }
    wasKo.current = fight.ko
  }, [fight.ko])

  const pick = (id: RoutineId) => {
    setType(id)
    setIndex(0)
  }
  const setSets = (e: Exercise, values: number[]) => save({ sets: { ...workout.sets, [e.id]: values } })
  const victory = (
    <Victory
      opponent={opponent}
      bossName={boss.name}
      bossArt={boss.art}
      damage={damage.total}
      bossHp={bossNow.hp}
      bossDefeated={!!bossNow.defeatedOn}
      weekCount={weekCount}
      onExit={onExit}
    />
  )

  return (
    <div className="screen duel">
      <p className="eyebrow">{formatLong(date)}</p>

      <div className="routine-chips" role="group" aria-label="Séance">
        {choices.map((id) => (
          <button key={id} aria-pressed={type === id} onClick={() => pick(id)}>
            {ROUTINES[id].short}
            {id === planned && <i className="planned" aria-label="proposée aujourd'hui" />}
          </button>
        ))}
      </div>

      <section className={`arena color-${opponent.color}${fight.ko ? ' ko' : ''}`}>
        <div className="arena-portrait">
          <Glyph key={fight.dealt} art={opponent.art} className="arena-art" />
          {hits.map((h) => (
            <span key={h.id} className="hit-float" aria-hidden="true">−{formatNumber(h.amount)}</span>
          ))}
        </div>
        <div className="arena-body">
          <p className="arena-master">Créature de <Glyph art={boss.art} className="inline-glyph" /> {boss.name}</p>
          <p className="arena-name">{opponent.name}</p>
          <div className="hp hp-big" role="meter" aria-valuemin={0} aria-valuemax={fight.hp} aria-valuenow={hpLeft} aria-label={`Points de vie de ${opponent.name}`}>
            <div className="hp-fill" style={{ width: `${(hpLeft / fight.hp) * 100}%` }} />
          </div>
          <p className="arena-hp">
            {fight.ko ? <strong>K.O. !</strong> : <><strong>{formatNumber(hpLeft)}</strong> / {formatNumber(fight.hp)} {type === 'cardio' ? 'min' : 'PV'}</>}
            {damage.crits.length > 0 && <span className="crit-tag">⚡ {damage.crits.length}</span>}
          </p>
          {!fight.ko && <p className="arena-taunt">{fight.dealt === 0 ? opponent.flavor : taunt(hpLeft, fight.hp)}</p>}
        </div>
      </section>

      {type === 'cardio' && (
        <section className="panel attack">
          <p className="eyebrow">La course</p>
          <p className="note">{CARDIO_OPTIONS.mtl}</p>
          <NumberField key={`${workout.id}:min`} label="Minutes courues" unit="min" initial={workout.minutes} onSave={(minutes) => save({ minutes })} />
          <p className="note">Chaque minute lui enlève 1 PV.</p>
        </section>
      )}

      {turn && (
        <>
          <ol className="turns" aria-label="Tours du combat">
            {turns.map((t, i) => (
              <li key={t.key}>
                <button
                  className={`${t.items.every((e) => setsDone(workout, e) >= e.sets) ? 'done' : ''}${i === index ? ' current' : ''}`}
                  aria-label={`Tour ${i + 1} : ${t.items.map((e) => e.name).join(', ')}`}
                  aria-current={i === index ? 'step' : undefined}
                  onClick={() => setIndex(i)}
                />
              </li>
            ))}
          </ol>

          <section key={`${type}:${index}`} className={`panel attack${done ? ' landed' : ''}`}>
            <p className="eyebrow">
              Tour {index + 1} / {turns.length} · {turn.title}
              {turn.combo && <span className="combo-tag">Combo</span>}
            </p>

            {turn.items.every(isTick) ? (
              <div className="tick-list">
                {turn.items.map((e) => {
                  const on = setsDone(workout, e) >= 1
                  return (
                    <button key={e.id} className={`tick-row${on ? ' done' : ''}`} aria-pressed={on} onClick={() => setSets(e, [on ? 0 : 1])}>
                      <span className="tick" aria-hidden="true">{on ? '✓' : ''}</span>
                      <span className="tick-name">{e.name}{e.optional && <small className="optional"> optionnel</small>}</span>
                      {e.detail && <span className="tick-spec">{e.detail}</span>}
                    </button>
                  )
                })}
              </div>
            ) : (
              turn.items.map((e) => <Strikes key={e.id} exercise={e} workout={workout} onSets={(v) => setSets(e, v)} />)
            )}

            <div className="turn-nav">
              <button className="ghost-btn small" disabled={index === 0} onClick={() => setIndex(index - 1)}>‹ Précédent</button>
              {done && index < turns.length - 1 && <span className="landed-tag">Coup porté !</span>}
              <button className="ghost-btn small" disabled={index >= turns.length - 1} onClick={() => setIndex(index + 1)}>Suivant ›</button>
            </div>
          </section>
        </>
      )}

      {fight.ko ? victory : (
        <p className="day-total">
          Ce combat blesse <Glyph art={boss.art} className="inline-glyph" /> {boss.name} de <strong>{formatNumber(damage.total, 2)}</strong> PV
        </p>
      )}

      <details className="ramp">
        <summary><strong>{routine.name}</strong> · {routine.minutes}</summary>
        {ramp && <p className="note"><strong>{ramp.label}.</strong> {ramp.notes}</p>}
        {routine.footer && <p className="note">{routine.footer}</p>}
      </details>

      {celebrate && (
        <div className="victory-backdrop" role="dialog" aria-modal="true" aria-label="Victoire" onClick={() => setCelebrate(false)}>
          <div className="victory-sheet" onClick={(e) => e.stopPropagation()}>
            <Victory
              opponent={opponent}
              bossName={boss.name}
              bossArt={boss.art}
              damage={damage.total}
              bossHp={bossNow.hp}
              bossDefeated={!!bossNow.defeatedOn}
              weekCount={weekCount}
              onExit={onExit}
              onStay={() => setCelebrate(false)}
            />
          </div>
        </div>
      )}
    </div>
  )
}

const target = (e: Exercise) => {
  const unit = e.measure === 'sec' ? ' s' : ''
  const range = e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}${unit}` : `${e.range[0]}-${e.range[1]}${unit}`) : e.detail
  return `${e.sets} × ${range}${e.per ? ` / ${e.per}` : ''}`
}

// One strike per set: tap when the set is done. A struck set stores the range floor (no reps to type for now).
function Strikes({ exercise: e, workout, onSets }: { exercise: Exercise; workout: Workout; onSets: (values: number[]) => void }) {
  const values = Array.from({ length: e.sets }, (_, i) => workout.sets[e.id]?.[i] ?? 0)
  const mark = e.measure === 'tick' ? 1 : e.range?.[0] ?? 1
  const next = values.findIndex((v) => v === 0)
  return (
    <article className="strike-block">
      <h3>{e.name}{e.optional && <small className="optional"> optionnel</small>}</h3>
      <p className="spec">{target(e)}</p>
      {e.note && <p className="ex-note">{e.note}</p>}
      <div className="strikes" role="group" aria-label={`Séries de ${e.name}`}>
        {values.map((v, i) => (
          <button
            key={i}
            className={`strike${v > 0 ? ' struck' : ''}${i === next ? ' next' : ''}`}
            aria-pressed={v > 0}
            aria-label={`Série ${i + 1}`}
            onClick={() => onSets(values.map((x, j) => (j === i ? (x > 0 ? 0 : mark) : x)))}
          >
            {v > 0 ? <Glyph art="⚔️" /> : <span>{i + 1}</span>}
          </button>
        ))}
      </div>
      {next !== -1 && <p className="strike-hint">Série {next + 1} terminée ? Frappe.</p>}
    </article>
  )
}

interface VictoryProps {
  opponent: { name: string; art: string; color: string }
  bossName: string
  bossArt: string
  damage: number
  bossHp: number
  bossDefeated: boolean
  weekCount: number
  onExit: () => void
  onStay?: () => void
}

function Victory({ opponent, bossName, bossArt, damage, bossHp, bossDefeated, weekCount, onExit, onStay }: VictoryProps) {
  return (
    <section className={`victory-card color-${opponent.color}`}>
      <div className="victory-art">
        <Glyph art={opponent.art} className="victory-creature" />
        <span className="victory-stamp" aria-hidden="true">K.O.</span>
      </div>
      <p className="eyebrow">Combat terminé</p>
      <h2 className="victory-title">Victoire !</h2>
      <p className="victory-sub">{opponent.name} est hors de combat.</p>
      <ul className="victory-gains">
        <li><strong>+{XP.session} XP</strong><small>séance du jour</small></li>
        <li><strong>{damageLabel(damage)}</strong><small>à <Glyph art={bossArt} className="inline-glyph" /> {bossName}{bossDefeated ? ', vaincu ✓' : `, reste ${formatNumber(bossHp, 2)} PV`}</small></li>
        <li><strong>{weekCount} / {WEEKLY_AIM}</strong><small>{weekCount >= WEEKLY_GOAL ? 'semaine réussie ✓' : `séances cette semaine · réussie dès ${WEEKLY_GOAL}`}</small></li>
      </ul>
      <div className="victory-actions">
        <button className="primary-btn" onClick={onExit}>Retour au tour</button>
        {onStay && <button className="ghost-btn small" onClick={onStay}>Rester ici</button>}
      </div>
    </section>
  )
}

function NumberField({ label, unit, initial, onSave }: { label: string; unit: string; initial?: number; onSave: (n: number | undefined) => void }) {
  const [value, setValue] = useState(initial != null ? formatNumber(initial) : '')
  const commit = () => {
    const parsed = Number.parseFloat(value.replace(',', '.'))
    const next = Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
    if (next !== initial) onSave(next)
  }
  return (
    <label className="number-field">
      <span>{label}</span>
      <span className="number-input">
        <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        {unit && <small>{unit}</small>}
      </span>
    </label>
  )
}
