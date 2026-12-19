import { describe, expect, it, vi } from 'vitest';

// Les modules testes importent `shared`, qui ouvre Firebase : seules leurs
// fonctions pures sont verifiees ici, sans aucun appel reseau.
vi.mock('firebase-admin/app', () => ({ initializeApp: vi.fn() }));
vi.mock('firebase-admin/auth', () => ({ getAuth: vi.fn(() => ({})) }));
vi.mock('firebase-admin/messaging', () => ({ getMessaging: vi.fn() }));
vi.mock('firebase-admin/firestore', () => ({
  getFirestore: vi.fn(() => ({})),
  FieldValue: {
    increment: vi.fn((value: number) => ({ increment: value })),
    serverTimestamp: vi.fn(),
  },
  Timestamp: class {},
}));

import {
  finishedGameProgress,
  mergeProgress,
  migratedPlayer,
  nextStreak,
} from './achievements';
import { buildAdsTxt, parseAdsConfig, toTable } from './admin/ads';
import { buildCohorts } from './admin/marketing';
import { providerOf } from './admin/players';
import { parseAppConfig } from './admin/system';
import { counterKey, sanitizeAttribution } from './analytics';
import { findInappropriate } from './moderation';

const DAY = 24 * 60 * 60 * 1000;

describe('parseAppConfig', () => {
  it('ne garde que le texte et le niveau d une banniere', () => {
    expect(
      parseAppConfig({
        mode: 'banner',
        banner: { text: '  Nouveau jeu !  ', level: 'warning' },
        maintenanceEndsAt: 123,
      }),
    ).toEqual({
      mode: 'banner',
      banner: { text: 'Nouveau jeu !', level: 'warning' },
      maintenanceEndsAt: null,
    });
  });

  it('refuse une banniere vide ou un niveau inconnu', () => {
    expect(() =>
      parseAppConfig({ mode: 'banner', banner: { text: ' ' } }),
    ).toThrow();
    expect(() =>
      parseAppConfig({ mode: 'banner', banner: { text: 'a', level: 'x' } }),
    ).toThrow();
  });

  it('accepte une maintenance sans fin ou avec une fin future', () => {
    expect(parseAppConfig({ mode: 'maintenance' }, 1000)).toEqual({
      mode: 'maintenance',
      banner: null,
      maintenanceEndsAt: null,
    });
    expect(
      parseAppConfig({ mode: 'maintenance', maintenanceEndsAt: 5000 }, 1000)
        .maintenanceEndsAt,
    ).toBe(5000);
  });

  it('refuse une fin de maintenance passee et un mode inconnu', () => {
    expect(() =>
      parseAppConfig({ mode: 'maintenance', maintenanceEndsAt: 500 }, 1000),
    ).toThrow();
    expect(() => parseAppConfig({ mode: 'panne' })).toThrow();
  });
});

describe('parseAdsConfig', () => {
  it('normalise la configuration publicitaire', () => {
    expect(
      parseAdsConfig({
        enabled: true,
        client: 'ca-pub-1234567890123456',
        cmp: 'autre',
        slots: { home: '111', ranking: ' 222 ' },
      }),
    ).toEqual({
      enabled: true,
      client: 'ca-pub-1234567890123456',
      cmp: 'google',
      slots: { home: '111', ranking: '222', waitingRoom: '', results: '' },
    });
  });

  it('refuse un identifiant editeur ou un bloc mal forme', () => {
    expect(() => parseAdsConfig({ client: 'pub-12' })).toThrow();
    expect(() => parseAdsConfig({ slots: { home: 'abc' } })).toThrow();
  });

  it('refuse d activer la publicite sans identifiant editeur', () => {
    expect(() => parseAdsConfig({ enabled: true })).toThrow();
    expect(parseAdsConfig({ enabled: false }).enabled).toBe(false);
  });
});

describe('toTable', () => {
  it('convertit les mesures AdSense en nombres', () => {
    const table = toTable(
      {
        headers: [
          { name: 'DATE' },
          { name: 'ESTIMATED_EARNINGS', currencyCode: 'EUR' },
          { name: 'CLICKS' },
        ],
        rows: [{ cells: [{ value: '2026-12-01' }, { value: '1.25' }, {}] }],
        totals: { cells: [{}, { value: '1.25' }, { value: '3' }] },
      },
      'DATE',
    );

    expect(table.currency).toBe('EUR');
    expect(table.rows).toEqual([
      { DATE: '2026-12-01', ESTIMATED_EARNINGS: 1.25, CLICKS: 0 },
    ]);
    expect(table.totals).toEqual({
      DATE: '',
      ESTIMATED_EARNINGS: 1.25,
      CLICKS: 3,
    });
  });

  it('supporte un rapport vide', () => {
    expect(toTable({}, 'DATE')).toEqual({
      currency: null,
      columns: [],
      rows: [],
      totals: {},
    });
  });
});

