import { useState } from 'react'
import { bossFor, minionFor } from '../lib/cards'
import { CRIT_HIT, crits, duel, previous, setsDone, workoutDamage, workoutId } from '../lib/combat'
import { saveWorkout } from '../lib/db'
import { formatLong, formatNumber, monthKey } from '../lib/dates'
import {
  CARDIO_OPTIONS,
  DEFAULT_CARDIO_MINUTES,
  LOAD_STEPS,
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
import { suggestedFor } from '../lib/character'

const LOAD_UNIT = { haltère: 'lb / haltère', total: 'lb', tut: 'lb (TUT)' }

interface Props {
  data: GameData
  date: string
}

export function Duel({ data, date }: Props) {
  const planned = suggestedFor(date, data).type
  const [type, setType] = useState<RoutineId>(() =>
    data.workouts.filter((w) => w.date === date).at(-1)?.type ?? planned ?? 'minimum',
  )
  // The suggested session leads the picker; the others stay one tap away.
  const choices = [...routinesFor(date)].sort((a, b) => Number(b === planned) - Number(a === planned))
  const lastLocation = [...data.workouts].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.location ?? 'mtl'
  const workout: Workout = data.workouts.find((w) => w.id === workoutId(date, type)) ?? {
    id: workoutId(date, type),
    date,
    type,
    location: lastLocation,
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

      {type !== 'flow' && (
        <div className="segmented" role="group" aria-label="Lieu">
          <button aria-pressed={workout.location === 'mtl'} onClick={() => save({ location: 'mtl' })}>Montréal</button>
          <button aria-pressed={workout.location === 'chalet'} onClick={() => save({ location: 'chalet' })}>Chalet</button>
        </div>
      )}

      {type === 'cardio' && (
        <section className="panel">
          <p className="note">{CARDIO_OPTIONS[workout.location]}</p>
          <div className="run-fields">
            <NumberField key={`${workout.id}:min`} label="Durée" unit="min" initial={workout.minutes} onSave={(minutes) => save({ minutes })} />
            <NumberField key={`${workout.id}:target`} label="Objectif" unit="min" initial={workout.target ?? DEFAULT_CARDIO_MINUTES} onSave={(target) => save({ target })} />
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
              prev={previous(workout, e, data.workouts)}
              crit={critIds.has(e.id)}
              onSets={(values) => save({ sets: { ...workout.sets, [e.id]: values } })}
              onFill={(values, load) => save({ sets: { ...workout.sets, [e.id]: values }, loads: load == null ? workout.loads : { ...workout.loads, [e.id]: load } })}
              onLoad={(load) => {
                const loads = { ...workout.loads }
                if (load == null) delete loads[e.id]
                else loads[e.id] = load
                save({ loads })
              }}
              onRir={(rir) => {
                const next = { ...workout.rir }
                if (rir == null) delete next[e.id]
                else next[e.id] = rir
                save({ rir: next })
              }}
            />
          ))}
        </section>
      ))}

      {routine.footer && <p className="note endnote">{routine.footer}</p>}

      <p className="day-total">
        {fight.ko ? 'Vaincue ! ' : ''}Ce combat blesse <Glyph art={boss.art} className="inline-glyph" /> {boss.name} de <strong>{formatNumber(damage.total, 2)}</strong> PV
      </p>
    </div>
  )
}

interface RowProps {
  exercise: Exercise
  workout: Workout
  prev?: Workout
  crit: boolean
  onSets: (values: number[]) => void
  onLoad: (load: number | undefined) => void
  onFill: (values: number[], load?: number) => void
  onRir: (rir: number | undefined) => void
}

