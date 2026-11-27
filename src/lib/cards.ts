import { setsDone, workoutDamage } from './combat'
import { OPPONENTS, ROUTINES, type Opponent, type RoutineId } from './program'
import { bestStreak, completedWeeks, defeatedMonths, longestRun, reanimateDates } from './game'
import type { GameData } from './types'

export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic'
export type ManaColor = 'W' | 'U' | 'B' | 'R' | 'G' | 'C'

export interface CardDef {
  id: string
  name: string
  cost: string
  color: ManaColor
  type: string
  rarity: Rarity
  art: string
  text: string
  flavor?: string
}

export interface AchievementDef extends CardDef {
  how: string
  check?: (data: GameData) => boolean
}

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Commune',
  uncommon: 'Peu commune',
  rare: 'Rare',
  mythic: 'Mythique',
}

export const BOOSTER_POOL: CardDef[] = [
  { id: 'dead-bug', name: 'Dead Bug dévoué', cost: '1W', color: 'W', type: 'Créature — Insecte', rarity: 'common', art: '🐞', text: 'Vigilance. Ton dos ne peut pas être ciblé.', flavor: 'Couché sur le dos, invaincu.' },
  { id: 'bird-dog', name: 'Bird Dog loyal', cost: '1W', color: 'W', type: 'Créature — Oiseau Chien', rarity: 'common', art: '🐦', text: 'Quand le Bird Dog arrive en jeu, gagne 1 point de gainage.', flavor: 'Moitié oiseau, moitié chien, entièrement stable.' },
  { id: 'cat-cow', name: 'Chat-Vache du réveil', cost: 'G', color: 'G', type: 'Créature — Chat Vache', rarity: 'common', art: '🐄', text: 'Au début de ton tour, dégage une vertèbre.', flavor: 'Meuh. Miaou. Meuh.' },
  { id: 'frog', name: 'Grenouille du grand écart', cost: '1G', color: 'G', type: 'Créature — Grenouille', rarity: 'common', art: '🐸', text: 'Genoux larges, bascule doucement. Ton grand écart gagne +1/+1.', flavor: '« Encore huit balancements », croassa-t-elle.' },
  { id: 'horse-stance', name: 'Cheval de fer', cost: '1W', color: 'W', type: 'Créature — Cheval', rarity: 'common', art: '🐎', text: 'Horse stance : 45 secondes, inébranlable.' },
  { id: 'farmer', name: 'Fermière de fer', cost: '2', color: 'C', type: 'Créature — Humaine Paysanne', rarity: 'common', art: '🧺', text: 'Marche du fermier : tes épaules ne bougent pas d\'un poil.' },
  { id: 'filling-bowl', name: 'Bol rassasiant', cost: '2', color: 'C', type: 'Artefact — Nourriture', rarity: 'common', art: '🥗', text: 'Quand le Bol arrive en jeu, gagne de l\'énergie jusqu\'au prochain repas.', flavor: 'Protéines, légumes, et un peu de gras. Le combo.' },
  { id: 'dumbbell', name: 'Haltère de 25 lb', cost: '1', color: 'C', type: 'Artefact — Équipement', rarity: 'common', art: '🏋️', text: 'Équipe-toi à la maison comme au chalet.', flavor: 'Le seul qui monte au chalet.' },
  { id: 'treadmill', name: 'Tapis de marche docile', cost: '3', color: 'C', type: 'Artefact', rarity: 'common', art: '🏃', text: 'Jog lent max, pas d\'inclinaison. La zone 2 est garantie.' },
  { id: 'pillow', name: 'Oreiller sacré', cost: '1U', color: 'U', type: 'Enchantement', rarity: 'common', art: '🛏️', text: 'Au début de ta fin de journée, pioche une heure de sommeil.', flavor: '7 h 30. Minimum syndical.' },
  { id: 'shake', name: 'Shake protéiné', cost: 'U', color: 'U', type: 'Éphémère', rarity: 'common', art: '🥤', text: 'Ajoute 30 g de protéines à ta réserve.' },
  { id: 'side-plank', name: 'Planche latérale', cost: '1W', color: 'W', type: 'Rituel', rarity: 'common', art: '🪵', text: 'Tiens 30 secondes. Puis de l\'autre côté.', flavor: 'Le temps ralentit vraiment.' },
  { id: 'pancake', name: 'Lapin du pancake', cost: '1G', color: 'G', type: 'Créature — Lapin', rarity: 'common', art: '🐰', text: 'Chaque soir, rapproche ton torse du sol d\'un centimètre.' },
  { id: 'core-guardian', name: 'Gardienne du gainage', cost: '2WW', color: 'W', type: 'Créature — Humaine Clerc', rarity: 'uncommon', art: '🛡️', text: 'Les autres créatures que tu contrôles finissent chaque série avec 1 à 3 reps en réserve.' },
  { id: 'hip-thrust', name: 'Hip Thrust héroïque', cost: '2RG', color: 'G', type: 'Rituel', rarity: 'uncommon', art: '🍑', text: 'Épaules sur le divan, pause 2 s en haut. Les fessiers gagnent +2/+2.', flavor: 'Juicy.' },
  { id: 'leon', name: 'Léon, compagnon de marche', cost: '1G', color: 'G', type: 'Créature légendaire — Chien', rarity: 'uncommon', art: '🐕', text: 'Il attaque à chaque tour, qu\'il pleuve ou non. 3 à 4 km.', flavor: 'Pas de négociation.' },
  { id: 'spring-run', name: 'Esprit du printemps', cost: '3R', color: 'R', type: 'Créature — Esprit', rarity: 'uncommon', art: '🌬️', text: 'Célérité. Au printemps, dehors : 10 km sous 1 h.' },
  { id: 'ski-ninja', name: 'Ninja des pentes', cost: '2RW', color: 'R', type: 'Créature — Humaine Ninja', rarity: 'uncommon', art: '⛷️', text: 'Quand tu skies avec ton best, toutes tes créatures gagnent la célérité.' },
  { id: 'chalet', name: 'Chalet enchanté', cost: '', color: 'C', type: 'Terrain', rarity: 'uncommon', art: '🏔️', text: '↻ : ajoute 15 ou 25 lb, une bande et des mini-bandes.' },
  { id: 'montreal', name: 'Montréal, cité des haltères', cost: '', color: 'C', type: 'Terrain légendaire', rarity: 'uncommon', art: '🏙️', text: '↻ : ajoute de 5 à 52,5 lb, et un banc.' },
  { id: 'oracle', name: 'Moyenne mobile, oracle', cost: '2U', color: 'U', type: 'Créature légendaire — Sphinx', rarity: 'rare', art: '🔮', text: 'Les fluctuations de la balance n\'ont aucun effet sur toi.', flavor: 'Elle a vu mille rétentions d\'eau. Elle n\'a pas sourcillé.' },
  { id: 'conversation-pace', name: 'Allure conversation', cost: '1R', color: 'R', type: 'Enchantement', rarity: 'rare', art: '💬', text: 'Tu peux parler pendant que tu cours. La course reste plaisante.' },
  { id: 'lightning-legs', name: 'Jambes éclair', cost: '1RR', color: 'R', type: 'Éphémère', rarity: 'rare', art: '💥', text: 'Initiative. Front kicks rapides, 20 secondes par jambe.', flavor: 'Chun-Li approuve.' },
  { id: 'bulgarian', name: 'Bulgare implacable', cost: '3RR', color: 'R', type: 'Créature — Guerrière', rarity: 'rare', art: '🦵', text: 'Piétinement. Une jambe à la fois.', flavor: 'Personne n\'aime les bulgares. Tout le monde a besoin d\'elles.' },
]

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-land', name: 'Premier land drop', cost: '', color: 'C', type: 'Terrain de base', rarity: 'rare', art: '⚖️', text: 'Ta première pesée est en jeu. Juste une donnée parmi d\'autres.', how: 'Entre une première pesée.', check: (d) => d.days.some((x) => x.weight != null) },
  { id: 'full-week', name: 'Semaine complète', cost: '3', color: 'W', type: 'Enchantement', rarity: 'rare', art: '📅', text: 'Trois séances en une semaine. Ouvre un booster.', how: 'Fais 3 séances dans une même semaine.', check: (d) => completedWeeks(d.days).length > 0 },
  { id: 'reanimate', name: 'Reanimate', cost: 'B', color: 'B', type: 'Rituel', rarity: 'rare', art: '🪦', text: 'Reviens du cimetière en jeu. Gagne 50 XP.', flavor: 'Ce n\'est pas tomber qui compte. C\'est revenir.', how: 'Reviens après au moins 4 jours sans rien noter.', check: (d) => reanimateDates(d.days).size > 0 },
  { id: 'mulligan', name: 'Mulligan assumé', cost: '1U', color: 'U', type: 'Éphémère', rarity: 'rare', art: '🔄', text: 'Remets ta semaine dans ta bibliothèque. Garde ta streak.', how: 'Prends ton premier mulligan.', check: (d) => d.mulligans.length > 0 },
  { id: 'ten-spells', name: 'Dix combats', cost: '2R', color: 'R', type: 'Rituel', rarity: 'rare', art: '✨', text: 'Tu as complété 10 séances.', how: 'Complète 10 séances.', check: (d) => d.days.filter((x) => x.sessions.length > 0).length >= 10 },
  { id: 'sleep-keeper', name: 'Gardienne du sommeil', cost: '1U', color: 'U', type: 'Créature — Esprit', rarity: 'rare', art: '🌙', text: 'Sept nuits de suite de 7 h 30 et plus. Tout récupère.', how: 'Dors 7 h 30 et plus, 7 nuits de suite.', check: (d) => longestRun(d.days, (x) => x.sleep) >= 7 },
  { id: 'first-crit', name: 'Coup critique', cost: '1RR', color: 'R', type: 'Éphémère', rarity: 'rare', art: '⚡', text: 'Plus lourd, ou plus de reps à la même charge. Bloc solide fait, jamais à l\'échec.', how: 'Bats ta dernière performance, bloc solide complété.', check: (d) => d.workouts.some((w) => workoutDamage(w, d.workouts).crit > 0) },
  { id: 'four-weeks', name: 'Constance éternelle', cost: '2WW', color: 'W', type: 'Enchantement légendaire', rarity: 'mythic', art: '🔥', text: 'Quatre semaines de suite. L\'habitude est en jeu.', how: 'Atteins une streak de 4 semaines.', check: (d) => bestStreak(d.days, d.mulligans) >= 4 },
]

