import { useEffect, useRef, useState } from 'react'
import { bossFor, minionFor } from '../lib/cards'
import { crits, duel, setsDone, workoutDamage, workoutId } from '../lib/combat'
import { saveWorkout } from '../lib/db'
import { damageLabel, formatLong, formatNumber, monthKey, weekStart } from '../lib/dates'
import { bossState, sessionDaysInWeek, WEEKLY_AIM, WEEKLY_GOAL, XP } from '../lib/game'
import {
  CARDIO_OPTIONS,
  RAMP_RULE,
  exercisesFor,
  rampFor,
  routinesFor,
  ROUTINES,
  type Exercise,
  type RoutineId,
} from '../lib/program'
import type { GameData, Workout } from '../lib/types'
import { Glyph } from '../components/Glyph'
import { ART } from '../lib/art.generated'
import { suggestedFor } from '../lib/character'

interface Props {
  data: GameData
  date: string
  initialType?: RoutineId
  onExit: () => void
}

export function Duel({ data, date, initialType, onExit }: Props) {
  const planned = suggestedFor(date, data).type
  const [type, setType] = useState<RoutineId>(() =>
    initialType ?? data.workouts.filter((w) => w.date === date).at(-1)?.type ?? planned ?? 'minimum',
  )
  // The suggested session leads the picker; the others stay one tap away.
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
  const critIds = new Set(crits(workout, data.workouts).map((e) => e.id))
  const hpLeft = Math.max(0, fight.hp - fight.dealt)
  // The victory moment shows when the creature falls during this visit, not when reopening a finished fight.
  const [celebrate, setCelebrate] = useState(false)
  const wasKo = useRef(fight.ko)
  useEffect(() => {
    if (fight.ko && !wasKo.current) {
      setCelebrate(true)
      try { navigator.vibrate?.([30, 50, 80]) } catch { /* no vibration */ }
    }
    wasKo.current = fight.ko
  }, [fight.ko])
  const weekCount = sessionDaysInWeek(data.days, weekStart(date))
  const bossNow = bossState(data.days, monthKey(date), data.workouts)
  const ramp = rampFor(date)
  const groups = exercisesFor(type, date).reduce<{ name: string; items: Exercise[] }[]>((acc, e) => {
    const last = acc.at(-1)
    if (last?.name === e.group) last.items.push(e)
    else acc.push({ name: e.group, items: [e] })
    return acc
  }, [])

  return (
    <div className="screen">
      <header className="screen-head">
        <p className="eyebrow">{formatLong(date)}</p>
      </header>

      {ramp && (
        <details className="ramp">
          <summary><strong>{ramp.label}</strong> · {ramp.notes}</summary>
          <p className="note">{RAMP_RULE}</p>
        </details>
      )}

      <div className="routine-picker" role="group" aria-label="Séance">
        {choices.map((id) => (
          <button key={id} aria-pressed={type === id} onClick={() => setType(id)}>
            {ROUTINES[id].short}
            {id === planned && <i className="planned" aria-label="proposée aujourd'hui" />}
          </button>
        ))}
      </div>

      <section className={`arena color-${opponent.color}${fight.ko ? ' ko' : ''}`}>
        <Glyph key={fight.dealt} art={opponent.art} className="arena-art" />
        <div className="arena-body">
          <p className="arena-master">Créature de <Glyph art={boss.art} className="inline-glyph" /> {boss.name}</p>
          <p className="arena-name">{opponent.name}</p>
          <div className="hp" role="meter" aria-valuemin={0} aria-valuemax={fight.hp} aria-valuenow={hpLeft} aria-label={`Points de vie de ${opponent.name}`}>
            <div className="hp-fill" style={{ width: `${(hpLeft / fight.hp) * 100}%` }} />
          </div>
          <p className="arena-hp">
            {fight.ko ? <strong>K.O. !</strong> : <><strong>{formatNumber(hpLeft)}</strong> / {formatNumber(fight.hp)} {type === 'cardio' ? 'min' : 'PV'}</>}
            {damage.crits.length > 0 && <span className="crit-tag">⚡ {damage.crits.length}</span>}
          </p>
        </div>
      </section>
      {fight.dealt === 0 && <p className="note center arena-flavor">{opponent.flavor}</p>}

      <p className="routine-meta">{routine.name} · {routine.minutes}</p>


      {type === 'cardio' && (
        <section className="panel">
          <p className="note">{CARDIO_OPTIONS[workout.location]}</p>
          <div className="run-fields">
            <NumberField key={`${workout.id}:min`} label="Durée" unit="min" initial={workout.minutes} onSave={(minutes) => save({ minutes })} />
          </div>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.name} className="exercise-group">
          <h2 className="phase-title">
            {g.name}
            {g.items[0].phase === 'core' && type !== 'flow' && <span className="core-tag">débloque les critiques</span>}
          </h2>
          {g.items.map((e) => (
            <ExerciseRow
              key={`${workout.id}:${e.id}`}
              exercise={e}
              workout={workout}
              crit={critIds.has(e.id)}
              onSets={(values) => save({ sets: { ...workout.sets, [e.id]: values } })}
            />
          ))}
        </section>
      ))}

      {routine.footer && <p className="note endnote">{routine.footer}</p>}

      {fight.ko ? (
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
      ) : (
        <p className="day-total">
          Ce combat blesse <Glyph art={boss.art} className="inline-glyph" /> {boss.name} de <strong>{formatNumber(damage.total, 2)}</strong> PV
        </p>
      )}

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
      {ART.corner && ['tl', 'tr', 'bl', 'br'].map((k) => <span key={k} className={`corner corner-${k}`} style={{ backgroundImage: `url(${import.meta.env.BASE_URL}art/corner.webp)` }} aria-hidden="true" />)}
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

