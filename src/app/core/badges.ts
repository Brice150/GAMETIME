/**
 * Badges d'un joueur. Contrairement aux medailles, ils ne se gagnent pas en
 * partie mais en faisant vivre Game Time : jouer, se faire des amis, donner
 * son avis, proposer des idees. Tous se deduisent de donnees deja presentes
 * (fiche joueur, avis, suggestions) : rien a stocker en plus.
 */
export type BadgeKey = 'champion' | 'sociable' | 'reviewer' | 'contributor';

export interface BadgeDef {
  key: BadgeKey;
  label: string;
  icon: string;
  /** Regle exacte : ce qui le declenche et ce qu'il compte. */
  rule: string;
  /** Ce que compte le badge, au pluriel pres. */
  unit: [string, string];
}

/**
 * Dans l'ordre de la rubrique Badges : jouer, les amis, l'avis, puis la
 * contribution, suivie des suggestions du joueur.
 */
export const BADGES: BadgeDef[] = [
  {
    key: 'champion',
    label: 'Champion',
    icon: 'bxs-trophy',
    rule: 'Vous gagnez une manche et remportez une médaille, dans n’importe quel jeu. Chaque médaille compte.',
    unit: ['médaille', 'médailles'],
  },
  {
    key: 'sociable',
    label: 'Sociable',
    icon: 'bxs-group',
    rule: 'Un joueur accepte votre demande d’ami, ou vous acceptez la sienne. Chaque ami compte.',
    unit: ['ami', 'amis'],
  },
  {
    key: 'reviewer',
    label: 'Évaluateur',
    icon: 'bxs-star',
    rule: 'Vous donnez une note et quelques mots sur Game Time. Vous pouvez modifier votre avis ensuite : il repasse alors en relecture.',
    unit: ['avis donné', 'avis donnés'],
  },
  {
    key: 'contributor',
    label: 'Contributeur',
    icon: 'bxs-bulb',
    rule: 'Vous proposez un jeu, une amélioration ou une correction. Chaque suggestion envoyée compte, même avant sa relecture.',
    unit: ['suggestion proposée', 'suggestions proposées'],
  },
];

export type BadgeCounts = Partial<Record<BadgeKey, number>>;

export interface ShownBadge extends BadgeDef {
  earned: boolean;
  count: number;
  /** « 3 médailles », ou « À obtenir ». */
  detail: string;
}

export function badgesOf(counts: BadgeCounts): ShownBadge[] {
  return BADGES.map((def) => {
    const count = Math.max(0, counts[def.key] ?? 0);
    return {
      ...def,
      earned: count > 0,
      count,
      detail: count ? `${count} ${def.unit[count > 1 ? 1 : 0]}` : 'À obtenir',
    };
  });
}

export function earnedBadges(counts: BadgeCounts): ShownBadge[] {
  return badgesOf(counts).filter((badge) => badge.earned);
}
