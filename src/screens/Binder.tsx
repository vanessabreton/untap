import { useState } from 'react'
import { Card } from '../components/Card'
import {
  ACHIEVEMENTS,
  BOOSTER_POOL,
  cardById,
  milestoneCard,
  milestoneClaimId,
  milestoneLevel,
  MILESTONES,
  openBoosterCards,
  ownedTrophies,
  trophyCard,
  unlockedAchievements,
  type CardDef,
} from '../lib/cards'
import { db, importAll } from '../lib/db'
import { exportData, lastExport } from '../lib/backup'
import { formatMonth, formatShort, todayISO } from '../lib/dates'
import { unopenedBoosters, WEEKLY_GOAL } from '../lib/game'
import type { GameData } from '../lib/types'
import { Glyph } from '../components/Glyph'

export function Binder({ data }: { data: GameData }) {
  const [revealed, setRevealed] = useState<CardDef[] | null>(null)
  const [message, setMessage] = useState('')

  const unopened = unopenedBoosters(data.days, data.boosters)
  const counts = new Map<string, number>()
  for (const id of data.boosters.flatMap((b) => b.cards)) counts.set(id, (counts.get(id) ?? 0) + 1)
  const unlocked = unlockedAchievements(data)
  const trophies = ownedTrophies(data)
  const ownedCount = counts.size + unlocked.size + trophies.length
  const totalCount = BOOSTER_POOL.length + ACHIEVEMENTS.length + trophies.length

  const open = async () => {
    const cards = openBoosterCards()
    await db.boosters.put({ weekStart: unopened[0].key, openedAt: todayISO(), cards })
    setRevealed(cards.map((id) => cardById(id)!))
  }

  const importData = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as GameData
      if (!Array.isArray(parsed.days)) throw new Error('format')
      if (!window.confirm(`Remplacer toutes les données par celles du fichier (${parsed.days.length} jours) ?`)) return
      await importAll(parsed)
      setMessage('Sauvegarde restaurée ✓')
    } catch {
      setMessage('Ce fichier n\'est pas une sauvegarde Untap.')
    }
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <p className="eyebrow">{ownedCount} / {totalCount} cartes différentes</p>
        <h1>Classeur</h1>
      </header>

      <section className="panel">
        <h2><Glyph art="💾" className="h2-glyph" /> Sauvegarde</h2>
        <p className="note">
          Tes données vivent seulement dans ce navigateur. Exporte-les chaque semaine et garde le fichier ailleurs (courriel, Drive).
          {lastExport() ? ` Dernière sauvegarde : ${formatShort(lastExport()!)}.` : ' Jamais sauvegardée pour l\'instant.'}
        </p>
        <div className="row">
          <button className="ghost-btn" onClick={() => { exportData(data); setMessage('Partie sauvegardée ✓') }}>Exporter</button>
          <label className="ghost-btn">
            Importer
            <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
          </label>
        </div>
        {message && <p className="note">{message}</p>}
      </section>

      {revealed ? (
        <section className="panel reveal-panel">
          <h2>✨ Booster ouvert !</h2>
          <div className="card-grid">
            {revealed.map((c, i) => <Card key={i} card={c} delay={i * 250} />)}
          </div>
          <button className="primary-btn" onClick={() => setRevealed(null)}>Ranger dans le classeur</button>
        </section>
      ) : unopened.length > 0 ? (
        <section className="panel booster-panel">
          <Glyph art="🎁" className="booster-pack" />
          <p>{unopened.length === 1 ? 'Un booster gagné' : `${unopened.length} boosters gagnés`} : {[...new Set(unopened.map((b) => b.reason))].join(', ')}.</p>
          <button className="primary-btn" onClick={open}>Ouvrir un booster</button>
        </section>
      ) : (
        <p className="note center">Chaque semaine de {WEEKLY_GOAL} séances et chaque niveau gagné te donnent un booster de 3 cartes.</p>
      )}

      {trophies.length > 0 && (
        <section>
          <h2 className="section-title">Trophées de boss</h2>
          <div className="card-grid">
            {trophies.map((m) => <Card key={m} card={trophyCard(m, formatMonth(m))} />)}
          </div>
        </section>
      )}

      <section>
        <h2 className="section-title">Jalons du bloc</h2>
        <p className="note">Les jalons de force et de gainage montent de niveau tout seuls à partir de tes logs. Les autres, tu les réclames.</p>
        <div className="card-grid">
          {MILESTONES.map((m) => {
            const level = milestoneLevel(m, data)
            return (
              <div key={m.id} className="card-slot">
                <Card card={milestoneCard(m, level)} dim={level === 0} />
                {level < 3 && (
                  <button className="ghost-btn small" onClick={() => db.claims.put({ cardId: milestoneClaimId(m.id, level + 1), date: todayISO() })}>
                    Atteint : {m.levels[level]}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="section-title">Exploits</h2>
        <div className="card-grid">
          {ACHIEVEMENTS.map((a) => {
            const owned = unlocked.has(a.id)
            const claimable = !owned && !a.check
            return (
              <div key={a.id} className="card-slot">
                <Card card={a} locked={!owned} hint={a.how} />
                {claimable && (
                  <button className="ghost-btn small" onClick={() => db.claims.put({ cardId: a.id, date: todayISO() })}>
                    Réclamer
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="section-title">Cartes de booster</h2>
        <div className="card-grid">
          {BOOSTER_POOL.map((c) => (
            <Card key={c.id} card={c} count={counts.get(c.id)} locked={!counts.has(c.id)} hint="À trouver dans un booster." />
          ))}
        </div>
      </section>

      <p className="credit">Gravures anciennes du domaine public, via <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">Wikimedia Commons</a> (sources dans art/CREDITS.json) · icônes : <a href="https://game-icons.net" target="_blank" rel="noreferrer">game-icons.net</a>, licence CC BY 3.0</p>
    </div>
  )
}
