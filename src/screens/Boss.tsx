import { Card } from '../components/Card'
import { bossFor, minionFor, trophyCard } from '../lib/cards'
import { CRIT, duel, MAX_CARDIO, QUICK } from '../lib/combat'
import { ROUTINES, routinesFor } from '../lib/program'
import { emptyDay } from '../lib/db'
import { damageLabel, daysBetween, formatLong, formatMonth, formatNumber, monthKey, todayISO } from '../lib/dates'
import { BOSS_HP_PER_WEEK, bossDamage, bossState, DAMAGE, defeatedMonths } from '../lib/game'
import type { GameData } from '../lib/types'
import { Glyph } from '../components/Glyph'

export function Boss({ data }: { data: GameData }) {
  const today = todayISO()
  const month = monthKey(today)
  const boss = bossFor(month)
  const state = bossState(data.days, month, data.workouts)
  const daysLeft = state.length - Number(today.slice(8, 10)) + 1
  const todayDamage = bossDamage(data.days.find((d) => d.date === today) ?? emptyDay(today), data.workouts)
  const pastTrophies = defeatedMonths(data.days, data.workouts).filter((m) => m !== month).reverse()

  return (
    <div className="screen">
      <header className="screen-head">
        <p className="eyebrow">Boss de {formatMonth(month)}</p>
        <h1>{boss.name}</h1>
      </header>

      <section className={`boss color-${boss.color}${state.defeatedOn ? ' defeated' : ''}`}>
        <Glyph art={boss.art} className="boss-art" />
        <p className="boss-flavor">{boss.flavor}</p>
        <div className="hp" role="meter" aria-valuemin={0} aria-valuemax={state.maxHp} aria-valuenow={state.hp} aria-label="Points de vie du boss">
          <div className="hp-fill" style={{ width: `${(state.hp / state.maxHp) * 100}%` }} />
        </div>
        <p className="hp-label"><strong>{formatNumber(state.hp, 2)}</strong> / {state.maxHp} PV</p>
      </section>

      {state.defeatedOn ? (
        <section className="panel victory">
          <h2>🏆 Vaincu le {formatLong(state.defeatedOn)} !</h2>
          <p className="note">Le trophée est dans ton classeur. Tout ce que tu fais d'ici la fin du mois, c'est du bonus.</p>
          <div className="card-row"><Card card={trophyCard(month, formatMonth(month))} /></div>
        </section>
      ) : (
        <section className="panel">
          <dl className="stats">
            <div><dt>Aujourd'hui</dt><dd>{damageLabel(todayDamage)}</dd></div>
            <div><dt>Ce mois-ci</dt><dd>{damageLabel(state.dealt)}</dd></div>
            <div><dt>Jours restants</dt><dd>{daysLeft}</dd></div>
          </dl>
          <p className="note">Deux séances par semaine suffisent pour le battre d'ici le {state.length}. Le reste, c'est du bonus.</p>
        </section>
      )}

      <section className="panel">
        <h2><Glyph art="🛡️" className="h2-glyph" /> Son armée <small>chaque créature vaincue le blesse</small></h2>
        <ul className="army">
          {routinesFor(today).map((type) => {
            const label = ROUTINES[type].name
            const minion = minionFor(month, type)
            const kos = data.workouts.filter((w) => w.type === type && monthKey(w.date) === month && duel(w, data.workouts).ko).length
            return (
              <li key={type} className={kos > 0 ? 'beaten' : ''}>
                <Glyph art={minion.art} className="army-art" />
                <span className="army-body"><strong>{minion.name}</strong><small>{label}</small></span>
                <span className="army-ko">{kos > 0 ? `${kos} K.O.` : '—'}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="panel">
        <h2><Glyph art="🗡️" className="h2-glyph" /> Comment le blesser <small>il a {state.maxHp} PV ce mois-ci</small></h2>
        <ul className="damage-list">
          <li><span><Glyph art="⚔️" className="inline-glyph" /> Vaincre une créature<small>une séance complète</small></span><strong>{ROUTINES.fullA.fullDamage}</strong></li>
          <li><span><Glyph art="🩹" className="inline-glyph" /> Séance pas finie<small>la moitié faite rapporte environ la moitié</small></span><strong>1 à {ROUTINES.fullA.fullDamage - 1}</strong></li>
          <li><span><Glyph art="⚡" className="inline-glyph" /> Coup critique<small>chaque fois que tu bats ta dernière fois, jamais à l'échec</small></span><strong>+{CRIT}</strong></li>
          <li><span><Glyph art="👟" className="inline-glyph" /> Course facile<small>1 par 5 minutes : 30 minutes = 7</small></span><strong>jusqu'à {MAX_CARDIO}</strong></li>
          <li><span><Glyph art="🧚" className="inline-glyph" /> Version minimum ou dos sensible</span><strong>{ROUTINES.minimum.fullDamage}</strong></li>
          <li><span><Glyph art="⛷️" className="inline-glyph" /> Ski<small>autre activité : {QUICK.autre}</small></span><strong>{QUICK.ski}</strong></li>
          <li><span><Glyph art="🌅" className="inline-glyph" /> Routine du matin<small>chaque jour</small></span><strong>{DAMAGE.wake}</strong></li>
        </ul>
        <p className="note">Une seule séance compte par jour. Ses PV valent {BOSS_HP_PER_WEEK} par semaine, soit deux séances complètes et quelques routines du matin. Les jours des Fêtes ne lui donnent pas de PV.</p>
      </section>

      {pastTrophies.length > 0 && (
        <section className="panel">
          <h2>Boss vaincus</h2>
          <ul className="damage-list">
            {pastTrophies.map((m) => (
              <li key={m}><span><Glyph art={bossFor(m).art} className="inline-glyph" /> {bossFor(m).name}</span><span>{formatMonth(m)}</span></li>
            ))}
          </ul>
        </section>
      )}

      {state.days.length === 0 && daysBetween(`${month}-01`, today) > 2 && (
        <p className="note center">Il n'est jamais trop tard dans le mois pour lui faire mal.</p>
      )}
    </div>
  )
}
