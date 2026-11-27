// Programme hybride. Bloc 1 : 2 → 29 nov. 2026, jours fixes. Bloc 2 : dès le 30 nov. 2026, file A → B sans jours fixes.
// Source complète (onglet « Bloc 2 · hiver ») : https://claude.ai/code/artifact/ade3cb4f-dcf6-4078-a92e-cd3b4847b244
// Changing the programme only means editing this file: creature HP and damage follow the sets.

export type Location = 'mtl' | 'chalet'
export type Phase = 'warmup' | 'core' | 'main' | 'after'
export type Measure = 'reps' | 'sec' | 'tick'
export type RoutineId = 'jambesA' | 'hautA' | 'flow' | 'jambesB' | 'hautB' | 'cardio' | 'minimum' | 'fullA' | 'fullB' | 'dos'

export interface Exercise {
  id: string
  name: string
  group: string
  phase: Phase
  sets: number
  measure: Measure
  range?: [number, number]
  per?: 'jambe' | 'côté'
  detail?: string
  load?: 'haltère' | 'total' | 'tut'
  start?: number
  startNote?: string
  equipment?: Partial<Record<Location, string>>
  note?: string
  superset?: string
  optional?: boolean
}

export interface Routine {
  id: RoutineId
  name: string
  short: string
  minutes: string
  fullDamage: number
  exercises: Exercise[]
  footer?: string
}

const tick = (id: string, name: string, group: string, phase: Phase, detail?: string, extra: Partial<Exercise> = {}): Exercise =>
  ({ id, name, group, phase, sets: 1, measure: 'tick', detail, ...extra })

const WARMUP = 'Échauffement · 5 min'
const SOLID = 'Bloc solide · 5 min'
const MAIN = 'Le combat'
const AFTER = 'Après'

const warmup: Exercise[] = [
  tick('w-cat-cow', 'Cat-cow', WARMUP, 'warmup', '8 reps'),
  tick('w-bridge', 'Pont fessier', WARMUP, 'warmup', '15 reps'),
  tick('w-squat', 'Squats sans poids', WARMUP, 'warmup', '10 reps'),
  tick('w-lunge', 'Fentes arrière sans poids', WARMUP, 'warmup', '5 / jambe'),
]

const solid = (legs: boolean): Exercise[] => [
  { id: 'bird-dog', name: 'Bird dog, tenue de 5 s', group: SOLID, phase: 'core', sets: 2, measure: 'reps', range: [8, 8], per: 'côté' },
  { id: 'dead-bug', name: 'Dead bug', group: SOLID, phase: 'core', sets: 2, measure: 'reps', range: [8, 8], per: 'côté' },
  { id: 'side-plank', name: 'Planche latérale', group: SOLID, phase: 'core', sets: 2, measure: 'sec', range: [30, 60], per: 'côté', note: '+5 s par séance' },
  ...(legs ? [{ id: 'copenhagen', name: 'Planche Copenhagen', group: SOLID, phase: 'core', sets: 2, measure: 'sec', range: [15, 20], per: 'côté', note: 'Jambe du dessus sur le divan' } as Exercise] : []),
]

const FRONT_SPLIT = 'Splits · front split · 10 min'
const frontSplit: Exercise[] = [
  tick('fs-couch', 'Couch stretch', FRONT_SPLIT, 'after', '60 s / jambe'),
  tick('fs-lunge', 'Fente basse vers demi-split', FRONT_SPLIT, 'after', '5 × 10 s / jambe'),
  tick('fs-half', 'Demi-split', FRONT_SPLIT, 'after', '45 s / jambe'),
  tick('fs-split', 'Front split avec blocs, contracte-relâche', FRONT_SPLIT, 'after', '2 × 45 s / jambe'),
]

const STRADDLE = 'Splits · grand écart et pancake · 10 min'
const straddle: Exercise[] = [
  tick('st-horse', 'Horse stance', STRADDLE, 'after', '2 × 30 s'),
  tick('st-cossack', 'Cossack lent', STRADDLE, 'after', '5 / côté'),
  tick('st-frog', 'Grenouille', STRADDLE, 'after', '60 s'),
  tick('st-wall', 'Écart latéral contre le mur', STRADDLE, 'after', '2 min'),
  tick('st-good-morning', 'Good morning jambes écartées, sans poids', STRADDLE, 'after', '3 × 8'),
  tick('st-pancake', 'Pancake assis, contracte-relâche', STRADDLE, 'after', '2 × 45 s'),
  tick('st-lifts', 'Levés de jambes en straddle', STRADDLE, 'after', '2 × 8'),
]

