import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { auth, db, requireUid, text } from '../shared';
import {
  ADMIN_CONFIG_DOC,
  adminEmail,
  adminRequest,
  audit,
  rememberAdminEmail,
} from './guard';

async function setAdminClaim(uid: string, admin: boolean): Promise<void> {
  const user = await auth.getUser(uid);
  const claims = { ...(user.customClaims ?? {}) };

  if (admin) {
    claims['admin'] = true;
  } else {
    delete claims['admin'];
  }

  await auth.setCustomUserClaims(uid, claims);
}

/** `isAdmin` de la fiche : il ne sert qu'a afficher le lien Admin. */
async function setAdminPlayer(uid: string, admin: boolean): Promise<void> {
  const players = await db
    .collection('players')
    .where('userId', '==', uid)
    .get();
  await Promise.all(
    players.docs.map((doc) => doc.ref.update({ isAdmin: admin })),
  );
}

/**
 * Aligne le droit d'administration sur l'email designe (`config/admin`, ou
 * le compte d'origine) : appele par l'application quand le jeton et la fiche
 * ne sont pas d'accord. Le client doit ensuite rafraichir son jeton.
 */
export const syncAdminClaim = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const email = String(request.auth?.token.email ?? '').toLowerCase();
  const expected = (await adminEmail()).toLowerCase();
  const isAdmin = !!email && email === expected;
  const hasClaim = request.auth?.token['admin'] === true;

  if (isAdmin !== hasClaim) {
    await setAdminClaim(uid, isAdmin);
  }
  await setAdminPlayer(uid, isAdmin);

  return { admin: isAdmin, changed: isAdmin !== hasClaim };
});

/**
 * Transmet l'administration a un autre compte Google ou GitHub. L'ancien
 * perd son droit au meme moment.
 */
export const transferAdmin = onCall(async (request) => {
  const callerUid = await adminRequest(request);
  const email = text(request.data?.email, 254).toLowerCase();
  const target = email
    ? await auth.getUserByEmail(email).catch(() => null)
    : null;
  if (!target || !target.providerData.length) {
    throw new HttpsError(
      'failed-precondition',
      'Aucun compte Google ou GitHub avec cet email',
    );
  }

  await setAdminClaim(target.uid, true);
  await setAdminPlayer(target.uid, true);

  if (target.uid !== callerUid) {
    await setAdminClaim(callerUid, false);
    await setAdminPlayer(callerUid, false);
  }

  const previousEmail = await adminEmail();
  await db.doc(ADMIN_CONFIG_DOC).set({
    email,
    uid: target.uid,
    previousEmail,
    updatedAt: FieldValue.serverTimestamp(),
  });
  rememberAdminEmail(email);
  await audit(callerUid, 'transferAdmin', target.uid, { email });

  return { email };
});

const MODES = ['none', 'banner', 'maintenance'];
const BANNER_LEVELS = ['info', 'warning', 'danger'];

export interface AppConfig {
  mode: string;
  banner: { text: string; level: string } | null;
  maintenanceEndsAt: number | null;
}

function optionalTime(value: unknown, now: number): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const time = Number(value);
  if (!Number.isFinite(time) || time <= now) {
    throw new HttpsError(
      'invalid-argument',
      'La fin de la maintenance doit être dans le futur',
    );
  }
  return time;
}

/** Un seul choix a la fois : rien, une banniere d'annonce ou la maintenance. */
export function parseAppConfig(data: unknown, now = Date.now()): AppConfig {
  const input = (data ?? {}) as Record<string, unknown>;
  const mode = String(input['mode'] ?? 'none');
  if (!MODES.includes(mode)) {
    throw new HttpsError('invalid-argument', 'Mode invalide');
  }

  if (mode === 'banner') {
    const banner = (input['banner'] ?? {}) as Record<string, unknown>;
    const bannerText = text(banner['text'], 280);
    if (!bannerText) {
      throw new HttpsError('invalid-argument', 'Texte de la bannière requis');
    }
    const level = String(banner['level'] ?? 'info');
    if (!BANNER_LEVELS.includes(level)) {
      throw new HttpsError('invalid-argument', 'Niveau invalide');
    }
    return {
      mode,
      banner: { text: bannerText, level },
      maintenanceEndsAt: null,
    };
  }

  return {
    mode,
    banner: null,
    maintenanceEndsAt:
      mode === 'maintenance'
        ? optionalTime(input['maintenanceEndsAt'], now)
        : null,
  };
}

export const adminSetAppConfig = onCall(async (request) => {
  const uid = await adminRequest(request);
  const config = parseAppConfig(request.data);
  // set sans merge : le document ne garde que les champs du mode choisi.
  await db
    .doc('config/app')
    .set({ ...config, updatedAt: Date.now(), updatedBy: uid });
  await audit(uid, 'setAppConfig', 'config/app', { mode: config.mode });
  return { ok: true };
});
