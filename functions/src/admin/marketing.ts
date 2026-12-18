import { onCall } from 'firebase-functions/v2/https';
import { DAY_MS, db, toMillis } from '../shared';
import { adminRequest } from './guard';

export interface CohortRow {
  key: string;
  signups: number;
  /** Comptes qui ont termine au moins une partie. */
  activated: number;
  /** Comptes qui jouaient encore une semaine apres leur inscription. */
  retained: number;
  /** Comptes qui ont joue ces 30 derniers jours. */
  active: number;
}

export interface AcquisitionInput {
  source: string;
  campaign?: string;
  provider?: string;
  createdAt: number;
  firstGameAt?: number;
  lastPlayedAt?: number | null;
}

function emptyRow(key: string): CohortRow {
  return { key, signups: 0, activated: 0, retained: 0, active: 0 };
}

/** Regroupe les inscriptions et ce qu'elles sont devenues. */
export function buildCohorts(
  items: AcquisitionInput[],
  keyOf: (item: AcquisitionInput) => string | undefined,
  now = Date.now(),
): CohortRow[] {
  const rows = new Map<string, CohortRow>();
  for (const item of items) {
    const key = keyOf(item);
    if (!key) continue;
    const row = rows.get(key) ?? emptyRow(key);
    row.signups += 1;
    if (item.firstGameAt) row.activated += 1;
    if (item.lastPlayedAt && item.lastPlayedAt >= item.createdAt + 7 * DAY_MS) {
      row.retained += 1;
    }
    if (item.lastPlayedAt && now - item.lastPlayedAt <= 30 * DAY_MS) {
      row.active += 1;
    }
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.signups - a.signups);
}

/**
 * Ce que deviennent les comptes selon leur origine : premiere partie,
 * retour apres une semaine, activite recente.
 */
export const adminMarketingStats = onCall(async (request) => {
  await adminRequest(request);

  const [acquisitions, players] = await Promise.all([
    db.collection('acquisitions').get(),
    db.collection('players').get(),
  ]);
  const lastPlayed = new Map(
    players.docs.map((doc) => [
      String(doc.get('userId') ?? ''),
      toMillis(doc.get('lastPlayedAt')),
    ]),
  );

  const items: AcquisitionInput[] = acquisitions.docs.map((doc) => ({
    source: String(doc.get('source') ?? 'direct'),
    campaign: doc.get('campaign') ?? undefined,
    provider: doc.get('provider') ?? undefined,
    createdAt: Number(doc.get('createdAt')) || 0,
    firstGameAt: Number(doc.get('firstGameAt')) || undefined,
    lastPlayedAt: lastPlayed.get(doc.id) ?? null,
  }));

  return {
    total: items.length,
    bySource: buildCohorts(items, (item) => item.source),
    byCampaign: buildCohorts(items, (item) => item.campaign),
    byProvider: buildCohorts(items, (item) => item.provider),
  };
});
