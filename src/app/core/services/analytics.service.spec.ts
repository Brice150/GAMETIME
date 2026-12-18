import { DOCUMENT, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Functions } from '@angular/fire/functions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsService } from './analytics.service';

const callable = vi.fn<(data: unknown) => Promise<{ data: object }>>(() =>
  Promise.resolve({ data: {} }),
);
const names: string[] = [];

vi.mock('@angular/fire/functions', () => ({
  Functions: class {},
  httpsCallable: (_functions: unknown, name: string) => {
    names.push(name);
    return callable;
  },
}));

describe('AnalyticsService', () => {
  function build(
    href = 'https://game.test/',
    referrer = '',
    options: { server?: boolean; functions?: boolean } = {},
  ): AnalyticsService {
    const url = new URL(href);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PLATFORM_ID,
          useValue: options.server ? 'server' : 'browser',
        },
        ...(options.functions === false
          ? []
          : [{ provide: Functions, useValue: {} }]),
        {
          provide: DOCUMENT,
          useValue: {
            location: { href, hostname: url.hostname },
            referrer,
          },
        },
      ],
    });
    return TestBed.inject(AnalyticsService);
  }

  const sent = () => callable.mock.calls.map((call) => call[0]);

  beforeEach(() => {
    callable.mockClear();
    names.length = 0;
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('retient l origine et compte la page d arrivee une seule fois', () => {
    const service = build(
      'https://game.test/?utm_source=tiktok&utm_campaign=noel',
    );
    service.startVisit();
    service.startVisit();

    expect(service.storedAttribution()).toEqual({
      source: 'tiktok',
      campaign: 'noel',
      landing: 'welcome',
    });
    expect(names).toEqual(['trackAnalytics']);
    expect(sent()).toEqual([{ page: 'welcome', referrer: 'tiktok' }]);
  });

  it('garde l origine de la premiere visite', () => {
    localStorage.setItem('attribution', JSON.stringify({ source: 'google' }));
    const service = build('https://game.test/accueil');
    service.startVisit();

    expect(service.storedAttribution()).toEqual({ source: 'google' });
    // Page privee : rien n'est compte.
    expect(callable).not.toHaveBeenCalled();
  });

  it('ignore une origine stockee illisible', () => {
    const service = build();
    localStorage.setItem('attribution', '{oups');
    expect(service.storedAttribution()).toBeNull();
    localStorage.setItem('attribution', JSON.stringify({ source: 3 }));
    expect(service.storedAttribution()).toBeNull();
  });

  it('envoie un evenement, avec le jeu s il y en a un', () => {
    const service = build();
    service.track('room_created');
    service.track('game_restarted', 'motus');
    expect(sent()).toEqual([
      { event: 'room_created' },
      { event: 'game_restarted', game: 'motus' },
    ]);
  });

  it('ne compte un joueur actif qu une fois par jour', () => {
    const service = build();
    service.trackActiveDay();
    service.trackActiveDay();
    expect(sent()).toEqual([{ event: 'active' }]);
  });

  it('transmet l origine retenue a l inscription', () => {
    const service = build();
    service.recordSignup();
    localStorage.setItem('attribution', JSON.stringify({ source: 'qr' }));
    service.recordSignup();
    expect(names).toEqual(['recordSignup', 'recordSignup']);
    expect(sent()).toEqual([
      { attribution: { source: 'direct' } },
      { attribution: { source: 'qr' } },
    ]);
  });

  it('ne fait rien au prerendu', () => {
    const service = build('https://game.test/', '', { server: true });
    service.startVisit();
    service.track('active');
    service.trackActiveDay();
    service.recordSignup();
    expect(callable).not.toHaveBeenCalled();
  });

  it('perd la mesure sans bruit quand les fonctions manquent ou echouent', async () => {
    const missing = build('https://game.test/', '', { functions: false });
    missing.track('active');
    expect(callable).not.toHaveBeenCalled();
    TestBed.resetTestingModule();

    callable.mockRejectedValueOnce(new Error('hors ligne'));
    const failing = build();
    failing.track('active');
    await Promise.resolve();
    expect(callable).toHaveBeenCalledTimes(1);

    callable.mockImplementationOnce(() => {
      throw new Error('indisponible');
    });
    expect(() => failing.track('active')).not.toThrow();
  });

  it('se passe du stockage local quand il est bloque', () => {
    const service = build();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloque');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloque');
    });
    expect(service.storedAttribution()).toBeNull();
    expect(() => service.trackActiveDay()).not.toThrow();
  });
});
