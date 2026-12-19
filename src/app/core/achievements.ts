import { Player, PlayerProgress } from './interfaces/player';

/**
 * Succes de Game Time. Ils ne rapportent pas de medaille : les medailles
 * comptent les manches gagnees, les succes racontent le parcours du joueur
 * (maitrise d'un jeu, regularite, parties parfaites, parties entre amis).
 *
 * Chaque succes a jusqu'a quatre paliers. Rien n'est stocke cote client ni
 * « recupere » : un palier est debloque des que le compteur qu'il suit
 * l'atteint. Les compteurs viennent tous de la fiche joueur, et ceux qui ne
 * se deduisent pas des medailles (`progress`) sont tenus par le serveur.
 */
export type AchievementCategory = 'maitrise' | 'parcours' | 'defis' | 'social';

export type TierKey = 'bronze' | 'argent' | 'or' | 'platine';

export interface TierDef {
  key: TierKey;
  label: string;
  /** Points de succes rapportes par le palier. */
  points: number;
}

export const TIERS: TierDef[] = [
  { key: 'bronze', label: 'Bronze', points: 10 },
  { key: 'argent', label: 'Argent', points: 25 },
  { key: 'or', label: 'Or', points: 50 },
  { key: 'platine', label: 'Platine', points: 100 },
];

export const ACHIEVEMENT_CATEGORIES: {
  key: AchievementCategory;
  label: string;
  icon: string;
}[] = [
  { key: 'maitrise', label: 'Maîtrise', icon: 'bxs-graduation' },
  { key: 'parcours', label: 'Parcours', icon: 'bxs-map' },
  { key: 'defis', label: 'Défis', icon: 'bxs-bolt' },
  { key: 'social', label: 'Entre amis', icon: 'bxs-group' },
];

export interface AchievementDef {
  key: string;
  category: AchievementCategory;
  label: string;
  icon: string;
  /** Ce qu'il faut faire, le nombre du palier en `{n}`. */
  goal: string;
  /** Unite du compteur, au singulier puis au pluriel. */
  unit: [string, string];
  /** Seuils des paliers, dans l'ordre de TIERS. */
  targets: number[];
  value: (player: Player) => number;
}

/** Les jeux suivis par la maitrise, avec le nom de leur succes. */
export const MASTERY_GAMES: {
  key: string;
  game: string;
  title: string;
  icon: string;
}[] = [
  {
    key: 'drapeaux',
    game: 'Drapeaux',
    title: 'Maître des drapeaux',
    icon: 'bxs-flag',
  },
  {
    key: 'marques',
    game: 'Marques',
    title: 'Expert des marques',
    icon: 'bxs-package',
  },
  { key: 'elements', game: 'Éléments', title: 'Chimiste', icon: 'bx-atom' },
  {
    key: 'motus',
    game: 'Motus',
    title: 'Maître du Motus',
    icon: 'bxs-objects-horizontal-left',
  },
  {
    key: 'anagrammes',
    game: 'Anagrammes',
    title: 'As des anagrammes',
    icon: 'bx-shuffle',
  },
];

export const MASTERY_TARGETS = [25, 100, 500, 2000];

const medalsIn = (player: Player, gameName: string): number =>
  player.stats?.find((stat) => stat.gameName === gameName)?.medalsNumber ?? 0;

const progressOf = (player: Player): PlayerProgress => player.progress ?? {};