export interface BossDef {
  name: string
  art: string
  color: ManaColor
  flavor: string
  army?: Partial<Record<RoutineId, Opponent>>
}

export const BOSSES: BossDef[] = [
  {
    name: 'Wyrm de givre', art: '❄️', color: 'U', flavor: 'Il souffle −30 avec le facteur vent.',
    army: {
      jambesA: { name: 'Mammouth laineux', art: '🦣', color: 'G', flavor: 'Il soulève des troncs d\'arbre. Toi, des haltères.' },
      hautA: { name: 'Aigle royal', art: '🦅', color: 'W', flavor: 'Il plane au-dessus des sommets. Tire-le vers le bas.' },
      flow: { name: 'Statue de givre', art: '☃️', color: 'U', flavor: 'Elle fond un peu à chaque flow.' },
      jambesB: { name: 'Renard des neiges', art: '🦊', color: 'W', flavor: 'Agile sur une patte. Toi aussi.' },
      hautB: { name: 'Ours des cavernes', art: '🐻', color: 'G', flavor: 'Il sort d\'hibernation pour faire des push-ups.' },
      cardio: { name: 'Dragon blanc', art: '🐲', color: 'U', flavor: 'Il crache du blizzard pendant 45 minutes.' },
      minimum: { name: 'Harfang des neiges', art: '🦉', color: 'W', flavor: 'Il te regarde faire tes 15 minutes. Il approuve.' },
      fullA: { name: 'Mammouth laineux', art: '🦣', color: 'G', flavor: 'Il soulève des troncs d\'arbre avec les hanches. Toi, des haltères.' },
      fullB: { name: 'Renard des neiges', art: '🦊', color: 'W', flavor: 'Agile sur une patte. Toi aussi, en bulgare.' },
      dos: { name: 'Phoque endormi', art: '🦭', color: 'U', flavor: 'Il récupère sur la banquise. Ça compte aussi.' },
    },
  },
  { name: 'Géant des bancs de neige', art: '⛰️', color: 'W', flavor: 'Il grossit à chaque passage de la déneigeuse.' },
  { name: 'Golem de slush', art: '🫠', color: 'U', flavor: 'Il s\'infiltre dans tes souliers de course.' },
  { name: 'Hydre du dégel', art: '🌊', color: 'U', flavor: 'Chaque flaque lui fait pousser une tête.' },
  { name: 'Essaim de mouches noires', art: '🦟', color: 'B', flavor: 'Mai au Québec. Tu connais.' },
  { name: 'Phénix du solstice', art: '🔥', color: 'R', flavor: 'Le jour le plus long. Il renaît à chaque aube.' },
  { name: 'Dragon caniculaire', art: '🐉', color: 'R', flavor: 'Il souffle 34 degrés humidex.' },
  { name: 'Kraken du lac', art: '🐙', color: 'U', flavor: 'Il dort sous le quai du chalet.' },
  { name: 'Sphinx de la rentrée', art: '🦁', color: 'W', flavor: 'Il pose ses énigmes à 9 h le lundi matin.' },
  { name: 'Liche des feuilles mortes', art: '💀', color: 'B', flavor: 'Elle se relève à chaque coup de râteau.' },
  {
    name: 'Ogre des brumes', art: '👹', color: 'B', flavor: 'Il fait noir à 16 h 30. C\'est son heure.',
    army: {
      jambesA: { name: 'Gobelin du dos rond', art: '👺', color: 'R', flavor: 'Il chuchote « arrondis le dos » pendant tes RDL. Dos neutre, hanches en arrière.' },
      hautA: { name: 'Harpie des brumes', art: '🦅', color: 'B', flavor: 'Elle attaque d\'en haut. Tire-la vers le bas, coudes vers les hanches.' },
      flow: { name: 'Gargouille figée', art: '🗿', color: 'C', flavor: 'De pierre depuis des siècles. Toi, tu t\'assouplis.' },
      jambesB: { name: 'Troll des marais', art: '🧌', color: 'G', flavor: 'Il vit sous le banc des step-ups.' },
      hautB: { name: 'Chauve-souris géante', art: '🦇', color: 'B', flavor: 'Elle déploie ses ailes. Toi aussi : élévations latérales.' },
      cardio: { name: 'Loup des brumes', art: '🐺', color: 'B', flavor: 'Il te suit pendant 30 minutes. Tu le sèmes à la 31e.' },
      minimum: { name: 'Feu follet', art: '✨', color: 'U', flavor: 'Petit, mais il compte quand même.' },
      fullA: { name: 'Gobelin du dos rond', art: '👺', color: 'R', flavor: 'Il chuchote « arrondis le dos » pendant tes RDL. Dos neutre, hanches en arrière.' },
      fullB: { name: 'Troll des marais', art: '🧌', color: 'G', flavor: 'Il vit sous le banc des bulgares. Il attend ta jambe arrière.' },
      dos: { name: 'Hibou des brumes', art: '🦉', color: 'B', flavor: 'Il veille pendant que ton dos se repose.' },
    },
  },
  {
    name: 'Roi du verglas', art: '🧊', color: 'U', flavor: 'Il polit les trottoirs pendant que tu dors.',
    army: {
      jambesA: { name: 'Yéti des congères', art: '🦍', color: 'W', flavor: 'Ses squats font trembler la montagne.' },
      hautA: { name: 'Ours polaire', art: '🐻‍❄️', color: 'W', flavor: 'Il soulève des banquises sans arrondir le dos.' },
      flow: { name: 'Pingouin raide', art: '🐧', color: 'U', flavor: 'Il marche sans plier les genoux. Montre-lui comment.' },
      jambesB: { name: 'Chèvre des cimes', art: '🐐', color: 'R', flavor: 'Elle grimpe tout, un step-up à la fois.' },
      hautB: { name: 'Phoque costaud', art: '🦭', color: 'U', flavor: 'Il fait ses push-ups sur la banquise.' },
      cardio: { name: 'Renne sauvage', art: '🦌', color: 'R', flavor: 'Il court toute la nuit du 24 décembre.' },
      minimum: { name: 'Esprit du verglas', art: '👻', color: 'U', flavor: 'Quinze minutes, et il fond.' },
      fullA: { name: 'Yéti des congères', art: '🦍', color: 'W', flavor: 'Ses hip thrusts font trembler la montagne.' },
      fullB: { name: 'Chèvre des cimes', art: '🐐', color: 'R', flavor: 'Elle grimpe tout, une jambe à la fois.' },
      dos: { name: 'Lièvre blanc', art: '🐇', color: 'W', flavor: 'Il se terre au chaud. Demain, il court.' },
    },
  },
]

