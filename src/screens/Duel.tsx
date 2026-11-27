import { useEffect, useRef, useState, type CSSProperties } from 'react'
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

// A turn is one card: a single exercise, a superset played as a combo, or a run of simple ticks.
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
const turnFull = (t: Turn, w: Workout) => t.items.every((e) => setsDone(w, e) >= e.sets)

// Card art from what the exercise works.
function artFor(e: Exercise) {
  const n = e.name.toLowerCase()
  if (e.phase === 'warmup') return '🌅'
  if (e.phase === 'core') return '🛡️'
  if (e.phase === 'after') return '🤸'
  if (/hip thrust|pont|fessier/.test(n)) return '🍑'
  if (/squat|bulgare|fente|leg curl|mollet|tibia|rdl|soulevé|good morning/.test(n)) return '🦵'
  if (/portage|carry|fermier/.test(n)) return '🧺'
  if (/développé|push|press/.test(n)) return '🙌'
  if (/rowing|tirage|pullover|curl|triceps|extension/.test(n)) return '💪'
  if (/planche|dead bug|bird dog|pallof|copenhag/.test(n)) return '🛡️'
  if (/course|jog|run/.test(n)) return '🏃'
  return '⚔️'
}

const spec = (e: Exercise) => {
  const unit = e.measure === 'sec' ? ' s' : ''
  const range = e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}${unit}` : `${e.range[0]}-${e.range[1]}${unit}`) : e.detail ?? ''
  return `${range}${e.per ? ` / ${e.per}` : ''}`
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
  const isRun = type === 'cardio'
  const runOpen = isRun && (workout.minutes ?? 0) < (workout.target ?? DEFAULT_CARDIO_MINUTES)
  const firstOpen = turns.findIndex((t) => !turnDone(t, workout))
  const [index, setIndex] = useState(firstOpen === -1 ? 0 : firstOpen)
  const turn = turns.length ? turns[Math.min(index, turns.length - 1)] : undefined
  const weekCount = sessionDaysInWeek(data.days, weekStart(date))
  const bossNow = bossState(data.days, monthKey(date), data.workouts)

  // Every blow shows: the card lunges, the creature shakes, a number floats up, the phone buzzes.
  const [hits, setHits] = useState<{ id: number; amount: number }[]>([])
  const foeRef = useRef<HTMLElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  // Animations run on the elements themselves, so a blow never rebuilds the cards.
  const lunge = () =>
    cardRef.current?.animate(
      [{ transform: 'rotate(.8deg)' }, { transform: 'translateY(-26px) rotate(-1deg) scale(1.03)', offset: 0.45 }, { transform: 'rotate(.8deg)' }],
      { duration: 300, easing: 'cubic-bezier(.3, .9, .4, 1)' },
    )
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

  // A finished card goes to the discard pile and the next unfinished one is drawn.
  const done = turn ? turnDone(turn, workout) : false
  const seen = useRef({ key: '', done })
  const [spent, setSpent] = useState(false)
  useEffect(() => {
    const key = `${type}:${index}`
    const finished = seen.current.key === key && done && !seen.current.done
    seen.current = { key, done }
    if (!finished) return
    const next = turns.findIndex((t, i) => i > index && !turnDone(t, workout))
    const target = next !== -1 ? next : turns.findIndex((t) => !turnDone(t, workout))
    if (target === -1 || target === index) return
    setSpent(true)
    const t = setTimeout(() => {
      setSpent(false)
      setIndex(target)
    }, 700)
    return () => clearTimeout(t)
    // The workout object changes on every save; the turn state is what matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, index, type])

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

  // Switching routine lands on its first card still to play.
  const pick = (id: RoutineId) => {
    const w = data.workouts.find((x) => x.id === workoutId(date, id))
    const open = w ? buildTurns(exercisesFor(id, date)).findIndex((t) => !turnDone(t, w)) : 0
    setType(id)
    setIndex(Math.max(0, open))
  }
  const nextOpen = turns.findIndex((t, i) => i !== index && !turnDone(t, workout))
  const setSets = (e: Exercise, values: number[]) => save({ sets: { ...workout.sets, [e.id]: values } })
  const markOf = (e: Exercise) => (e.measure === 'tick' ? 1 : e.range?.[0] ?? 1)

  // Strike: the next set of the card. In a combo the two exercises take turns, like supersets do.
  const strike = () => {
    if (!turn) return
    const open = turn.items.filter((e) => setsDone(workout, e) < e.sets)
    if (!open.length) return
    const e = open.reduce((a, b) => (setsDone(workout, b) < setsDone(workout, a) ? b : a))
    const values = Array.from({ length: e.sets }, (_, i) => workout.sets[e.id]?.[i] ?? 0)
    const slot = values.findIndex((v) => v === 0)
    setSets(e, values.map((v, i) => (i === slot ? markOf(e) : v)))
    lunge()
  }
  const toggle = (e: Exercise, i: number) => {
    const values = Array.from({ length: e.sets }, (_, k) => workout.sets[e.id]?.[k] ?? 0)
    const on = values[i] > 0
    setSets(e, values.map((v, k) => (k === i ? (on ? 0 : markOf(e)) : v)))
    if (!on) lunge()
  }
  const run = (delta: number) => {
    save({ minutes: Math.max(0, (workout.minutes ?? 0) + delta) })
    if (delta > 0) lunge()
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
  const discard = turns.filter((t, i) => i !== index && turnFull(t, workout)).length
  const hand = turns.map((t, i) => ({ t, i })).filter(({ t, i }) => i !== index && !turnFull(t, workout))
  const totalStrikes = turn ? turn.items.reduce((n, e) => n + e.sets, 0) : 0
  const struck = turn ? turn.items.reduce((n, e) => n + Math.min(e.sets, setsDone(workout, e)), 0) : 0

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

        <p className="board-line">
          <Glyph art={boss.art} className="inline-glyph" /> Créature de {boss.name}
        </p>

        {isRun && runOpen ? (
          <div className="play-slot">
            <article ref={cardRef} className="play-card drawn">
              <p className="card-name">Course facile</p>
              <div className="card-portrait"><Glyph art="🏃" /></div>
              <p className="card-text">Une allure où tu peux parler. Chaque minute lui enlève 1 PV.</p>
              <p className="run-minutes"><b>{formatNumber(workout.minutes ?? 0)}</b> / {formatNumber(workout.target ?? DEFAULT_CARDIO_MINUTES)} min</p>
              <span className="card-stat card-sets"><b>+5</b><small>min</small></span>
            </article>
            <div className="strike-row">
              <button className="ghost-btn small undo" disabled={!workout.minutes} onClick={() => run(-5)}>−5</button>
              <button className="strike-btn" onClick={() => run(5)}>Frapper <small>+5 min</small></button>
            </div>
          </div>
        ) : turn && !fight.ko ? (
          <div className="play-slot">
            <article
              ref={cardRef}
              key={`${type}:${turn.key}`}
              className={`play-card drawn${turn.combo ? ' combo' : ''}${spent ? ' spent' : ''}`}
            >
              <p className="card-kicker">{turn.title}{turn.combo && <span className="combo-tag">Combo</span>}</p>
              <p className="card-name">{turn.items.every(isTick) ? turn.title.split(/\s·\s/)[0] : turn.items.map((e) => e.name).join(' + ')}</p>
              <div className="card-portrait"><Glyph art={artFor(turn.items[0])} /></div>
              {turn.items.every(isTick) ? (
                <ul className="card-checklist">
                  {turn.items.map((e) => {
                    const on = setsDone(workout, e) >= 1
                    return (
                      <li key={e.id}>
                        <button className={`pip${on ? ' on' : ''}`} aria-pressed={on} aria-label={e.name} onClick={() => toggle(e, 0)} />
                        <span>{e.name}{e.optional && <small> · optionnel</small>}</span>
                        {e.detail && <small>{e.detail}</small>}
                      </li>
                    )
                  })}
                </ul>
              ) : (
                turn.items.map((e) => (
                  <div key={e.id} className="card-move">
                    {turn.combo && <p className="card-move-name">{e.name}</p>}
                    <p className="card-text">{e.sets} séries · {spec(e)}{e.optional ? ' · optionnel' : ''}</p>
                    <div className="pips" role="group" aria-label={`Séries de ${e.name}`}>
                      {Array.from({ length: e.sets }, (_, i) => {
                        const on = (workout.sets[e.id]?.[i] ?? 0) > 0
                        return <button key={i} className={`pip${on ? ' on' : ''}`} aria-pressed={on} aria-label={`Série ${i + 1}`} onClick={() => toggle(e, i)} />
                      })}
                    </div>
                  </div>
                ))
              )}
              {turn.items.length === 1 && turn.items[0].note && <p className="card-note">{turn.items[0].note}</p>}
              <span className="card-stat card-sets"><b>{struck}</b><small>/ {totalStrikes}</small></span>
            </article>
            {!done && (
              <div className="strike-row">
                <button className="strike-btn" onClick={strike}>
                  Frapper <small>{turn.items.every(isTick) ? 'coche le suivant' : 'série terminée'}</small>
                </button>
              </div>
            )}
            {done && nextOpen !== -1 && (
              <button className="draw-btn" onClick={() => setIndex(nextOpen)}>
                {spent ? 'Coup porté !' : 'Piocher la carte suivante ›'}
              </button>
            )}
          </div>
        ) : null}

        {!fight.ko && (hand.length > 0 || discard > 0) && (
          <div className="hand-row">
            <div className="discard" aria-label={`${discard} cartes jouées`}>
              {discard > 0 && <span className="discard-stack" />}
              <small>{discard} jouée{discard > 1 ? 's' : ''}</small>
            </div>
            <ol className="hand" aria-label="Ta main" style={{ '--n': hand.length } as CSSProperties}>
              {hand.map(({ t, i }, k) => (
                <li key={t.key} style={{ '--k': k - (hand.length - 1) / 2 } as CSSProperties}>
                  <button className="mini-card" onClick={() => setIndex(i)} aria-label={`Jouer : ${t.items.map((e) => e.name).join(', ')}`}>
                    <Glyph art={artFor(t.items[0])} />
                    <span>{t.items.every(isTick) ? t.title.split(/\s·\s/)[0] : t.items[0].name}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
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
