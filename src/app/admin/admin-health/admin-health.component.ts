import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { filter, switchMap } from 'rxjs';
import {
  AdminApiService,
  ErrorLog,
} from '../../core/services/admin-api.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { count, dateTime, since } from '../admin-format';
import { ErrorGroup, groupErrors } from './error-groups';

const DAY_MS = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-admin-health',
  imports: [MatProgressSpinnerModule, RouterLink],
  templateUrl: './admin-health.component.html',
  styleUrls: ['../admin-shared.css', './admin-health.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminHealthComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly count = count;
  readonly since = since;
  readonly dateTime = dateTime;

  readonly loading = signal(true);
  readonly logs = signal<ErrorLog[]>([]);
  readonly expanded = signal<string | null>(null);
  readonly groups = computed(() => groupErrors(this.logs()));

  readonly stats = computed(() => {
    const now = Date.now();
    const times = this.logs().map(
      (log) => log.createdAt?.toDate?.().getTime() ?? 0,
    );
    return {
      total: this.logs().length,
      last24h: times.filter((time) => now - time <= DAY_MS).length,
      last7d: times.filter((time) => now - time <= 7 * DAY_MS).length,
      distinct: this.groups().length,
    };
  });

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

  toggle(group: ErrorGroup): void {
    this.expanded.update((current) =>
      current === group.message ? null : group.message,
    );
  }

  resolve(group: ErrorGroup, event: Event): void {
    event.stopPropagation();
    this.delete(group.ids, `effacer ces ${group.count} erreur(s)`);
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
          this.toastr.info('Erreurs effacées', 'Santé');
        },
        error: (error) => this.toastr.handleError(error, true),
      });
  }
}
