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
import { Router } from '@angular/router';
import { filter, switchMap } from 'rxjs';
import { callableMessage } from '../../admin/admin-format';
import { AdminApiService } from '../../core/services/admin-api.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Rubrique Transfert admin : donner ses droits a un autre compte. */
@Component({
  selector: 'app-transfer-card',
  imports: [FormsModule, MatFormFieldModule, MatInputModule],
  templateUrl: './transfer-card.component.html',
  styleUrls: ['../param-card.css', './transfer-card.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransferCardComponent {
  private readonly api = inject(AdminApiService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly email = signal('');
  readonly transferring = signal(false);
  readonly isValid = computed(() => EMAIL_PATTERN.test(this.email().trim()));

  transfer(): void {
    const email = this.email().trim();
    if (!this.isValid()) {
      return;
    }
    this.dialog
      .open(ConfirmationDialogComponent, {
        data: `donner les droits admin à ${email} et perdre les vôtres`,
      })
      .afterClosed()
      .pipe(
        filter((ok: boolean) => ok),
        switchMap(() => {
          this.transferring.set(true);
          return this.api.transferAdmin(email);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.transferring.set(false);
          this.toastr.info(
            `Droits transférés à ${result.email}. Reconnectez-vous.`,
            'Transfert admin',
          );
          void this.router.navigate(['/accueil']);
        },
        error: (error) => {
          this.transferring.set(false);
          this.toastr.error(callableMessage(error));
        },
      });
  }
}
