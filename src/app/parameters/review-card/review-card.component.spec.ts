import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../../testing/test-providers';
import { SupportService } from '../../core/services/support.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { PlayerService } from '../../core/services/player.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ReviewCardComponent } from './review-card.component';

describe('ReviewCardComponent', () => {
  async function build(extra: unknown[] = []) {
    await TestBed.configureTestingModule({
      imports: [ReviewCardComponent],
      providers: appTestProviders(extra as never[]),
    }).compileComponents();
    const fixture = TestBed.createComponent(ReviewCardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.componentInstance;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('n envoie qu un avis note et assez long', async () => {
    const save = vi.fn(() => of(undefined));
    const card = await build([override(SupportService, { saveReview: save })]);

    card.rating.set(4);
    card.comment.set('Top');
    expect(card.valid()).toBe(false);

    card.comment.set('Super jeu entre amis !');
    card.save();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1', rating: 4, username: 'Test' }),
      undefined,
    );
  });

  it('reprend l avis existant', async () => {
    const card = await build([
      override(SupportService, {
        myReview: () =>
          of({
            userId: 'u1',
            rating: 5,
            comment: 'Excellent jeu',
            status: 'published',
            createdAt: 7,
            updatedAt: 7,
            username: 'Test',
            animal: '🐱',
          }),
      }),
    ]);
    expect(card.review()?.status).toBe('published');
    card.edit();
    expect(card.rating()).toBe(5);
    expect(card.comment()).toBe('Excellent jeu');
  });
});

describe('ReviewCardComponent, cas limites', () => {
  const toastr = { info: vi.fn(), error: vi.fn(), handleError: vi.fn() };

  async function build(extra: unknown[] = []) {
    await TestBed.configureTestingModule({
      imports: [ReviewCardComponent],
      providers: appTestProviders([
        override(ToastrHelperService, toastr),
        ...(extra as never[]),
      ]),
    }).compileComponents();
    const fixture = TestBed.createComponent(ReviewCardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const existing = {
    userId: 'u1',
    rating: 3,
    comment: 'Plutôt sympa',
    status: 'rejected' as const,
    createdAt: 7,
    updatedAt: 7,
    username: 'Test',
    animal: '🐱',
  };

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('affiche l avis, puis l edite et le renvoie en conservant sa date', async () => {
    const save = vi.fn(() => of(undefined));
    const track = vi.fn();
    const fixture = await build([
      override(SupportService, {
        myReview: () => of(existing),
        saveReview: save,
      }),
      override(AnalyticsService, { track }),
    ]);
    const card = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).toContain('Refusé');

    card.edit();
    fixture.detectChanges();
    card.comment.set('Finalement excellent');
    card.save();

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ rating: 3 }),
      7,
    );
    expect(track).toHaveBeenCalledWith('review_sent');
    expect(card.editing()).toBe(false);

    card.edit();
    card.cancel();
    expect(card.editing()).toBe(false);
  });

  it('propose de noter sans avis', async () => {
    const fixture = await build();
    fixture.componentInstance.rating.set(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Choisissez une note');
    fixture.componentInstance.editing.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea')).not.toBeNull();
  });

  it('ne retouche pas une saisie en cours quand l avis change', async () => {
    const review$ = new Subject<typeof existing | undefined>();
    const fixture = await build([
      override(SupportService, { myReview: () => review$ }),
    ]);
    const card = fixture.componentInstance;
    card.editing.set(true);
    card.comment.set('Brouillon');
    review$.next(existing);
    expect(card.comment()).toBe('Brouillon');
  });

  it('signale un envoi refuse et n envoie rien d invalide', async () => {
    const save = vi.fn(() => throwError(() => new Error('refus')));
    const fixture = await build([
      override(SupportService, { saveReview: save }),
    ]);
    const card = fixture.componentInstance;
    card.save();
    expect(save).not.toHaveBeenCalled();

    card.rating.set(5);
    card.comment.set('Un excellent jeu');
    card.save();
    expect(card.saving()).toBe(false);
    expect(toastr.handleError).toHaveBeenCalled();
  });

  it('supprime l avis apres confirmation', async () => {
    const remove = vi.fn(() => of(undefined));
    const fixture = await build([
      override(SupportService, {
        myReview: () => of(existing),
        deleteReview: remove,
      }),
    ]);
    const card = fixture.componentInstance;
    vi.spyOn(card.dialog, 'open').mockReturnValue({
      afterClosed: () => of(true),
    } as never);
    card.remove();
    expect(remove).toHaveBeenCalledWith('u1');
    expect(toastr.info).toHaveBeenCalledWith('Avis supprimé', 'Avis');
  });

  it('signale une suppression refusee', async () => {
    const fixture = await build([
      override(SupportService, {
        deleteReview: () => throwError(() => new Error('refus')),
      }),
    ]);
    const card = fixture.componentInstance;
    vi.spyOn(card.dialog, 'open').mockReturnValue({
      afterClosed: () => of(true),
    } as never);
    card.remove();
    expect(toastr.handleError).toHaveBeenCalled();
  });

  it('ne fait rien sans joueur', async () => {
    const save = vi.fn(() => of(undefined));
    const myReview = vi.fn(() => of(undefined));
    const fixture = await build([
      override(SupportService, { saveReview: save, myReview }),
      override(PlayerService, { currentPlayerSig: signal(null) }),
    ]);
    const card = fixture.componentInstance;
    card.rating.set(5);
    card.comment.set('Un excellent jeu');
    card.save();
    const open = vi.spyOn(card.dialog, 'open');
    card.remove();
    expect(save).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(myReview).not.toHaveBeenCalled();
  });
});
