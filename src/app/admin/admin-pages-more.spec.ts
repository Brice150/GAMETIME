import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../testing/test-providers';
import { MarketingStats } from '../core/interfaces/admin';
import { AdminApiService, ErrorLog } from '../core/services/admin-api.service';
import { AppConfigService } from '../core/services/app-config.service';
import { ToastrHelperService } from '../core/services/toastr-helper.service';
import { AdminAnalyticsComponent } from './admin-analytics/admin-analytics.component';
import { AdminHealthComponent } from './admin-health/admin-health.component';
import { AdminMarketingComponent } from './admin-marketing/admin-marketing.component';
import { AdminPlayersComponent } from './admin-players/admin-players.component';
import { ApplicationCardComponent } from '../parameters/application-card/application-card.component';
import { TransferCardComponent } from '../parameters/transfer-card/transfer-card.component';

const toastr = { info: vi.fn(), error: vi.fn(), handleError: vi.fn() };

async function render<T>(
  component: Type<T>,
  api: Record<string, unknown> = {},
  extra: unknown[] = [],
) {
  await TestBed.configureTestingModule({
    imports: [component],
    providers: appTestProviders([
      override(ToastrHelperService, toastr),
      override(AdminApiService, api),
      ...(extra as never[]),
    ]),
  }).compileComponents();
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

function answer(dialog: MatDialog, value: unknown) {
  return vi
    .spyOn(dialog, 'open')
    .mockReturnValue({ afterClosed: () => of(value) } as never);
}

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  TestBed.resetTestingModule();
});

describe('AdminAnalyticsComponent', () => {
  const today = new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  it('totalise la periode et repartit les compteurs', async () => {
    const fixture = await render(AdminAnalyticsComponent, {
      analytics: () =>
        of([
          {
            id: today,
            day: today,
            pages: { welcome: 8, room_link: 2, autre: 1 },
            referrers: { google: 6, direct: 4 },
            events: {
              active: 30,
              room_created: 5,
              invite_sent: 2,
              room_joined_code: 3,
              room_joined_link: 7,
              link_copied: 4,
            },
            roomsByGame: { motus: 5 },
            signupSources: { google: 2 },
            games: { motus: 3, inconnu: 1 },
            gamesFinished: 4,
            players: 3,
            signups: { total: 2 },
            signupProviders: { google: 2, autre: 1 },
          },
        ]),
    });
    const page = fixture.componentInstance;
    expect(page.totals()).toMatchObject({
      activeAvg: 1,
      gamesFinished: 4,
      signups: 2,
      visits: 11,
      roomsCreated: 5,
      players: 3,
      joins: 10,
      joinsPerRoom: 2,
      invitesSent: 2,
      shares: 4,
      roomLinkVisits: 2,
    });
    expect(page.joins().map((entry) => entry.label)).toEqual([
      'Rejoint par lien',
      'Rejoint par code',
    ]);
    expect(page.roomsByGame()[0].label).toBe('Motus');
    expect(page.signupSources()[0].label).toBe('Google');
    expect(page.decimal(2.25)).toBe('2,3');
    expect(page.games()[0]).toMatchObject({
      key: 'motus',
      label: 'Motus',
      width: '100%',
    });
    expect(page.pages().map((entry) => entry.label)).toEqual([
      'Accueil public',
      'Lien de room',
      'autre',
    ]);
    expect(page.providers().map((entry) => entry.label)).toEqual([
      'Google',
      'autre',
    ]);
    expect(page.referrers()[0].label).toBe('Google');
    expect(
      page.sharing().find((entry) => entry.key === 'invite_sent')?.value,
    ).toBe(2);
    expect(
      page.product().find((entry) => entry.key === 'room_created')?.value,
    ).toBe(5);
    expect(page.series().at(-1)?.value).toBe(30);
    page.setMetric('signups');
    // Une courbe d'une autre vue est ignoree : celle de la vue reste affichee.
    expect(page.metric()).toBe('active');
    expect(page.metrics().map((item) => item.value)).toEqual([
      'active',
      'gamesFinished',
    ]);
    expect(page.dayLabel('2026-12-18')).toBe('18/12');
  });

  it('ouvre la vue de l’URL avec ses propres courbes', async () => {
    const fixture = await render(
      AdminAnalyticsComponent,
      {
        analytics: () =>
          of([
            {
              id: today,
              day: today,
              events: { room_created: 2, room_joined_friend: 6 },
            },
          ]),
      },
      [
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({ vue: 'invitations' })),
          },
        },
      ],
    );
    const page = fixture.componentInstance;
    expect(page.view()).toBe('invitations');
    expect(page.metric()).toBe('roomsCreated');
    page.setMetric('joins');
    expect(page.seriesMax()).toBe(6);
    expect(page.viewQuery('utilisateurs')).toEqual({});
    expect(page.viewQuery('invitations')).toEqual({ vue: 'invitations' });
    expect(fixture.nativeElement.textContent).toContain(
      'Comment on rejoint une room',
    );
  });

  it('change de periode et signale une lecture impossible', async () => {
    const analytics = vi.fn(() => of([]));
    const fixture = await render(AdminAnalyticsComponent, { analytics });
    fixture.componentInstance.setDays(7);
    expect(analytics).toHaveBeenLastCalledWith(7);
    expect(fixture.nativeElement.textContent).toContain('Rien sur la période');

    analytics.mockReturnValueOnce(
      throwError(() => new Error('refus')) as never,
    );
    fixture.componentInstance.load();
    expect(toastr.handleError).toHaveBeenCalled();
    expect(fixture.componentInstance.loading()).toBe(false);
  });
});