const jog = tick('jog', 'Jog facile, zone 2', AFTER, 'after', '15 → 25 min, je peux parler', {
  optional: true,
  note: 'Dès le 16 novembre. Pas le temps ? Plus tard dans la journée, ou en marchant pendant un appel.',
  equipment: { mtl: 'tapis de marche', chalet: 'dehors, ou marche rapide' },
})

const addOnRun = tick('course_ajout', 'Course facile après la muscu', AFTER, 'after', '15 → 20 min, je peux parler', {
  optional: true,
  note: 'Toujours après la muscu, jamais avant. Pas d\'énergie : on saute, la séance compte pareil.',
  equipment: { mtl: 'tapis de marche', chalet: 'dehors, ou marche rapide' },
})

const PROGRESSION_BASE = 'Double progression : commence au bas de la fourchette, +1 rep par série à chaque séance. Haut de la fourchette sur toutes les séries : palier de charge suivant. Chaque série finit avec 1 à 3 reps en réserve.'
const PROGRESSION = PROGRESSION_BASE
const PROGRESSION_2 = `${PROGRESSION_BASE} Palier suivant à plus de +15 % : élargis d'abord la fourchette (10-15 devient 10-20) ou ralentis la descente. 2 séances sans progrès : vise +1 rep au total. 3 séances : baisse d'environ 10 % et remonte. Pas de Full B la veille du ski.`

const ticks = (group: string, phase: Phase, rows: readonly (readonly [string, string, string])[]) =>
  rows.map(([id, name, detail]) => tick(id, name, group, phase, detail))

