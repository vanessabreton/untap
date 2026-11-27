import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { Art } from '../components/Art'
import { Glyph } from '../components/Glyph'
import { bossFor, minionFor } from '../lib/cards'
import { suggestedFor } from '../lib/character'
import { COMBO_STEP, duel, setsDone, workoutDamage, workoutId } from '../lib/combat'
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

// One card per thing to do: an exercise, a superset as a combo, or a whole warm-up / stretching list.
interface Step {
  key: string
  group: string
  items: Exercise[]
  kind: 'single' | 'combo' | 'list'
}

const isTick = (e: Exercise) => e.measure === 'tick' && e.sets === 1

function stepsOf(list: Exercise[]): Step[] {
  const steps: Step[] = []
  for (const e of list) {
    const last = steps.at(-1)
    const sameGroup = !!last && last.group === e.group
    if (sameGroup && last.kind === 'list' && isTick(e)) { last.items.push(e); continue }
    steps.push({ key: e.id, group: e.group, items: [e], kind: isTick(e) ? 'list' : 'single' })
  }
  return steps
}

const isDone = (e: Exercise, w: Workout) => setsDone(w, e) >= e.sets
const stepDone = (s: Step, w: Workout) => s.items.every((e) => e.optional || isDone(e, w))
const shortGroup = (g: string) => g.split(/\s·\s/)[0]
const markOf = (e: Exercise) => (e.measure === 'tick' ? 1 : e.range?.[0] ?? 1)

