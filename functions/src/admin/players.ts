import { UserRecord } from 'firebase-admin/auth';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { deleteUserData, toPlain } from '../account-data';
import { auth, db, toMillis } from '../shared';
import { adminRequest, audit, requiredText } from './guard';

/** Au-dela, la liste serait trop lourde pour un seul appel. */
const MAX_ACCOUNTS = 10000;

export type AccountProvider = 'email' | 'google' | 'github' | 'guest' | 'other';

export function providerOf(
  user: Pick<UserRecord, 'providerData'>,
): AccountProvider {
  const providerId = user.providerData[0]?.providerId ?? '';
  if (!providerId) return 'guest';
  if (providerId === 'password') return 'email';
  if (providerId.startsWith('google')) return 'google';
  if (providerId.startsWith('github')) return 'github';
  return 'other';
}

export interface PlayerRow {
  uid: string;
  playerId: string | null;
  username: string;
  animal: string;
  email: string | null;
  provider: AccountProvider;
  disabled: boolean;
  isAdmin: boolean;
  createdAt: number | null;
  lastSignInAt: number | null;
  lastPlayedAt: number | null;
  gamesPlayed: number;
  medals: number;
  friends: number;
  source: string | null;
}

function medalsOf(stats: unknown): number {
  return Array.isArray(stats)
    ? stats.reduce((sum, stat) => sum + (Number(stat?.medalsNumber) || 0), 0)
    : 0;
}

function dateOf(value: string | undefined): number | null {
  const time = value ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? time : null;
}

async function listAllAccounts(): Promise<UserRecord[]> {
  const users: UserRecord[] = [];
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken && users.length < MAX_ACCOUNTS);
  return users;
}

/**
 * Tous les comptes, avec leur fiche de joueur : l'email, le mode de
 * connexion et les dates ne sont connus que d'Authentication.
 */
export const adminListPlayers = onCall(async (request) => {
  await adminRequest(request);

  const [accounts, players, acquisitions] = await Promise.all([
    listAllAccounts(),
    db.collection('players').get(),
    db.collection('acquisitions').get(),
  ]);

  const playerByUid = new Map(
    players.docs.map((doc) => [String(doc.get('userId') ?? ''), doc]),
  );
  const sourceByUid = new Map(
    acquisitions.docs.map((doc) => [doc.id, String(doc.get('source') ?? '')]),
  );

  const rows: PlayerRow[] = accounts.map((account) => {
    const player = playerByUid.get(account.uid);
    return {
      uid: account.uid,
      playerId: player?.id ?? null,
      username: String(player?.get('username') ?? ''),
      animal: String(player?.get('animal') ?? ''),
      email: account.email ?? null,
      provider: providerOf(account),
      disabled: account.disabled,
      isAdmin: account.customClaims?.['admin'] === true,
      createdAt: dateOf(account.metadata.creationTime),
      lastSignInAt: dateOf(
        account.metadata.lastRefreshTime ?? account.metadata.lastSignInTime,
      ),
      lastPlayedAt: toMillis(player?.get('lastPlayedAt')),
      gamesPlayed: Number(player?.get('gamesPlayed')) || 0,
      medals: medalsOf(player?.get('stats')),
      friends: ((player?.get('friendIds') as unknown[]) ?? []).length,
      source: sourceByUid.get(account.uid) || null,
    };
  });

  return { rows, truncated: accounts.length >= MAX_ACCOUNTS };
});

