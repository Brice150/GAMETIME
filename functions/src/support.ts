import {
  onDocumentUpdated,
  onDocumentWritten,
} from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { notifyAdmin } from './admin/guard';
import { findInappropriate, INAPPROPRIATE } from './moderation';
import {
  boundedText,
  db,
  enforceRateLimit,
  findPlayerByUserId,
  HOUR_MS,
  requireUid,
  sendPushToUser,
} from './shared';

export const TICKET_TYPES = ['improvement', 'correction', 'game'];

export const TICKET_STATUS_LABELS: Record<string, string> = {
  pending: 'À valider',
  analysis: 'En analyse',
  todo: 'À faire',
  in_progress: 'En cours',
  done: 'Terminée',
  refused: 'Refusée',
};

export function rejectInappropriate(...texts: string[]): void {
  if (findInappropriate(texts.join('\n'))) {
    throw new HttpsError('invalid-argument', 'Terme inapproprié', {
      reason: INAPPROPRIATE,
    });
  }
}

/**
 * Propose une suggestion. Elle nait « A valider », visible de son auteur et
 * de l'admin seulement : c'est l'admin qui la publie pour tous.
 */
export const createTicket = onCall(async (request) => {
  const uid = requireUid(request.auth);

  const type = request.data?.type;
  if (!TICKET_TYPES.includes(type)) {
    throw new HttpsError('invalid-argument', 'Type invalide');
  }
  const title = boundedText(request.data?.title, 3, 120);
  const description = boundedText(request.data?.description, 0, 2000);

  await enforceRateLimit(`ticket_${uid}`, 10, HOUR_MS);
  rejectInappropriate(title, description);

  const player = await findPlayerByUserId(uid);
  if (!player) {
    throw new HttpsError('failed-precondition', 'Joueur introuvable');
  }

  const ref = db.collection('tickets').doc();
  const now = Date.now();
  await ref.set({
    id: ref.id,
    userId: uid,
    authorName: String(player.get('username') ?? '').slice(0, 40),
    authorAnimal: String(player.get('animal') ?? '').slice(0, 16),
    type,
    title,
    description,
    status: 'pending',
    voters: [uid],
    createdAt: now,
    updatedAt: now,
  });

  await notifyAdmin(`Nouvelle suggestion : ${title}`, '/admin/support').catch(
    (error) => logger.error('notifyAdmin ticket', error),
  );

  return { id: ref.id };
});

/**
 * Previent l'auteur quand sa suggestion avance ou recoit une reponse de
 * l'equipe : il n'a pas a revenir verifier.
 */
export const notifyTicketAuthor = onDocumentUpdated(
  'tickets/{ticketId}',
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after || !after['userId']) {
      return;
    }

    const title = String(after['title'] ?? '');
    const link = '/parametres?rubrique=badges';

    if (before['status'] !== after['status']) {
      const label = TICKET_STATUS_LABELS[String(after['status'])];
      if (!label || after['status'] === 'pending') {
        return;
      }
      await sendPushToUser(
        after['userId'],
        `Votre suggestion « ${title} » : ${label}`,
        link,
      );
      return;
    }

    const comment = String(after['adminComment'] ?? '');
    if (comment && comment !== String(before['adminComment'] ?? '')) {
      await sendPushToUser(
        after['userId'],
        `L’équipe a répondu à votre suggestion « ${title} »`,
        link,
      );
    }
  },
);

/**
 * Avis laisse par un joueur. Un avis au vocabulaire inapproprie est refuse
 * d'office ; les autres attendent la relecture de l'admin.
 */
export const moderateReview = onDocumentWritten(
  'reviews/{userId}',
  async (event) => {
    const after = event.data?.after.data();
    if (!after || after['status'] !== 'pending') {
      return;
    }

    if (findInappropriate(String(after['comment'] ?? ''))) {
      await event.data!.after.ref.update({
        status: 'rejected',
        updatedAt: Date.now(),
      });
      return;
    }

    const before = event.data?.before.data();
    // L'admin qui retire un avis de l'accueil le remet en attente : ce
    // n'est pas un nouvel avis a relire.
    const rewritten =
      !before ||
      before['comment'] !== after['comment'] ||
      before['rating'] !== after['rating'];
    if (before?.['status'] !== 'pending' && rewritten) {
      await notifyAdmin(
        `Nouvel avis ${after['rating']}/5 à relire`,
        '/admin/support/avis',
      ).catch((error) => logger.error('notifyAdmin review', error));
    }
  },
);