const spec = (e: Exercise) => {
  const unit = e.measure === 'sec' ? ' s' : ''
  const range = e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}${unit}` : `${e.range[0]}-${e.range[1]}${unit}`) : e.detail ?? ''
  const per = e.per ? ` / ${e.per}` : ''
  return e.sets > 1 ? `${e.sets} × ${range}${per}` : `${range}${per}`
}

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

// Neutral lines: creatures are masculine and feminine alike.
const headTaunt = (left: number, hp: number) => {
  const pct = hp ? left / hp : 1
  if (pct > 0.66) return 'Le coup porte !'
  if (pct > 0.33) return 'Ça vacille !'
  return 'Encore un effort, c\'est presque fini !'
}

// Titles keep the exercise's name only; what follows the first comma is a cue shown inside the card.
const shortEx = (e: Exercise) => e.name.split(',')[0].trim()
const cueOf = (e: Exercise) => {
  const rest = e.name.split(',').slice(1).join(',').trim()
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) + '.' : ''
}
const stepTitle = (s: Step) => (s.kind === 'list' ? shortGroup(s.group) : s.items.map(shortEx).join(' + '))

const vibrate = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // No vibration on this device.
  }
}

const REST_SECONDS = 90
const SWIPE = 90
const clock = () => Date.now()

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
  const steps = stepsOf(exercisesFor(type, date))
  const firstOpen = (w: Workout, list: Step[]) => Math.max(0, list.findIndex((s) => !stepDone(s, w)))
  const [index, setIndex] = useState(() => firstOpen(workout, steps))
  const [overview, setOverview] = useState(false)
  const step = steps[Math.min(index, steps.length - 1)]
  const prev = index > 0 ? steps[index - 1] : undefined
  const next = index < steps.length - 1 ? steps[index + 1] : undefined
  const played = steps.filter((s) => stepDone(s, workout)).length
  // The coaching tip is cut to a few lines; a tap shows it whole.
  const [tipOpen, setTipOpen] = useState(false)
  const [tipFor, setTipFor] = useState('')
  if (step && tipFor !== `${type}:${step.key}`) { setTipFor(`${type}:${step.key}`); setTipOpen(false) }
  const phaseSteps = step ? steps.filter((s) => s.group === step.group) : []
  const phaseLabel = isRun ? 'la course' : step ? shortGroup(step.group).toLowerCase() : ''
  // What the creature waits for: the card in play and its next set.
  const intent = (() => {
    if (isRun) return `${formatNumber(Math.max(0, (workout.target ?? DEFAULT_CARDIO_MINUTES) - (workout.minutes ?? 0)))} min de course`
    if (!step || stepDone(step, workout)) return ''
    if (step.kind === 'list') return stepTitle(step)
    const e = step.items[0]
    return e.sets > 1 ? `${shortEx(e)}, série ${Math.min(e.sets, setsDone(workout, e) + 1)} / ${e.sets}` : shortEx(e)
  })()
  const phasePos = step ? phaseSteps.indexOf(step) + 1 : 0
  const phaseCount = phaseSteps.length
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
      setTimeout(() => setCelebrate(true), 500)
      vibrate([30, 50, 80, 50, 120])
    }
    wasKo.current = fight.ko
  }, [fight.ko])

  // The card leaves to the left when done (the past), to the right when put off (later), and the next one comes in.
  const cardRef = useRef<HTMLElement>(null)
  const [leaving, setLeaving] = useState(false)
  const go = (to: number, dir: 1 | -1) => {
    const card = cardRef.current
    const target = Math.max(0, Math.min(steps.length - 1, to))
    if (!card || target === index) { setIndex(target); return }
    setLeaving(true)
    card.animate(
      [
        { transform: card.style.transform || 'none' },
        { transform: `translate(${dir * 135}%, -46px) rotate(${dir * 24}deg)`, opacity: 0 },
      ],
      { duration: 340, easing: 'cubic-bezier(.45, 0, .65, .35)', fill: 'forwards' },
    ).onfinish = () => {
      setLeaving(false)
      setIndex(target)
    }
  }

  // Combo: sets chained on the card the app brings up. Jumping elsewhere or putting a card off breaks it.
  const [combo, setCombo] = useState(0)
  const jump = (to: number, dir: 1 | -1) => {
    setCombo(0)
    go(to, dir)
  }

  // A finished card attacks: a wind-up, a lunge into the creature, the impact, then it vanishes.
  const attack = (to: number) => {
    const card = cardRef.current
    const foe = foeRef.current
    const target = Math.max(0, Math.min(steps.length - 1, to))
    if (!card || !foe) { setIndex(target); return }
    const a = card.getBoundingClientRect()
    const b = foe.getBoundingClientRect()
    const dx = b.left + b.width / 2 - (a.left + a.width / 2)
    const dy = b.top + b.height / 2 - (a.top + a.height / 2)
    setLeaving(true)
    card.animate(
      [
        { transform: card.style.transform || 'none', opacity: 1 },
        { transform: 'translateY(26px) scale(1.04) rotate(2deg)', opacity: 1, offset: 0.25 },
        { transform: `translate(${dx}px, ${dy}px) scale(.22) rotate(-14deg)`, opacity: 1, offset: 0.62 },
        { transform: `translate(${dx}px, ${dy}px) scale(.3) rotate(-10deg)`, opacity: 0 },
      ],
      { duration: 620, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' },
    ).onfinish = () => {
      setLeaving(false)
      if (target !== index) setIndex(target)
    }
    setTimeout(() => {
      vibrate([25, 30, 45])
      foe.animate(
        [
          { transform: 'none' },
          { transform: 'translateY(-6px) scale(1.04)', filter: 'brightness(1.35) sepia(.5)', offset: 0.25 },
          { transform: 'translateX(-6px) rotate(-1.5deg)', offset: 0.55 },
          { transform: 'none' },
        ],
        { duration: 420, easing: 'ease-out' },
      )
    }, 380)
  }
  const nextOpen = (from: number) => {
    const after = steps.findIndex((s, i) => i > from && !stepDone(s, workout))
    return after !== -1 ? after : Math.min(from + 1, steps.length - 1)
  }

  // A card whose last set was just tapped flies off by itself.
  const done = step ? stepDone(step, workout) : false
  const seen = useRef({ key: '', done })
  const finishing = useRef(false)
  useEffect(() => {
    const key = `${type}:${index}`
    const finished = seen.current.key === key && done && !seen.current.done
    seen.current = { key, done }
    if (!finished || finishing.current || index >= steps.length - 1) return
    const t = setTimeout(() => attack(nextOpen(index)), 450)
    return () => clearTimeout(t)
    // go and nextOpen read the latest workout; the trigger is the card turning done.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, index, type])

  const toggle = (e: Exercise, i: number) => {
    const values = Array.from({ length: e.sets }, (_, k) => workout.sets[e.id]?.[k] ?? 0)
    const on = values[i] > 0
    const nextCombo = on ? combo : combo + 1
    save({
      sets: { ...workout.sets, [e.id]: values.map((v, k) => (k === i ? (on ? 0 : markOf(e)) : v)) },
      ...(nextCombo > (workout.combo ?? 0) ? { combo: nextCombo } : {}),
    })
    if (on) return
    setCombo(nextCombo)
    // A superset alternates: the partner card comes up next while it still has sets to do.
    if (e.superset) {
      const doneAfter = values.filter((v) => v > 0).length + 1
      const partners = steps
        .map((st, k) => ({ st, k }))
        .filter(({ st }) => st.group === step.group && st.items[0].superset === e.superset && st.items[0].id !== e.id)
        .filter(({ st }) => setsDone(workout, st.items[0]) < st.items[0].sets && setsDone(workout, st.items[0]) < doneAfter)
      if (partners.length) {
        const after = partners.find(({ k }) => k > index) ?? partners[0]
        setTimeout(() => go(after.k, after.k > index ? -1 : 1), 500)
      }
    }
    punch()
    const lastSet = values.filter((v) => v > 0).length + 1 >= e.sets
    setRestEnd(e.phase === 'main' && !(lastSet && step.kind === 'single') ? clock() + REST_SECONDS * 1000 : null)
    setRestLeft(REST_SECONDS)
  }

  const punch = () =>
    cardRef.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03) rotate(-.6deg)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' })

  // "Done" (left swipe or button): each set not yet tapped gets its seal, one by one, then the card leaves for the past.
  // Right puts the card off for later.
  const finishStep = () => {
    if (!step || finishing.current) return
    const pending: [Exercise, number][] = []
    for (const e of step.items) {
      if (e.optional) continue
      for (let k = 0; k < e.sets; k++) if (!((workout.sets[e.id]?.[k] ?? 0) > 0)) pending.push([e, k])
    }
    const target = nextOpen(index)
    setRestEnd(null)
    if (!pending.length) { attack(target); return }
    finishing.current = true
    let sets = { ...workout.sets }
    pending.forEach(([e, k], i) => {
      setTimeout(() => {
        const values = Array.from({ length: e.sets }, (_, j) => sets[e.id]?.[j] ?? 0)
        values[k] = markOf(e)
        sets = { ...sets, [e.id]: values }
        saveWorkout({ ...workout, sets })
        punch()
      }, 120 + i * 190)
    })
    setTimeout(() => {
      finishing.current = false
      attack(target)
    }, 120 + pending.length * 190 + 380)
  }

  const drag = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null)
  const [pull, setPull] = useState(0)
  const onDown = (ev: ReactPointerEvent<HTMLElement>) => {
    if ((ev.target as HTMLElement).closest('button')) return
    drag.current = { x: ev.clientX, y: ev.clientY, dx: 0, active: false }
  }
  const onMove = (ev: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d) return
    const dx = ev.clientX - d.x
    if (!d.active && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(ev.clientY - d.y)) {
      d.active = true
      ev.currentTarget.classList.add('dragging')
      try { ev.currentTarget.setPointerCapture(ev.pointerId) } catch { /* pointer already gone */ }
    }
    if (!d.active) return
    d.dx = dx
    ev.currentTarget.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`
    setPull(Math.max(-1, Math.min(1, dx / SWIPE)))
  }
  const onUp = (ev: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current
    drag.current = null
    setPull(0)
    ev.currentTarget.classList.remove('dragging')
    if (!d?.active) return
    if (d.dx < -SWIPE) {
      // Back to the centre first, so the seals are seen landing before the card leaves.
      ev.currentTarget.animate([{ transform: ev.currentTarget.style.transform }, { transform: 'none' }], { duration: 200, easing: 'ease-out' })
      ev.currentTarget.style.transform = ''
      finishStep()
    } else if (d.dx > SWIPE) {
      jump(index + 1, 1)
    } else {
      ev.currentTarget.animate([{ transform: ev.currentTarget.style.transform }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.3, 1.5, .5, 1)' })
      ev.currentTarget.style.transform = ''
    }
  }

  const pick = (id: RoutineId) => {
    const w = data.workouts.find((x) => x.id === workoutId(date, id))
    const list = stepsOf(exercisesFor(id, date))
    setType(id)
    setIndex(w ? firstOpen(w, list) : 0)
    setRestEnd(null)
  }

  const restText = `${Math.floor(restLeft / 60)}:${String(restLeft % 60).padStart(2, '0')}`

  return (
    <div className="screen session">
      <header className={`foe-head color-${opponent.color}${fight.ko ? ' ko' : ''}`}>
        <div className="fh-card-wrap">
          <div ref={foeRef} className="fh-card">
            <p className="fh-card-name">{opponent.name}</p>
            <div className="fh-card-art"><Art id={opponent.name} icon={opponent.art} /></div>
            <span className="fh-heart" aria-label={`${formatNumber(hpLeft)} points de vie sur ${formatNumber(fight.hp)}`}>
              <svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21 2.5 11.6A5.6 5.6 0 0 1 12 4.2a5.6 5.6 0 0 1 9.5 7.4Z" /></svg>
              <b>{fight.ko ? '✓' : formatNumber(hpLeft)}</b>
            </span>
            {fight.ko && <span className="fh-ko" aria-hidden="true">K.O.</span>}
            {hits.map((h) => <span key={h.id} className="fh-hit" aria-hidden="true">−{formatNumber(h.amount)}</span>)}
          </div>
          <div className="fh-bar" aria-hidden="true">
            <span className="bb-ghost" style={{ width: `${fight.hp ? (hpLeft / fight.hp) * 100 : 0}%` }} />
            <span className="bb-fill" style={{ width: `${fight.hp ? (hpLeft / fight.hp) * 100 : 0}%` }} />
          </div>
        </div>
        <div className="fh-side">
          <p className="fh-kicker">{routine.short}{phaseLabel ? ` · ${phaseLabel}` : ''}</p>
          <div className="fh-bubble">
            <p className="fh-taunt">{fight.ko ? 'Hors de combat.' : fight.dealt === 0 ? opponent.flavor : headTaunt(hpLeft, fight.hp)}</p>
            {!fight.ko && intent && <p className="fh-intent"><span>Prochain coup</span>{intent}</p>}
          </div>
        </div>
      </header>

      {overview ? null : isRun ? (
        <section className="swipe-card run-card">
          <p className="swipe-kicker">La course</p>
          <h2 className="swipe-title">Course facile</h2>
          <div className="swipe-art"><Art id="course" icon="🏃" /></div>
          <p className="sess-run-time"><b>{formatNumber(workout.minutes ?? 0)}</b> / {formatNumber(workout.target ?? DEFAULT_CARDIO_MINUTES)} min</p>
          <div className="sess-run-buttons">
            <button className="ghost-btn small" disabled={!workout.minutes} onClick={() => save({ minutes: Math.max(0, (workout.minutes ?? 0) - 5) })}>−5</button>
            <button className="primary-btn" onClick={() => save({ minutes: (workout.minutes ?? 0) + 5 })}>+5 min</button>
          </div>
          <p className="swipe-note">Une allure où tu peux parler.</p>
        </section>
      ) : null}
      {overview ? (
        <section className="swipe-overview">
          {!isRun && <p className="sess-switch-label">Cette séance</p>}
          {!isRun && <ol className="sess-steps">
            {steps.map((s, i) => (
              <li key={s.key}>
                <button className={`${stepDone(s, workout) ? 'done' : ''}${i === index ? ' current' : ''}`} onClick={() => { setIndex(i); setCombo(0); setOverview(false) }}>
                  <span>{stepTitle(s)}</span>
                  <small>{shortGroup(s.group)}{stepDone(s, workout) ? ' · fait' : ''}</small>
                </button>
              </li>
            ))}
          </ol>}
          <p className="sess-switch-label">Changer de séance</p>
          <div className="routine-chips" role="group" aria-label="Séance">
            {choices.map((id) => (
              <button key={id} aria-pressed={type === id} onClick={() => { pick(id); setOverview(false) }}>
                {ROUTINES[id].short}
                {id === planned && <i className="planned" aria-label="proposée aujourd'hui" />}
              </button>
            ))}
          </div>
          {(played > 0 || (workout.minutes ?? 0) > 0) && (
            <button
              className="ghost-btn small sess-reset"
              onClick={() => {
                if (!window.confirm(`Recommencer ${routine.short} d'aujourd'hui ? Toutes les séries cochées seront effacées.`)) return
                save({ sets: {}, minutes: undefined, combo: undefined })
                setCombo(0)
                setIndex(0)
                setOverview(false)
              }}
            >
              Recommencer cette séance
            </button>
          )}
          <div className="sess-info">
            <p><strong>{routine.name}</strong> · {routine.minutes} · {formatLong(date)}</p>
            {ramp && <p><strong>{ramp.label}.</strong> {ramp.notes}</p>}
            {routine.footer && <p>{routine.footer}</p>}
            <p>Ce combat blesse {boss.name} de <strong>{formatNumber(damage.total, 2)}</strong> PV.</p>
          </div>
        </section>
      ) : !isRun && step && (
        <div className="swipe-deck">
          <div className="swipe-stack">
          <div className="swipe-hand">
            {prev ? (
              <button className={`sess-mini prev${stepDone(prev, workout) ? ' done' : ''}`} onClick={() => jump(index - 1, 1)} aria-label={`Revenir à ${stepTitle(prev)}`}>
                <span className="mini-icon"><Art id={prev.items[0].id} icon={iconFor(prev.items[0])} /></span>
                <span className="mini-text">{stepTitle(prev)}</span>
                {stepDone(prev, workout) && <span className="mini-seal" aria-hidden="true"><Glyph art="⚔️" /></span>}
              </button>
            ) : <span />}
            {next ? (
              <button className="sess-mini next" onClick={() => jump(index + 1, -1)} aria-label={`Passer à ${stepTitle(next)}`}>
                <span className="mini-icon"><Art id={next.items[0].id} icon={iconFor(next.items[0])} /></span>
                <span className="mini-text">{stepTitle(next)}</span>
              </button>
            ) : <span />}
          </div>
          {next && <div className="swipe-card under" aria-hidden="true" />}

          <article
            key={`${type}:${step.key}`}
            ref={cardRef}
            className={`swipe-card cardv kind-${step.kind}${done ? ' done' : ''}${leaving ? ' leaving' : ''}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <span className="swipe-stamp stamp-done" style={{ opacity: Math.max(0, -pull) }} aria-hidden="true">Fait</span>
            <span className="swipe-stamp stamp-later" style={{ opacity: Math.max(0, pull) }} aria-hidden="true">Plus tard</span>
            {combo >= 2 && (
              <span key={combo} className={`combo-badge${combo % COMBO_STEP === 0 ? ' big' : ''}`} aria-live="polite">
                Combo <b>×{combo}</b>
              </span>
            )}

            <p className="cv-kicker">
              {shortGroup(step.group)} {phasePos} / {phaseCount}
              {step.kind === 'combo' && <span className="sess-tag">combo</span>}
            </p>
            <h2 className="cv-title">{stepTitle(step)}</h2>

            {step.kind === 'list' ? (
              <ul className="cv-art cv-list">
                {step.items.map((e) => {
                  const on = isDone(e, workout)
                  return (
                    <li key={e.id}>
                      <button className={`sess-set${on ? ' on' : ''}`} aria-pressed={on} aria-label={e.name} onClick={() => toggle(e, 0)}>
                        {on && <Glyph art="⚔️" />}
                      </button>
                      <span><b>{shortEx(e)}</b>{e.optional && <small> · optionnel</small>}<small>{[cueOf(e).replace(/\.$/, ''), spec(e)].filter(Boolean).join(' · ')}</small></span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <>
                <div className={`cv-art${tipOpen ? ' open' : ''}`}>
                  <Art id={step.items[0].id} icon={iconFor(step.items[0])} />
                  {step.kind === 'single' && cueOf(step.items[0]) && <p className="cv-cue">{cueOf(step.items[0])}</p>}
                  {step.kind === 'combo' && step.items.some((e) => cueOf(e)) && (
                    <p className="cv-cue">{step.items.map((e) => cueOf(e) && `${shortEx(e)} : ${cueOf(e).toLowerCase()}`).filter(Boolean).join(' ')}</p>
                  )}
                  {step.kind === 'single' && step.items[0].note && (
                    <button className="cv-tip" onClick={() => setTipOpen(!tipOpen)} aria-expanded={tipOpen}>{step.items[0].note}</button>
                  )}
                </div>
                <div className={`cv-sets${step.kind === 'combo' ? ' combo' : ''}`}>
                  {step.items.map((e) => {
                    const values = Array.from({ length: e.sets }, (_, i) => workout.sets[e.id]?.[i] ?? 0)
                    return (
                      <div key={e.id} className="cv-set-row">
                        {step.kind === 'combo' ? <span className="cv-set-label">{shortEx(e)} · {spec(e)}</span> : <p className="cv-sets-spec">{spec(e)}{e.optional ? ' · optionnel' : ''}</p>}
                        <div className="cv-circles" role="group" aria-label={`Séries de ${e.name}`}>
                          {values.map((v, i) => (
                            <button key={i} className={`sess-set big${v > 0 ? ' on' : ''}`} aria-pressed={v > 0} aria-label={`${e.name}, série ${i + 1}`} onClick={() => toggle(e, i)}>
                              {v > 0 ? <Glyph art="⚔️" /> : i + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            <button className="cv-done" onClick={finishStep} disabled={done}>
              {done ? 'Fait ✓' : 'Fait'}
            </button>
          </article>
          </div>

        </div>
      )}


      {fight.ko && !celebrate && (
        <section className="sess-done">
          <p><strong>{opponent.name}</strong> est hors de combat.</p>
          <button className="primary-btn" onClick={onExit}>Retour au tour</button>
        </section>
      )}

      <nav className="sess-bottom">
        <button className="sess-bottom-btn" onClick={onExit}><Glyph art="↻" className="tab-icon" />Tour</button>
        {!isRun && (
          <ol className="sess-dots" aria-label={`${played} cartes faites sur ${steps.length}`}>
            {steps.map((st, i) => (
              <li key={st.key}>
                <button
                  className={`${stepDone(st, workout) ? 'done' : ''}${i === index && !overview ? ' current' : ''}`}
                  aria-label={`Carte ${i + 1} : ${stepTitle(st)}${stepDone(st, workout) ? ', faite' : ''}`}
                  aria-current={i === index && !overview ? 'step' : undefined}
                  onClick={() => { setOverview(false); if (i !== index) jump(i, i > index ? -1 : 1) }}
                />
              </li>
            ))}
          </ol>
        )}
        <button className="sess-bottom-btn" aria-pressed={overview} onClick={() => setOverview(!overview)}>
          <Glyph art={overview ? '⚔️' : '📜'} className="tab-icon" />{overview ? 'Combat' : 'Liste'}
        </button>
      </nav>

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
