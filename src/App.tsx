import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type CSSProperties } from 'react'
import { Glyph, GlyphDefs } from './components/Glyph'
import { loadAll } from './lib/db'
import { todayISO } from './lib/dates'
import type { RoutineId } from './lib/program'
import { levelFromXp, totalXp } from './lib/game'
import { Binder } from './screens/Binder'
import { Boss } from './screens/Boss'
import { Character } from './screens/Character'
import { Duel } from './screens/Duel'
import { Today } from './screens/Today'

export type Tab = 'today' | 'character' | 'binder'
// Combat and the boss are modes opened from the Tour screen, not destinations of their own.
export type Mode = 'duel' | 'boss'
export type Go = (to: Tab | Mode, routine?: RoutineId) => void

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'today', icon: '↻', label: 'Tour' },
  { id: 'character', icon: 'monk', label: 'Personnage' },
  { id: 'binder', icon: '🃏', label: 'Classeur' },
]

const MODE_TITLE: Record<Mode, string> = { duel: 'Séance', boss: 'Campagne du mois' }

export default function App() {
  const data = useLiveQuery(loadAll)
  const [tab, setTab] = useState<Tab>('today')
  const [mode, setMode] = useState<Mode | null>(null)
  const [date, setDate] = useState(todayISO)
  const [routine, setRoutine] = useState<RoutineId>()

  useEffect(() => { window.scrollTo(0, 0) }, [tab, mode])

  if (!data) return null

  const level = levelFromXp(totalXp(data.days))
  const go: Go = (to, type) => {
    if (to === 'duel' || to === 'boss') {
      setRoutine(type)
      setMode(to)
    } else {
      setMode(null)
      setTab(to)
    }
  }

  return (
    <div className={`app${mode ? ' in-mode' : ''}`}>
      <GlyphDefs />
      {mode ? (
        <header className={`mode-bar${mode === 'duel' ? ' plain' : ''}`}>
          {mode === 'duel' ? <span className="mode-spacer" /> : <button className="mode-back" onClick={() => setMode(null)}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
            Tour
          </button>}
          <span className="mode-title">{MODE_TITLE[mode]}</span>
          <span className="mode-spacer" />
        </header>
      ) : (
        <header className="topbar">
          <div className="brand">
            <Glyph art="oak-leaf" className="sprig" />
            <span className="logo">Untap</span>
            <Glyph art="oak-leaf" className="sprig sprig-right" />
          </div>
          <p className="level-title">{level.title}</p>
          <span className="xp-rule" style={{ '--xp': `${(level.into / level.needed) * 100}%` } as CSSProperties} aria-hidden="true" />
          <button
            className="seal"
            aria-label={`Niveau ${level.level}, ${level.into} sur ${level.needed} XP. Voir ta fiche de personnage`}
            onClick={() => go('character')}
          >
            <span>{level.level}</span>
          </button>
        </header>
      )}

      <main>
        {mode === 'duel' && <Duel key={`${date}:${routine ?? ''}`} data={data} date={date} initialType={routine} onExit={() => setMode(null)} />}
        {mode === 'boss' && <Boss data={data} />}
        {!mode && tab === 'today' && <Today data={data} date={date} setDate={setDate} go={go} />}
        {!mode && tab === 'character' && <Character data={data} />}
        {!mode && tab === 'binder' && <Binder data={data} />}
      </main>

      {!mode && (
        <nav className="tabbar">
          {TABS.map((t) => (
            <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => { go(t.id); if (t.id === 'today') setDate(todayISO()) }}>
              <Glyph art={t.icon} className="tab-icon" />
              {t.label}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
