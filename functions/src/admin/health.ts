import { createHash } from 'crypto';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import * as logger from 'firebase-functions/logger';
import { consumeRateLimit, DAY_MS, HOUR_MS } from '../shared';
import { notifyAdmin } from './guard';

/** Au plus dix erreurs differentes signalees par heure. */
const ERROR_NOTICES_PER_HOUR = 10;

export function errorNoticeKey(message: string): string {
  return (
    'errorNotice_' +
    createHash('sha1').update(message).digest('hex').slice(0, 16)
  );
}

/**
 * Une erreur remontee par un navigateur previent l'admin, une seule fois
 * par jour pour un meme message : une erreur en boucle ne l'inonde pas.
 */
export const notifyAdminOnError = onDocumentCreated(
  'errors/{id}',
  async (event) => {
    const message = String(event.data?.get('message') ?? '').trim();
    if (!message) {
      return;
    }
    const allowed =
      (await consumeRateLimit(errorNoticeKey(message), 1, DAY_MS).catch(
        () => false,
      )) &&
      (await consumeRateLimit(
        'errorNotices',
        ERROR_NOTICES_PER_HOUR,
        HOUR_MS,
      ).catch(() => false));
    if (!allowed) {
      return;
    }
    await notifyAdmin(
      `Nouvelle erreur : ${message.slice(0, 120)}`,
      '/admin/sante',
    ).catch((error) => logger.error('notifyAdminOnError', error));
  },
);
