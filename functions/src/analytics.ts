import { nextStreak } from './achievements';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  auth,
  db,
  enforceRateLimit,
  findPlayerByUserId,
  GAME_KEYS,
  HOUR_MS,
  parisDay,
} from './shared';

/**
 * Mesure d'audience sans traceur : de simples compteurs par jour dans
 * `analytics/{AAAA-MM-JJ}`, jamais rattaches a une personne. Seules des
 * valeurs connues d'avance sont comptees, rien de libre n'est stocke.
 */
export const ANALYTICS_PAGES = new Set([
  'welcome',
  'room_link',
  'infos/cgu',
  'infos/confidentialite',
  'infos/cookies',
  'infos/mentions-legales',
]);

export const ANALYTICS_EVENTS = new Set([
  // Un navigateur connecte, une fois par jour.
  'active',
  'room_created',
  'room_joined_code',
  'room_joined_link',
  'room_joined_invitation',
  'room_joined_friend',
  'invite_sent',
  'link_shared',
  'link_copied',
  'code_copied',
  'qr_shown',
  'game_restarted',
  'guest_linked',
  'install_accepted',
  'install_refused',
  'consent_accepted',
  'consent_refused',
  'ad_shown_home',
  'ad_shown_ranking',
  'ad_shown_waitingRoom',
  'ad_shown_results',
  'ticket_created',
  'review_sent',
]);

/** Origines d'une visite ou d'une inscription (voir AnalyticsService). */
export const ANALYTICS_REFERRERS = new Set([
  'direct',
  'room_link',
  'invitation',
  'qr',
  'ads',
  'campaign',
  'email',
  'google',
  'bing',
  'duckduckgo',
  'yahoo',
  'ecosia',
  'qwant',
  'facebook',
  'instagram',
  'linkedin',
  'x',
  'reddit',
  'youtube',
  'tiktok',
  'discord',
  'twitch',
  'other',
]);

export const SIGNUP_PROVIDERS = new Set(['email', 'google', 'github', 'guest']);

/** Une inscription n'est attribuee que juste apres la creation du compte. */
const SIGNUP_WINDOW_MS = HOUR_MS;

/** Libelle de campagne (utm_campaign) : court, sans caractere special. */
const CAMPAIGN = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const MEDIUM = /^[a-z0-9][a-z0-9_-]{0,19}$/;

/** Cle de compteur Firestore : pas de point ni de barre oblique. */
export function counterKey(value: string): string {
  return value.replace(/[./]/g, '_');
}

function allowedKey(value: unknown, allowed: Set<string>): string | null {
  return typeof value === 'string' && allowed.has(value)
    ? counterKey(value)
    : null;
}

export interface Attribution {
  source: string;
  medium?: string;
  campaign?: string;
  landing?: string;
}

function pattern(value: unknown, regex: RegExp): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const cleaned = value.trim().toLowerCase();
  return regex.test(cleaned) ? cleaned : undefined;
}

/** Ne garde que des valeurs connues ou bornees. */
export function sanitizeAttribution(raw: unknown): Attribution {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const source =
    typeof data['source'] === 'string' &&
    ANALYTICS_REFERRERS.has(data['source'])
      ? data['source']
      : 'direct';
  const medium = pattern(data['medium'], MEDIUM);
  const campaign = pattern(data['campaign'], CAMPAIGN);
  const landing =
    typeof data['landing'] === 'string' && ANALYTICS_PAGES.has(data['landing'])
      ? data['landing']
      : undefined;

  return {
    source,
    ...(medium ? { medium } : {}),
    ...(campaign ? { campaign } : {}),
    ...(landing ? { landing } : {}),
  };
}

export const trackAnalytics = onCall(async (request) => {
  const page = allowedKey(request.data?.page, ANALYTICS_PAGES);
  const event = allowedKey(request.data?.event, ANALYTICS_EVENTS);
  const referrer = allowedKey(request.data?.referrer, ANALYTICS_REFERRERS);
  const game =
    typeof request.data?.game === 'string' &&
    GAME_KEYS.includes(request.data.game)
      ? request.data.game
      : null;

  if (!page && !event) {
    return { ok: false };
  }

  const day = parisDay();
  const payload: Record<string, unknown> = {
    day,
    updatedAt: Timestamp.now(),
  };

  if (page) {
    payload['pages'] = { [page]: FieldValue.increment(1) };
    if (referrer) {
      payload['referrers'] = { [referrer]: FieldValue.increment(1) };
    }
  }

  if (event) {
    payload['events'] = { [event]: FieldValue.increment(1) };
    if (event === 'room_created' && game) {
      payload['roomsByGame'] = { [game]: FieldValue.increment(1) };
    }
  }

  await db.doc(`analytics/${day}`).set(payload, { merge: true });

  return { ok: true };
});

