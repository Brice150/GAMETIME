import { Player } from '../../core/interfaces/player';
import {
  Review,
  REVIEW_MAX_LENGTH,
  REVIEW_MIN_LENGTH,
} from '../../core/interfaces/support';
import { ThemeMode } from '../../core/services/theme.service';
import { animalsWithEmojis } from '../../../assets/data/animals';

/**
 * Ce que l'import peut restaurer. Medailles, parties et suggestions sont
 * tenues par le serveur : un fichier ne doit pas pouvoir les fabriquer.
 */
export interface ImportPlan {
  profile: Partial<Pick<Player, 'username' | 'animal' | 'shareActivity'>>;
  theme: ThemeMode | null;
  review: Pick<Review, 'rating' | 'comment'> | null;
  /** Anciens amis a qui renvoyer une demande. */
  friendIds: string[];
  /** Elements deja presents mais differents, laisses tels quels. */
  outdated: number;
}

export interface ImportState {
  player: Player;
  review: Review | null;
  theme: ThemeMode;
}

const THEMES: ThemeMode[] = ['system', 'light', 'dark'];
const ANIMALS = new Set(animalsWithEmojis.map((animal) => animal.emoji));

type Json = Record<string, unknown>;

function asObject(value: unknown): Json | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Json)
    : null;
}

/** Lit un fichier de sauvegarde ; leve une erreur lisible s'il n'en est pas un. */
export function parseBackup(text: string): Json {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Ce fichier n’est pas une sauvegarde Game Time');
  }
  const backup = asObject(data);
  if (!backup || !asObject(backup['player'])) {
    throw new Error('Ce fichier n’est pas une sauvegarde Game Time');
  }
  return backup;
}

/**
 * Compare la sauvegarde a l'etat actuel. Sans `updateExisting`, seul ce qui
 * manque est restaure : un avis deja donne ou un profil deja personnalise
 * reste tel quel.
 */
export function planImport(
  backup: Json,
  state: ImportState,
  updateExisting: boolean,
): ImportPlan {
  const plan: ImportPlan = {
    profile: {},
    theme: null,
    review: null,
    friendIds: [],
    outdated: 0,
  };
  const saved = asObject(backup['player']) ?? {};
  const player = state.player;

  const consider = <K extends keyof ImportPlan['profile']>(
    key: K,
    value: ImportPlan['profile'][K] | undefined,
    current: ImportPlan['profile'][K],
  ) => {
    if (value === undefined || value === current) {
      return;
    }
    if (updateExisting) {
      plan.profile[key] = value;
    } else {
      plan.outdated++;
    }
  };

  const animal = saved['animal'];
  consider(
    'animal',
    typeof animal === 'string' && ANIMALS.has(animal) ? animal : undefined,
    player.animal,
  );

  // Le compte admin garde son nom, et un nom invalide n'est jamais repris.
  const username =
    typeof saved['username'] === 'string' ? saved['username'].trim() : '';
  if (!player.isAdmin && username.length >= 3 && username.length <= 40) {
    consider('username', username, player.username);
  }

  if (!player.isAdmin && typeof saved['shareActivity'] === 'boolean') {
    consider(
      'shareActivity',
      saved['shareActivity'],
      player.shareActivity !== false,
    );
  }

  const preferences = asObject(backup['preferences']);
  const theme = preferences?.['theme'];
  if (
    typeof theme === 'string' &&
    THEMES.includes(theme as ThemeMode) &&
    theme !== state.theme
  ) {
    if (updateExisting) {
      plan.theme = theme as ThemeMode;
    } else {
      plan.outdated++;
    }
  }

  const review = asObject(backup['review']);
  const rating = review?.['rating'];
  const comment =
    typeof review?.['comment'] === 'string' ? review['comment'].trim() : '';
  if (
    !player.isAdmin &&
    typeof rating === 'number' &&
    Number.isInteger(rating) &&
    rating >= 1 &&
    rating <= 5 &&
    comment.length >= REVIEW_MIN_LENGTH &&
    comment.length <= REVIEW_MAX_LENGTH
  ) {
    const current = state.review;
    if (!current) {
      plan.review = { rating, comment };
    } else if (current.rating !== rating || current.comment !== comment) {
      if (updateExisting) {
        plan.review = { rating, comment };
      } else {
        plan.outdated++;
      }
    }
  }

  const friendIds = Array.isArray(saved['friendIds'])
    ? (saved['friendIds'] as unknown[])
    : [];
  const current = new Set(player.friendIds ?? []);
  if (!player.isAdmin) {
    plan.friendIds = [
      ...new Set(
        friendIds.filter(
          (id): id is string =>
            typeof id === 'string' &&
            !!id &&
            id !== player.userId &&
            !current.has(id),
        ),
      ),
    ];
  }

  return plan;
}

export function planSize(plan: ImportPlan): number {
  return (
    Object.keys(plan.profile).length +
    (plan.theme ? 1 : 0) +
    (plan.review ? 1 : 0) +
    plan.friendIds.length
  );
}

/** Resume affiche avant de lancer l'import. */
export function planSummary(plan: ImportPlan): string {
  const parts: string[] = [];
  const profile = Object.keys(plan.profile).length;
  if (profile) {
    parts.push(`${profile} réglage(s) du profil`);
  }
  if (plan.theme) {
    parts.push('l’apparence');
  }
  if (plan.review) {
    parts.push('votre avis (renvoyé en relecture)');
  }
  if (plan.friendIds.length) {
    parts.push(`${plan.friendIds.length} demande(s) d’ami à renvoyer`);
  }
  return parts.join(', ');
}
