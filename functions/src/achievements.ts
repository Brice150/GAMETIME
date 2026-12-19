import { FieldValue } from 'firebase-admin/firestore';
import { onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { adminRequest, audit } from './admin/guard';
import { DAY_MS, db, parisDay } from './shared';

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

interface LegacyStat {
  gameName: string;
  medalsNumber?: number;
  lastSuccessRetrieved?: number;
}

/**
 * Mise a jour d'une fiche pour les nouveaux succes : les paliers deja
 * recuperes de l'ancien systeme sont oublies (`lastSuccessRetrieved`), les
 * medailles restent intactes, et les compteurs partent de zero. `null` si la
 * fiche est deja a jour.
 */
export function migratedPlayer(data: {
  stats?: LegacyStat[];
  progress?: unknown;
}): Record<string, unknown> | null {
  const stats = data.stats ?? [];
  const legacy = stats.some((stat) => 'lastSuccessRetrieved' in stat);
  const update: Record<string, unknown> = {};

  if (legacy) {
    update['stats'] = stats.map((stat) => ({
      gameName: stat.gameName,
      medalsNumber: stat.medalsNumber ?? 0,
    }));
  }
  if (!data.progress || typeof data.progress !== 'object') {
    update['progress'] = {
      perfectGames: 0,
      multiplayerGames: 0,
      streak: 0,
      bestStreak: 0,
    };
  }
  return Object.keys(update).length ? update : null;
}

const BATCH_SIZE = 400;

/**
 * Migration ponctuelle vers les nouveaux succes, lancee par l'admin depuis
 * Admin > Santé. Rejouable sans risque : une fiche deja migree est ignoree.
 * A retirer une fois passee en production.
 */
export const migrateAchievements = onCall(
  { timeoutSeconds: 540 },
  async (request) => {
    const callerUid = await adminRequest(request);
    const snapshot = await db.collection('players').get();
    let migrated = 0;
    let batch = db.batch();
    let pending = 0;

    for (const playerDoc of snapshot.docs) {
      const update = migratedPlayer(playerDoc.data());
      if (!update) {
        continue;
      }
      batch.update(playerDoc.ref, update);
      migrated++;
      pending++;
      if (pending === BATCH_SIZE) {
        await batch.commit();
        batch = db.batch();
        pending = 0;
      }
    }
    if (pending) {
      await batch.commit();
    }

    await audit(callerUid, 'migrateAchievements', null, { migrated });
    logger.info(`Succes : ${migrated} fiches migrees.`);

    return { migrated, total: snapshot.size };
  },
);
