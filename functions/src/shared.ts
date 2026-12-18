import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  DocumentData,
  getFirestore,
  QueryDocumentSnapshot,
  Timestamp,
} from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError } from 'firebase-functions/v2/https';

initializeApp();

setGlobalOptions({ region: 'europe-west1' });

export const db = getFirestore();
export const auth = getAuth();

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/**
 * Doit suivre le catalogue du client (src/assets/data/games.ts) : les
 * medailles et les statistiques de parties sont comptees par jeu.
 */
export const GAME_KEYS = [
  'drapeaux',
  'marques',
  'motus',
  'anagrammes',
  'capitales',
  'elements',
];

export function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value);
  }
  return null;
}

export function toMillis(value: unknown): number | null {
  return toDate(value)?.getTime() ?? null;
}

export function requireUid(authData: { uid?: string } | undefined): string {
  const uid = authData?.uid;

  if (!uid) {
    throw new HttpsError('unauthenticated', 'Connexion requise.');
  }

  return uid;
}

export async function findPlayerByUserId(
  userId: string,
): Promise<QueryDocumentSnapshot<DocumentData> | null> {
  const snapshot = await db
    .collection('players')
    .where('userId', '==', userId)
    .limit(1)
    .get();

  return snapshot.empty ? null : snapshot.docs[0];
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
}

/** Jour au fuseau de Paris, `AAAA-MM-JJ` : la cle des compteurs quotidiens. */
export function parisDay(date = new Date()): string {
  return new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Compteur de requetes par fenetre glissante, stocke dans `rateLimits` :
 * rend `false` une fois la limite atteinte.
 */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  const ref = db.doc(`rateLimits/${key}`);

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const now = Date.now();
    const windowStart = snapshot.get('windowStart');
    const count = snapshot.get('count');

    if (typeof windowStart === 'number' && now - windowStart < windowMs) {
      if (typeof count === 'number' && count >= limit) {
        return false;
      }
      tx.set(ref, { windowStart, count: (count ?? 0) + 1 }, { merge: true });
      return true;
    }

    tx.set(ref, { windowStart: now, count: 1 }, { merge: true });
    return true;
  });
}

export async function enforceRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<void> {
  if (!(await consumeRateLimit(key, limit, windowMs))) {
    throw new HttpsError(
      'resource-exhausted',
      'Trop de requêtes, réessayez plus tard',
    );
  }
}

// On ne supprime que les jetons definitivement morts : un echec reseau ne
// doit pas desabonner un appareil valide.
const DEAD_TOKEN_CODES = [
  'messaging/registration-token-not-registered',
  'messaging/invalid-argument',
  'messaging/invalid-registration-token',
];

/**
 * Notification push vers tous les appareils d'un compte. Sans appareil
 * abonne, rien ne part : ce n'est pas une erreur.
 */
export async function sendPushToUser(
  userId: string,
  body: string,
  link: string,
): Promise<void> {
  const tokensSnapshot = await db
    .collection('fcmTokens')
    .where('userId', '==', userId)
    .get();
  const tokens = tokensSnapshot.docs.map((tokenDoc) => tokenDoc.id);

  if (!tokens.length) {
    return;
  }

  const response = await getMessaging().sendEachForMulticast({
    tokens,
    notification: { title: 'Game Time', body },
    data: { link },
    webpush: { fcmOptions: { link } },
  });

  const deadTokenDocs = response.responses
    .map((result, index) =>
      !result.success && DEAD_TOKEN_CODES.includes(result.error?.code ?? '')
        ? tokensSnapshot.docs[index]
        : null,
    )
    .filter((tokenDoc) => tokenDoc !== null);

  await Promise.all(deadTokenDocs.map((tokenDoc) => tokenDoc.ref.delete()));
}

/** Champ texte borne : vide s'il manque, coupe s'il depasse. */
export function text(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Champ texte dont la longueur doit tenir entre deux bornes. */
export function boundedText(value: unknown, min: number, max: number): string {
  const result = typeof value === 'string' ? value.trim() : '';
  if (result.length < min || result.length > max) {
    throw new HttpsError('invalid-argument', 'Champ invalide');
  }
  return result;
}