/** Fiche complete d'un joueur : compte, partie, support et incidents. */
export const adminPlayerDetails = onCall(async (request) => {
  await adminRequest(request);
  const uid = requiredText(request.data?.uid, 128);

  const account = await auth.getUser(uid).catch(() => {
    throw new HttpsError('not-found', 'Compte introuvable');
  });

  const [players, acquisition, tickets, review, errors, rooms] =
    await Promise.all([
      db.collection('players').where('userId', '==', uid).limit(1).get(),
      db.doc(`acquisitions/${uid}`).get(),
      db.collection('tickets').where('userId', '==', uid).get(),
      db.doc(`reviews/${uid}`).get(),
      // Sans tri cote serveur : un index composite serait necessaire pour si
      // peu de documents.
      db.collection('errors').where('userId', '==', uid).limit(200).get(),
      db.collection('rooms').where('playerIds', 'array-contains', uid).get(),
    ]);

  const player = players.docs[0];
  const [friends, friendRequests] = await Promise.all([
    playerCards(player?.get('friendIds')),
    playerCards(player?.get('friendRequestIds')),
  ]);

  return {
    account: {
      uid,
      email: account.email ?? null,
      displayName: account.displayName ?? null,
      provider: providerOf(account),
      disabled: account.disabled,
      isAdmin: account.customClaims?.['admin'] === true,
      createdAt: dateOf(account.metadata.creationTime),
      lastSignInAt: dateOf(
        account.metadata.lastRefreshTime ?? account.metadata.lastSignInTime,
      ),
    },
    player: player
      ? { id: player.id, ...(toPlain(player.data()) as object) }
      : null,
    acquisition: acquisition.exists ? toPlain(acquisition.data()) : null,
    friends,
    friendRequests,
    tickets: tickets.docs
      .map((doc) => toPlain({ id: doc.id, ...doc.data() }))
      .sort(
        (a, b) =>
          Number((b as { createdAt?: number }).createdAt ?? 0) -
          Number((a as { createdAt?: number }).createdAt ?? 0),
      ),
    review: review.exists ? toPlain(review.data()) : null,
    errors: newestFirst(errors.docs).slice(0, 20),
    rooms: rooms.docs.map((doc) => ({
      id: doc.id,
      roomCode: String(doc.get('roomCode') ?? ''),
      gameName: String(doc.get('gameName') ?? ''),
      isStarted: doc.get('isStarted') === true,
      isHost: doc.get('userId') === uid,
    })),
  };
});

/** Pseudo et animal des joueurs cites par une fiche (amis, demandes). */
async function playerCards(
  ids: unknown,
): Promise<{ uid: string; username: string; animal: string }[]> {
  const uids = (Array.isArray(ids) ? ids : [])
    .filter((id): id is string => typeof id === 'string' && !!id)
    .slice(0, 60);
  return Promise.all(
    uids.map((friendId) =>
      db
        .collection('players')
        .where('userId', '==', friendId)
        .limit(1)
        .get()
        .then((snapshot) => ({
          uid: friendId,
          username: String(snapshot.docs[0]?.get('username') ?? ''),
          animal: String(snapshot.docs[0]?.get('animal') ?? ''),
        })),
    ),
  );
}

function newestFirst(
  docs: FirebaseFirestore.QueryDocumentSnapshot[],
): Record<string, unknown>[] {
  return docs
    .map((doc) => ({
      time: toMillis(doc.get('createdAt')) ?? 0,
      value: toPlain({ id: doc.id, ...doc.data() }) as Record<string, unknown>,
    }))
    .sort((a, b) => b.time - a.time)
    .map((entry) => entry.value);
}

/**
 * Suspend ou retablit un compte. Un compte suspendu ne peut plus se
 * connecter, et ses sessions ouvertes expirent a l'heure.
 */
export const adminSetPlayerDisabled = onCall(async (request) => {
  const adminUid = await adminRequest(request);
  const uid = requiredText(request.data?.uid, 128);
  const disabled = request.data?.disabled === true;
  if (uid === adminUid) {
    throw new HttpsError(
      'failed-precondition',
      'Impossible de suspendre votre propre compte',
    );
  }

  await auth.updateUser(uid, { disabled });
  if (disabled) {
    await auth.revokeRefreshTokens(uid);
  }
  await audit(adminUid, disabled ? 'disablePlayer' : 'enablePlayer', uid);
  return { ok: true };
});

/** Supprime un compte et toutes ses donnees, comme le ferait le joueur. */
export const adminDeletePlayer = onCall(async (request) => {
  const adminUid = await adminRequest(request);
  const uid = requiredText(request.data?.uid, 128);
  if (uid === adminUid) {
    throw new HttpsError(
      'failed-precondition',
      'Supprimez votre compte depuis vos paramètres',
    );
  }

  await deleteUserData(uid);
  await auth.deleteUser(uid).catch((error: { code?: string }) => {
    if (error.code !== 'auth/user-not-found') {
      throw error;
    }
  });
  await audit(adminUid, 'deletePlayer', uid);
  return { ok: true };
});