interface RowProps {
  exercise: Exercise
  workout: Workout
  crit: boolean
  onSets: (values: number[]) => void
}

const target = (e: Exercise) => {
  const unit = e.measure === 'sec' ? ' s' : ''
  const range = e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}${unit}` : `${e.range[0]}-${e.range[1]}${unit}`) : e.detail
  return `${e.sets} × ${range}${e.per ? ` / ${e.per}` : ''}`
}

// Kept simple for now: one tap per set, no loads, reps or RIR to type. A ticked set stores the range floor.
function ExerciseRow({ exercise: e, workout, crit, onSets }: RowProps) {
  const values = Array.from({ length: e.sets }, (_, i) => workout.sets[e.id]?.[i] ?? 0)
  const done = setsDone(workout, e)
  const complete = done >= e.sets
  const mark = e.measure === 'tick' ? 1 : e.range?.[0] ?? 1
  const setAt = (i: number, on: boolean) => onSets(values.map((x, j) => (j === i ? (on ? mark : 0) : x)))

  if (e.measure === 'tick' && e.sets === 1) {
    return (
      <button className={`tick-row${complete ? ' done' : ''}`} aria-pressed={complete} onClick={() => setAt(0, !complete)}>
        <span className="tick" aria-hidden="true">{complete ? '✓' : ''}</span>
        <span className="tick-name">{e.name}{e.optional && <small className="optional"> optionnel</small>}</span>
        {e.detail && <span className="tick-spec">{e.detail}</span>}
      </button>
    )
  }

  return (
    <article className={`exercise${complete ? ' done' : ''}${crit ? ' crit' : ''}`}>
      <header>
        <h3>{e.name}</h3>
        {e.superset && <span className="superset-tag">Superset {e.superset}</span>}
      </header>
      <p className="spec">{target(e)}</p>
      {e.note && <p className="ex-note">{e.note}</p>}
      <div className="ex-controls">
        <div className="sets" role="group" aria-label={`Séries de ${e.name}`}>
          {values.map((v, i) => (
            <button key={i} className="set" aria-pressed={v > 0} aria-label={`Série ${i + 1}`} onClick={() => setAt(i, !(v > 0))}>{v > 0 ? '✓' : i + 1}</button>
          ))}
        </div>
        {!complete && (
          <button className="ghost-btn small" onClick={() => onSets(values.map(() => mark))}>Tout fait</button>
        )}
      </div>
    </article>
  )
}

interface FieldProps {
  label: string
  unit: string
  initial?: number
  placeholder?: string
  compact?: boolean
  onSave: (n: number | undefined) => void
}

function NumberField({ label, unit, initial, placeholder, compact, onSave }: FieldProps) {
  const [value, setValue] = useState(initial != null ? formatNumber(initial) : '')
  const commit = () => {
    const parsed = Number.parseFloat(value.replace(',', '.'))
    const next = Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
    if (next !== initial) onSave(next)
  }
  return (
    <label className={`number-field${compact ? ' compact' : ''}`}>
      <span>{label}</span>
      <span className="number-input">
        <input inputMode="decimal" value={value} placeholder={placeholder} onChange={(e) => setValue(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        {unit && <small>{unit}</small>}
      </span>
    </label>
  )
}
