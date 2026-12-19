import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LoadingService } from '../../core/services/loading.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { UserService } from '../../core/services/user.service';
import { fieldError } from '../auth-form';

/** Mot de passe oublie : un lien de reinitialisation par email. */
@Component({
  selector: 'app-forgot',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule],
  templateUrl: './forgot.component.html',
  styleUrl: '../auth-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotComponent {
  private readonly userService = inject(UserService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly loadingService = inject(LoadingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly back = output<void>();

  readonly busy = signal(false);
  readonly sentTo = signal<string | null>(null);

  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly fieldError = () => fieldError(this.form.get('email'));

  send(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.reset(this.form.getRawValue().email);
  }

  resend(): void {
    const email = this.sentTo();
    if (email) {
      this.reset(email);
    }
  }

  private reset(email: string): void {
    this.busy.set(true);
    this.userService
      .passwordReset(email)
      .pipe(this.loadingService.track(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.sentTo.set(email);
          this.toastr.info(
            `Un lien de réinitialisation a été envoyé à ${email}`,
            'Mot de passe',
          );
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.toastr.handleError(error);
        },
      });
  }
}