export const bossFor = (month: string) => BOSSES[Number(month.slice(5, 7)) - 1]

// Bosses without a themed army yet field the generic creatures.
export const minionFor = (month: string, type: RoutineId) => bossFor(month).army?.[type] ?? OPPONENTS[type]

export const trophyCard = (month: string, monthLabel: string): CardDef => {
  const boss = bossFor(month)
  return {
    id: `boss-${month}`,
    name: boss.name,
    cost: '5',
    color: boss.color,
    type: `Trophée — ${monthLabel}`,
    rarity: 'mythic',
    art: boss.art,
    text: 'Vaincu en combat singulier.',
    flavor: boss.flavor,
  }
}

export const ownedTrophies = (data: GameData) => defeatedMonths(data.days, data.workouts)

export function unlockedAchievements(data: GameData) {
  const claimed = new Set(data.claims.map((c) => c.cardId))
  return new Set(ACHIEVEMENTS.filter((a) => claimed.has(a.id) || a.check?.(data)).map((a) => a.id))
}

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]

export function openBoosterCards() {
  const byRarity = (r: Rarity) => BOOSTER_POOL.filter((c) => c.rarity === r)
  const commons = byRarity('common')
  const first = pick(commons)
  const second = pick(commons.filter((c) => c.id !== first.id))
  const third = pick(byRarity(Math.random() < 0.25 ? 'rare' : 'uncommon'))
  return [first.id, second.id, third.id]
}

