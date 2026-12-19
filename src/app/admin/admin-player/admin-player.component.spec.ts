import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  buildPlayer,
  overrideProvider as override,
} from '../../../testing/test-providers';
import { PlayerDetails } from '../../core/interfaces/admin';
import { AdminApiService } from '../../core/services/admin-api.service';
import { LocalStorageService } from '../../core/services/local-storage.service';
import { PlayerService } from '../../core/services/player.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { AdminPlayerComponent } from './admin-player.component';

const details = (patch: Partial<PlayerDetails> = {}): PlayerDetails => ({
  account: {
    uid: 'u2',
    email: 'bob@example.com',
    displayName: 'Bob',
    provider: 'google',
    disabled: false,
    isAdmin: true,
    createdAt: 1,
    lastSignInAt: 2,
  },
  player: {
    ...buildPlayer({ id: 'p2', userId: 'u2', username: 'Bob' }),
    gamesPlayed: 4,
  } as unknown as PlayerDetails['player'],
  acquisition: {
    source: 'google',
    campaign: 'noel',
    medium: 'social',
    landing: 'welcome',
    firstGameAt: 3,
  },
  friends: [{ uid: 'u1', username: 'Test', animal: '🐱' }],
  tickets: [
    { id: 't1', title: 'Idée', status: 'todo', type: 'game', createdAt: 1 },
  ],
  review: { rating: 4, comment: 'Super', status: 'published', updatedAt: 1 },
  errors: [
    {
      id: 'e1',
      message: 'Boom',
      url: '/room/1',
      createdAt: '2026-01-01T10:00:00.000Z',
    },
  ],
  rooms: [
    {
      id: 'r1',
      roomCode: 'ABCD',
      gameName: 'motus',
      isStarted: true,
      isHost: true,
    },
    {
      id: 'r2',
      roomCode: 'EFGH',
      gameName: '',
      isStarted: false,
      isHost: false,
    },
  ],
  ...patch,
});