describe('buildCohorts', () => {
  it('compte inscriptions, activations, retours et activite recente', () => {
    const now = 100 * DAY;
    const rows = buildCohorts(
      [
        {
          source: 'google',
          createdAt: 10 * DAY,
          firstGameAt: 10 * DAY,
          lastPlayedAt: 99 * DAY,
        },
        {
          source: 'google',
          createdAt: 10 * DAY,
          firstGameAt: 11 * DAY,
          lastPlayedAt: 12 * DAY,
        },
        { source: 'google', createdAt: 10 * DAY },
        {
          source: 'qr',
          createdAt: 90 * DAY,
          firstGameAt: 90 * DAY,
          lastPlayedAt: 90 * DAY,
        },
      ],
      (item) => item.source,
      now,
    );

    expect(rows).toEqual([
      { key: 'google', signups: 3, activated: 2, retained: 1, active: 1 },
      { key: 'qr', signups: 1, activated: 1, retained: 0, active: 1 },
    ]);
  });

  it('ignore les comptes sans cle de regroupement', () => {
    expect(
      buildCohorts(
        [{ source: 'direct', createdAt: 0 }],
        (item) => item.campaign,
      ),
    ).toEqual([]);
  });
});

describe('sanitizeAttribution', () => {
  it('garde les valeurs connues ou bornees', () => {
    expect(
      sanitizeAttribution({
        source: 'qr',
        medium: 'Affiche',
        campaign: 'Salon-2027',
        landing: 'welcome',
      }),
    ).toEqual({
      source: 'qr',
      medium: 'affiche',
      campaign: 'salon-2027',
      landing: 'welcome',
    });
  });

  it('remplace une origine inconnue par direct et retire le reste', () => {
    expect(
      sanitizeAttribution({
        source: 'evil.com',
        campaign: '<script>',
        landing: 'admin',
      }),
    ).toEqual({ source: 'direct' });
    expect(sanitizeAttribution(null)).toEqual({ source: 'direct' });
  });

  it('rend des cles de compteur sans point ni barre oblique', () => {
    expect(counterKey('infos/cgu.v2')).toBe('infos_cgu_v2');
  });
});

describe('providerOf', () => {
  it('reconnait le mode de connexion du compte', () => {
    expect(providerOf({ providerData: [] })).toBe('guest');
    expect(
      providerOf({ providerData: [{ providerId: 'google.com' }] } as never),
    ).toBe('google');
    expect(
      providerOf({ providerData: [{ providerId: 'github.com' }] } as never),
    ).toBe('github');
    expect(
      providerOf({ providerData: [{ providerId: 'password' }] } as never),
    ).toBe('email');
    expect(
      providerOf({ providerData: [{ providerId: 'apple.com' }] } as never),
    ).toBe('other');
  });
});

describe('findInappropriate', () => {
  it('repere les termes interdits, meme deguises', () => {
    expect(findInappropriate('Quel c0nnard')).not.toBeNull();
    expect(findInappropriate('Ajoutez un jeu de capitales')).toBeNull();
  });
});

describe('buildAdsTxt', () => {
  it('declare l editeur AdSense sans le prefixe ca-', () => {
    expect(buildAdsTxt('ca-pub-1234567890123456')).toContain(
      'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0',
    );
  });

  it('ne declare aucun vendeur sans editeur valide', () => {
    expect(buildAdsTxt(null)).not.toContain('google.com');
    expect(buildAdsTxt('pub-123')).not.toContain('google.com');
  });
});

describe('succes', () => {
  it('compte les jours d affilee', () => {
    expect(nextStreak(undefined, '2026-12-19', 0)).toBe(1);
    expect(nextStreak('2026-12-19', '2026-12-19', 4)).toBe(4);
    expect(nextStreak('2026-12-19', '2026-12-19', 0)).toBe(1);
    expect(nextStreak('2026-12-18', '2026-12-19', 4)).toBe(5);
    expect(nextStreak('2026-12-31', '2027-01-01', 2)).toBe(3);
    expect(nextStreak('2026-12-10', '2026-12-19', 9)).toBe(1);
  });

  it('compte les parties parfaites et a plusieurs', () => {
    expect(finishedGameProgress([true, true], 2)).toEqual({
      'progress.perfectGames': { increment: 1 },
      'progress.multiplayerGames': { increment: 1 },
    });
    expect(finishedGameProgress([true, false], 1)).toEqual({});
    expect(finishedGameProgress([], 1)).toEqual({});
  });

  it('garde le meilleur des deux comptes a la liaison d un invite', () => {
    expect(
      mergeProgress(
        { perfectGames: 3, streak: 1, bestStreak: 'x' },
        { perfectGames: 1, multiplayerGames: 2, bestStreak: 5 },
      ),
    ).toEqual({
      perfectGames: 3,
      multiplayerGames: 2,
      streak: 1,
      bestStreak: 5,
    });
    expect(mergeProgress(null, undefined)).toEqual({
      perfectGames: 0,
      multiplayerGames: 0,
      streak: 0,
      bestStreak: 0,
    });
  });

  it('oublie les anciens paliers sans toucher aux medailles', () => {
    expect(
      migratedPlayer({
        stats: [
          { gameName: 'motus', medalsNumber: 120, lastSuccessRetrieved: 100 },
          { gameName: 'drapeaux' },
        ],
      }),
    ).toEqual({
      stats: [
        { gameName: 'motus', medalsNumber: 120 },
        { gameName: 'drapeaux', medalsNumber: 0 },
      ],
      progress: {
        perfectGames: 0,
        multiplayerGames: 0,
        streak: 0,
        bestStreak: 0,
      },
    });
    expect(
      migratedPlayer({
        stats: [{ gameName: 'motus', medalsNumber: 3 }],
        progress: { perfectGames: 2 },
      }),
    ).toBeNull();
    expect(migratedPlayer({ progress: {} })).toBeNull();
  });
});