export const ROUTINES: Record<RoutineId, Routine> = {
  jambesA: {
    id: 'jambesA', name: 'Jambes & fessiers A', short: 'Jambes A', minutes: '55 min', fullDamage: 8, footer: PROGRESSION,
    exercises: [
      ...warmup, ...solid(true),
      { id: 'squat_bulgare', name: 'Squat bulgare, descente de 3 s', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 10], per: 'jambe', load: 'haltère', start: 20 },
      { id: 'rdl', name: 'Soulevé de terre roumain', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 12], load: 'haltère', start: 30, note: 'Dos neutre, ventre légèrement contracté avant chaque rep.' },
      { id: 'squat_front_rack', name: 'Squat front rack ou haltères sur les côtés', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], load: 'haltère', start: 30 },
      { id: 'hip_thrust', name: 'Hip thrust, épaules sur le divan, pause 2 s en haut', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [10, 15], load: 'total', start: 40 },
      { id: 'woodchop', name: 'Woodchop, du haut vers le bas', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 12], per: 'côté', load: 'tut', start: 20, equipment: { mtl: 'TUT', chalet: 'bande' } },
      { id: 'marche_fermier', name: 'Marche du fermier', group: MAIN, phase: 'main', sets: 3, measure: 'tick', detail: '40 m (ou 45 s)', load: 'haltère', start: 35 },
      ...frontSplit,
    ],
  },
  hautA: {
    id: 'hautA', name: 'Haut du corps & tronc A', short: 'Haut A', minutes: '55 min', fullDamage: 8, footer: PROGRESSION,
    exercises: [
      ...warmup, ...solid(false),
      { id: 'developpe_militaire', name: 'Développé militaire debout', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 10], load: 'haltère', start: 15 },
      { id: 'rowing_un_bras', name: 'Rowing un bras, appuyé', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], per: 'côté', load: 'total', start: 30 },
      { id: 'developpe_sol', name: 'Développé au sol', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], load: 'haltère', start: 25 },
      { id: 'pullover', name: 'Pullover à l\'haltère, côtes basses', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], load: 'total', start: 20, equipment: { mtl: 'couchée sur le banc', chalet: 'couchée au sol' }, note: 'Descends seulement tant que le bas du dos reste collé : les côtes ne montent pas.' },
      { id: 'rowing_coudes_ouverts', name: 'Rowing coudes ouverts, à plat ventre', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [12, 15], load: 'haltère', start: 10, equipment: { mtl: 'couchée sur le banc', chalet: 'face pull à la bande' }, note: 'Tire vers le visage, pouces vers l\'arrière, pause 1 s en haut.' },
      { id: 'curl_biceps', name: 'Curl biceps', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], load: 'haltère', start: 15, superset: 'S1' },
      { id: 'extension_triceps', name: 'Extension triceps couchée (skull crusher)', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], load: 'haltère', start: 10, superset: 'S1' },
      { id: 'suitcase_carry_a', name: 'Portage d\'un côté (suitcase carry)', group: MAIN, phase: 'main', sets: 2, measure: 'tick', detail: '30 m / côté', load: 'total', start: 35 },
      jog,
      ...straddle,
    ],
  },
  flow: {
    id: 'flow', name: 'Flow Chun-Li', short: 'Flow', minutes: '50 min', fullDamage: 8,
    footer: 'Contracte-relâche : dans l\'étirement, pousse 5 s contre le sol, relâche, descends un peu plus. Toujours muscles chauds. Ça doit tirer, jamais faire mal.',
    exercises: [
      ...ticks('Échauffement en flow · 6 min', 'warmup', [
        ['f-sun', '3 salutations au soleil lentes', 'lentement'],
        ['f-sun-lunge', '3 salutations avec fente basse et torsion', 'en alternant'],
      ]),
      ...ticks('Dos et gainage pilates · 12 min', 'core', [
        ['f-hundred', 'The Hundred', '100 battements'], ['f-criss', 'Criss-cross', '10 / côté'],
        ['f-plank-leg', 'Planche latérale avec levé de jambe', '8 / côté'], ['f-bird-dog', 'Bird dog, tenue 5 s', '8 / côté'],
        ['f-swimming', 'Swimming', '3 × 30 s'], ['f-ytw', 'Extensions du dos Y, T, W', '8 de chaque'],
        ['f-teaser', 'Teaser', '3 tenues de 5 s'], ['f-child', 'Posture de l\'enfant', '30 s'],
      ]),
      ...ticks('Jambes et fessiers en amplitude · 12 min', 'main', [
        ['f-chair', 'Chaise (utkatasana)', '3 × 45 s'], ['f-warrior', 'Guerrier 3', '5 respirations / jambe'],
        ['f-skanda', 'Skandasana', '3 × 6 en alternant'], ['f-bridge', 'Pont fessier une jambe, tenue 2 s', '2 × 12 / jambe'],
        ['f-side', 'Série couchée sur le côté', 'coups de pied, levés, cercles : 10 de chaque / jambe'],
        ['f-hold', 'Tenue jambe tendue devant puis côté, sans appui', '10 s chaque'],
      ]),
      ...ticks('Splits et pancake actifs · 12 min', 'main', [
        ['f-lizard', 'Lézard', '60 s / côté + 5 décollés du genou'], ['f-half', 'Demi-split', '45 s + 8 flexions-extensions du pied'],
        ['f-front', 'Front split avec blocs, contracte-relâche', '2 × 45 s / jambe'], ['f-frog', 'Grenouille', '60 s + 8 balancements'],
        ['f-straddle', 'Straddle puis pancake contracte-relâche', '2 × 8 levés, puis 2 × 45 s'], ['f-pigeon', 'Pigeon', '60 s / côté'],
      ]),
      ...ticks('Chun-Li · 10 min', 'main', [
        ['f-horse', 'Horse stance', '2 × 45 s'], ['f-leg-raises', 'Levés de jambe contrôlés avant, côté, arrière', '8 de chaque / jambe'],
        ['f-high-hold', 'Tenue jambe haute sans appui', '3 × 10 s / jambe'],
        ['f-kicks', 'Front kick, side kick, roundhouse', '2 × 8 / jambe chacun, au ralenti les 3 premières semaines'],
        ['f-lightning', 'Jambes éclair', 'front kicks rapides, 2 × 20 s / jambe'],
      ]),
      ...ticks('Retour au calme · 5 min', 'after', [
        ['f-cool-bridge', 'Pont', '3 × 30 s'], ['f-happy', 'Happy baby', '45 s'],
        ['f-twist', 'Torsion couchée', '45 s / côté'], ['f-savasana', 'Savasana', '1 min'],
      ]),
    ],
  },
  jambesB: {
    id: 'jambesB', name: 'Jambes & fessiers B', short: 'Jambes B', minutes: '55 min', fullDamage: 8, footer: PROGRESSION,
    exercises: [
      ...warmup, ...solid(true),
      { id: 'step_up', name: 'Step-up sur une chaise ou un banc solide', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 10], per: 'jambe', load: 'haltère', start: 20 },
      { id: 'rdl_une_jambe', name: 'RDL sur une jambe', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 10], per: 'jambe', load: 'total', start: 25, note: 'Pied qui proteste : version à deux pieds.' },
      { id: 'cossack_goblet', name: 'Cossack squat en goblet', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 10], per: 'côté', load: 'total', startNote: 'poids du corps, puis 15 lb' },
      { id: 'pont_une_jambe', name: 'Pont fessier sur une jambe', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], per: 'jambe', load: 'total', startNote: 'poids du corps, puis 25 lb' },
      { id: 'kickback', name: 'Kickback fessier', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [12, 15], per: 'jambe', load: 'tut', start: 10, equipment: { mtl: 'TUT + sangle de cheville', chalet: 'mini-bande' } },
      { id: 'mollets', name: 'Levés de mollets sur une jambe, descente de 3 s', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [10, 15], per: 'jambe', load: 'total', startNote: 'poids du corps, puis 1 haltère', note: 'Dernière série : tenue de 20-30 s en haut.' },
      { id: 'tibialis', name: 'Releveurs de pieds, dos au mur', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [15, 20] },
      { id: 'portage_goblet', name: 'Portage goblet ou front rack', group: MAIN, phase: 'main', sets: 3, measure: 'tick', detail: '40 m', load: 'total', start: 35 },
      { id: 'chaise_mur', name: 'Chaise au mur (finisher)', group: MAIN, phase: 'main', sets: 2, measure: 'sec', range: [45, 90] },
      ...frontSplit,
    ],
  },
  hautB: {
    id: 'hautB', name: 'Haut du corps & tronc B', short: 'Haut B', minutes: '55 min', fullDamage: 8, footer: PROGRESSION,
    exercises: [
      ...warmup, ...solid(false),
      { id: 'push_ups', name: 'Push-ups (genoux, puis pieds)', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 15] },
      { id: 'rowing_penche', name: 'Rowing penché à deux bras', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], load: 'haltère', start: 20 },
      { id: 'renegade_row', name: 'Renegade row', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 10], per: 'côté', load: 'haltère', start: 15 },
      { id: 'arnold_press', name: 'Arnold press, assise', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], load: 'haltère', start: 15 },
      { id: 'elevations_laterales', name: 'Élévations latérales', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [12, 20], load: 'haltère', start: 10, superset: 'S1' },
      { id: 'oiseau', name: 'Oiseau (reverse fly)', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [12, 15], load: 'haltère', start: 10, superset: 'S1' },
      { id: 'curl_marteau', name: 'Curl marteau', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], load: 'haltère', start: 20, superset: 'S2' },
      { id: 'dips_chaise', name: 'Dips sur une chaise', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [8, 15], superset: 'S2' },
      { id: 'suitcase_carry_b', name: 'Portage d\'un côté (suitcase carry)', group: MAIN, phase: 'main', sets: 3, measure: 'tick', detail: '30 m / côté, jusqu\'à 52,5 lb', load: 'total', start: 35 },
      jog,
      ...straddle,
    ],
  },
  cardio: {
    id: 'cardio', name: 'Course facile', short: 'Course', minutes: '25-35 min', fullDamage: 10,
    footer: 'Allure où je peux parler. Une journée de ski compte comme une course. Course : maximum +10 % de volume par semaine.',
    exercises: [
      tick('strides', 'Accélérations', 'Finisher', 'after', '4-6 × 20 s, retour en marchant', {
        optional: true,
        note: 'Une course sur deux : c\'est ce qui garde ta vitesse cet hiver.',
      }),
    ],
  },
  minimum: {
    id: 'minimum', name: 'Version minimum', short: 'Minimum', minutes: '15 min', fullDamage: 4,
    footer: 'Jours sans envie : 15 minutes, et ça compte comme une séance.',
    exercises: [
      tick('circuit', 'Circuit de force, 1 tour', 'Version minimum · 15 min', 'main', '10 min'),
      ...solid(false),
    ],
  },
  fullA: {
    id: 'fullA', name: 'Full body A · Hip thrust', short: 'Full A', minutes: '55-60 min', fullDamage: 8, footer: PROGRESSION_2,
    exercises: [
      ...warmup, ...solid(false),
      { id: 'hip_thrust', name: 'Hip thrust, épaules sur le divan, pause 2 s en haut', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [10, 15], load: 'total', start: 40, note: 'Divan contre le mur. Assise d\'abord, roule les haltères sur une serviette pliée sur tes hanches, jamais par-dessus les jambes. Sortie : 1 haltère × 3 × 15, passe à 2 haltères ; 2 × 52,5 lb × 3 × 15, position décalée.' },
      { id: 'rdl', name: 'Soulevé de terre roumain', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 12], load: 'haltère', start: 30, note: 'La seule charnière lourde de la séance. 2-3 reps en réserve, jamais à l\'échec. Plafonné à 2 × 52,5 lb : descente de 3 s et pause sous le genou.' },
      { id: 'developpe_sol', name: 'Développé au sol, prise neutre, coudes serrés', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], load: 'haltère', start: 25, superset: 'S1', note: 'Plafonné : pause de 1 s au sol.' },
      { id: 'rowing_un_bras', name: 'Rowing un bras, coude vers la hanche', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], per: 'côté', load: 'total', start: 30, superset: 'S1', note: 'Main sur une chaise ou le divan. Étirement complet en bas, coude vers la hanche : les dorsaux, pas le haut du dos.' },
      { id: 'pullover', name: 'Pullover en travers du divan', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], load: 'total', start: 20, superset: 'S2', note: 'Haut du dos sur le divan, côtes basses. Le bras descend sous la ligne du corps.' },
      { id: 'extension_triceps', name: 'Extension triceps couchée (skull crusher)', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], load: 'haltère', start: 10, superset: 'S2' },
      { id: 'curl_marteau', name: 'Curl marteau', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], load: 'haltère', start: 20, superset: 'S2' },
      { id: 'leg_curl_serviette', name: 'Leg curl glissé sur serviette', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [8, 12], superset: 'S3', note: 'Sur le plancher, pas sur le tapis de yoga. Talons sur une serviette (ou en bas), hanches en pont, ramène les talons vers les fesses, repousse en 3 s. Tapis : assiettes en carton. Rien ne glisse : ponts marchés. Trop facile : une jambe.' },
      { id: 'mollets', name: 'Levés de mollets sur une jambe, descente de 3 s', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], per: 'jambe', load: 'total', startNote: 'poids du corps, puis 1 haltère', superset: 'S3' },
      { id: 'suitcase_carry_a', name: 'Portage d\'un côté (suitcase carry)', group: MAIN, phase: 'main', sets: 2, measure: 'tick', detail: '40 s / côté', load: 'total', start: 35 },
      addOnRun,
      ...frontSplit,
    ],
  },
  fullB: {
    id: 'fullB', name: 'Full body B · Bulgare', short: 'Full B', minutes: '55-60 min', fullDamage: 8, footer: PROGRESSION_2,
    exercises: [
      ...warmup, ...solid(true),
      { id: 'squat_bulgare', name: 'Squat bulgare, pied arrière sur le divan, descente de 3 s', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [6, 10], per: 'jambe', load: 'haltère', start: 20, note: 'Plafonné : ajoute une demi-rep en bas.' },
      { id: 'hip_thrust_une_jambe', name: 'Hip thrust sur une jambe, épaules sur le divan, pause 2 s', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [8, 12], per: 'jambe', load: 'total', startNote: 'poids du corps, puis 1 haltère' },
      { id: 'developpe_genou', name: 'Développé un bras, à genoux sur une jambe', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], per: 'côté', load: 'total', start: 15, superset: 'S1', note: 'Genou du côté qui pousse au sol, fessier serré, côtes basses : le bas du dos ne cambre pas.' },
      { id: 'rowing_fente', name: 'Rowing en fente, un bras, coude serré', group: MAIN, phase: 'main', sets: 3, measure: 'reps', range: [8, 12], per: 'côté', load: 'total', start: 25, superset: 'S1', note: 'Main libre sur la cuisse avant, dos plat. Coude près du corps, vers la hanche : les dorsaux.' },
      { id: 'push_ups', name: 'Push-ups mains rapprochées (genoux, puis pieds)', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [6, 15], superset: 'S2', note: '3 × 15 sur les pieds : mains sur les haltères, descente de 3 s.' },
      { id: 'pullover', name: 'Pullover en travers du divan', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], load: 'total', start: 20, superset: 'S2' },
      { id: 'extension_overhead', name: 'Extension triceps au-dessus de la tête, assise', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [10, 15], load: 'total', start: 20, superset: 'S2', note: 'Une haltère à deux mains. Côtes basses, coudes vers le plafond.' },
      { id: 'portage_goblet', name: 'Portage goblet', group: MAIN, phase: 'main', sets: 2, measure: 'tick', detail: '45 s', load: 'total', start: 35, superset: 'S3' },
      { id: 'tibialis', name: 'Releveurs de pieds, dos au mur', group: MAIN, phase: 'main', sets: 2, measure: 'reps', range: [15, 20], superset: 'S3', note: 'Dos collé au mur, talons à 20-30 cm devant, jambes tendues. Orteils vers les tibias, talons au sol, descente lente. Plus dur : talons plus loin, pause en haut, puis une jambe.' },
      addOnRun,
      ...straddle,
    ],
  },
  dos: {
    id: 'dos', name: 'Version dos sensible', short: 'Dos', minutes: '25-30 min', fullDamage: 4,
    footer: 'Le dos proteste : aucune charnière aujourd\'hui, et ça compte comme une séance. Une douleur qui dure plus de quelques jours : physio ou kinésiologue avant de reprendre les charnières.',
    exercises: [
      ...solid(false),
      tick('dos-marche', 'Marche facile', 'Marche · 20 min', 'main', '20 min, dehors ou sur le tapis'),
      ...ticks('Mobilité douce · 5 min', 'after', [
        ['dos-cat-cow', 'Cat-cow', '10 reps lentes'],
        ['dos-9090', '90/90', '60 s / côté'],
        ['dos-happy', 'Happy baby', '45 s'],
        ['dos-twist', 'Torsion couchée', '45 s / côté'],
      ]),
    ],
  },
}