const target = (e: Exercise) => {
  const unit = e.measure === 'sec' ? ' s' : ''
  const range = e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}${unit}` : `${e.range[0]}-${e.range[1]}${unit}`) : e.detail
  return `${e.sets} × ${range}${e.per ? ` / ${e.per}` : ''}`
}

const nextStep = (load: number) => LOAD_STEPS.find((s) => s > load)

function ExerciseRow({ exercise: e, workout, prev, crit, onSets, onLoad, onFill, onRir }: RowProps) {
  const values = Array.from({ length: e.sets }, (_, i) => workout.sets[e.id]?.[i] ?? 0)
  const done = setsDone(workout, e)
  const complete = done >= e.sets
  const setAt = (i: number, v: number) => onSets(values.map((x, j) => (j === i ? v : x)))

  if (e.measure === 'tick' && !e.load && e.sets === 1) {
    return (
      <button className={`tick-row${complete ? ' done' : ''}`} aria-pressed={complete} onClick={() => setAt(0, complete ? 0 : 1)}>
        <span className="tick" aria-hidden="true">{complete ? '✓' : ''}</span>
        <span className="tick-name">{e.name}{e.optional && <small className="optional"> optionnel</small>}</span>
        {e.detail && <span className="tick-spec">{e.detail}</span>}
      </button>
    )
  }

  const prevValues = prev?.sets[e.id] ?? []
  const prevLoad = prev?.loads[e.id]
  const topReached = !!e.range && e.measure === 'reps' && prevValues.length >= e.sets && prevValues.slice(0, e.sets).every((v) => v >= e.range![1])
  const equipment = e.equipment?.[workout.location]
  // Quick fill for sessions logged after the fact: the range floor, at last time's load (or the starting load),
  // so it never beats a previous performance.
  const fillAll = () =>
    onFill(
      values.map((v) => v || (e.measure === 'tick' ? 1 : e.range?.[0] ?? 1)),
      e.load && workout.loads[e.id] == null ? prevLoad ?? e.start : undefined,
    )
  const rir = workout.rir[e.id]

  return (
    <article className={`exercise${complete ? ' done' : ''}${crit ? ' crit' : ''}`}>
      <header>
        <h3>{e.name}</h3>
        {e.superset && <span className="superset-tag">Superset {e.superset}</span>}
        {crit && <span className="crit-tag">⚡ Critique +{CRIT_HIT}</span>}
      </header>
      <p className="spec">
        {target(e)}
        {equipment && ` · ${equipment}`}
        {prevLoad == null && (e.start ? ` · départ ${formatNumber(e.start)} lb` : e.startNote ? ` · ${e.startNote}` : '')}
      </p>
      {e.note && <p className="ex-note">{e.note}</p>}

      <div className="ex-controls">
        <div className="sets" role="group" aria-label={`Séries de ${e.name}`}>
          {values.map((v, i) =>
            e.measure === 'tick' ? (
              <button key={i} className="set" aria-pressed={v > 0} aria-label={`Série ${i + 1}`} onClick={() => setAt(i, v > 0 ? 0 : 1)}>{i + 1}</button>
            ) : (
              <SetInput key={`${i}:${v}`} index={i} value={v} unit={e.measure === 'sec' ? 's' : 'reps'} placeholder={prevValues[i] || e.range?.[0]} onSave={(n) => setAt(i, n)} />
            ),
          )}
        </div>
        {e.load && (
          <NumberField key={`load:${workout.loads[e.id] ?? ''}`} label={LOAD_UNIT[e.load]} unit="" compact initial={workout.loads[e.id]} placeholder={prevLoad != null ? formatNumber(prevLoad) : e.start ? formatNumber(e.start) : '0'} onSave={onLoad} />
        )}
      </div>

      {!complete && (
        <button className="ghost-btn small fill-all" onClick={fillAll}>
          Tout fait
          <small>{e.measure === 'tick' ? 'coche toutes les séries' : 'minimum de la fourchette · sans critique'}</small>
        </button>
      )}

      {e.phase === 'main' && e.measure === 'reps' && (
        <div className="rir" role="group" aria-label="Reps en réserve à la dernière série">
          <span>RIR</span>
          {[0, 1, 2, 3].map((n) => (
            <button key={n} aria-pressed={rir === n} onClick={() => onRir(rir === n ? undefined : n)}>{n === 3 ? '3+' : n}</button>
          ))}
        </div>
      )}
      {rir === 0 && <p className="ex-warn">À l'échec : pas de critique. Vise 1 à 3 reps en réserve.</p>}

      {prev && prevValues.some((v) => v > 0) && (
        <p className="ex-prev">
          Dernière fois : {e.measure === 'tick' ? `${prevValues.filter((v) => v > 0).length} séries` : prevValues.filter((v) => v > 0).join(', ') + (e.measure === 'sec' ? ' s' : ' reps')}
          {prevLoad != null && ` à ${formatNumber(prevLoad)} lb`}
          {topReached && prevLoad != null && nextStep(prevLoad) && <strong> · haut de la fourchette : palier suivant, {formatNumber(nextStep(prevLoad)!)} lb</strong>}
        </p>
      )}
    </article>
  )
}

function SetInput({ index, value, unit, placeholder, onSave }: { index: number; value: number; unit: string; placeholder?: number; onSave: (n: number) => void }) {
  const [text, setText] = useState(value > 0 ? String(value) : '')
  const commit = () => {
    const n = Number.parseInt(text, 10)
    const next = Number.isFinite(n) && n > 0 ? n : 0
    if (next !== value) onSave(next)
  }
  return (
    <label className={`set-input${value > 0 ? ' filled' : ''}`}>
      <input
        inputMode="numeric"
        aria-label={`Série ${index + 1}, ${unit}`}
        value={text}
        placeholder={placeholder != null ? String(placeholder) : '—'}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <small>{unit}</small>
    </label>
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
