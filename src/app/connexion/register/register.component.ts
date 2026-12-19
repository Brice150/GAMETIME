import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Credentials } from '../../core/interfaces/user';
import { LoadingService } from '../../core/services/loading.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import {
  EMAIL_ALREADY_VERIFIED,
  UserService,
} from '../../core/services/user.service';
import {
  fieldError,
  PASSWORD_MAX,
  PASSWORD_MIN,
  passwordsMatch,
} from '../auth-form';

const codeOf = (error: unknown): string =>
  String((error as { code?: string })?.code ?? '');

/**
 * Inscription par email, comme sur Life Rise : un lien de confirmation part,
 * puis le joueur revient ici et entre une fois son adresse confirmee.
 */
@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule],
  templateUrl: './register.component.html',
  styleUrl: '../auth-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  private readonly userService = inject(UserService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly loadingService = inject(LoadingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly authenticated = output<void>();

  readonly busy = signal(false);
  /** Adresse a confirmer, une fois le compte cree. */
  readonly sentTo = signal<string | null>(null);

  private readonly password: [string, ValidatorFn[]] = [
    '',
    [
      Validators.required,
      Validators.minLength(PASSWORD_MIN),
      Validators.maxLength(PASSWORD_MAX),
    ],
  ];

  readonly form = inject(FormBuilder).nonNullable.group(
    {
      email: ['', [Validators.required, Validators.email]],
      password: this.password,
      passwordConfirmation: this.password,
    },
    { validators: passwordsMatch },
  );

  readonly fieldError = (key: 'email' | 'password' | 'passwordConfirmation') =>
    fieldError(this.form.get(key));

  readonly mismatch = () =>
    this.form.hasError('passwordMismatch') &&
    !!this.form.get('passwordConfirmation')?.touched;

  private credentials(): Credentials {
    const { email, password } = this.form.getRawValue();
    return { email, password };
  }

  register(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.userService
      .register(this.credentials())
      .pipe(this.loadingService.track(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.sentTo.set(this.form.getRawValue().email);
          this.toastr.info(
            `Un lien de confirmation a été envoyé à ${this.sentTo()}`,
            'Bienvenue',
          );
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.toastr.handleError(error);
        },
      });
  }

  /** « J'ai confirmé » : la connexion n'aboutit que si l'adresse l'est. */
  verified(): void {
    this.busy.set(true);
    this.userService
      .signInWithEmail(this.credentials())
      .pipe(this.loadingService.track(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.authenticated.emit();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.toastr.handleError(error);
        },
      });
  }

  resendVerification(): void {
    this.busy.set(true);
    this.userService
      .resendVerificationEmail(this.credentials())
      .pipe(this.loadingService.track(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toastr.info(
            `Un nouveau lien de confirmation a été envoyé à ${this.sentTo()}`,
            'Vérification',
          );
        },
        error: (error: unknown) => {
          this.busy.set(false);
          if (codeOf(error) === EMAIL_ALREADY_VERIFIED) {
            this.verified();
            return;
          }
          this.toastr.handleError(error);
        },
      });
  }
}