export const cardById = (id: string) => BOOSTER_POOL.find((c) => c.id === id) ?? ACHIEVEMENTS.find((c) => c.id === id)

// The programme's jalons, as cards with three levels. Strength and timed ones level up
// on their own from the logs; the rest (and anything done outside the app) is claimed.
export interface Milestone {
  id: string
  name: string
  art: string
  color: ManaColor
  category: string
  levels: [string, string, string]
  auto?: (data: GameData) => number
}

const bestLoad = (data: GameData, exerciseId: string, minReps: number) => {
  let best = 0
  for (const w of data.workouts) {
    const load = w.loads[exerciseId]
    if (load != null && (w.sets[exerciseId] ?? []).some((v) => v >= minReps)) best = Math.max(best, load)
  }
  return best
}

const bestValue = (data: GameData, exerciseId: string) =>
  Math.max(0, ...data.workouts.flatMap((w) => w.sets[exerciseId] ?? []))

const carried = (data: GameData, exerciseId: string) => {
  let best = 0
  for (const w of data.workouts) {
    const e = ROUTINES[w.type].exercises.find((x) => x.id === exerciseId)
    if (e && setsDone(w, e) > 0) best = Math.max(best, w.loads[exerciseId] ?? 0)
  }
  return best
}

const levelFrom = (value: number, thresholds: number[]) => thresholds.filter((t) => value >= t).length

