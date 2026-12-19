import { FieldValue } from 'firebase-admin/firestore';
import { DAY_MS, parisDay } from './shared';

/**
 * Succes : les compteurs qui ne se deduisent pas des medailles. Ils vivent
 * dans `progress` sur la fiche joueur, que seules les fonctions ecrivent.
 */

/** Jours d'affilee apres une partie terminee `day`, la precedente `lastDay`. */
export function nextStreak(
  lastDay: string | undefined,
  day: string,
  streak: number,
): number {
  if (lastDay === day) {
    return Math.max(1, streak);
  }
  const yesterday = parisDay(new Date(Date.parse(`${day}T12:00:00Z`) - DAY_MS));
  return lastDay === yesterday ? streak + 1 : 1;
}

/** Ce qu'une partie terminee ajoute aux compteurs de succes. */
export function finishedGameProgress(
  wins: boolean[],
  playersInRoom: number,
): Record<string, FieldValue> {
  const update: Record<string, FieldValue> = {};
  if (wins.length && wins.every(Boolean)) {
    update['progress.perfectGames'] = FieldValue.increment(1);
  }
  if (playersInRoom >= 2) {
    update['progress.multiplayerGames'] = FieldValue.increment(1);
  }
  return update;
}

const PROGRESS_KEYS = [
  'perfectGames',
  'multiplayerGames',
  'streak',
  'bestStreak',
] as const;

/**
 * Compteurs d'un invite lie a un compte existant : chacun garde le meilleur
 * des deux, comme les medailles.
 */
export function mergeProgress(
  guest: unknown,
  target: unknown,
): Record<string, number> {
  const read = (source: unknown, key: string): number => {
    const value = (source as Record<string, unknown> | null)?.[key];
    return typeof value === 'number' ? value : 0;
  };
  return Object.fromEntries(
    PROGRESS_KEYS.map((key) => [
      key,
      Math.max(read(guest, key), read(target, key)),
    ]),
  );
}
