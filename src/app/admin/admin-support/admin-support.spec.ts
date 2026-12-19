import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../../testing/test-providers';
import { ContactMessage, Review, Ticket } from '../../core/interfaces/support';
import { SupportService } from '../../core/services/support.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { AdminMessagesComponent } from './admin-messages.component';
import { AdminReviewsComponent } from './admin-reviews.component';
import { AdminSupportComponent } from './admin-support.component';
import { AdminTicketDialogComponent } from './admin-ticket-dialog.component';
import { AdminTicketsComponent } from './admin-tickets.component';

const ticket = (patch: Partial<Ticket> = {}): Ticket => ({
  id: 't1',
  userId: 'u2',
  authorName: 'Bob',
  authorAnimal: '🐶',
  type: 'game',
  title: 'Capitales',
  description: 'Un jeu de capitales',
  status: 'pending',
  voters: ['u2'],
  adminComment: '',
  createdAt: 1,
  updatedAt: 1,
  ...patch,
});

const review = (patch: Partial<Review> = {}): Review => ({
  userId: 'u2',
  username: 'Bob',
  animal: '🐶',
  rating: 4,
  comment: 'Très bon jeu',
  status: 'pending',
  createdAt: 1,
  updatedAt: 1,
  ...patch,
});

const message = (patch: Partial<ContactMessage> = {}): ContactMessage => ({
  id: 'm1',
  userId: null,
  name: 'Sandy',
  email: 'sandy@exemple.fr',
  subject: 'Mon compte',
  message: 'Je ne retrouve plus mes médailles.',
  status: 'new',
  createdAt: 2,
  updatedAt: 2,
  ...patch,
});

const toastr = { info: vi.fn(), error: vi.fn(), handleError: vi.fn() };

