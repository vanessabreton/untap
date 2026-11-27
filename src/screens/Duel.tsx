import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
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

const isDone = (e: Exercise, w: Workout) => setsDone(w, e) >= e.sets
const cleared = (p: Phase, w: Workout) => p.cards.every((e) => e.optional || isDone(e, w))
const shortName = (group: string) => group.split(/\s·\s/)[0]

// Card icon from what the exercise works, until a drawn illustration exists.
function iconFor(e: Exercise) {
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

const rangeOf = (e: Exercise) => {
  const unit = e.measure === 'sec' ? ' s' : ''
  const range = e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}${unit}` : `${e.range[0]}-${e.range[1]}${unit}`) : e.detail ?? ''
  return `${range}${e.per ? ` / ${e.per}` : ''}`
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
const RUN_STEP = 5
const RUN_CARD = 'run'

interface Hit {
  id: number
  amount: number
  combo: boolean
  crit: boolean
}

interface Entry {
  id: string
  ex?: Exercise
}

export function Duel({ data, date, initialType, onExit }: Props) {
  const planned = suggestedFor(date, data).type
  const [type, setType] = useState<RoutineId>(() =>
    initialType ?? data.workouts.filter((w) => w.date === date).at(-1)?.type ?? planned ?? 'minimum',
  )
  const [picking, setPicking] = useState(false)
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
  const all = exercisesFor(type, date)
  const phases = phasesOf(all)
  const openPhase = phases.findIndex((p) => !cleared(p, workout))
  const targetPhase = openPhase === -1 ? Math.max(0, phases.length - 1) : openPhase
  const played = all.filter((e) => isDone(e, workout)).length

  // A cleared hand stays on the table a beat before the next one is dealt.
  const [shown, setShown] = useState(targetPhase)
  useEffect(() => {
    if (targetPhase <= shown) return
    const t = setTimeout(() => setShown(targetPhase), 900)
    return () => clearTimeout(t)
  }, [targetPhase, shown])
  const phaseIndex = Math.min(shown, Math.max(0, phases.length - 1))
  const phase = phases[phaseIndex]

  // The hand: the run card for a run, else the phase's cards. The focused one is played.
  const hand: Entry[] = isRun && (workout.minutes ?? 0) < runTarget
    ? [{ id: RUN_CARD }]
    : (phase?.cards ?? []).map((e) => ({ id: e.id, ex: e }))
  const open = hand.filter((c) => !c.ex || !isDone(c.ex, workout))
  const [focusId, setFocusId] = useState<string | null>(null)
  const focus = open.find((c) => c.id === focusId) ?? open[0]
  const focusPos = focus ? hand.findIndex((c) => c.id === focus.id) : -1
  const left = focusPos > 0 ? hand[focusPos - 1] : undefined
  const right = focusPos >= 0 && focusPos < hand.length - 1 ? hand[focusPos + 1] : undefined
  const nextUp = focus?.ex
  const weekCount = sessionDaysInWeek(data.days, weekStart(date))
  const bossNow = bossState(data.days, monthKey(date), data.workouts)

  const foeRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLButtonElement>(null)

  // The creature takes every blow: a shake, a burst with the number, a short buzz.
  const [hits, setHits] = useState<Hit[]>([])
  const lastDealt = useRef(fight.dealt)
  const lastCrits = useRef(damage.crits.length)
  const lastCombo = useRef(false)
  const hitCount = useRef(0)
  useEffect(() => {
    const diff = fight.dealt - lastDealt.current
    const crit = damage.crits.length > lastCrits.current
    lastDealt.current = fight.dealt
    lastCrits.current = damage.crits.length
    if (diff <= 0) return
    const id = ++hitCount.current
    setHits((h) => [...h, { id, amount: diff, combo: lastCombo.current, crit }])
    vibrate(crit ? [20, 40, 30] : 22)
    foeRef.current?.animate(
      [
        { transform: 'none' },
        { transform: 'translate(-10px, -6px) rotate(-6deg) scale(.97)', filter: 'brightness(1.3) sepia(.5) hue-rotate(-15deg)', offset: 0.2 },
        { transform: 'translate(7px, 3px) rotate(3deg)', offset: 0.5 },
        { transform: 'none' },
      ],
      { duration: 420, easing: 'ease-out' },
    )
    setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 1100)
  }, [fight.dealt, damage.crits.length])

  // Its turn is your rest: a countdown in its speech bubble, a buzz at zero. Nothing waits for it.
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

  // The victory moment shows when the creature falls during this visit, not when reopening a finished fight.
  const [celebrate, setCelebrate] = useState(false)
  const wasKo = useRef(fight.ko)
  useEffect(() => {
    if (fight.ko && !wasKo.current) {
      setTimeout(() => setCelebrate(true), 500)
      vibrate([30, 50, 80, 50, 120])
    }
    wasKo.current = fight.ko
  }, [fight.ko])

  // Undo the last card played, for a mistaken swipe.
  const [last, setLast] = useState<{ id: string; slot: number } | { run: number } | null>(null)
  useEffect(() => {
    if (!last) return
    const t = setTimeout(() => setLast(null), 6000)
    return () => clearTimeout(t)
  }, [last])

  // The card flies to the creature; the blow lands as it arrives.
  const fly = (from = 0) => {
    const card = cardRef.current
    const foe = foeRef.current
    if (!card || !foe) return
    const a = card.getBoundingClientRect()
    const b = foe.getBoundingClientRect()
    const dx = b.left + b.width / 2 - (a.left + a.width / 2)
    const dy = b.top + b.height / 2 - (a.top + a.height / 2)
    card.animate(
      [
        { transform: `translate(0, ${from}px)` },
        { transform: `translate(${dx * 0.85}px, ${dy * 0.8}px) rotate(-10deg) scale(.6)`, offset: 0.42 },
        { transform: `translate(${dx * 0.7}px, ${dy * 0.62}px) rotate(5deg) scale(.64)`, offset: 0.52 },
        { transform: 'none' },
      ],
      { duration: 560, easing: 'cubic-bezier(.3, .7, .3, 1)' },
    )
  }

  const play = (from = 0) => {
    if (!focus) return
    fly(from)
    if (focus.id === RUN_CARD) {
      setTimeout(() => save({ minutes: (workout.minutes ?? 0) + RUN_STEP }), 230)
      setLast({ run: RUN_STEP })
      return
    }
    const e = focus.ex!
    const values = Array.from({ length: e.sets }, (_, i) => workout.sets[e.id]?.[i] ?? 0)
    const slot = values.findIndex((v) => v === 0)
    if (slot === -1) return
    lastCombo.current = !!e.superset
    setTimeout(() => {
      save({ sets: { ...workout.sets, [e.id]: values.map((v, i) => (i === slot ? (e.measure === 'tick' ? 1 : e.range?.[0] ?? 1) : v)) } })
    }, 230)
    setLast({ id: e.id, slot })
    // A superset alternates: the partner card comes up next.
    const partner = e.superset ? open.find((c) => c.ex && c.id !== e.id && c.ex.superset === e.superset) : undefined
    if (partner) setFocusId(partner.id)
    const restAfter = e.phase === 'main' && (slot < e.sets - 1 || !!partner)
    setRestEnd(restAfter ? clock() + REST_SECONDS * 1000 : null)
    setRestLeft(REST_SECONDS)
  }

  const undo = () => {
    if (!last) return
    if ('run' in last) save({ minutes: Math.max(0, (workout.minutes ?? 0) - last.run) })
    else {
      const values = [...(workout.sets[last.id] ?? [])]
      values[last.slot] = 0
      save({ sets: { ...workout.sets, [last.id]: values } })
      setFocusId(last.id)
    }
    setLast(null)
    setRestEnd(null)
  }

  // Swipe up to play; a plain tap plays too.
  const drag = useRef<{ y: number; dy: number; moved: boolean } | null>(null)
  const onDown = (ev: ReactPointerEvent<HTMLButtonElement>) => {
    drag.current = { y: ev.clientY, dy: 0, moved: false }
    ev.currentTarget.setPointerCapture(ev.pointerId)
  }
  const onMove = (ev: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d) return
    d.dy = Math.min(0, ev.clientY - d.y)
    if (d.dy < -6) d.moved = true
    ev.currentTarget.style.transform = `translateY(${d.dy}px) rotate(${d.dy / 40}deg)`
  }
  const onUp = (ev: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    drag.current = null
    ev.currentTarget.style.transform = ''
    if (!d) return
    if (!d.moved) play()
    else if (d.dy < -60) play(d.dy)
  }

  const pick = (id: RoutineId) => {
    const w = data.workouts.find((x) => x.id === workoutId(date, id))
    const list = phasesOf(exercisesFor(id, date))
    const o = w ? list.findIndex((p) => !cleared(p, w)) : 0
    setType(id)
    setShown(o === -1 ? Math.max(0, list.length - 1) : o)
    setFocusId(null)
    setLast(null)
    setRestEnd(null)
    setPicking(false)
  }

  const handCleared = !isRun && !!phase && cleared(phase, workout)
  const headline = fight.ko ? 'Victoire.' : handCleared ? 'Main jouée !' : 'À toi de jouer.'
  const segments = Math.max(1, Math.round(fight.hp / 5))
  const restText = `${Math.floor(restLeft / 60)}:${String(restLeft % 60).padStart(2, '0')}`

  return (
    <div className="screen duel">
      <div className="duel-top">
        <button className="routine-toggle" aria-expanded={picking} onClick={() => setPicking(!picking)}>
          {routine.short} <span aria-hidden="true">▾</span>
        </button>
        <span className="duel-progress">
          {isRun ? `${formatNumber(workout.minutes ?? 0)} / ${formatNumber(runTarget)} min` : `${phase ? shortName(phase.name) : ''} · ${played} / ${all.length} cartes jouées`}
        </span>
      </div>
      {picking && (
        <div className="routine-chips" role="group" aria-label="Changer de séance">
          {choices.map((id) => (
            <button key={id} aria-pressed={type === id} onClick={() => pick(id)}>
              {ROUTINES[id].short}
              {id === planned && <i className="planned" aria-label="proposée aujourd'hui" />}
            </button>
          ))}
        </div>
      )}

      <p className="duel-headline">{headline}</p>

      <div className="foe">
        {!fight.ko && (
          <div className={`foe-bubble${restEnd ? ' resting' : ''}`}>
            {restEnd ? (
              <>
                <b>Il reprend son souffle</b>
                <span>Repos {restText}</span>
              </>
            ) : nextUp ? (
              <>
                <b>Il attend</b>
                <span>{nextUp.name}{nextUp.sets > 1 ? `, série ${Math.min(nextUp.sets, setsDone(workout, nextUp) + 1)} / ${nextUp.sets}` : ''}</span>
              </>
            ) : isRun ? (
              <>
                <b>Il attend</b>
                <span>Encore {formatNumber(Math.max(0, runTarget - (workout.minutes ?? 0)))} min</span>
              </>
            ) : (
              <>
                <b>Il vacille</b>
                <span>La main suivante arrive.</span>
              </>
            )}
          </div>
        )}
        <div ref={foeRef} className={`foe-portrait color-${opponent.color}${fight.ko ? ' ko' : ''}`}>
          <Art id={opponent.name} icon={opponent.art} className="foe-art" />
          {fight.ko && <span className="foe-ko" aria-hidden="true">K.O.</span>}
          <span className="foe-heart" aria-label={`${formatNumber(hpLeft)} points de vie sur ${formatNumber(fight.hp)}`}>
            <svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21 2.5 11.6A5.6 5.6 0 0 1 12 4.2a5.6 5.6 0 0 1 9.5 7.4Z" /></svg>
            <b>{formatNumber(hpLeft)}</b>
          </span>
          {hits.map((h) => (
            <span key={h.id} className="hit-burst" aria-hidden="true">
              <svg viewBox="0 0 130 130"><path d="M65 4 74 46 112 22 86 58 126 66 86 74 110 110 72 86 64 126 56 86 18 108 44 74 4 64 44 56 20 20 56 44Z" /></svg>
              <b>−{formatNumber(h.amount)}</b>
              {(h.combo || h.crit) && <i>{h.crit ? 'Critique !' : 'Combo !'}</i>}
            </span>
          ))}
        </div>
        <p className="foe-name">{opponent.name}</p>
        <div className="foe-hp" role="img" aria-label={`${formatNumber(hpLeft)} points de vie sur ${formatNumber(fight.hp)}`} style={{ '--segments': segments } as CSSProperties}>
          <span style={{ width: `${(hpLeft / fight.hp) * 100}%` }} />
        </div>
      </div>

      {!fight.ko && (
        <div className="hand-zone">
          <p className="swipe-hint">
            {focus && (
              <>
                {isRun ? '5 minutes de plus ? Glisse vers le haut' : 'Série faite ? Glisse vers le haut'}
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>
              </>
            )}
            {last && <button className="undo-btn" onClick={undo}>↶ Annuler</button>}
          </p>

          <div className="hand-table">
            {left && <SideCard side="left" entry={left} workout={workout} onFocus={() => setFocusId(left.id)} />}
            {right && <SideCard side="right" entry={right} workout={workout} onFocus={() => setFocusId(right.id)} />}
            {focus && (
              <button
                key={`${type}:${phaseIndex}:${focus.id}`}
                ref={cardRef}
                className="play-card focus"
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                aria-label={`Jouer ${focus.ex ? focus.ex.name : 'Course facile'}`}
              >
                <CardFace entry={focus} workout={workout} runTarget={runTarget} big />
              </button>
            )}
          </div>
        </div>
      )}

      {fight.ko ? (
        <section className="victory-inline">
          <p>{opponent.name} est hors de combat.</p>
          <button className="victory-go" onClick={onExit}>Retour au tour</button>
        </section>
      ) : (
        <p className="day-total table-note">Ce combat blesse {boss.name} de <strong>{formatNumber(damage.total, 2)}</strong> PV</p>
      )}

      <details className="ramp">
        <summary><strong>{routine.name}</strong> · {routine.minutes} · {formatLong(date)}</summary>
        {ramp && <p className="note"><strong>{ramp.label}.</strong> {ramp.notes}</p>}
        {routine.footer && <p className="note">{routine.footer}</p>}
        {phase && phase.cards.filter((e) => e.note).map((e) => <p key={e.id} className="note"><strong>{e.name} :</strong> {e.note}</p>)}
      </details>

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

function CardFace({ entry, workout, runTarget, big = false }: { entry: Entry; workout: Workout; runTarget?: number; big?: boolean }) {
  if (!entry.ex) {
    const minutes = workout.minutes ?? 0
    return (
      <>
        <span className="pc-name">Course facile</span>
        <span className="pc-art"><Art id="course" icon="🏃" /></span>
        {big && <span className="pc-text">Une allure où tu peux parler</span>}
        <span className="pc-stats">
          <span className="pc-stat"><b>+{RUN_STEP}</b>{big && <small>min</small>}</span>
          <span className="pc-stat"><b>{formatNumber(Math.max(0, (runTarget ?? 0) - minutes))}</b>{big && <small>restantes</small>}</span>
        </span>
      </>
    )
  }
  const e = entry.ex
  const done = Math.min(e.sets, setsDone(workout, e))
  const left = e.sets - done
  return (
    <>
      <span className="pc-name">{e.name}</span>
      <span className="pc-cost" aria-hidden="true">
        {Array.from({ length: e.sets }, (_, i) => (
          <svg key={i} viewBox="0 0 10 14" className={i < done ? 'spent' : ''}><path d="M5 1 9 8a4 4 0 0 1-8 0Z" /></svg>
        ))}
      </span>
      <span className="pc-art"><Art id={e.id} icon={iconFor(e)} /></span>
      {big && <span className="pc-text">{rangeOf(e)}{e.superset ? ' · combo' : ''}{e.optional ? ' · optionnel' : ''}</span>}
      <span className="pc-stats">
        <span className="pc-stat"><b>{e.sets > 1 ? `${done + (left > 0 ? 1 : 0)}/${e.sets}` : left > 0 ? '1' : '✓'}</b>{big && <small>{e.sets > 1 ? 'série' : 'à faire'}</small>}</span>
      </span>
    </>
  )
}

function SideCard({ side, entry, workout, onFocus }: { side: 'left' | 'right'; entry: Entry; workout: Workout; onFocus: () => void }) {
  const spent = !!entry.ex && isDone(entry.ex, workout)
  return (
    <button className={`play-card side side-${side}${spent ? ' spent' : ''}`} onClick={onFocus} disabled={spent} aria-label={entry.ex ? `Prendre ${entry.ex.name}` : 'Course'}>
      <CardFace entry={entry} workout={workout} />
      {spent && <span className="pc-seal" aria-hidden="true"><Glyph art="⚔️" /></span>}
    </button>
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
