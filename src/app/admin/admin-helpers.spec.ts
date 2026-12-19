import { describe, expect, it } from 'vitest';
import { PlayerRow } from '../core/interfaces/admin';
import { adsConfigErrors } from './admin-ads/admin-ads.component';
import { dailySeries, totalOf } from './admin-analytics/analytics-series';
import {
  barWidth,
  percent,
  since,
  sourceLabel,
  sumCounters,
} from './admin-format';
import { buildUtmUrl, slugify } from './admin-marketing/utm-link';
import { sortRows } from './admin-players/admin-players.component';
import {
  buildAppConfig,
  toEndsDate,
} from '../parameters/application-card/application-card.component';

const DAY = 24 * 60 * 60 * 1000;

describe('admin-format', () => {
  it('formate pourcentages, anciennetes et libelles', () => {
    expect(percent(0.1234)).toBe('12.3 %');
    expect(percent(null)).toBe('—');
    expect(since(null)).toBe('jamais');
    expect(since(1000, 1000 + 3 * DAY)).toBe('il y a 3 j');
    expect(sourceLabel('room_link')).toBe('Lien de room');
    expect(sourceLabel('inconnu')).toBe('inconnu');
  });

  it('additionne des compteurs sur plusieurs jours', () => {
    expect(sumCounters([{ a: 1, b: 2 }, undefined, { a: 4, c: 0 }])).toEqual([
      { key: 'a', value: 5 },
      { key: 'b', value: 2 },
    ]);
  });

  it('dimensionne une barre par rapport au maximum', () => {
    expect(barWidth(5, 10)).toBe('50%');
    expect(barWidth(0, 10)).toBe('2%');
    expect(barWidth(3, 0)).toBe('0%');
  });
});

describe('dailySeries', () => {
  it('complete les jours sans activite', () => {
    const now = new Date('2026-12-18T12:00:00Z');
    const series = dailySeries(
      [{ id: '2026-12-17', day: '2026-12-17', gamesFinished: 4 }],
      3,
      'gamesFinished',
      now,
    );
    expect(series).toEqual([
      { day: '2026-12-16', value: 0 },
      { day: '2026-12-17', value: 4 },
      { day: '2026-12-18', value: 0 },
    ]);
  });

  it('compte les visites sur toutes les pages', () => {
    expect(
      totalOf(
        [{ id: 'd', day: 'd', pages: { welcome: 2, room_link: 3 } }],
        'visits',
      ),
    ).toBe(5);
  });
});

describe('sortRows', () => {
  const row = (uid: string, patch: Partial<PlayerRow>) =>
    ({
      uid,
      username: uid,
      createdAt: null,
      lastPlayedAt: null,
      gamesPlayed: 0,
      medals: 0,
      ...patch,
    }) as PlayerRow;

  it('trie selon le critere choisi', () => {
    const rows = [
      row('b', { createdAt: 1, medals: 9 }),
      row('a', { createdAt: 5, medals: 1 }),
    ];
    expect(sortRows(rows, 'recent').map((r) => r.uid)).toEqual(['a', 'b']);
    expect(sortRows(rows, 'medals').map((r) => r.uid)).toEqual(['b', 'a']);
    expect(sortRows(rows, 'name').map((r) => r.uid)).toEqual(['a', 'b']);
  });
});

describe('liens de campagne', () => {
  it('normalise les valeurs', () => {
    expect(slugify('  Soirée Jeux !! ')).toBe('soiree-jeux');
  });

  it('construit l adresse avec ses parametres', () => {
    expect(
      buildUtmUrl(
        {
          landing: '/',
          source: 'instagram',
          medium: 'social',
          campaign: 'Noël 2026',
        },
        'https://game.test',
      ),
    ).toBe(
      'https://game.test/?utm_source=instagram&utm_medium=social&utm_campaign=noel-2026',
    );
  });
});

describe('adsConfigErrors', () => {
  const base = {
    enabled: false,
    client: '',
    cmp: 'google' as const,
    slots: { home: '', ranking: '', waitingRoom: '', results: '' },
  };

  it('accepte une configuration eteinte et vide', () => {
    expect(adsConfigErrors(base)).toEqual([]);
  });

  it('refuse un editeur mal forme, une activation sans editeur, un bloc non numerique', () => {
    expect(adsConfigErrors({ ...base, client: 'pub-1' })).toHaveLength(1);
    expect(adsConfigErrors({ ...base, enabled: true })).toHaveLength(1);
    expect(
      adsConfigErrors({ ...base, slots: { ...base.slots, home: 'abc' } }),
    ).toHaveLength(1);
  });
});

describe('configuration systeme', () => {
  it('ne garde que les champs du mode choisi', () => {
    expect(
      buildAppConfig('banner', ' Hello ', 'warning', new Date(2030, 0, 1, 10)),
    ).toEqual({
      mode: 'banner',
      banner: { text: 'Hello', level: 'warning' },
      maintenanceEndsAt: null,
    });
    expect(buildAppConfig('maintenance', 'x', 'info', null)).toEqual({
      mode: 'maintenance',
      banner: null,
      maintenanceEndsAt: null,
    });
  });

  it('relit une date pour le calendrier et l horloge', () => {
    const time = new Date(2030, 0, 2, 9, 5).getTime();
    expect(toEndsDate(time)?.getTime()).toBe(time);
    expect(toEndsDate(null)).toBeNull();
  });

  it('garde la date de fin dans la configuration de maintenance', () => {
    const end = new Date(2030, 0, 2, 9, 5);
    expect(
      buildAppConfig('maintenance', '', 'info', end).maintenanceEndsAt,
    ).toBe(end.getTime());
  });
});