describe('AdminMarketingComponent', () => {
  const stats: MarketingStats = {
    total: 5,
    bySource: [
      { key: 'google', signups: 4, activated: 2, retained: 1, active: 1 },
    ],
    byCampaign: [
      { key: 'noel', signups: 1, activated: 1, retained: 0, active: 0 },
    ],
    byProvider: [
      { key: 'github', signups: 3, activated: 1, retained: 0, active: 1 },
      { key: 'zzz', signups: 1, activated: 0, retained: 0, active: 0 },
    ],
  };

  it('construit le lien et presente les cohortes', async () => {
    const fixture = await render(AdminMarketingComponent, {
      marketingStats: () => of(stats),
    });
    const page = fixture.componentInstance;

    page.choosePreset('email');
    page.campaign.set('Rentrée');
    expect(page.medium()).toBe('email');
    expect(page.link()).toContain('utm_source=email');
    expect(page.link()).toContain('utm_campaign=rentree');
    expect(page.qrFileName()).toBe('game-time-email-rentree.png');
    page.campaign.set('');
    expect(page.qrFileName()).toBe('game-time-email.png');
    page.choosePreset('inconnu');
    expect(page.medium()).toBe('email');

    expect(page.cohorts()[0].label).toBe('Google');
    page.view.set('campaign');
    expect(page.cohorts()[0].label).toBe('noel');
    page.view.set('provider');
    expect(page.cohorts().map((row) => row.label)).toEqual(['GitHub', 'zzz']);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('GitHub');
  });

  it('copie le lien de campagne', async () => {
    const fixture = await render(AdminMarketingComponent);
    const copy = vi
      .spyOn(TestBed.inject(Clipboard), 'copy')
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false);
    fixture.componentInstance.copyLink();
    fixture.componentInstance.copyLink();
    expect(copy).toHaveBeenCalledTimes(2);
    expect(toastr.info).toHaveBeenCalledTimes(1);
  });

  it('signale des statistiques indisponibles', async () => {
    const fixture = await render(AdminMarketingComponent, {
      marketingStats: () => throwError(() => new Error('refus')),
    });
    expect(fixture.componentInstance.cohorts()).toEqual([]);
    expect(toastr.error).toHaveBeenCalledWith('refus');
  });
});

