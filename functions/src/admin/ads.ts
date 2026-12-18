import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import { db, HOUR_MS, text } from '../shared';
import { adminRequest, audit } from './guard';

/**
 * Publicite : la configuration publique (`config/ads`, lue par
 * l'application au demarrage) et les revenus, lus dans AdSense par son API
 * de gestion avec les identifiants OAuth enregistres depuis la page
 * Publicite (`adminSecrets/adsense`, jamais lisible par un client).
 */
export const AD_SLOTS = ['home', 'ranking', 'waitingRoom', 'results'] as const;
export type AdSlot = (typeof AD_SLOTS)[number];

export interface AdsConfig {
  enabled: boolean;
  client: string;
  cmp: 'google' | 'internal';
  slots: Record<AdSlot, string>;
}

const CLIENT = /^ca-pub-\d{10,20}$/;
const SLOT = /^\d{0,20}$/;

export function parseAdsConfig(data: unknown): AdsConfig {
  const input = (data ?? {}) as Record<string, unknown>;
  const client = text(input['client'], 40);
  if (client && !CLIENT.test(client)) {
    throw new HttpsError(
      'invalid-argument',
      'Identifiant éditeur invalide (ca-pub-…)',
    );
  }
  const cmp = input['cmp'] === 'internal' ? 'internal' : 'google';
  const rawSlots = (input['slots'] ?? {}) as Record<string, unknown>;
  const slots = {} as Record<AdSlot, string>;
  for (const slot of AD_SLOTS) {
    const value = text(rawSlots[slot], 20);
    if (!SLOT.test(value)) {
      throw new HttpsError('invalid-argument', `Bloc ${slot} invalide`);
    }
    slots[slot] = value;
  }
  const enabled = input['enabled'] === true;
  if (enabled && !client) {
    throw new HttpsError(
      'invalid-argument',
      'Renseignez l’identifiant éditeur avant d’activer la publicité',
    );
  }
  return { enabled, client, cmp, slots };
}

export const adminSetAdsConfig = onCall(async (request) => {
  const uid = await adminRequest(request);
  const config = parseAdsConfig(request.data);
  await db
    .doc('config/ads')
    .set({ ...config, updatedAt: Date.now(), updatedBy: uid });
  await audit(uid, 'setAdsConfig', 'config/ads', {
    enabled: config.enabled,
    cmp: config.cmp,
  });
  return { ok: true };
});

const SECRETS_DOC = 'adminSecrets/adsense';
const CACHE_PREFIX = 'adminCache/adsense_';
const CACHE_MS = HOUR_MS;

interface AdsenseCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

/** Enregistre (ou efface, champs vides) les identifiants de l'API AdSense. */
export const adminSetAdsenseCredentials = onCall(async (request) => {
  const uid = await adminRequest(request);
  const clientId = text(request.data?.clientId, 200);
  const clientSecret = text(request.data?.clientSecret, 200);
  const refreshToken = text(request.data?.refreshToken, 600);

  if (!clientId && !clientSecret && !refreshToken) {
    await db.doc(SECRETS_DOC).delete();
    await audit(uid, 'clearAdsenseCredentials', SECRETS_DOC);
    return { configured: false };
  }
  if (!clientId || !clientSecret || !refreshToken) {
    throw new HttpsError(
      'invalid-argument',
      'Les trois identifiants sont nécessaires',
    );
  }

  // Verification immediate : un identifiant faux se voit ici, pas au
  // prochain rapport.
  await accessToken({ clientId, clientSecret, refreshToken });
  await db
    .doc(SECRETS_DOC)
    .set({ clientId, clientSecret, refreshToken, updatedAt: Date.now() });
  const caches = await db
    .collection('adminCache')
    .where('kind', '==', 'adsense')
    .get();
  await Promise.all(caches.docs.map((doc) => doc.ref.delete()));
  await audit(uid, 'setAdsenseCredentials', SECRETS_DOC);
  return { configured: true };
});

async function accessToken(credentials: AdsenseCredentials): Promise<string> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      refresh_token: credentials.refreshToken,
    }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
  };
  if (!response.ok || !body.access_token) {
    throw new HttpsError(
      'failed-precondition',
      `Connexion à AdSense refusée (${body.error ?? response.status})`,
    );
  }
  return body.access_token;
}

