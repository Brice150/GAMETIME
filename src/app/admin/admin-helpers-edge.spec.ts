import { describe, expect, it } from 'vitest';
import { AnalyticsDay } from '../core/interfaces/admin';
import { ErrorLog } from '../core/services/admin-api.service';
import { metricOf, totalOf } from './admin-analytics/analytics-series';
import {
  barWidth,
  callableMessage,
  count,
  dateTime,
  gameIcon,
  gameLabel,
  money,
  percent,
  ratio,
  shortDate,
  since,
  sourceLabel,
  sumCounters,
} from './admin-format';
import { groupErrors } from './admin-health/error-groups';
import { buildUtmUrl } from './admin-marketing/utm-link';

describe('admin-format, cas limites', () => {
  const now = 1_000_000_000_000;

  it('affiche un tiret pour une date absente', () => {
    expect(shortDate(null)).toBe('—');
    expect(dateTime(undefined)).toBe('—');
    expect(shortDate(now)).toContain('2001');
    expect(dateTime(new Date(now))).toBeTruthy();
  });

  it('decrit chaque ordre de grandeur d anciennete', () => {
    expect(since(null, now)).toBe('jamais');
    expect(since(now, now)).toBe('à l’instant');
    expect(since(now - 5 * 60000, now)).toBe('il y a 5 min');
    expect(since(now - 3 * 3600000, now)).toBe('il y a 3 h');
    expect(since(now - 10 * 86400000, now)).toBe('il y a 10 j');
    expect(since(now - 120 * 86400000, now)).toBe('il y a 4 mois');
    expect(since(now - 1)).toBeTruthy();
  });

  it('formate nombres, ratios et montants', () => {
    expect(count(undefined)).toBe('0');
    expect(percent(null)).toBe('—');
    expect(percent(undefined)).toBe('—');
    expect(percent(Infinity)).toBe('—');
    expect(ratio(1, 0)).toBeNull();
    expect(ratio(1, 4)).toBe(0.25);
    expect(money(null, null)).toContain('€');
    expect(money('abc', 'USD')).toContain('$');
    expect(money('12.5', 'EUR')).toContain('12,50');
  });

  it('nomme jeux, origines et erreurs', () => {
    expect(gameLabel('')).toBe('Non choisi');
    expect(gameLabel('inconnu')).toBe('inconnu');
    expect(gameIcon(null)).toBe('bx bxs-joystick');
    expect(gameIcon('inconnu')).toBe('bx bxs-joystick');
    expect(sourceLabel(null)).toBe('—');
    expect(sourceLabel('autre-site')).toBe('autre-site');
    expect(callableMessage(new Error('Refus'))).toBe('Refus');
    expect(callableMessage({ message: '' })).toBe('Action impossible');
    expect(callableMessage('texte')).toBe('Action impossible');
    expect(callableMessage(null)).toBe('Action impossible');
  });

  it('ignore les compteurs absents ou non numeriques', () => {
    expect(
      sumCounters([undefined, { a: Number('x'), b: 2 }, { b: 1 }]),
    ).toEqual([{ key: 'b', value: 3 }]);
    expect(barWidth(5, 0)).toBe('0%');
    expect(barWidth(0, 100)).toBe('2%');
  });
});

describe('analytics-series, cas limites', () => {
  it('vaut zero pour un jour ou un compteur absent', () => {
    expect(metricOf(undefined, 'active')).toBe(0);
    const empty = { day: '2026-01-01' } as AnalyticsDay;
    expect(metricOf(empty, 'active')).toBe(0);
    expect(metricOf(empty, 'gamesFinished')).toBe(0);
    expect(metricOf(empty, 'signups')).toBe(0);
    expect(metricOf(empty, 'visits')).toBe(0);
    const full = {
      day: '2026-01-02',
      events: { active: 3 },
      gamesFinished: 4,
      signups: { total: 2 },
      pages: { welcome: 5, room_link: Number('x') },
    } as unknown as AnalyticsDay;
    expect(totalOf([empty, full], 'active')).toBe(3);
    expect(metricOf(full, 'visits')).toBe(5);
  });
});

describe('groupErrors, cas limites', () => {
  const at = (time: number) => ({ toDate: () => new Date(time) });

  it('garde la date la plus ancienne et une adresse illisible tronquee', () => {
    const logs = [
      { id: '1', message: '', url: 'pas une url', createdAt: at(30) },
      { id: '2', message: '', createdAt: at(10) },
      { id: '3', message: '' },
      { id: '4', message: '', url: 'pas une url', createdAt: at(20) },
    ] as ErrorLog[];
    const [group] = groupErrors(logs);
    expect(group).toMatchObject({
      message: 'Erreur sans message',
      count: 4,
      users: 0,
      firstAt: 10,
      lastAt: 30,
      urls: ['pas une url'],
    });
  });

  it('accepte un premier journal sans date', () => {
    const logs = [
      { id: '1', message: 'A' },
      { id: '2', message: 'A', createdAt: at(5) },
      { id: '3', message: 'B', createdAt: at(9) },
    ] as ErrorLog[];
    const groups = groupErrors(logs);
    expect(groups[0]).toMatchObject({ message: 'B' });
    expect(groups[1]).toMatchObject({ firstAt: 5, lastAt: 5 });
  });
});

describe('buildUtmUrl, cas limites', () => {
  it('revient a l accueil pour une page mal formee et omet les champs vides', () => {
    expect(
      buildUtmUrl({
        landing: 'cgu',
        source: 'Insta',
        medium: '',
        campaign: '',
      }),
    ).toBe('https://game-time-64133.web.app/?utm_source=insta');
  });
});
