import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../../testing/test-providers';
import { Ticket } from '../../core/interfaces/support';
import { AnalyticsService } from '../../core/services/analytics.service';
import { SupportService } from '../../core/services/support.service';
import { PlayerService } from '../../core/services/player.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { SuggestionsComponent } from './suggestions.component';

const ticket = (patch: Partial<Ticket>): Ticket => ({
  id: 't1',
  userId: 'u2',
  authorName: 'Bob',
  authorAnimal: '🐶',
  type: 'improvement',
  title: 'Mode sombre',
  description: '',
  status: 'analysis',
  voters: [],
  createdAt: 1,
  updatedAt: 1,
  ...patch,
});

describe('SuggestionsComponent', () => {
  async function build(extra: unknown[] = []) {
    await TestBed.configureTestingModule({
      imports: [SuggestionsComponent],
      providers: appTestProviders(extra as never[]),
    }).compileComponents();
    const fixture = TestBed.createComponent(SuggestionsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.componentInstance;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('repartit les suggestions entre les onglets', async () => {
    const page = await build([
      override(SupportService, {
        playerTickets: () =>
          of([
            ticket({}),
            ticket({ id: 't2', status: 'done' }),
            ticket({ id: 't3', status: 'pending', userId: 'u1' }),
          ]),
      }),
    ]);
    expect(page.loading()).toBe(false);
    expect(page.counts()).toMatchObject({ open: 1, done: 1, mine: 1 });
    page.tab.set('mine');
    expect(page.visible().map((item) => item.id)).toEqual(['t3']);
  });

  it('ne vote que sur une suggestion ouverte', async () => {
    const vote = vi.fn(() => of(undefined));
    const page = await build([override(SupportService, { toggleVote: vote })]);
    page.vote(ticket({ status: 'done' }));
    expect(vote).not.toHaveBeenCalled();
    page.vote(ticket({}));
    expect(vote).toHaveBeenCalledWith(
      expect.objectContaining({ id: 't1' }),
      'u1',
    );
  });

  it('envoie une proposition et la compte', async () => {
    const create = vi.fn(() => of({ id: 'new' }));
    const track = vi.fn();
    const page = await build([
      override(SupportService, { createTicket: create }),
      override(AnalyticsService, { track }),
    ]);
    vi.spyOn(page.dialog, 'open').mockReturnValue({
      afterClosed: () =>
        of({ type: 'game', title: 'Capitales', description: '' }),
    } as never);

    page.propose();

    expect(create).toHaveBeenCalledWith({
      type: 'game',
      title: 'Capitales',
      description: '',
    });
    expect(track).toHaveBeenCalledWith('ticket_created');
    expect(page.tab()).toBe('mine');
  });

  it('ne laisse supprimer que ses suggestions non engagees', async () => {
    const page = await build();
    expect(page.canDelete(ticket({ userId: 'u1', status: 'pending' }))).toBe(
      true,
    );
    expect(page.canDelete(ticket({ userId: 'u1', status: 'todo' }))).toBe(
      false,
    );
    expect(page.canDelete(ticket({ userId: 'u2', status: 'pending' }))).toBe(
      false,
    );
  });
});

describe('SuggestionsComponent, cas limites', () => {
  async function build(extra: unknown[] = []) {
    await TestBed.configureTestingModule({
      imports: [SuggestionsComponent],
      providers: appTestProviders(extra as never[]),
    }).compileComponents();
    const fixture = TestBed.createComponent(SuggestionsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('affiche les suggestions, le vote et la reponse de l equipe', async () => {
    const fixture = await build([
      override(SupportService, {
        playerTickets: () =>
          of([
            ticket({
              voters: ['u1'],
              adminComment: 'Prévu',
              description: 'Détails',
            }),
            ticket({ id: 't2', userId: 'u1', status: 'pending', voters: [] }),
          ]),
      }),
    ]);
    const page = fixture.componentInstance;
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Prévu');
    expect(page.hasVoted(page.visible()[0])).toBe(true);
    expect(page.hasVoted({ ...ticket({}), voters: undefined } as never)).toBe(
      false,
    );
    expect(page.typeOf(ticket({ type: 'correction' })).label).toBe(
      'Correction',
    );

    page.tab.set('mine');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.remove')).not.toBeNull();
    page.tab.set('done');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Rien ici');
    page.tab.set('mine');
    page.tickets.set([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('rien proposé');
  });

  it('signale une lecture, un vote, un envoi ou une suppression refuses', async () => {
    const toastr = { info: vi.fn(), error: vi.fn(), handleError: vi.fn() };
    const fixture = await build([
      override(ToastrHelperService, toastr),
      override(SupportService, {
        playerTickets: () => throwError(() => new Error('refus')),
        toggleVote: () => throwError(() => new Error('refus')),
        createTicket: () => throwError(() => new Error('Terme inapproprié')),
        deleteTicket: () => throwError(() => new Error('refus')),
      }),
    ]);
    const page = fixture.componentInstance;
    expect(page.loading()).toBe(false);

    page.vote(ticket({}));
    vi.spyOn(page.dialog, 'open').mockReturnValue({
      afterClosed: () => of({ type: 'game', title: 'Jeu', description: '' }),
    } as never);
    page.propose();
    expect(toastr.error).toHaveBeenCalledWith('Terme inapproprié');
    expect(page.sending()).toBe(false);

    vi.restoreAllMocks();
    vi.spyOn(page.dialog, 'open').mockReturnValue({
      afterClosed: () => of(true),
    } as never);
    page.remove(ticket({ userId: 'u1' }));
    expect(toastr.handleError).toHaveBeenCalledTimes(3);
  });

  it('explique un echec sans message', async () => {
    const toastr = { info: vi.fn(), error: vi.fn(), handleError: vi.fn() };
    const fixture = await build([
      override(ToastrHelperService, toastr),
      override(SupportService, { createTicket: () => throwError(() => 'x') }),
    ]);
    const page = fixture.componentInstance;
    vi.spyOn(page.dialog, 'open').mockReturnValue({
      afterClosed: () => of({ type: 'game', title: 'Jeu', description: '' }),
    } as never);
    page.propose();
    expect(toastr.error).toHaveBeenCalledWith(
      'Envoi impossible, réessayez plus tard',
    );
  });

  it('supprime sa suggestion apres confirmation et ignore un abandon', async () => {
    const remove = vi.fn(() => of(undefined));
    const fixture = await build([
      override(SupportService, { deleteTicket: remove }),
    ]);
    const page = fixture.componentInstance;
    vi.spyOn(page.dialog, 'open').mockReturnValue({
      afterClosed: () => of(undefined),
    } as never);
    page.propose();
    vi.restoreAllMocks();
    vi.spyOn(page.dialog, 'open').mockReturnValue({
      afterClosed: () => of(true),
    } as never);
    page.remove(ticket({ userId: 'u1', status: 'pending' }));
    expect(remove).toHaveBeenCalledWith('t1');
  });

  it('attend le joueur avant de lire les suggestions', async () => {
    const playerTickets = vi.fn(() => of([]));
    await build([
      override(SupportService, { playerTickets }),
      override(PlayerService, { currentPlayerSig: signal(null) }),
    ]);
    expect(playerTickets).not.toHaveBeenCalled();
  });
});