export const MILESTONES: Milestone[] = [
  { id: 'fermier', name: 'Marche du fermier, 40 m', art: '🧺', color: 'W', category: 'Force', levels: ['2 × 35 lb', '2 × 45 lb', '2 × 52,5 lb'], auto: (d) => levelFrom(carried(d, 'marche_fermier'), [35, 45, 52.5]) },
  { id: 'bulgare', name: 'Squat bulgare, 8 reps / jambe', art: '🦵', color: 'R', category: 'Force', levels: ['2 × 30 lb', '2 × 40 lb', '2 × 52,5 lb'], auto: (d) => levelFrom(bestLoad(d, 'squat_bulgare', 8), [30, 40, 52.5]) },
  { id: 'rdl', name: 'Soulevé de terre roumain, 10 reps', art: '🏋️', color: 'B', category: 'Force', levels: ['2 × 40 lb', '2 × 45 lb', '2 × 52,5 lb'], auto: (d) => levelFrom(bestLoad(d, 'rdl', 10), [40, 45, 52.5]) },
  { id: 'rdl_une_jambe', name: 'RDL sur une jambe, 8 reps / jambe', art: '🦩', color: 'G', category: 'Force', levels: ['35 lb', '45 lb', '52,5 lb'], auto: (d) => levelFrom(bestLoad(d, 'rdl_une_jambe', 8), [35, 45, 52.5]) },
  { id: 'push_ups', name: 'Push-ups stricts sur les pieds', art: '💪', color: 'R', category: 'Force', levels: ['1', '5', '10'] },
  { id: 'militaire', name: 'Développé militaire, 8 reps', art: '🙌', color: 'W', category: 'Force', levels: ['2 × 20 lb', '2 × 22,5 lb', '2 × 25 lb'], auto: (d) => levelFrom(bestLoad(d, 'developpe_militaire', 8), [20, 22.5, 25]) },
  { id: 'planche_laterale', name: 'Planche latérale, par côté', art: '🪵', color: 'W', category: 'Gainage', levels: ['45 s', '60 s', '60 s, jambe du dessus levée'], auto: (d) => levelFrom(bestValue(d, 'side-plank'), [45, 60]) },
  { id: 'chaise', name: 'Chaise au mur', art: '🪑', color: 'C', category: 'Gainage', levels: ['60 s', '90 s', '2 min'], auto: (d) => levelFrom(bestValue(d, 'chaise_mur'), [60, 90, 120]) },
  { id: 'front_split', name: 'Front split, chaque jambe', art: '🤸', color: 'G', category: 'Souplesse', levels: ['Mains sur blocs hauts', 'Mains sur blocs bas', 'Au sol'] },
  { id: 'pancake', name: 'Pancake', art: '🥞', color: 'G', category: 'Souplesse', levels: ['Mains au sol devant', 'Coudes au sol', 'Poitrine près du sol'] },
  { id: 'side_kick', name: 'Side kick contrôlé', art: '🥋', color: 'R', category: 'Chun-Li', levels: ['Hauteur de hanche', 'Hauteur de taille haute', 'Hauteur d\'épaule'] },
  { id: 'cossack', name: 'Cossack squat', art: '🐎', color: 'R', category: 'Chun-Li', levels: ['Avec appui', 'Sans appui, talon au sol', 'Sans appui, 15 lb en goblet'] },
  { id: '10km', name: '10 km', art: '🏃', color: 'U', category: 'Cardio', levels: ['Moins de 1:05', 'Moins de 1:02', 'Moins de 1:00'] },
]

export const milestoneClaimId = (id: string, level: number) => `jalon:${id}:${level}`

export function milestoneLevel(m: Milestone, data: GameData) {
  const claimed = Math.max(0, ...[1, 2, 3].filter((l) => data.claims.some((c) => c.cardId === milestoneClaimId(m.id, l))))
  return Math.max(claimed, m.auto?.(data) ?? 0)
}

const LEVEL_RARITY: Rarity[] = ['common', 'uncommon', 'rare', 'mythic']

export function milestoneCard(m: Milestone, level: number): CardDef {
  return {
    id: `jalon-${m.id}`,
    name: m.name,
    cost: String(level),
    color: m.color,
    type: `Jalon — ${m.category}`,
    rarity: LEVEL_RARITY[level],
    art: m.art,
    text: m.levels.map((l, i) => `${i < level ? '✓' : '○'} ${l}`).join(' · '),
  }
}
