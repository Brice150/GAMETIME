import { FieldValue } from 'firebase-admin/firestore';
import { db, toDate } from './shared';

/**
 * Efface tout ce qui se rapporte a un compte, y compris sa trace chez les
 * autres joueurs (listes d'amis, salons rejoints, votes sur les tickets).
 *
 * `BulkWriter` plutot qu'un lot : un joueur ancien peut depasser les 500
 * ecritures d'un lot.
 */
export async function deleteUserData(uid: string): Promise<void> {
  const [
    players,
    friendOf,
    requestedBy,
    ownedRooms,
    joinedRooms,
    sentInvitations,
    receivedInvitations,
    tokens,
    errors,
    tickets,
    votedTickets,
  ] = await Promise.all([
    db.collection('players').where('userId', '==', uid).get(),
    db.collection('players').where('friendIds', 'array-contains', uid).get(),
    db
      .collection('players')
      .where('friendRequestIds', 'array-contains', uid)
      .get(),
    db.collection('rooms').where('userId', '==', uid).get(),
    db.collection('rooms').where('playerIds', 'array-contains', uid).get(),
    db.collection('invitations').where('fromUserId', '==', uid).get(),
    db.collection('invitations').where('toUserId', '==', uid).get(),
    db.collection('fcmTokens').where('userId', '==', uid).get(),
    db.collection('errors').where('userId', '==', uid).get(),
    db.collection('tickets').where('userId', '==', uid).get(),
    db.collection('tickets').where('voters', 'array-contains', uid).get(),
  ]);

  const writer = db.bulkWriter();
  const ownedRoomIds = new Set(ownedRooms.docs.map((roomDoc) => roomDoc.id));
  const ownTicketIds = new Set(tickets.docs.map((ticketDoc) => ticketDoc.id));

  friendOf.docs.forEach((playerDoc) =>
    writer.update(playerDoc.ref, {
      friendIds: FieldValue.arrayRemove(uid),
    }),
  );
  requestedBy.docs.forEach((playerDoc) =>
    writer.update(playerDoc.ref, {
      friendRequestIds: FieldValue.arrayRemove(uid),
    }),
  );

  // Un salon dont il est l'hote disparait (`onRoomDeleted` fait le reste) ;
  // dans les autres, il est simplement retire des participants.
  joinedRooms.docs
    .filter((roomDoc) => !ownedRoomIds.has(roomDoc.id))
    .forEach((roomDoc) =>
      writer.update(roomDoc.ref, {
        playerIds: FieldValue.arrayRemove(uid),
        startedPlayerIds: FieldValue.arrayRemove(uid),
      }),
    );

  // Ses propositions disparaissent ; ses votes sur celles des autres aussi.
  votedTickets.docs
    .filter((ticketDoc) => !ownTicketIds.has(ticketDoc.id))
    .forEach((ticketDoc) =>
      writer.update(ticketDoc.ref, { voters: FieldValue.arrayRemove(uid) }),
    );

  [
    players,
    ownedRooms,
    sentInvitations,
    receivedInvitations,
    tokens,
    errors,
    tickets,
  ].forEach((snapshot) =>
    snapshot.docs.forEach((document) => writer.delete(document.ref)),
  );

  writer.delete(db.doc(`reviews/${uid}`));
  writer.delete(db.doc(`acquisitions/${uid}`));

  await writer.close();
}

/** Dates Firestore en ISO : l'export doit etre lisible sans outil. */
export function toPlain(value: unknown): unknown {
  const date =
    value instanceof Date || isTimestamp(value) ? toDate(value) : null;

  if (date) {
    return date.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(toPlain);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, toPlain(entry)]),
    );
  }

  return value;
}

function isTimestamp(value: unknown): boolean {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  );
}

export function exportDocs(
  snapshot: FirebaseFirestore.QuerySnapshot,
): Record<string, unknown>[] {
  return snapshot.docs.map((document) => ({
    id: document.id,
    ...(toPlain(document.data()) as Record<string, unknown>),
  }));
}