export const DELOAD = { start: '2026-12-21', end: '2027-01-03' }

// During the holidays every 3-set exercise drops to 2 sets, so a full deload session still counts as complete.
export function exercisesFor(type: RoutineId, date: string) {
  const exercises = ROUTINES[type].exercises
  if (date < DELOAD.start || date > DELOAD.end) return exercises
  return exercises.map((e) => (e.sets === 3 ? { ...e, sets: 2 } : e))
}

export const LOAD_STEPS = [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 52.5]

export const CARDIO_OPTIONS: Record<Location, string> = {
  mtl: 'Course facile sur le tapis, à une allure où tu peux parler.',
  chalet: 'HIIT : circuit ninja/ski 4-5 tours, ou sprints en côte 8 × 20 s, retour en marchant.',
}
export const DEFAULT_CARDIO_MINUTES = 30
export const CARDIO_PER_MINUTE = 0.2

// Bloc 2 replaces Bloc 1 across the whole app, past days included.
export const BLOC2_START = '2026-10-01'

// Bloc 1 had fixed weekdays (Sunday is rest, or ski).
const SCHEDULE: (RoutineId | null)[] = ['jambesA', 'hautA', 'flow', 'jambesB', 'hautB', 'cardio', null]

export const BLOC1_ROUTINES: RoutineId[] = ['jambesA', 'hautA', 'flow', 'jambesB', 'hautB', 'cardio', 'minimum']
export const BLOC2_ROUTINES: RoutineId[] = ['fullA', 'fullB', 'cardio', 'flow', 'minimum', 'dos']

