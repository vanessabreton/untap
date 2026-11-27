import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { loadAll } from './lib/db'
import { todayISO } from './lib/dates'
import { levelFromXp, totalXp } from './lib/game'
import { Binder } from './screens/Binder'
import { Boss } from './screens/Boss'
import { Duel } from './screens/Duel'
import { Today } from './screens/Today'
import { Trend } from './screens/Trend'

export type Tab = 'today' | 'duel' | 'trend' | 'boss' | 'binder'

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'today', icon: '↻', label: 'Tour' },
  { id: 'duel', icon: '⚔️', label: 'Combat' },
  { id: 'trend', icon: '📈', label: 'Tendance' },
  { id: 'boss', icon: '👹', label: 'Boss' },
  { id: 'binder', icon: '🃏', label: 'Classeur' },
]

export default function App() {
  const data = useLiveQuery(loadAll)
  const [tab, setTab] = useState<Tab>('today')
  const [date, setDate] = useState(todayISO)

  if (!data) return null

  const level = levelFromXp(totalXp(data.days))

  return (
    <div className="app">
      <header className="topbar">
        <span className="logo">Untap</span>
        <div className="level" aria-label={`Niveau ${level.level}, ${level.into} sur ${level.needed} XP`}>
          <span className="level-title">{level.title} <strong>niv. {level.level}</strong></span>
          <span className="xp-bar"><span style={{ width: `${(level.into / level.needed) * 100}%` }} /></span>
        </div>
      </header>

      <main>
        {tab === 'today' && <Today data={data} date={date} setDate={setDate} goTo={setTab} />}
        {tab === 'duel' && <Duel key={date} data={data} date={date} />}
        {tab === 'trend' && <Trend data={data} />}
        {tab === 'boss' && <Boss data={data} />}
        {tab === 'binder' && <Binder data={data} />}
      </main>

      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => { setTab(t.id); if (t.id === 'today') setDate(todayISO()) }}>
            <span className="tab-icon" aria-hidden="true">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
