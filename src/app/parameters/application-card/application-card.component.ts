import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTimepickerModule } from '@angular/material/timepicker';
import { filter } from 'rxjs';
import {
  AppConfig,
  AppMode,
  BannerLevel,
} from '../../core/interfaces/app-config';
import { AdminApiService } from '../../core/services/admin-api.service';
import { AppConfigService } from '../../core/services/app-config.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { callableMessage } from '../../admin/admin-format';

export const BANNER_MAX_LENGTH = 280;

/** Date du calendrier et de l'horloge, `null` sans fin prevue. */
export function toEndsDate(time: number | null): Date | null {
  return time ? new Date(time) : null;
}

export function buildAppConfig(
  mode: AppMode,
  text: string,
  level: BannerLevel,
  endsAt: Date | null,
): AppConfig {
  return {
    mode,
    banner: mode === 'banner' ? { text: text.trim(), level } : null,
    maintenanceEndsAt:
      mode === 'maintenance' && endsAt ? endsAt.getTime() : null,
  };
}

@Component({
  selector: 'app-application-card',
  imports: [
    FormsModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTimepickerModule,
  ],
  // Calendrier et horloge de Material plutot que le champ natif
  // `datetime-local`, illisible dans le theme et different d'un navigateur a
  // l'autre.
  providers: [provideNativeDateAdapter()],
  templateUrl: './application-card.component.html',
  styleUrls: ['../param-card.css', './application-card.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationCardComponent {
  private readonly api = inject(AdminApiService);
  private readonly appConfig = inject(AppConfigService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly maxLength = BANNER_MAX_LENGTH;
  readonly modes: { value: AppMode; label: string; icon: string }[] = [
    { value: 'none', label: 'Normal', icon: 'bx-check-circle' },
    { value: 'banner', label: 'Annonce', icon: 'bxs-megaphone' },
    { value: 'maintenance', label: 'Maintenance', icon: 'bxs-wrench' },
  ];

  private current = this.appConfig.config();
  readonly mode = signal<AppMode>(this.current.mode);
  readonly text = signal(this.current.banner?.text ?? '');
  readonly level = signal<BannerLevel>(this.current.banner?.level ?? 'info');
  readonly endsAt = signal<Date | null>(
    toEndsDate(this.current.maintenanceEndsAt),
  );
  /** Pas de fin dans le passe : le calendrier commence aujourd'hui. */
  readonly today = new Date(new Date().setHours(0, 0, 0, 0));
  readonly saving = signal(false);

  readonly error = computed(() => {
    if (this.mode() === 'banner' && !this.text().trim()) {
      return 'Écrivez le texte de l’annonce.';
    }
    if (
      this.mode() === 'maintenance' &&
      (this.endsAt()?.getTime() ?? Infinity) <= Date.now()
    ) {
      return 'La fin de maintenance doit être dans le futur.';
    }
    return null;
  });

  /**
   * Le jour choisi garde l'heure deja saisie ; sans heure, la fin tombe a
   * 9 h, le plus souvent ce qu'on veut pour une remise en route.
   */
  setDay(day: Date | null): void {
    if (!day) {
      this.endsAt.set(null);
      return;
    }
    const previous = this.endsAt();
    const next = new Date(day);
    next.setHours(previous?.getHours() ?? 9, previous?.getMinutes() ?? 0, 0, 0);
    this.endsAt.set(next);
  }

  /** L'heure choisie s'applique au jour deja saisi, aujourd'hui sinon. */
  setTime(time: Date | null): void {
    if (!time) {
      return;
    }
    const next = new Date(this.endsAt() ?? new Date());
    next.setHours(time.getHours(), time.getMinutes(), 0, 0);
    this.endsAt.set(next);
  }

  clearEnd(): void {
    this.endsAt.set(null);
  }

  save(): void {
    if (this.error()) {
      return;
    }
    const config = buildAppConfig(
      this.mode(),
      this.text(),
      this.level(),
      this.endsAt(),
    );
    const run = () => {
      this.saving.set(true);
      this.api
        .setAppConfig(config)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.saving.set(false);
            this.appConfig.set(config);
            this.current = config;
            this.toastr.info('Configuration enregistrée', 'Application');
          },
          error: (error) => {
            this.saving.set(false);
            this.toastr.error(callableMessage(error));
          },
        });
    };

    if (config.mode !== 'maintenance' || this.current.mode === 'maintenance') {
      run();
      return;
    }
    this.dialog
      .open(ConfirmationDialogComponent, {
        data: 'fermer le jeu à tous les joueurs pendant la maintenance',
      })
      .afterClosed()
      .pipe(filter((ok: boolean) => ok))
      .subscribe(() => run());
  }
}
