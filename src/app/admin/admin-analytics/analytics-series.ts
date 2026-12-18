import { AnalyticsDay } from '../../core/interfaces/admin';
import { parisDay } from '../../core/services/admin-api.service';

export type DailyMetric = 'active' | 'gamesFinished' | 'signups' | 'visits';

export const DAILY_METRICS: { value: DailyMetric; label: string }[] = [
  { value: 'active', label: 'Joueurs actifs' },
  { value: 'gamesFinished', label: 'Parties terminées' },
  { value: 'signups', label: 'Inscriptions' },
  { value: 'visits', label: 'Visites' },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function sum(map: Record<string, number> | undefined): number {
  return Object.values(map ?? {}).reduce(
    (total, value) => total + (Number(value) || 0),
    0,
  );
}

export function metricOf(
  day: AnalyticsDay | undefined,
  metric: DailyMetric,
): number {
  if (!day) return 0;
  switch (metric) {
    case 'active':
      return day.events?.['active'] ?? 0;
    case 'gamesFinished':
      return day.gamesFinished ?? 0;
    case 'signups':
      return day.signups?.total ?? 0;
    case 'visits':
      return sum(day.pages);
  }
}

/** Une valeur par jour de la periode, jours sans activite compris. */
export function dailySeries(
  rows: AnalyticsDay[],
  days: number,
  metric: DailyMetric,
  now = new Date(),
): { day: string; value: number }[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return Array.from({ length: days }, (_, index) => {
    const day = parisDay(new Date(now.getTime() - (days - 1 - index) * DAY_MS));
    return { day, value: metricOf(byDay.get(day), metric) };
  });
}

export function totalOf(rows: AnalyticsDay[], metric: DailyMetric): number {
  return rows.reduce((total, row) => total + metricOf(row, metric), 0);
}
