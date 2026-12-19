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
  readonly migrating = signal(false);
  readonly migration = signal<{ migrated: number; total: number } | null>(null);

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

  /**
   * Temporaire : passe toutes les fiches aux nouveaux succes. Les medailles
   * ne bougent pas ; les anciens paliers recuperes sont oublies.
   */
  migrateAchievements(): void {
    this.dialog
      .open(ConfirmationDialogComponent, {
        data: 'migrer toutes les fiches vers les nouveaux succès',
      })
      .afterClosed()
      .pipe(
        filter((ok: boolean) => ok),
        switchMap(() => {
          this.migrating.set(true);
          return this.api.migrateAchievements();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.migrating.set(false);
          this.migration.set(result);
          this.toastr.info(
            `${result.migrated} fiche(s) migrée(s) sur ${result.total}`,
            'Succès',
          );
        },
        error: (error) => {
          this.migrating.set(false);
          this.toastr.handleError(error, true);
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
            'Santé',
          );
        },
        error: (error) => this.toastr.handleError(error, true),
      });
  }
}
