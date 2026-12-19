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
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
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

/** `AAAA-MM-JJTHH:MM` local, la valeur d'un champ datetime-local. */
export function toLocalInput(time: number | null): string {
  if (!time) return '';
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

export function buildAppConfig(
  mode: AppMode,
  text: string,
  level: BannerLevel,
  endsAt: string,
): AppConfig {
  return {
    mode,
    banner: mode === 'banner' ? { text: text.trim(), level } : null,
    maintenanceEndsAt:
      mode === 'maintenance' && endsAt ? new Date(endsAt).getTime() : null,
  };
}

@Component({
  selector: 'app-application-card',
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatSelectModule],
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
  readonly endsAt = signal(toLocalInput(this.current.maintenanceEndsAt));
  readonly saving = signal(false);

  readonly error = computed(() => {
    if (this.mode() === 'banner' && !this.text().trim()) {
      return 'Écrivez le texte de l’annonce.';
    }
    if (
      this.mode() === 'maintenance' &&
      this.endsAt() &&
      new Date(this.endsAt()).getTime() <= Date.now()
    ) {
      return 'La fin de maintenance doit être dans le futur.';
    }
    return null;
  });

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
