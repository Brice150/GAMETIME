import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../testing/test-providers';
import { AdminApiService } from '../core/services/admin-api.service';
import { SupportService } from '../core/services/support.service';
import { Ticket } from '../core/interfaces/support';
import { AdminAdsComponent } from './admin-ads/admin-ads.component';
import { AdminAnalyticsComponent } from './admin-analytics/admin-analytics.component';
import { AdminComponent } from './admin.component';
import { AdminHealthComponent } from './admin-health/admin-health.component';
import { AdminMarketingComponent } from './admin-marketing/admin-marketing.component';
import { AdminPlayerComponent } from './admin-player/admin-player.component';
import { AdminPlayersComponent } from './admin-players/admin-players.component';
import { AdminReviewsComponent } from './admin-support/admin-reviews.component';
import { AdminSupportComponent } from './admin-support/admin-support.component';
import { AdminTicketsComponent } from './admin-support/admin-tickets.component';
import { AdminSystemComponent } from './admin-system/admin-system.component';

const ticket = (patch: Partial<Ticket>): Ticket => ({
  id: 't1',
  userId: 'u2',
  authorName: 'Bob',
  authorAnimal: '🐶',
  type: 'game',
  title: 'Un jeu de capitales',
  description: '',
  status: 'pending',
  voters: ['u2'],
  createdAt: 1,
  updatedAt: 1,
  ...patch,
});

describe('pages admin', () => {
  async function render<T>(component: Type<T>, extra: unknown[] = []) {
    await TestBed.configureTestingModule({
      imports: [component],
      providers: appTestProviders([
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ uid: 'u2' })) },
        },
        ...(extra as never[]),
      ]),
    }).compileComponents();
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  it.each([
    AdminComponent,
    AdminPlayersComponent,
    AdminPlayerComponent,
    AdminAnalyticsComponent,
    AdminMarketingComponent,
    AdminAdsComponent,
    AdminSupportComponent,
    AdminTicketsComponent,
    AdminReviewsComponent,
    AdminHealthComponent,
    AdminSystemComponent,
  ] as Type<unknown>[])('cree %o', async (component) => {
    const fixture = await render(component);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('signale dans les onglets ce qui attend une decision', async () => {
    const fixture = await render(AdminComponent, [
      override(SupportService, {
        allTickets: () =>
          of([ticket({}), ticket({ id: 't2', status: 'todo' })]),
        allReviews: () => of([{ status: 'pending' }]),
      }),
    ]);
    expect(fixture.componentInstance.pendingSupport()).toBe(2);
  });

  it('ne bloque pas les onglets quand le support est illisible', async () => {
    const fixture = await render(AdminComponent, [
      override(SupportService, {
        allTickets: () => throwError(() => new Error('refus')),
        allReviews: () => of([]),
      }),
    ]);
    expect(fixture.componentInstance.pendingSupport()).toBe(0);
  });

  it('range les suggestions par statut et publie en un geste', async () => {
    const update = vi.fn(() => of(undefined));
    const fixture = await render(AdminTicketsComponent, [
      override(SupportService, {
        allTickets: () =>
          of([ticket({}), ticket({ id: 't2', status: 'done' })]),
        updateTicket: update,
      }),
    ]);
    const page = fixture.componentInstance;
    const columns = page.columns();
    expect(columns.find((c) => c.value === 'pending')?.tickets).toHaveLength(1);
    expect(columns.find((c) => c.value === 'done')?.tickets).toHaveLength(1);

    page.move(ticket({}), 'analysis');
    expect(update).toHaveBeenCalledWith('t1', { status: 'analysis' });
  });

  it('filtre les joueurs et calcule les compteurs', async () => {
    const now = Date.now();
    const fixture = await render(AdminPlayersComponent, [
      override(AdminApiService, {
        listPlayers: () =>
          of({
            truncated: false,
            rows: [
              {
                uid: 'a',
                username: 'Alice',
                provider: 'google',
                createdAt: now,
                lastPlayedAt: now,
                gamesPlayed: 3,
                medals: 2,
                friends: 0,
                disabled: false,
                isAdmin: false,
                email: 'a@x.fr',
                animal: '🐱',
                playerId: 'p',
                lastSignInAt: now,
                source: null,
              },
              {
                uid: 'b',
                username: 'Bob',
                provider: 'guest',
                createdAt: 1,
                lastPlayedAt: null,
                gamesPlayed: 0,
                medals: 0,
                friends: 0,
                disabled: true,
                isAdmin: false,
                email: null,
                animal: '🐶',
                playerId: 'q',
                lastSignInAt: 1,
                source: 'google',
              },
            ],
          }),
      }),
    ]);
    const page = fixture.componentInstance;
    expect(page.stats()).toMatchObject({
      total: 2,
      guests: 1,
      neverPlayed: 1,
      active7: 1,
    });
    page.setFilter('disabled');
    expect(page.filtered().map((row) => row.uid)).toEqual(['b']);
    page.setFilter('all');
    page.setSearch('ali');
    expect(page.filtered().map((row) => row.uid)).toEqual(['a']);
  });

  it('refuse d enregistrer une configuration publicitaire invalide', async () => {
    const save = vi.fn(() => of(undefined));
    const fixture = await render(AdminAdsComponent, [
      override(AdminApiService, { setAdsConfig: save }),
    ]);
    const page = fixture.componentInstance;
    page.patch({ enabled: true, client: '' });
    page.save();
    expect(save).not.toHaveBeenCalled();

    page.patch({ client: 'ca-pub-1234567890123456' });
    page.save();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: true,
        client: 'ca-pub-1234567890123456',
      }),
    );
  });

  it('publie une annonce', async () => {
    const save = vi.fn(() => of(undefined));
    const fixture = await render(AdminSystemComponent, [
      override(AdminApiService, { setAppConfig: save }),
    ]);
    const page = fixture.componentInstance;
    page.mode.set('banner');
    expect(page.error()).not.toBeNull();
    page.text.set('Nouveau jeu disponible');
    page.save();
    expect(save).toHaveBeenCalledWith({
      mode: 'banner',
      banner: { text: 'Nouveau jeu disponible', level: 'info' },
      maintenanceEndsAt: null,
    });
  });
});
