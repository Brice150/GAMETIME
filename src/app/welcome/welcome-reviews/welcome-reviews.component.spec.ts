import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../../testing/test-providers';
import { Review } from '../../core/interfaces/support';
import { SupportService } from '../../core/services/support.service';
import { WelcomeReviewsComponent } from './welcome-reviews.component';

const review = (userId: string, rating: number): Review => ({
  userId,
  username: `Joueur ${userId}`,
  animal: '🐱',
  rating,
  comment: 'Très bon jeu entre amis',
  status: 'published',
  createdAt: 1,
  updatedAt: 1,
});

describe('WelcomeReviewsComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function build(extra: unknown[]) {
    await TestBed.configureTestingModule({
      imports: [WelcomeReviewsComponent],
      providers: appTestProviders(extra as never[]),
    }).compileComponents();
    const fixture = TestBed.createComponent(WelcomeReviewsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('affiche les six derniers avis publies et leur moyenne', async () => {
    const reviews = Array.from({ length: 8 }, (_, index) =>
      review(`u${index}`, index % 2 ? 5 : 4),
    );
    const fixture = await build([
      { provide: Firestore, useValue: {} },
      override(SupportService, { publishedReviews: () => of(reviews) }),
    ]);
    expect(fixture.componentInstance.shown()).toHaveLength(6);
    expect(fixture.componentInstance.average()).toBe(4.5);
    expect(fixture.nativeElement.textContent).toContain('8 avis');
  });

  it('tronque un avis long et le deplie a la demande', async () => {
    const long = { ...review('u1', 5), comment: 'Super jeu. '.repeat(30) };
    const fixture = await build([
      { provide: Firestore, useValue: {} },
      override(SupportService, { publishedReviews: () => of([long]) }),
    ]);
    const component = fixture.componentInstance;
    expect(component.text(long).endsWith('…')).toBe(true);
    expect(component.text(long).length).toBeLessThan(long.comment.length);

    const button: HTMLButtonElement =
      fixture.nativeElement.querySelector('.more');
    expect(button.textContent).toContain('Lire la suite');
    button.click();
    fixture.detectChanges();
    expect(component.text(long)).toBe(long.comment);
    expect(button.textContent).toContain('Réduire');
  });

  it('ne montre rien sans avis ou si la lecture echoue', async () => {
    const fixture = await build([
      { provide: Firestore, useValue: {} },
      override(SupportService, {
        publishedReviews: () => throwError(() => new Error('refus')),
      }),
    ]);
    expect(fixture.componentInstance.average()).toBe(0);
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('ne lit rien sans Firestore ni au prerendu', async () => {
    const fixture = await build([]);
    expect(fixture.componentInstance.reviews()).toEqual([]);
    TestBed.resetTestingModule();

    const server = await build([
      { provide: Firestore, useValue: {} },
      { provide: PLATFORM_ID, useValue: 'server' },
      override(SupportService, {
        publishedReviews: () => of([review('u', 5)]),
      }),
    ]);
    expect(server.componentInstance.reviews()).toEqual([]);
  });
});