describe('AdminPlayerComponent', () => {
  const toastr = { info: vi.fn(), error: vi.fn(), handleError: vi.fn() };

  async function build(extra: unknown[] = [], uid = 'u2') {
    await TestBed.configureTestingModule({
      imports: [AdminPlayerComponent],
      providers: appTestProviders([
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ uid })) },
        },
        override(ToastrHelperService, toastr),
        override(AdminApiService, { playerDetails: () => of(details()) }),
        ...(extra as never[]),
      ]),
    }).compileComponents();
    const fixture = TestBed.createComponent(AdminPlayerComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  /** Fenetre modale simulee : seule sa reponse compte. */
  function answer(component: AdminPlayerComponent, value: unknown) {
    return vi
      .spyOn(component.dialog, 'open')
      .mockReturnValue({ afterClosed: () => of(value) } as never);
  }

  afterEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('affiche la fiche complete', async () => {
    const fixture = await build();
    const page = fixture.componentInstance;
    const text = fixture.nativeElement.textContent as string;

    expect(page.loading()).toBe(false);
    expect(page.totalMedals()).toBe(6);
    expect(page.medals().find((game) => game.key === 'motus')?.medals).toBe(3);
    expect(page.isSelf()).toBe(false);
    expect(text).toContain('bob@example.com');
    expect(text).toContain('noel');
    expect(text).toContain('Boom');
    expect(page.ticketStatus('todo')).toBe('À faire');
    expect(page.ticketStatus('x')).toBe('x');
    expect(page.reviewStatus('published')).toBe('Publié');
    expect(page.reviewStatus('x')).toBe('x');
    expect(page.stars(3)).toBe('★★★☆☆');
    expect(page.iso(undefined)).toBe('—');
  });

  it('montre les demandes d’ami et la progression', async () => {
    const fixture = await build([
      override(AdminApiService, {
        playerDetails: () =>
          of(
            details({
              player: {
                ...buildPlayer({ id: 'p2', userId: 'u2', username: 'Bob' }),
                shareActivity: false,
                progress: { streak: 1, bestStreak: 5, perfectGames: 2 },
                lastPlayedAt: new Date(Date.now() - 60_000).toISOString(),
              } as unknown as PlayerDetails['player'],
              friendRequests: [{ uid: 'u3', username: 'Lea', animal: '🦊' }],
            }),
          ),
      }),
    ]);
    const page = fixture.componentInstance;
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Demandes reçues');
    expect(text).toContain('Lea');
    expect(text).toContain('Cache aux amis');
    expect(page.progress().map((item) => item.value)).toEqual([
      '1 jour',
      '5 jours',
      '2',
      '0',
    ]);
    expect(page.lastPlayedAt()).toBeGreaterThan(0);
    expect(text).toContain('il y a 1 min');
  });

  it('affiche une fiche sans profil de jeu ni historique', async () => {
    const fixture = await build([
      override(AdminApiService, {
        playerDetails: () =>
          of(
            details({
              player: null,
              acquisition: null,
              friends: [],
              tickets: [],
              review: null,
              errors: [],
              rooms: [],
              account: {
                ...details().account,
                disabled: true,
                isAdmin: false,
                email: null,
              },
            }),
          ),
      }),
    ]);
    const page = fixture.componentInstance;
    expect(page.totalMedals()).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Aucun ami');
    // Sans profil, rien a modifier.
    const open = vi.spyOn(page.dialog, 'open');
    page.editPlayer();
    expect(open).not.toHaveBeenCalled();
  });

  it('signale un compte introuvable', async () => {
    const fixture = await build([
      override(AdminApiService, {
        playerDetails: () => throwError(() => new Error('Compte introuvable')),
      }),
    ]);
    expect(fixture.componentInstance.details()).toBeNull();
    expect(toastr.error).toHaveBeenCalledWith('Compte introuvable');
    expect(fixture.nativeElement.textContent).toContain('Compte introuvable');
  });

  it('reconnait sa propre fiche', async () => {
    const fixture = await build([], 'u1');
    expect(fixture.componentInstance.isSelf()).toBe(true);
  });

  it('n ecrit que les champs modifies de la fiche', async () => {
    const update = vi.fn(() => of(undefined));
    const fixture = await build([
      override(PlayerService, { updatePlayerFields: update }),
    ]);
    const page = fixture.componentInstance;
    const edited = {
      ...buildPlayer({ username: 'Bobby', animal: '🐶' }),
      stats: [],
    };
    answer(page, edited);

    page.editPlayer();

    expect(update).toHaveBeenCalledWith('p2', {
      username: 'Bobby',
      animal: '🐶',
      stats: [],
    });
    expect(toastr.info).toHaveBeenCalledWith('Joueur modifié', 'Joueur');
  });

  it('ne modifie rien sans validation et signale un refus', async () => {
    const update = vi.fn(() => throwError(() => new Error('refus')));
    const fixture = await build([
      override(PlayerService, { updatePlayerFields: update }),
    ]);
    const page = fixture.componentInstance;

    answer(page, false);
    page.editPlayer();
    expect(update).not.toHaveBeenCalled();

    vi.restoreAllMocks();
    answer(page, buildPlayer());
    page.editPlayer();
    expect(toastr.handleError).toHaveBeenCalled();
  });

  it('bloque puis debloque un compte apres confirmation', async () => {
    const setDisabled = vi.fn(() => of(undefined));
    const fixture = await build([
      override(AdminApiService, {
        playerDetails: () => of(details()),
        setPlayerDisabled: setDisabled,
      }),
    ]);
    const page = fixture.componentInstance;
    answer(page, true);

    page.toggleDisabled();
    expect(setDisabled).toHaveBeenCalledWith('u2', true);
    expect(toastr.info).toHaveBeenCalledWith('Compte bloqué', 'Joueur');

    page.details.set(
      details({ account: { ...details().account, disabled: true } }),
    );
    page.toggleDisabled();
    expect(setDisabled).toHaveBeenCalledWith('u2', false);
  });

  it('ne fait rien sans fiche ni confirmation', async () => {
    const setDisabled = vi.fn(() => of(undefined));
    const fixture = await build([
      override(AdminApiService, {
        setPlayerDisabled: setDisabled,
        playerDetails: () => of(details()),
      }),
    ]);
    const page = fixture.componentInstance;

    answer(page, false);
    page.toggleDisabled();
    page.details.set(null);
    page.toggleDisabled();
    expect(setDisabled).not.toHaveBeenCalled();
  });

  it('supprime le compte et revient a la liste', async () => {
    const remove = vi.fn(() => of(undefined));
    const fixture = await build([
      override(AdminApiService, {
        deletePlayer: remove,
        playerDetails: () => of(details()),
      }),
    ]);
    const page = fixture.componentInstance;
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    answer(page, true);

    page.deletePlayer();

    expect(remove).toHaveBeenCalledWith('u2');
    expect(navigate).toHaveBeenCalledWith(['/admin/joueurs']);
  });

  it('signale un refus du serveur', async () => {
    const fixture = await build([
      override(AdminApiService, {
        playerDetails: () => of(details()),
        deletePlayer: () => throwError(() => ({ message: '' })),
      }),
    ]);
    const page = fixture.componentInstance;
    answer(page, true);
    page.deletePlayer();
    expect(page.busy()).toBe(false);
    expect(toastr.error).toHaveBeenCalledWith('Action impossible');
  });

  it('rejoint une room du joueur', async () => {
    const newGame = vi.fn();
    const fixture = await build([override(LocalStorageService, { newGame })]);
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);

    fixture.componentInstance.joinRoom('r1');

    expect(newGame).toHaveBeenCalledWith('r1');
    expect(navigate).toHaveBeenCalledWith(['/room', 'r1']);
  });
});