export const routinesFor = (date: string) => (date < BLOC2_START ? BLOC1_ROUTINES : BLOC2_ROUTINES)

const QUEUE: RoutineId[] = ['fullA', 'fullB']

// Bloc 2 has no weekdays: the next session is the other full body after the last one started.
export function plannedFor(date: string, workouts: { date: string; type: RoutineId; sets: Record<string, number[]> }[]) {
  if (date < BLOC2_START) return SCHEDULE[(new Date(`${date}T12:00`).getDay() + 6) % 7]
  const last = workouts
    .filter((w) => w.date < date && QUEUE.includes(w.type) && Object.values(w.sets).some((s) => s.some((v) => v > 0)))
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1)
  return last ? QUEUE[(QUEUE.indexOf(last.type) + 1) % QUEUE.length] : QUEUE[0]
}

export const RAMP: { start: string; label: string; notes: string }[] = [
  { start: '2026-10-01', label: 'Bloc 2 · full body', notes: 'Full A et Full B en alternance, plus une course facile. Vise 3 séances, 2 suffisent.' },
  { start: '2026-12-21', label: 'Fêtes · au plancher', notes: '2 séances dans la semaine suffisent, 2 séries par exercice.' },
  { start: '2027-01-04', label: 'Retour des Fêtes', notes: 'Après 2 semaines d\'arrêt, reprends à environ 70 % et remonte sans rien rattraper.' },
  { start: '2027-01-11', label: 'Bloc 2 · hiver', notes: 'Full A et Full B en alternance, plus une course facile. Vise 3 séances, 2 suffisent.' },
  { start: '2027-04-01', label: 'Réévaluation', notes: 'Bilan du bloc avant la saison de course.' },
]

