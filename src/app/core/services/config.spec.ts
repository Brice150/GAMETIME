import { describe, expect, it, vi } from 'vitest';
import { AdConfigService, mergeAdsConfig } from './ad-config.service';
import { mergeAppConfig } from './app-config.service';
import { detectSource, landingPage } from './analytics.service';
import { byVotesThenDate } from './support.service';
import { Ticket } from '../interfaces/support';
import { AdsConfig } from '../interfaces/app-config';

const NOW = 1_800_000_000_000;

describe('mergeAppConfig', () => {
  it('vaut « aucun » sans document', () => {
    expect(mergeAppConfig(undefined, NOW)).toMatchObject({
      mode: 'none',
      banner: null,
      maintenanceEndsAt: null,
    });
  });

  it('lit une annonce et corrige un niveau inconnu', () => {
    expect(
      mergeAppConfig(
        { mode: 'banner', banner: { text: ' Salut ', level: 'rose' } },
        NOW,
      ),
    ).toMatchObject({
      mode: 'banner',
      banner: { text: 'Salut', level: 'info' },
    });
  });

  it('ignore une annonce vide', () => {
    expect(
      mergeAppConfig({ mode: 'banner', banner: { text: ' ' } }, NOW).mode,
    ).toBe('none');
  });

  it('leve une maintenance dont la fin est passee', () => {
    expect(
      mergeAppConfig({ mode: 'maintenance', maintenanceEndsAt: NOW - 1 }, NOW)
        .mode,
    ).toBe('none');
  });

  it('garde une maintenance a venir ou sans fin', () => {
    expect(
      mergeAppConfig({ mode: 'maintenance', maintenanceEndsAt: NOW + 1 }, NOW),
    ).toMatchObject({ mode: 'maintenance', maintenanceEndsAt: NOW + 1 });
    expect(
      mergeAppConfig({ mode: 'maintenance' }, NOW).maintenanceEndsAt,
    ).toBeNull();
  });
});

describe('mergeAdsConfig', () => {
  const fallback: AdsConfig = {
    enabled: false,
    client: '',
    cmp: 'google',
    slots: { home: '', ranking: '', waitingRoom: '', results: '' },
  };

  it('garde les valeurs par defaut sans document', () => {
    expect(mergeAdsConfig(null, fallback)).toBe(fallback);
  });

  it('ne reprend que les champs valides', () => {
    expect(
      mergeAdsConfig(
        {
          enabled: true,
          client: 'ca-pub-1',
          cmp: 'autre',
          slots: { home: '123', ranking: 4 },
        },
        fallback,
      ),
    ).toEqual({
      enabled: true,
      client: 'ca-pub-1',
      cmp: 'google',
      slots: { home: '123', ranking: '', waitingRoom: '', results: '' },
      updatedAt: undefined,
    });
  });
});

describe('detectSource', () => {
  const at = (path: string) => new URL(path, 'https://game.test');

  it('privilegie les parametres de campagne', () => {
    expect(
      detectSource(
        at('/?utm_source=Instagram&utm_medium=social&utm_campaign=noel'),
        '',
        'game.test',
      ),
    ).toEqual({ source: 'instagram', medium: 'social', campaign: 'noel' });
  });

  it('range une origine inconnue en campagne ou autre', () => {
    expect(
      detectSource(at('/?utm_source=flyer&utm_campaign=x'), '', 'game.test')
        .source,
    ).toBe('campaign');
    expect(detectSource(at('/?utm_source=flyer'), '', 'game.test').source).toBe(
      'other',
    );
  });

  it('reconnait un lien de room', () => {
    expect(detectSource(at('/room/abc'), '', 'game.test')).toEqual({
      source: 'room_link',
    });
  });

  it('deduit moteurs et reseaux du site precedent', () => {
    expect(
      detectSource(at('/'), 'https://www.google.fr/search', 'game.test').source,
    ).toBe('google');
    expect(detectSource(at('/'), 'https://t.co/abc', 'game.test').source).toBe(
      'x',
    );
    expect(
      detectSource(at('/'), 'https://blog.example.com/', 'game.test').source,
    ).toBe('other');
  });

  it('retient une campagne sans origine et ignore un site precedent illisible', () => {
    expect(detectSource(at('/?utm_campaign=Noel'), '', 'game.test')).toEqual({
      source: 'campaign',
      campaign: 'noel',
    });
    expect(detectSource(at('/'), 'pas une url', 'game.test').source).toBe(
      'direct',
    );
  });

  it('compte une navigation interne comme un acces direct', () => {
    expect(
      detectSource(at('/'), 'https://game.test/accueil', 'game.test').source,
    ).toBe('direct');
  });
});

describe('landingPage', () => {
  it('ne compte que les pages publiques connues', () => {
    expect(landingPage('/')).toBe('welcome');
    expect(landingPage('/room/r1')).toBe('room_link');
    expect(landingPage('/infos/cookies')).toBe('infos/cookies');
    expect(landingPage('/infos/inconnu')).toBeUndefined();
    expect(landingPage('/accueil')).toBeUndefined();
  });
});

describe('byVotesThenDate', () => {
  const ticket = (id: string, votes: number, createdAt: number) =>
    ({ id, voters: Array(votes).fill('u'), createdAt }) as Ticket;

  it('classe par votes puis par anciennete', () => {
    const sorted = [
      ticket('a', 1, 1),
      ticket('b', 3, 1),
      ticket('c', 1, 5),
    ].sort(byVotesThenDate);
    expect(sorted.map((item) => item.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('AdConfigService', () => {
  it('previent les abonnes a chaque nouvelle configuration', () => {
    const service = new AdConfigService();
    const listener = vi.fn();
    service.onChange(listener);
    service.apply({ enabled: true, slots: { home: '123' } });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(service.enabled()).toBe(true);
    expect(service.slot('home')).toBe('123');
  });
});
