import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { filter, switchMap } from 'rxjs';
import {
  AdminApiService,
  ErrorLog,
} from '../../core/services/admin-api.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { dateTime } from '../admin-format';
import { PageSkeletonComponent } from '../../shared/components/page-skeleton/page-skeleton.component';

/**
 * Sante technique : les erreurs remontees par les navigateurs, une carte par
 * erreur avec ses logs, de la plus recente a la plus ancienne.
 */
@Component({
  selector: 'app-admin-health',
  imports: [PageSkeletonComponent, RouterLink],
  templateUrl: './admin-health.component.html',
  styleUrls: ['../admin-shared.css', './admin-health.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminHealthComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly loading = signal(true);
  readonly logs = signal<ErrorLog[]>([]);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .errors(300)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (logs) => {
          this.logs.set(logs);
          this.loading.set(false);
        },
        error: (error) => {
          this.loading.set(false);
          this.toastr.handleError(error);
        },
      });
  }

  when(error: ErrorLog): string {
    const date = error.createdAt?.toDate?.();
    return date ? dateTime(date.getTime()) : 'Date inconnue';
  }

  remove(error: ErrorLog): void {
    this.delete([error.id], 'supprimer cette erreur');
  }

  clearAll(): void {
    this.delete(
      this.logs().map((log) => log.id),
      `effacer les ${this.logs().length} erreurs affichées`,
    );
  }

  private delete(ids: string[], action: string): void {
    this.dialog
      .open(ConfirmationDialogComponent, { data: action })
      .afterClosed()
      .pipe(
        filter((ok: boolean) => ok),
        switchMap(() => this.api.deleteErrors(ids)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          const removed = new Set(ids);
          this.logs.update((logs) =>
            logs.filter((log) => !removed.has(log.id)),
          );
          this.toastr.info(
            ids.length > 1 ? 'Erreurs effacées' : 'Erreur supprimée',
            'Santé technique',
          );
        },
        error: (error) => this.toastr.handleError(error, true),
      });
  }
}