export const RAMP_RULE = 'Passe à l\'étape suivante seulement si la récupération est bonne. Très courbaturée, pied qui proteste, mauvais sommeil ou épuisement : refais la même semaine.'

export const rampFor = (date: string) => RAMP.filter((r) => r.start <= date).at(-1)

export const MORNING_ROUTINE = 'Cat-cow, enfant ↔ cobra, chien tête en bas, world\'s greatest stretch, 90/90, bird dog, stretch-to-squat, cossacks, malasana'

export interface Opponent {
  name: string
  art: string
  color: 'W' | 'U' | 'B' | 'R' | 'G' | 'C'
  flavor: string
}

// Generic creatures, used by bosses that don't have their own army yet.
export const OPPONENTS: Record<RoutineId, Opponent> = {
  jambesA: { name: 'Golem de la charnière', art: '🗿', color: 'C', flavor: 'Il ne plie jamais. Toi, oui : par les hanches, dos neutre.' },
  hautA: { name: 'Harpie des falaises', art: '🦅', color: 'W', flavor: 'Elle attaque d\'en haut. Tire-la vers le bas, coudes vers les hanches.' },
  flow: { name: 'Élémental de raideur', art: '🪨', color: 'G', flavor: 'Chaque flow lui enlève un peu de sa pierre.' },
  jambesB: { name: 'Troll des bulgares', art: '🧌', color: 'R', flavor: 'Il vit sous le banc. Il attend ta jambe arrière.' },
  hautB: { name: 'Griffon des cimes', art: '🦁', color: 'W', flavor: 'Moitié aigle, moitié lion, entièrement en épaules.' },
  cardio: { name: 'Spectre de la zone 2', art: '👻', color: 'U', flavor: 'Il fuit dès qu\'il t\'entend parler en courant.' },
  minimum: { name: 'Lutin éclaireur', art: '🧚', color: 'G', flavor: 'Petit, mais il compte quand même.' },
  fullA: { name: 'Minotaure du labyrinthe', art: '🐂', color: 'R', flavor: 'Il pousse avec les hanches. Toi aussi : pause de 2 s en haut.' },
  fullB: { name: 'Centaure des plaines', art: '🐎', color: 'G', flavor: 'Une jambe devant, une derrière, et le dos droit.' },
  dos: { name: 'Tortue ancienne', art: '🐢', color: 'G', flavor: 'Lente et solide. Elle ne plie jamais le dos.' },
}