/**
 * Note d'ou vient un compte qui vient d'etre cree : origine de la premiere
 * visite, campagne, page d'arrivee et mode de connexion. Une seule fois par
 * compte, dans l'heure qui suit sa creation.
 */
export const recordSignup = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Connexion requise.');
  }

  await enforceRateLimit(`signup_${uid}`, 3, HOUR_MS);

  const account = await auth.getUser(uid);
  const createdAt = Date.parse(account.metadata.creationTime);
  if (!createdAt || Date.now() - createdAt > SIGNUP_WINDOW_MS) {
    return { recorded: false };
  }

  const providerId = account.providerData[0]?.providerId ?? '';
  const provider =
    providerId === 'password'
      ? 'email'
      : providerId.startsWith('google')
        ? 'google'
        : providerId.startsWith('github')
          ? 'github'
          : 'guest';
  const attribution = sanitizeAttribution(request.data?.attribution);
  const day = parisDay();
  const ref = db.doc(`acquisitions/${uid}`);

  const recorded = await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists) {
      return false;
    }

    tx.set(ref, {
      ...attribution,
      provider,
      day,
      createdAt: Date.now(),
    });

    const counters: Record<string, unknown> = {
      day,
      updatedAt: Timestamp.now(),
      signups: { total: FieldValue.increment(1) },
      signupSources: {
        [counterKey(attribution.source)]: FieldValue.increment(1),
      },
      signupProviders: { [provider]: FieldValue.increment(1) },
    };
    if (attribution.campaign) {
      counters['signupCampaigns'] = {
        [counterKey(attribution.campaign)]: FieldValue.increment(1),
      };
    }
    if (attribution.landing) {
      counters['signupLandings'] = {
        [counterKey(attribution.landing)]: FieldValue.increment(1),
      };
    }
    tx.set(db.doc(`analytics/${day}`), counters, { merge: true });
    return true;
  });

  return { recorded };
});

/**
 * Une partie terminee par un joueur : compteurs du jour (par jeu, joueurs
 * distincts), fiche du joueur et premiere partie d'un compte recrute.
 */
export async function recordGameFinished(
  uid: string,
  gameName: string,
): Promise<void> {
  const day = parisDay();
  const game = GAME_KEYS.includes(gameName) ? gameName : 'autre';
  const player = await findPlayerByUserId(uid);
  const firstToday = player?.get('lastPlayedDay') !== day;

  const counters: Record<string, unknown> = {
    day,
    updatedAt: Timestamp.now(),
    gamesFinished: FieldValue.increment(1),
    games: { [game]: FieldValue.increment(1) },
  };
  if (firstToday) {
    counters['players'] = FieldValue.increment(1);
  }

  const writes: Promise<unknown>[] = [
    db.doc(`analytics/${day}`).set(counters, { merge: true }),
  ];

  if (player) {
    // Succes « Fidele au poste » : jours d'affilee avec une partie terminee.
    const streak = nextStreak(
      player.get('lastPlayedDay'),
      day,
      Number(player.get('progress.streak') ?? 0),
    );
    writes.push(
      player.ref.update({
        gamesPlayed: FieldValue.increment(1),
        lastPlayedAt: Timestamp.now(),
        lastPlayedDay: day,
        'progress.streak': streak,
        'progress.bestStreak': Math.max(
          streak,
          Number(player.get('progress.bestStreak') ?? 0),
        ),
      }),
    );
  }

  const acquisition = db.doc(`acquisitions/${uid}`);
  writes.push(
    acquisition
      .get()
      .then((snapshot) =>
        snapshot.exists && !snapshot.get('firstGameAt')
          ? acquisition.update({ firstGameAt: Date.now() })
          : undefined,
      ),
  );

  await Promise.all(writes);
}
