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
import { Credentials } from '../../core/interfaces/user';
import { LoadingService } from '../../core/services/loading.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import {
  EMAIL_ALREADY_VERIFIED,
  EMAIL_NOT_VERIFIED,
  UserService,
} from '../../core/services/user.service';
import { fieldError, PASSWORD_MAX, PASSWORD_MIN } from '../auth-form';

const codeOf = (error: unknown): string =>
  String((error as { code?: string })?.code ?? '');

/** Connexion par email et mot de passe, comme sur Life Rise. */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule],
  templateUrl: './login.component.html',
  styleUrl: '../auth-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly userService = inject(UserService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly loadingService = inject(LoadingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly authenticated = output<void>();
  readonly forgotten = output<void>();

  readonly busy = signal(false);
  readonly invalid = signal(false);
  readonly emailNotVerified = signal(false);
  readonly showPassword = signal(false);

  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(PASSWORD_MIN),
        Validators.maxLength(PASSWORD_MAX),
      ],
    ],
  });

  readonly fieldError = (key: 'email' | 'password') =>
    fieldError(this.form.get(key));

  login(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.emailNotVerified.set(false);
    this.userService
      .signInWithEmail(this.form.getRawValue() as Credentials)
      .pipe(this.loadingService.track(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.authenticated.emit();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.shake();
          if (codeOf(error) === EMAIL_NOT_VERIFIED) {
            this.emailNotVerified.set(true);
          }
          this.toastr.handleError(error);
        },
      });
  }

  resendVerification(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    const { email } = this.form.getRawValue();
    this.userService
      .resendVerificationEmail(this.form.getRawValue() as Credentials)
      .pipe(this.loadingService.track(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.emailNotVerified.set(false);
          this.toastr.info(
            `Un nouveau lien de confirmation a été envoyé à ${email}`,
            'Vérification',
          );
        },
        error: (error: unknown) => {
          this.busy.set(false);
          if (codeOf(error) === EMAIL_ALREADY_VERIFIED) {
            this.emailNotVerified.set(false);
          }
          this.toastr.handleError(error);
        },
      });
  }

  private shake(): void {
    this.invalid.set(true);
    setTimeout(() => this.invalid.set(false), 600);
  }
}