async function render<T>(
  component: Type<T>,
  support: Record<string, unknown> = {},
  extra: unknown[] = [],
) {
  await TestBed.configureTestingModule({
    imports: [component],
    providers: appTestProviders([
      override(ToastrHelperService, toastr),
      override(SupportService, support),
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

describe('AdminSupportComponent', () => {
  it('compte ce qui attend dans chaque onglet', async () => {
    const fixture = await render(AdminSupportComponent, {
      allTickets: () => of([ticket(), ticket({ id: 't2', status: 'done' })]),
      allReviews: () =>
        of([review(), review({ userId: 'u3', status: 'published' })]),
    });
    expect(fixture.componentInstance.pendingTickets()).toBe(1);
    expect(fixture.componentInstance.pendingReviews()).toBe(1);
  });

  it('compte les messages a traiter', async () => {
    const fixture = await render(AdminSupportComponent, {
      allMessages: () =>
        of([
          message(),
          message({ id: 'm2', status: 'done' }),
          message({ id: 'm3' }),
        ]),
    });
    expect(fixture.componentInstance.newMessages()).toBe(2);
  });

  it('reste a zero si la lecture echoue', async () => {
    const fixture = await render(AdminSupportComponent, {
      allTickets: () => throwError(() => new Error('refus')),
      allReviews: () => throwError(() => new Error('refus')),
    });
    expect(fixture.componentInstance.pendingTickets()).toBe(0);
  });
});

describe('AdminTicketDialogComponent', () => {
  it('renvoie le statut et la reponse saisis', async () => {
    const close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [AdminTicketDialogComponent],
      providers: appTestProviders([
        {
          provide: MAT_DIALOG_DATA,
          useValue: ticket({ adminComment: undefined }),
        },
        { provide: MatDialogRef, useValue: { close } },
      ]),
    }).compileComponents();
    const fixture = TestBed.createComponent(AdminTicketDialogComponent);
    fixture.detectChanges();
    const dialog = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).toContain('Un jeu de capitales');
    expect(dialog.adminComment).toBe('');

    dialog.status = 'todo';
    dialog.adminComment = '  Bonne idée  ';
    dialog.save();

    expect(close).toHaveBeenCalledWith({
      status: 'todo',
      adminComment: 'Bonne idée',
    });
  });
});

describe('AdminTicketsComponent', () => {
  it('filtre par type et donne une icone a chacun', async () => {
    const fixture = await render(AdminTicketsComponent, {
      allTickets: () =>
        of([
          ticket(),
          ticket({ id: 't2', type: 'correction', adminComment: 'Corrigé' }),
        ]),
    });
    const page = fixture.componentInstance;
    expect(page.loaded()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Corrigé');
    page.type.set('correction');
    expect(
      page
        .columns()
        .flatMap((column) => column.tickets)
        .map((t) => t.id),
    ).toEqual(['t2']);
    expect(page.typeIcon('correction')).toBe('bxs-bug');
    expect(page.typeIcon('x' as never)).toBe('bxs-bulb');
  });

  it('signale une lecture impossible', async () => {
    const fixture = await render(AdminTicketsComponent, {
      allTickets: () => throwError(() => new Error('refus')),
    });
    expect(fixture.componentInstance.loaded()).toBe(true);
    expect(toastr.handleError).toHaveBeenCalled();
  });

  it('n enregistre que ce qui change dans la fiche', async () => {
    const update = vi.fn(() => of(undefined));
    const fixture = await render(AdminTicketsComponent, {
      updateTicket: update,
    });
    const page = fixture.componentInstance;

    answer(page.dialog, { status: 'todo', adminComment: 'Prévu' });
    page.open(ticket());
    expect(update).toHaveBeenCalledWith('t1', {
      status: 'todo',
      adminComment: 'Prévu',
    });

    vi.restoreAllMocks();
    answer(page.dialog, { status: 'pending', adminComment: '' });
    page.open(ticket());
    expect(update).toHaveBeenCalledTimes(1);

    vi.restoreAllMocks();
    answer(page.dialog, undefined);
    page.open(ticket());
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('signale un enregistrement refuse', async () => {
    const fixture = await render(AdminTicketsComponent, {
      updateTicket: () => throwError(() => new Error('refus')),
    });
    const page = fixture.componentInstance;
    answer(page.dialog, { status: 'done', adminComment: '' });
    page.open(ticket());
    page.move(ticket(), 'refused', new Event('click'));
    expect(toastr.handleError).toHaveBeenCalledTimes(2);
  });

  it('publie, refuse et supprime une suggestion', async () => {
    const update = vi.fn(() => of(undefined));
    const remove = vi.fn(() => of(undefined));
    const fixture = await render(AdminTicketsComponent, {
      updateTicket: update,
      deleteTicket: remove,
    });
    const page = fixture.componentInstance;
    const event = new Event('click');
    const stop = vi.spyOn(event, 'stopPropagation');

    page.move(ticket(), 'refused', event);
    expect(stop).toHaveBeenCalled();
    expect(toastr.info).toHaveBeenCalledWith('Suggestion refusée', 'Support');

    answer(page.dialog, true);
    page.remove(ticket(), new Event('click'));
    expect(remove).toHaveBeenCalledWith('t1');
  });

  it('signale une suppression refusee', async () => {
    const fixture = await render(AdminTicketsComponent, {
      deleteTicket: () => throwError(() => new Error('refus')),
    });
    answer(fixture.componentInstance.dialog, true);
    fixture.componentInstance.remove(ticket(), new Event('click'));
    expect(toastr.handleError).toHaveBeenCalled();
  });
});

describe('AdminReviewsComponent', () => {
  it('resume les avis et filtre par statut', async () => {
    const fixture = await render(AdminReviewsComponent, {
      allReviews: () =>
        of([
          review(),
          review({ userId: 'u3', status: 'published', rating: 5 }),
          review({ userId: 'u4', status: 'published', rating: 4 }),
          review({ userId: 'u5', status: 'rejected' }),
        ]),
    });
    const page = fixture.componentInstance;
    expect(page.summary()).toMatchObject({
      published: 2,
      average: 4.5,
      byStatus: { pending: 1, published: 2, rejected: 1 },
    });
    expect(page.visible()).toHaveLength(1);
    page.status.set('published');
    fixture.detectChanges();
    expect(page.visible()).toHaveLength(2);
    page.status.set('rejected');
    fixture.detectChanges();
    expect(page.stars(2)).toBe('★★☆☆☆');
  });

  it('affiche un etat vide et une moyenne absente', async () => {
    const fixture = await render(AdminReviewsComponent, {
      allReviews: () => of([]),
    });
    expect(fixture.componentInstance.summary().average).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Aucun avis');
  });

  it('signale une lecture impossible', async () => {
    const fixture = await render(AdminReviewsComponent, {
      allReviews: () => throwError(() => new Error('refus')),
    });
    expect(fixture.componentInstance.loaded()).toBe(true);
    expect(toastr.handleError).toHaveBeenCalled();
  });

  it('publie, refuse et supprime un avis', async () => {
    const setStatus = vi.fn(() => of(undefined));
    const remove = vi.fn(() => of(undefined));
    const fixture = await render(AdminReviewsComponent, {
      setReviewStatus: setStatus,
      deleteReview: remove,
    });
    const page = fixture.componentInstance;

    page.setStatus(review(), 'published');
    page.setStatus(review(), 'rejected');
    expect(setStatus).toHaveBeenCalledWith('u2', 'published');
    expect(toastr.info).toHaveBeenCalledWith(
      'Avis publié sur l’accueil',
      'Avis',
    );
    expect(toastr.info).toHaveBeenCalledWith('Avis écarté', 'Avis');

    answer(page.dialog, true);
    page.remove(review());
    expect(remove).toHaveBeenCalledWith('u2');
  });

  it('signale les refus du serveur', async () => {
    const fixture = await render(AdminReviewsComponent, {
      setReviewStatus: () => throwError(() => new Error('refus')),
      deleteReview: () => throwError(() => new Error('refus')),
    });
    const page = fixture.componentInstance;
    page.setStatus(review(), 'published');
    answer(page.dialog, true);
    page.remove(review());
    expect(toastr.handleError).toHaveBeenCalledTimes(2);
  });
});

describe('AdminMessagesComponent', () => {
  it('filtre par statut et prepare la reponse', async () => {
    const fixture = await render(AdminMessagesComponent, {
      allMessages: () =>
        of([message(), message({ id: 'm2', status: 'done', userId: 'u2' })]),
    });
    const page = fixture.componentInstance;
    expect(page.counts()).toEqual({ new: 1, done: 1 });
    expect(page.visible().map((item) => item.id)).toEqual(['m1']);
    expect(page.replyLink(message())).toBe(
      'mailto:sandy@exemple.fr?subject=Re%3A%20Mon%20compte',
    );
    expect(fixture.nativeElement.textContent).toContain('Mon compte');
    page.status.set('done');
    fixture.detectChanges();
    expect(page.visible().map((item) => item.id)).toEqual(['m2']);
  });

  it('affiche un etat vide et signale une lecture impossible', async () => {
    const empty = await render(AdminMessagesComponent, {
      allMessages: () => of([]),
    });
    expect(empty.nativeElement.textContent).toContain('Aucun message');
    TestBed.resetTestingModule();

    const failed = await render(AdminMessagesComponent, {
      allMessages: () => throwError(() => new Error('refus')),
    });
    expect(failed.componentInstance.loaded()).toBe(true);
    expect(toastr.handleError).toHaveBeenCalled();
  });

  it('classe, rouvre et supprime un message', async () => {
    const setStatus = vi.fn(() => of(undefined));
    const remove = vi.fn(() => of(undefined));
    const fixture = await render(AdminMessagesComponent, {
      setMessageStatus: setStatus,
      deleteMessage: remove,
    });
    const page = fixture.componentInstance;

    page.setStatus(message(), 'done');
    page.setStatus(message(), 'new');
    expect(setStatus).toHaveBeenCalledWith('m1', 'done');
    expect(setStatus).toHaveBeenCalledWith('m1', 'new');

    answer(page.dialog, false);
    page.remove(message());
    expect(remove).not.toHaveBeenCalled();
    answer(page.dialog, true);
    page.remove(message());
    expect(remove).toHaveBeenCalledWith('m1');
  });

  it('remonte un echec d ecriture', async () => {
    const fixture = await render(AdminMessagesComponent, {
      setMessageStatus: () => throwError(() => new Error('refus')),
    });
    fixture.componentInstance.setStatus(message(), 'done');
    expect(toastr.handleError).toHaveBeenCalledWith(expect.any(Error), true);
  });
});
