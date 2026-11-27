import { useEffect, useRef, useState } from 'react'
import { Glyph } from '../components/Glyph'
import { bossFor, minionFor } from '../lib/cards'
import { suggestedFor } from '../lib/character'
import { duel, setsDone, workoutDamage, workoutId } from '../lib/combat'
import { damageLabel, formatLong, formatNumber, monthKey, weekStart } from '../lib/dates'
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

// The session is dealt phase by phase (warm-up, solid block, the fight, stretching): one hand per phase.
interface Phase {
  name: string
  cards: Exercise[]
}

function phasesOf(list: Exercise[]): Phase[] {
  const phases: Phase[] = []
  for (const e of list) {
    const last = phases.at(-1)
    if (last && last.name === e.group) last.cards.push(e)
    else phases.push({ name: e.group, cards: [e] })
  }
  return phases
}

const cleared = (p: Phase, w: Workout) => p.cards.every((e) => e.optional || setsDone(w, e) >= e.sets)
const shortName = (group: string) => group.split(/\s·\s/)[0]

// Card art from what the exercise works.
function artFor(e: Exercise) {
  const n = e.name.toLowerCase()
  if (/hip thrust|pont|fessier/.test(n)) return '🍑'
  if (/squat|bulgare|fente|leg curl|mollet|tibia|rdl|soulevé|good morning|split/.test(n)) return '🦵'
  if (/portage|carry|fermier/.test(n)) return '🧺'
  if (/développé|push|press/.test(n)) return '🙌'
  if (/rowing|tirage|pullover|curl|triceps|extension/.test(n)) return '💪'
  if (/planche|dead bug|bird dog|pallof|copenhag|gainage/.test(n)) return '🛡️'
  if (/course|jog|accélération/.test(n)) return '🏃'
  if (e.phase === 'warmup') return '🌅'
  if (e.phase === 'core') return '🛡️'
  if (e.phase === 'after') return '🤸'
  return '⚔️'
}