describe('AdminHealthComponent', () => {
  const at = (time: number) => ({ toDate: () => new Date(time) });
  const logs: ErrorLog[] = [
    {
      id: 'e1',
      message: 'Boom',
      userId: 'u2',
      stack: 'trace',
      userAgent: 'Firefox',
      url: 'https://x/accueil',
      createdAt: at(Date.now()),
    },
    {
      id: 'e2',
      message: '',
      createdAt: at(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
    { id: 'e3', message: 'Vieux', createdAt: null },
  ];

  it('liste chaque erreur avec ses logs', async () => {
    const fixture = await render(AdminHealthComponent, {
      errors: () => of(logs),
    });
    const page = fixture.componentInstance;
    const text = fixture.nativeElement.textContent as string;
    expect(
      fixture.nativeElement.querySelectorAll('article.error'),
    ).toHaveLength(3);
    expect(text).toContain('Boom');
    expect(text).toContain('Firefox');
    expect(text).toContain('Voir le joueur');
    expect(page.when(logs[2])).toBe('Date inconnue');
  });

  it('supprime une erreur puis tout le journal', async () => {
    const deleteErrors = vi.fn(() => of(undefined));
    const fixture = await render(AdminHealthComponent, {
      errors: () => of(logs),
      deleteErrors,
    });
    const page = fixture.componentInstance;
    answer(page.dialog, true);

    page.remove(logs[0]);
    expect(deleteErrors).toHaveBeenCalledWith(['e1']);
    expect(page.logs()).toHaveLength(2);

    page.clearAll();
    expect(deleteErrors).toHaveBeenLastCalledWith(['e2', 'e3']);
    expect(page.logs()).toEqual([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucune erreur');
  });

  it('signale les refus', async () => {
    const fixture = await render(AdminHealthComponent, {
      errors: () => throwError(() => new Error('refus')),
      deleteErrors: () => throwError(() => new Error('refus')),
    });
    const page = fixture.componentInstance;
    expect(page.loading()).toBe(false);
    page.logs.set(logs);
    answer(page.dialog, true);
    page.clearAll();
    expect(toastr.handleError).toHaveBeenCalledTimes(2);
  });
});

describe('AdminPlayersComponent', () => {
  it('pagine, trie et ouvre une fiche', async () => {
    const rows = Array.from({ length: 60 }, (_, index) => ({
      uid: `u${index}`,
      playerId: null,
      username: `Joueur ${index}`,
      animal: '',
      email: null,
      provider: index % 2 ? 'github' : 'google',
      disabled: false,
      isAdmin: index === 0,
      createdAt: index,
      lastSignInAt: null,
      lastPlayedAt: index === 1 ? Date.now() : null,
      gamesPlayed: index,
      medals: 0,
      friends: 0,
      source: null,
    }));
    const fixture = await render(AdminPlayersComponent, {
      listPlayers: () => of({ rows, truncated: true }),
    });
    const page = fixture.componentInstance;
    expect(page.visible()).toHaveLength(50);
    expect(fixture.nativeElement.textContent).toContain('10 000');
    page.showMore();
    expect(page.visible()).toHaveLength(60);

    page.setFilter('github');
    expect(page.filtered()).toHaveLength(30);
    page.setFilter('inactive');
    expect(page.filtered()).toHaveLength(59);
    page.setFilter('all');
    page.setSearch('u59');
    expect(page.filtered().map((row) => row.uid)).toEqual(['u59']);
    page.setSearch('zzz');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucun joueur');

    page.setSearch('');
    page.sort.set('active');
    expect(page.filtered()[0].uid).toBe('u1');
    page.sort.set('games');
    expect(page.filtered()[0].uid).toBe('u59');

    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    page.open(rows[3] as never);
    expect(navigate).toHaveBeenCalledWith(['/admin/joueurs', 'u3']);
  });

  it('signale une liste indisponible', async () => {
    const fixture = await render(AdminPlayersComponent, {
      listPlayers: () => throwError(() => new Error('refus')),
    });
    expect(fixture.componentInstance.loading()).toBe(false);
    expect(toastr.handleError).toHaveBeenCalled();
  });
});

describe('ApplicationCardComponent', () => {
  it('reprend la configuration en vigueur', async () => {
    await TestBed.configureTestingModule({ providers: appTestProviders() });
    TestBed.inject(AppConfigService).set({
      mode: 'maintenance',
      banner: null,
      maintenanceEndsAt: Date.now() + 3_600_000,
    });
    const fixture = TestBed.createComponent(ApplicationCardComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.mode()).toBe('maintenance');
    expect(fixture.componentInstance.endsAt()).not.toBeNull();
  });

  it('demande confirmation avant une maintenance', async () => {
    const setAppConfig = vi.fn(() => of(undefined));
    const fixture = await render(ApplicationCardComponent, { setAppConfig });
    const page = fixture.componentInstance;
    page.mode.set('maintenance');
    fixture.detectChanges();

    page.endsAt.set(new Date(2000, 0, 1, 10));
    expect(page.error()).toContain('futur');
    page.save();
    expect(setAppConfig).not.toHaveBeenCalled();

    page.endsAt.set(null);
    answer(page.dialog, false);
    page.save();
    expect(setAppConfig).not.toHaveBeenCalled();

    vi.restoreAllMocks();
    answer(page.dialog, true);
    page.save();
    expect(setAppConfig).toHaveBeenCalledWith({
      mode: 'maintenance',
      banner: null,
      maintenanceEndsAt: null,
    });
    expect(TestBed.inject(AppConfigService).maintenance()).toBe(true);
  });

  it('compose la fin de maintenance avec le calendrier et l horloge', async () => {
    const fixture = await render(ApplicationCardComponent, {});
    const page = fixture.componentInstance;
    page.mode.set('maintenance');
    fixture.detectChanges();

    page.setTime(null);
    expect(page.endsAt()).toBeNull();

    page.setDay(new Date(2030, 0, 2));
    expect(page.endsAt()).toEqual(new Date(2030, 0, 2, 9, 0));

    page.setTime(new Date(1999, 5, 5, 18, 45));
    expect(page.endsAt()).toEqual(new Date(2030, 0, 2, 18, 45));

    page.setDay(new Date(2030, 0, 5));
    expect(page.endsAt()).toEqual(new Date(2030, 0, 5, 18, 45));
    fixture.detectChanges();

    page.clearEnd();
    expect(page.endsAt()).toBeNull();
    page.setDay(new Date(2030, 0, 5));
    page.setDay(null);
    expect(page.endsAt()).toBeNull();
  });

  it('enregistre le mode normal et signale un refus', async () => {
    const setAppConfig = vi.fn(() => throwError(() => new Error('refus')));
    const fixture = await render(ApplicationCardComponent, { setAppConfig });
    const page = fixture.componentInstance;
    page.save();
    expect(setAppConfig).toHaveBeenCalledWith({
      mode: 'none',
      banner: null,
      maintenanceEndsAt: null,
    });
    expect(page.saving()).toBe(false);
    expect(toastr.error).toHaveBeenCalledWith('refus');
  });
});

describe('TransferCardComponent', () => {
  it('transfere les droits admin apres confirmation', async () => {
    const transferAdmin = vi.fn(() => of({ email: 'new@example.com' }));
    const fixture = await render(TransferCardComponent, { transferAdmin });
    const page = fixture.componentInstance;
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);

    page.transfer();
    expect(transferAdmin).not.toHaveBeenCalled();

    page.email.set(' new@example.com ');
    expect(page.isValid()).toBe(true);
    answer(page.dialog, true);
    page.transfer();
    expect(transferAdmin).toHaveBeenCalledWith('new@example.com');
    expect(navigate).toHaveBeenCalledWith(['/accueil']);
  });

  it('refuse une adresse invalide et signale un transfert refuse', async () => {
    const fixture = await render(TransferCardComponent, {
      transferAdmin: () => throwError(() => new Error('Compte introuvable')),
    });
    const page = fixture.componentInstance;
    page.email.set('pas-un-mail');
    expect(page.isValid()).toBe(false);

    page.email.set('x@example.com');
    answer(page.dialog, true);
    page.transfer();
    expect(page.transferring()).toBe(false);
    expect(toastr.error).toHaveBeenCalledWith('Compte introuvable');
  });
});