export const ACHIEVEMENTS: AchievementDef[] = [
  ...MASTERY_GAMES.map((game): AchievementDef => ({
    key: `maitrise-${game.key}`,
    category: 'maitrise',
    label: game.title,
    icon: game.icon,
    goal: `Gagner {n} manches de ${game.game}`,
    unit: ['médaille', 'médailles'],
    targets: MASTERY_TARGETS,
    value: (player) => medalsIn(player, game.key),
  })),
  {
    key: 'collection',
    category: 'parcours',
    label: 'Collectionneur',
    icon: 'bxs-medal',
    goal: 'Réunir {n} médailles, tous jeux confondus',
    unit: ['médaille', 'médailles'],
    targets: [100, 500, 2500, 10000],
    value: (player) =>
      (player.stats ?? []).reduce(
        (total, stat) => total + (stat.medalsNumber ?? 0),
        0,
      ),
  },
  {
    key: 'parties',
    category: 'parcours',
    label: 'Joueur assidu',
    icon: 'bxs-joystick',
    goal: 'Terminer {n} parties',
    unit: ['partie', 'parties'],
    targets: [10, 50, 250, 1000],
    value: (player) => player.gamesPlayed ?? 0,
  },
  {
    key: 'polyvalence',
    category: 'parcours',
    label: 'Touche-à-tout',
    icon: 'bxs-grid',
    goal: 'Gagner au moins une manche dans {n} jeux différents',
    unit: ['jeu', 'jeux'],
    targets: [2, 4, MASTERY_GAMES.length],
    value: (player) =>
      (player.stats ?? []).filter((stat) => (stat.medalsNumber ?? 0) > 0)
        .length,
  },
  {
    key: 'sans-faute',
    category: 'defis',
    label: 'Sans faute',
    icon: 'bxs-check-shield',
    goal: 'Terminer {n} parties sans perdre une seule manche',
    unit: ['partie parfaite', 'parties parfaites'],
    targets: [1, 10, 50, 200],
    value: (player) => progressOf(player).perfectGames ?? 0,
  },
  {
    key: 'regularite',
    category: 'defis',
    label: 'Fidèle au poste',
    icon: 'bxs-calendar-check',
    goal: 'Jouer {n} jours d’affilée',
    unit: ['jour', 'jours'],
    targets: [3, 7, 30, 100],
    value: (player) => progressOf(player).bestStreak ?? 0,
  },
  {
    key: 'multijoueur',
    category: 'social',
    label: 'Esprit d’équipe',
    icon: 'bxs-party',
    goal: 'Terminer {n} parties à plusieurs',
    unit: ['partie à plusieurs', 'parties à plusieurs'],
    targets: [5, 25, 100, 500],
    value: (player) => progressOf(player).multiplayerGames ?? 0,
  },
  {
    key: 'amis',
    category: 'social',
    label: 'Bien entouré',
    icon: 'bxs-user-plus',
    goal: 'Compter {n} amis',
    unit: ['ami', 'amis'],
    targets: [1, 5, 15, 30],
    value: (player) => player.friendIds?.length ?? 0,
  },
];

export interface AchievementTier extends TierDef {
  target: number;
  unlocked: boolean;
}

export interface AchievementView extends AchievementDef {
  current: number;
  tiers: AchievementTier[];
  /** Nombre de paliers debloques. */
  level: number;
  /** Palier suivant, `null` une fois le succes termine. */
  next: AchievementTier | null;
  /** Avancee vers le palier suivant, de 0 a 100. */
  progress: number;
  /** Texte du palier suivant, ou du dernier une fois termine. */
  goalText: string;
  completed: boolean;
}

export function formatGoal(def: AchievementDef, target: number): string {
  return def.goal.replace('{n}', target.toLocaleString('fr-FR'));
}

export function achievementView(
  def: AchievementDef,
  player: Player,
): AchievementView {
  const current = Math.max(0, def.value(player));
  const tiers = def.targets.map((target, index): AchievementTier => ({
    ...TIERS[index],
    target,
    unlocked: current >= target,
  }));
  const level = tiers.filter((tier) => tier.unlocked).length;
  const next = tiers.find((tier) => !tier.unlocked) ?? null;
  const previous = level ? tiers[level - 1].target : 0;
  const progress = next
    ? Math.min(
        100,
        Math.max(0, ((current - previous) / (next.target - previous)) * 100),
      )
    : 100;

  return {
    ...def,
    current,
    tiers,
    level,
    next,
    progress,
    goalText: formatGoal(def, (next ?? tiers[tiers.length - 1]).target),
    completed: !next,
  };
}

export function achievementViews(player: Player): AchievementView[] {
  return ACHIEVEMENTS.map((def) => achievementView(def, player));
}

export interface AchievementSummary {
  points: number;
  maxPoints: number;
  unlockedTiers: number;
  totalTiers: number;
  completed: number;
}

export function achievementSummary(
  views: AchievementView[],
): AchievementSummary {
  const tiers = views.flatMap((view) => view.tiers);
  const unlocked = tiers.filter((tier) => tier.unlocked);
  return {
    points: unlocked.reduce((total, tier) => total + tier.points, 0),
    maxPoints: tiers.reduce((total, tier) => total + tier.points, 0),
    unlockedTiers: unlocked.length,
    totalTiers: tiers.length,
    completed: views.filter((view) => view.completed).length,
  };
}

/**
 * Palier de maitrise franchi par la medaille qui vient d'etre gagnee, pour
 * l'annoncer en partie. `null` si cette medaille n'en franchit aucun.
 */
export function masteryTierReached(
  gameName: string,
  medalsNumber: number,
): { achievement: AchievementDef; tier: TierDef } | null {
  const index = MASTERY_TARGETS.indexOf(medalsNumber);
  const achievement = ACHIEVEMENTS.find(
    (def) => def.key === `maitrise-${gameName}`,
  );
  return index >= 0 && achievement ? { achievement, tier: TIERS[index] } : null;
}
