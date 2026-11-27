import { Card } from '../components/Card'
import { bossFor, minionFor, trophyCard } from '../lib/cards'
import { CRIT, duel, MAX_CARDIO, QUICK } from '../lib/combat'
import { ROUTINES, routinesFor } from '../lib/program'
import { emptyDay } from '../lib/db'
import { daysBetween, formatLong, formatMonth, formatNumber, monthKey, todayISO } from '../lib/dates'
import { BOSS_HP, bossDamage, bossState, DAMAGE, defeatedMonths } from '../lib/game'
import type { GameData } from '../lib/types'

export function Boss({ data }: { data: GameData }) {
  const today = todayISO()
  const month = monthKey(today)
  const boss = bossFor(month)
  const state = bossState(data.days, month, data.workouts)
  const daysLeft = state.length - Number(today.slice(8, 10)) + 1
  const todayDamage = bossDamage(data.days.find((d) => d.date === today) ?? emptyDay(today), data.workouts)
  const pace = state.hp > 0 ? state.hp / daysLeft : 0
  const pastTrophies = defeatedMonths(data.days, data.workouts).filter((m) => m !== month).reverse()

  return (
    <div className="screen">
      <header className="screen-head">
        <p className="eyebrow">Boss de {formatMonth(month)}</p>
        <h1>{boss.name}</h1>
      </header>

      <section className={`boss color-${boss.color}${state.defeatedOn ? ' defeated' : ''}`}>
        <div className="boss-art" aria-hidden="true">{boss.art}</div>
        <p className="boss-flavor">{boss.flavor}</p>
        <div className="hp" role="meter" aria-valuemin={0} aria-valuemax={BOSS_HP} aria-valuenow={state.hp} aria-label="Points de vie du boss">
          <div className="hp-fill" style={{ width: `${(state.hp / BOSS_HP) * 100}%` }} />
        </div>
        <p className="hp-label"><strong>{formatNumber(state.hp, 2)}</strong> / {BOSS_HP} PV</p>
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
            <div><dt>Aujourd'hui</dt><dd>{formatNumber(todayDamage, 2)} dégâts</dd></div>
            <div><dt>Ce mois-ci</dt><dd>{formatNumber(state.dealt, 2)} dégâts</dd></div>
            <div><dt>Jours restants</dt><dd>{daysLeft}</dd></div>
          </dl>
          <p className="note">
            Il faut environ <strong>{formatNumber(pace)} dégâts par jour</strong> pour le battre d'ici le {state.length} :
            {pace <= 6 ? ' c\'est très jouable.' : pace <= 10 ? ' faut rester dans le rythme.' : ' il va falloir un gros push !'}
          </p>
        </section>
      )}

      <section className="panel">
        <h2><span aria-hidden="true">🛡️</span> Son armée <small>chaque créature vaincue le blesse</small></h2>
        <ul className="army">
          {routinesFor(today).map((type) => {
            const label = ROUTINES[type].name
            const minion = minionFor(month, type)
            const kos = data.workouts.filter((w) => w.type === type && monthKey(w.date) === month && duel(w, data.workouts).ko).length
            return (
              <li key={type} className={kos > 0 ? 'beaten' : ''}>
                <span className="army-art" aria-hidden="true">{minion.art}</span>
                <span className="army-body"><strong>{minion.name}</strong><small>{label}</small></span>
                <span className="army-ko">{kos > 0 ? `${kos} K.O.` : '—'}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="panel">
        <h2><span aria-hidden="true">🗡️</span> Comment le blesser <small>il a {BOSS_HP} PV</small></h2>
        <ul className="damage-list">
          <li><span>⚔️ Vaincre une créature<small>une séance complète</small></span><strong>{ROUTINES.jambesA.fullDamage}</strong></li>
          <li><span>🩹 Séance pas finie<small>selon ce que tu as fait : la moitié rapporte environ la moitié</small></span><strong>1 à {ROUTINES.jambesA.fullDamage - 1}</strong></li>
          <li><span>⚡ Coup critique<small>chaque fois que tu bats ta dernière fois, bloc solide fait, jamais à l'échec</small></span><strong>+{CRIT}</strong></li>
          <li><span>👟 Cardio<small>1 par 5 minutes : 30 minutes = 7</small></span><strong>jusqu'à {MAX_CARDIO}</strong></li>
          <li><span>🧚 Version minimum</span><strong>{ROUTINES.minimum.fullDamage}</strong></li>
          <li><span>⛷️ Ski<small>autre activité : {QUICK.autre}</small></span><strong>{QUICK.ski}</strong></li>
          <li><span>⛰️ Pesée · 🌅 routine du matin<small>chacune, chaque jour</small></span><strong>{DAMAGE.weight}</strong></li>
        </ul>
        <p className="note">Une seule séance compte par jour. Avec 4 à 6 séances par semaine et ta routine du matin, il tombe vers la dernière semaine du mois.</p>
      </section>

      {pastTrophies.length > 0 && (
        <section className="panel">
          <h2>Boss vaincus</h2>
          <ul className="damage-list">
            {pastTrophies.map((m) => (
              <li key={m}><span>{bossFor(m).art} {bossFor(m).name}</span><span>{formatMonth(m)}</span></li>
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
