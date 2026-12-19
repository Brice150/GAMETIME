import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import {
  fieldError,
  PASSWORD_MAX,
  PASSWORD_MIN,
  passwordsMatch,
} from '../../../connexion/auth-form';

/**
 * - change : nouveau mot de passe d'un compte email, l'ancien a l'appui
 * - set : premier mot de passe d'un compte Google
 * - link : adresse et mot de passe pour lier un compte invite
 */
export type PasswordDialogMode = 'change' | 'set' | 'link';

export interface PasswordDialogResult {
  email: string;
  currentPassword: string;
  password: string;
}

const TITLES: Record<PasswordDialogMode, string> = {
  change: 'Modifier le mot de passe',
  set: 'Définir un mot de passe',
  link: 'Lier une adresse email',
};

@Component({
  selector: 'app-password-dialog',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule],
  templateUrl: './password-dialog.component.html',
  styleUrl: '../user-dialog/user-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasswordDialogComponent {
  private readonly dialogRef = inject(
    MatDialogRef<PasswordDialogComponent, PasswordDialogResult | false>,
  );
  readonly mode = inject<PasswordDialogMode>(MAT_DIALOG_DATA);
  readonly title = TITLES[this.mode];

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
      email: [
        '',
        this.mode === 'link' ? [Validators.required, Validators.email] : [],
      ],
      currentPassword: [
        '',
        this.mode === 'change' ? [Validators.required] : [],
      ],
      password: this.password,
      passwordConfirmation: this.password,
    },
    { validators: passwordsMatch },
  );

  readonly fieldError = (
    key: 'email' | 'currentPassword' | 'password' | 'passwordConfirmation',
  ) => fieldError(this.form.get(key));

  readonly mismatch = () =>
    this.form.hasError('passwordMismatch') &&
    !!this.form.get('passwordConfirmation')?.touched;

  cancel(): void {
    this.dialogRef.close(false);
  }

  confirm(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, currentPassword, password } = this.form.getRawValue();
    this.dialogRef.close({ email: email.trim(), currentPassword, password });
  }
}
