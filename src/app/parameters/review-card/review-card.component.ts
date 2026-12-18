import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { catchError, filter, of, switchMap } from 'rxjs';
import {
  Review,
  REVIEW_MAX_LENGTH,
  REVIEW_MIN_LENGTH,
  REVIEW_STATUS_LABELS,
} from '../../core/interfaces/support';
import { AnalyticsService } from '../../core/services/analytics.service';
import { PlayerService } from '../../core/services/player.service';
import { SupportService } from '../../core/services/support.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';

/**
 * Avis du joueur sur Game Time. Relu par l'admin avant d'apparaitre sur la
 * page d'accueil ; le modifier le renvoie en relecture.
 */
@Component({
  selector: 'app-review-card',
  imports: [FormsModule, MatFormFieldModule, MatInputModule],
  templateUrl: './review-card.component.html',
  styleUrl: './review-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewCardComponent {
  private readonly support = inject(SupportService);
  private readonly playerService = inject(PlayerService);
  private readonly analytics = inject(AnalyticsService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly statusLabels = REVIEW_STATUS_LABELS;
  readonly minLength = REVIEW_MIN_LENGTH;
  readonly maxLength = REVIEW_MAX_LENGTH;
  readonly scale = [1, 2, 3, 4, 5];

  readonly review = signal<Review | null>(null);
  readonly editing = signal(false);
  readonly saving = signal(false);
  readonly rating = signal(0);
  readonly comment = signal('');

  readonly valid = computed(
    () =>
      this.rating() >= 1 &&
      this.comment().trim().length >= REVIEW_MIN_LENGTH &&
      this.comment().trim().length <= REVIEW_MAX_LENGTH,
  );

  private readonly player = this.playerService.currentPlayerSig;

  constructor() {
    toObservable(computed(() => this.player()?.userId ?? ''))
      .pipe(
        filter((uid) => !!uid),
        switchMap((uid) =>
          this.support.myReview(uid).pipe(catchError(() => of(undefined))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((review) => {
        this.review.set(review ?? null);
        if (!this.editing()) {
          this.rating.set(review?.rating ?? 0);
          this.comment.set(review?.comment ?? '');
        }
      });
  }

  edit(): void {
    const review = this.review();
    this.rating.set(review?.rating ?? 0);
    this.comment.set(review?.comment ?? '');
    this.editing.set(true);
  }

  cancel(): void {
    this.editing.set(false);
  }

  save(): void {
    const player = this.player();
    if (!player?.userId || !this.valid()) {
      return;
    }
    this.saving.set(true);
    this.support
      .saveReview(
        {
          userId: player.userId,
          username: player.username,
          animal: player.animal,
          rating: this.rating(),
          comment: this.comment(),
        },
        this.review()?.createdAt,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.editing.set(false);
          this.analytics.track('review_sent');
          this.toastr.info(
            'Merci ! Votre avis sera relu avant publication.',
            'Avis',
          );
        },
        error: (error) => {
          this.saving.set(false);
          this.toastr.handleError(error);
        },
      });
  }

  remove(): void {
    const uid = this.player()?.userId;
    if (!uid) {
      return;
    }
    this.dialog
      .open(ConfirmationDialogComponent, { data: 'supprimer votre avis' })
      .afterClosed()
      .pipe(
        filter((ok: boolean) => ok),
        switchMap(() => this.support.deleteReview(uid)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.editing.set(false);
          this.toastr.info('Avis supprimé', 'Avis');
        },
        error: (error) => this.toastr.handleError(error),
      });
  }
}