async function adsenseGet<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`https://adsense.googleapis.com/v2/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = (await response.json().catch(() => ({}))) as T & {
    error?: { message?: string };
  };
  if (!response.ok) {
    logger.error('adsense', response.status, body.error?.message);
    throw new HttpsError(
      'unavailable',
      `AdSense a répondu ${response.status} : ${body.error?.message ?? ''}`.trim(),
    );
  }
  return body;
}

interface ReportResponse {
  headers?: { name: string; currencyCode?: string }[];
  rows?: { cells: { value?: string }[] }[];
  totals?: { cells: { value?: string }[] };
}

export interface ReportTable {
  currency: string | null;
  columns: string[];
  rows: Record<string, string | number>[];
  totals: Record<string, string | number>;
}

/** Les cellules AdSense sont des textes : les mesures repassent en nombres. */
export function toTable(
  report: ReportResponse,
  dimension: string,
): ReportTable {
  const headers = report.headers ?? [];
  const columns = headers.map((header) => header.name);
  const read = (cells: { value?: string }[] = []) =>
    Object.fromEntries(
      columns.map((name, index) => {
        const value = cells[index]?.value ?? '';
        return [name, name === dimension ? value : Number(value) || 0];
      }),
    );
  return {
    currency:
      headers.find((header) => header.currencyCode)?.currencyCode ?? null,
    columns,
    rows: (report.rows ?? []).map((row) => read(row.cells)),
    totals: read(report.totals?.cells),
  };
}

function dateParams(prefix: string, date: Date): string {
  return [
    `${prefix}.year=${date.getUTCFullYear()}`,
    `${prefix}.month=${date.getUTCMonth() + 1}`,
    `${prefix}.day=${date.getUTCDate()}`,
  ].join('&');
}

const METRICS = [
  'ESTIMATED_EARNINGS',
  'PAGE_VIEWS',
  'IMPRESSIONS',
  'CLICKS',
  'IMPRESSIONS_CTR',
  'PAGE_VIEWS_RPM',
];

/**
 * Revenus et audience publicitaire sur les `days` derniers jours, par jour
 * et par bloc d'annonces. Mis en cache une heure : AdSense ne publie de
 * toute facon ses estimations qu'avec quelques heures de retard.
 */
export const adminAdsReport = onCall(async (request) => {
  await adminRequest(request);
  const days = [7, 30, 90].includes(Number(request.data?.days))
    ? Number(request.data?.days)
    : 30;
  const refresh = request.data?.refresh === true;

  const secrets = await db.doc(SECRETS_DOC).get();
  if (!secrets.exists) {
    return { configured: false };
  }

  const cacheRef = db.doc(`${CACHE_PREFIX}${days}`);
  if (!refresh) {
    const cached = await cacheRef.get();
    if (cached.exists && Date.now() - Number(cached.get('at')) < CACHE_MS) {
      return { configured: true, ...cached.get('report') };
    }
  }

  const token = await accessToken(secrets.data() as AdsenseCredentials);
  const accounts = await adsenseGet<{ accounts?: { name: string }[] }>(
    'accounts',
    token,
  );
  const account = accounts.accounts?.[0]?.name;
  if (!account) {
    throw new HttpsError('not-found', 'Aucun compte AdSense pour ces accès');
  }

  const end = new Date();
  const start = new Date(end.getTime() - (days - 1) * 24 * HOUR_MS);
  const range = `dateRange=CUSTOM&${dateParams('startDate', start)}&${dateParams('endDate', end)}`;
  const metrics = METRICS.map((metric) => `metrics=${metric}`).join('&');
  const base = `${account}/reports:generate?${range}&${metrics}&reportingTimeZone=ACCOUNT_TIME_ZONE`;

  const [byDay, byUnit] = await Promise.all([
    adsenseGet<ReportResponse>(
      `${base}&dimensions=DATE&orderBy=%2BDATE`,
      token,
    ),
    adsenseGet<ReportResponse>(
      `${base}&dimensions=AD_UNIT_NAME&orderBy=-ESTIMATED_EARNINGS`,
      token,
    ),
  ]);

  const report = {
    account,
    days,
    generatedAt: Date.now(),
    byDay: toTable(byDay, 'DATE'),
    byUnit: toTable(byUnit, 'AD_UNIT_NAME'),
  };
  await cacheRef.set({ kind: 'adsense', at: Date.now(), report });

  return { configured: true, ...report };
});

/**
 * Le fichier ads.txt suit la configuration de l'admin : activer la publicite
 * ne demande ni modification du depot ni redeploiement. Sans editeur, il ne
 * declare aucun vendeur.
 */
export function buildAdsTxt(client: string | null | undefined): string {
  const lines = [
    "# ads.txt — vendeurs autorisés à vendre l'inventaire publicitaire de Game Time.",
  ];
  const match = /^ca-(pub-\d{10,20})$/.exec(client ?? '');
  if (match) {
    lines.push(`google.com, ${match[1]}, DIRECT, f08c47fec0942fa0`);
  } else {
    lines.push('# Aucune publicité diffusée pour le moment.');
  }
  return `${lines.join('\n')}\n`;
}

export const adsTxt = onRequest(async (_request, response) => {
  let client: string | null = null;
  try {
    const snapshot = await db.doc('config/ads').get();
    const data = snapshot.data();
    // L'editeur est declare des qu'il est renseigne, meme publicite eteinte :
    // AdSense verifie ads.txt avant d'approuver le site.
    client = typeof data?.['client'] === 'string' ? data['client'] : null;
  } catch (error) {
    logger.error('adsTxt', error);
  }
  response
    .set('Cache-Control', 'public, max-age=300, s-maxage=3600')
    .type('text/plain; charset=utf-8')
    .send(buildAdsTxt(client));
});