const spec = (e: Exercise) => {
  const unit = e.measure === 'sec' ? ' s' : ''
  const range = e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}${unit}` : `${e.range[0]}-${e.range[1]}${unit}`) : e.detail ?? ''
  const per = e.per ? ` / ${e.per}` : ''
  return e.sets > 1 ? `${e.sets} × ${range}${per}` : `${range}${per}`
}

const taunt = (left: number, hp: number) => {
  const pct = hp ? left / hp : 1
  if (pct > 0.66) return 'Le coup porte.'
  if (pct > 0.33) return 'Elle vacille !'
  return 'Elle chancelle !'
}

const vibrate = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // No vibration on this device.
  }
}

const RUN_STEP = 5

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
  const runTarget = workout.target ?? DEFAULT_CARDIO_MINUTES
  const phases = phasesOf(exercisesFor(type, date))
  const openPhase = phases.findIndex((p) => !cleared(p, workout))
  const [picked, setPicked] = useState<number | null>(null)
  const target = picked ?? (openPhase === -1 ? Math.max(0, phases.length - 1) : openPhase)
  // A cleared hand stays on the table a beat before the next one is dealt.
  const [shown, setShown] = useState(target)
  useEffect(() => {
    if (target === shown) return
    const t = setTimeout(() => setShown(target), picked == null && target > shown ? 800 : 0)
    return () => clearTimeout(t)
  }, [target, shown, picked])
  const phaseIndex = Math.min(shown, Math.max(0, phases.length - 1))
  const phase = phases[phaseIndex]
  const weekCount = sessionDaysInWeek(data.days, weekStart(date))
  const bossNow = bossState(data.days, monthKey(date), data.workouts)

  const foeRef = useRef<HTMLElement>(null)
  const cardRefs = useRef(new Map<string, HTMLElement>())

  // The creature takes every blow: a shake, a floating number, a short buzz.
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
    foeRef.current?.animate(
      [
        { transform: 'rotate(-1.5deg)' },
        { transform: 'translate(-8px, -4px) rotate(-5deg)', filter: 'brightness(1.2) sepia(.4)', offset: 0.25 },
        { transform: 'translate(5px, 2px) rotate(1.5deg)', offset: 0.55 },
        { transform: 'rotate(-1.5deg)' },
      ],
      { duration: 380, easing: 'ease-out' },
    )
    setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 900)
  }, [fight.dealt])

  // The victory moment shows when the creature falls during this visit, not when reopening a finished fight.
  const [celebrate, setCelebrate] = useState(false)
  const wasKo = useRef(fight.ko)
  useEffect(() => {
    if (fight.ko && !wasKo.current) {
      setTimeout(() => setCelebrate(true), 450)
      vibrate([30, 50, 80])
    }
    wasKo.current = fight.ko
  }, [fight.ko])

  // Undo the last card played, for a mistaken tap.
  const [last, setLast] = useState<{ id: string; slot: number } | { run: number } | null>(null)
  useEffect(() => {
    if (!last) return
    const t = setTimeout(() => setLast(null), 5000)
    return () => clearTimeout(t)
  }, [last])

  const fly = (key: string) => {
    const card = cardRefs.current.get(key)
    const foe = foeRef.current
    if (!card || !foe) return
    const a = card.getBoundingClientRect()
    const b = foe.getBoundingClientRect()
    const dx = b.left + b.width / 2 - (a.left + a.width / 2)
    const dy = b.top + b.height / 2 - (a.top + a.height / 2)
    card.animate(
      [
        { transform: 'none', zIndex: 5 },
        { transform: `translate(${dx * 0.9}px, ${dy * 0.85}px) rotate(-8deg) scale(.8)`, zIndex: 5, offset: 0.45 },
        { transform: `translate(${dx * 0.75}px, ${dy * 0.7}px) rotate(4deg) scale(.82)`, zIndex: 5, offset: 0.55 },
        { transform: 'none', zIndex: 5 },
      ],
      { duration: 520, easing: 'cubic-bezier(.3, .7, .3, 1)' },
    )
  }

  const play = (e: Exercise) => {
    const values = Array.from({ length: e.sets }, (_, i) => workout.sets[e.id]?.[i] ?? 0)
    const slot = values.findIndex((v) => v === 0)
    if (slot === -1) return
    fly(e.id)
    // The blow lands as the card reaches the creature.
    setTimeout(() => {
      save({ sets: { ...workout.sets, [e.id]: values.map((v, i) => (i === slot ? (e.measure === 'tick' ? 1 : e.range?.[0] ?? 1) : v)) } })
    }, 230)
    setLast({ id: e.id, slot })
  }
  const playRun = () => {
    fly('run')
    setTimeout(() => save({ minutes: (workout.minutes ?? 0) + RUN_STEP }), 230)
    setLast({ run: RUN_STEP })
  }
  const undo = () => {
    if (!last) return
    if ('run' in last) save({ minutes: Math.max(0, (workout.minutes ?? 0) - last.run) })
    else {
      const values = [...(workout.sets[last.id] ?? [])]
      values[last.slot] = 0
      save({ sets: { ...workout.sets, [last.id]: values } })
    }
    setLast(null)
  }

  const pick = (id: RoutineId) => {
    const w = data.workouts.find((x) => x.id === workoutId(date, id))
    const list = phasesOf(exercisesFor(id, date))
    const open = w ? list.findIndex((p) => !cleared(p, w)) : 0
    setType(id)
    setPicked(null)
    setShown(open === -1 ? Math.max(0, list.length - 1) : open)
    setLast(null)
  }

  const victoryProps = {
    opponent,
    bossName: boss.name,
    bossArt: boss.art,
    damage: damage.total,
    bossHp: bossNow.hp,
    bossDefeated: !!bossNow.defeatedOn,
    weekCount,
    onExit,
  }

  return (
    <div className="screen duel">
      <div className="routine-chips" role="group" aria-label="Séance">
        {choices.map((id) => (
          <button key={id} aria-pressed={type === id} onClick={() => pick(id)}>
            {ROUTINES[id].short}
            {id === planned && <i className="planned" aria-label="proposée aujourd'hui" />}
          </button>
        ))}
      </div>

      <div className="table">
        <span className="table-candle left" aria-hidden="true"><Glyph art="candle" /></span>
        <span className="table-candle right" aria-hidden="true"><Glyph art="candle" /></span>

        <article ref={foeRef} className={`foe-card color-${opponent.color}${fight.ko ? ' ko' : ''}`}>
          <p className="card-name">{opponent.name}</p>
          <div className="card-portrait"><Glyph art={opponent.art} className="arena-art" /></div>
          <p className="card-text">{fight.ko ? 'Hors de combat.' : fight.dealt === 0 ? opponent.flavor : taunt(hpLeft, fight.hp)}</p>
          <span className="card-stat card-hp" aria-label={`${formatNumber(hpLeft)} points de vie sur ${formatNumber(fight.hp)}`}>
            <b>{formatNumber(hpLeft)}</b>
            <small>{isRun ? 'min' : 'PV'}</small>
          </span>
          {hits.map((h) => (
            <span key={h.id} className="hit-float" aria-hidden="true">−{formatNumber(h.amount)}</span>
          ))}
          {fight.ko && <span className="foe-ko" aria-hidden="true">K.O.</span>}
        </article>

        {!fight.ko && (
          <>
            {phases.length > 1 && (
              <ol className="phase-track" aria-label="Phases de la séance">
                {phases.map((p, i) => (
                  <li key={p.name}>
                    <button
                      className={`${cleared(p, workout) ? 'done' : ''}${i === phaseIndex ? ' current' : ''}`}
                      aria-current={i === phaseIndex ? 'step' : undefined}
                      onClick={() => { setPicked(i === openPhase ? null : i); setShown(i) }}
                    >
                      {shortName(p.name)}
                    </button>
                  </li>
                ))}
              </ol>
            )}

            <p className="hand-hint">
              {isRun ? 'Tape la carte à chaque tranche de 5 minutes.' : phase && cleared(phase, workout) ? 'Main jouée !' : 'Tape une carte quand la série est faite.'}
              {last && <button className="undo-btn" onClick={undo}>↶ Annuler</button>}
            </p>

            <div key={`${type}:${phaseIndex}`} className="hand-cards dealing" aria-label="Ta main">
              {isRun && (
                <PlayingCard
                  ref={(el) => { if (el) cardRefs.current.set('run', el); else cardRefs.current.delete('run') }}
                  name="Course facile"
                  art="🏃"
                  spec={`${formatNumber(workout.minutes ?? 0)} / ${formatNumber(runTarget)} min`}
                  total={Math.ceil(runTarget / RUN_STEP)}
                  done={Math.min(Math.ceil(runTarget / RUN_STEP), Math.floor((workout.minutes ?? 0) / RUN_STEP))}
                  onPlay={playRun}
                  index={0}
                />
              )}
              {phase && (!isRun || phase.cards.length > 0) && phase.cards.map((e, i) => (
                <PlayingCard
                  key={`${type}:${e.id}`}
                  ref={(el) => { if (el) cardRefs.current.set(e.id, el); else cardRefs.current.delete(e.id) }}
                  name={e.name}
                  art={artFor(e)}
                  spec={spec(e)}
                  note={e.optional ? 'optionnel' : e.superset ? `combo ${e.superset}` : undefined}
                  total={e.sets}
                  done={Math.min(e.sets, setsDone(workout, e))}
                  onPlay={() => play(e)}
                  index={i + (isRun ? 1 : 0)}
                />
              ))}
            </div>

            {phase && !isRun && phase.cards.length === 1 && phase.cards[0].note && <p className="card-tip">{phase.cards[0].note}</p>}
          </>
        )}
      </div>

      {fight.ko ? <Victory {...victoryProps} /> : (
        <p className="day-total table-note">
          Ce combat blesse {boss.name} de <strong>{formatNumber(damage.total, 2)}</strong> PV
        </p>
      )}

      <details className="ramp">
        <summary><strong>{routine.name}</strong> · {routine.minutes} · {formatLong(date)}</summary>
        {ramp && <p className="note"><strong>{ramp.label}.</strong> {ramp.notes}</p>}
        {routine.footer && <p className="note">{routine.footer}</p>}
        {phase && phase.cards.filter((e) => e.note).map((e) => <p key={e.id} className="note"><strong>{e.name} :</strong> {e.note}</p>)}
      </details>

      {celebrate && (
        <div className="victory-backdrop" role="dialog" aria-modal="true" aria-label="Victoire" onClick={() => setCelebrate(false)}>
          <div className="victory-sheet" onClick={(e) => e.stopPropagation()}>
            <Victory {...victoryProps} onStay={() => setCelebrate(false)} />
          </div>
        </div>
      )}
    </div>
  )
}

interface CardProps {
  ref: (el: HTMLButtonElement | null) => void
  name: string
  art: string
  spec: string
  note?: string
  total: number
  done: number
  index: number
  onPlay: () => void
}

function PlayingCard({ ref, name, art, spec, note, total, done, index, onPlay }: CardProps) {
  const spent = done >= total
  return (
    <button
      ref={ref}
      className={`hand-card${spent ? ' spent' : ''}`}
      style={{ animationDelay: `${index * 70}ms` }}
      disabled={spent}
      onClick={onPlay}
      aria-label={`${name}, ${spec}, ${done} sur ${total}${spent ? ', jouée' : ''}`}
    >
      {note && <span className="hand-card-note">{note}</span>}
      <span className="hand-card-name">{name}</span>
      <span className="hand-card-art"><Glyph art={art} /></span>
      <span className="hand-card-spec">{spec}</span>
      {total > 1 && (
        <span className="hand-card-pips" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => <i key={i} className={i < done ? 'on' : ''} />)}
        </span>
      )}
      {spent && <span className="hand-card-seal" aria-hidden="true"><Glyph art="⚔️" /></span>}
    </button>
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
