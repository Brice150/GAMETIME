import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError } from 'firebase-functions/v2/https';
import { auth, db, enforceRateLimit, sendPushToUser } from '../shared';

/**
 * Compte administrateur tant que `config/admin` n'existe pas : c'est lui qui
 * recoit le droit au premier lancement, puis peut le transmettre depuis
 * Admin > Système.
 */
export const BOOTSTRAP_ADMIN_EMAIL = 'lecomte.digitalsolutions@gmail.com';

export const ADMIN_CONFIG_DOC = 'config/admin';

export const ADMIN_RATE_LIMIT = 60;
export const ADMIN_RATE_WINDOW_MS = 60 * 1000;

let cachedAdminEmail: string | null = null;

export async function adminEmail(): Promise<string> {
  if (cachedAdminEmail) {
    return cachedAdminEmail;
  }
  const snapshot = await db.doc(ADMIN_CONFIG_DOC).get();
  const email = snapshot.get('email');
  cachedAdminEmail =
    typeof email === 'string' && email ? email : BOOTSTRAP_ADMIN_EMAIL;
  return cachedAdminEmail;
}

export function rememberAdminEmail(email: string): void {
  cachedAdminEmail = email;
}

/** Compte de l'admin, pour lui envoyer une notification. */
export async function adminUid(): Promise<string | null> {
  const snapshot = await db.doc(ADMIN_CONFIG_DOC).get();
  const uid = snapshot.get('uid');
  if (typeof uid === 'string' && uid) {
    return uid;
  }
  const user = await auth.getUserByEmail(await adminEmail()).catch(() => null);
  return user?.uid ?? null;
}

export async function notifyAdmin(body: string, link: string): Promise<void> {
  const uid = await adminUid();
  if (uid) {
    await sendPushToUser(uid, body, link);
  }
}

export function assertAdmin(request: Pick<CallableRequest, 'auth'>): string {
  if (!request.auth || request.auth.token['admin'] !== true) {
    throw new HttpsError('permission-denied', 'Réservé à l’administrateur');
  }
  return request.auth.uid;
}

export async function adminRequest(
  request: Pick<CallableRequest, 'auth'>,
): Promise<string> {
  const uid = assertAdmin(request);
  await enforceRateLimit(
    `admin_${uid}`,
    ADMIN_RATE_LIMIT,
    ADMIN_RATE_WINDOW_MS,
  );
  return uid;
}

/** Journal des actions de l'admin, lisible dans Admin > Système. */
export async function audit(
  uid: string,
  action: string,
  target: string | null,
  params: Record<string, unknown> = {},
): Promise<void> {
  await db.collection('adminAudit').add({
    uid,
    action,
    target,
    params: JSON.parse(JSON.stringify(params)),
    createdAt: FieldValue.serverTimestamp(),
  });
}

export function requiredText(value: unknown, max = 500): string {
  const result = typeof value === 'string' ? value.trim().slice(0, max) : '';
  if (!result) {
    throw new HttpsError('invalid-argument', 'Champ manquant');
  }
  return result;
}
