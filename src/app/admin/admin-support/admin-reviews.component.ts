import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { catchError, filter, of, switchMap, tap } from 'rxjs';
import {
  Review,
  REVIEW_STATUS_LABELS,
  ReviewStatus,
} from '../../core/interfaces/support';
import { SupportService } from '../../core/services/support.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { since } from '../admin-format';

const REVIEW_STATUS_TOASTS: Record<ReviewStatus, string> = {
  published: 'Avis publié sur l’accueil',
  pending: 'Avis retiré de l’accueil',
  rejected: 'Avis écarté',
};

@Component({
  selector: 'app-admin-reviews',
  imports: [RouterLink],
  templateUrl: './admin-reviews.component.html',
  styleUrls: ['../admin-shared.css', './admin-reviews.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminReviewsComponent {
  private readonly support = inject(SupportService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly statusLabels = REVIEW_STATUS_LABELS;
  readonly since = since;
  readonly filters: ReviewStatus[] = ['pending', 'published', 'rejected'];

  readonly loaded = signal(false);
  readonly reviews = toSignal(
    this.support.allReviews().pipe(
      tap(() => this.loaded.set(true)),
      catchError((error) => {
        this.loaded.set(true);
        this.toastr.handleError(error);
        return of([] as Review[]);
      }),
    ),
    { initialValue: [] as Review[] },
  );

  readonly status = signal<ReviewStatus>('pending');
  readonly visible = computed(() =>
    this.reviews().filter((review) => review.status === this.status()),
  );

  readonly summary = computed(() => {
    const published = this.reviews().filter(
      (review) => review.status === 'published',
    );
    const average = published.length
      ? published.reduce((total, review) => total + review.rating, 0) /
        published.length
      : 0;
    return {
      published: published.length,
      average: Math.round(average * 10) / 10,
      byStatus: Object.fromEntries(
        this.filters.map((status) => [
          status,
          this.reviews().filter((review) => review.status === status).length,
        ]),
      ) as Record<ReviewStatus, number>,
    };
  });

  stars(rating: number): string {
    return '★'.repeat(rating) + '☆'.repeat(Math.max(0, 5 - rating));
  }

  setStatus(review: Review, status: ReviewStatus): void {
    this.support
      .setReviewStatus(review.userId, status)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.toastr.info(REVIEW_STATUS_TOASTS[status], 'Avis'),
        error: (error) => this.toastr.handleError(error, true),
      });
  }

  remove(review: Review): void {
    this.dialog
      .open(ConfirmationDialogComponent, {
        data: `supprimer l’avis de ${review.username}`,
      })
      .afterClosed()
      .pipe(
        filter((ok: boolean) => ok),
        switchMap(() => this.support.deleteReview(review.userId)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.toastr.info('Avis supprimé', 'Avis'),
        error: (error) => this.toastr.handleError(error, true),
      });
  }
}
