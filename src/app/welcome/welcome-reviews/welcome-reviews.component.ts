import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Firestore } from '@angular/fire/firestore';
import { catchError, of, take } from 'rxjs';
import { Review } from '../../core/interfaces/support';
import { SupportService } from '../../core/services/support.service';

const SHOWN = 6;

/**
 * Avis publies par l'admin, sur la page d'accueil. Lus dans le navigateur
 * seulement : la page prerendue n'en depend pas, et sans avis la section
 * ne s'affiche pas.
 */
@Component({
  selector: 'app-welcome-reviews',
  templateUrl: './welcome-reviews.component.html',
  styleUrl: './welcome-reviews.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WelcomeReviewsComponent implements OnInit {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly reviews = signal<Review[]>([]);
  readonly scale = [1, 2, 3, 4, 5];

  readonly shown = computed(() => this.reviews().slice(0, SHOWN));
  readonly average = computed(() => {
    const reviews = this.reviews();
    if (!reviews.length) return 0;
    const total = reviews.reduce((sum, review) => sum + review.rating, 0);
    return Math.round((total / reviews.length) * 10) / 10;
  });

  ngOnInit(): void {
    if (!this.isBrowser || !this.injector.get(Firestore, null)) {
      return;
    }
    this.injector
      .get(SupportService)
      .publishedReviews()
      .pipe(
        take(1),
        catchError(() => of([] as Review[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((reviews) => this.reviews.set(reviews));
  }
}
