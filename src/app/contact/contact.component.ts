import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { SupportService } from '../core/services/support.service';
import { ToastrHelperService } from '../core/services/toastr-helper.service';
import { UserService } from '../core/services/user.service';
import { PublicFooterComponent } from '../shared/components/public-footer/public-footer.component';
import { PublicTopbarComponent } from '../shared/components/public-topbar/public-topbar.component';

export const CONTACT_LIMITS = {
  name: { min: 2, max: 50 },
  subject: { min: 2, max: 80 },
  message: { min: 10, max: 2000 },
};

// Page Contact, ouverte a tous : le message est range cote serveur et lu
// dans Admin > Support > Messages. Un lien `mailto:` ne marchait que sur un
// appareil ou une messagerie est configuree.
@Component({
  selector: 'app-contact',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    PublicTopbarComponent,
    PublicFooterComponent,
  ],
  templateUrl: './contact.component.html',
  styleUrl: './contact.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly support = inject(SupportService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly userService = inject(UserService);
  private readonly title = inject(Title);
  private readonly destroyRef = inject(DestroyRef);
  private previousTitle = '';

  readonly limits = CONTACT_LIMITS;
  readonly loggedIn = computed(() => !!this.userService.currentUserSig());
  readonly sending = signal(false);
  readonly sent = signal(false);

  readonly form = this.fb.nonNullable.group({
    name: [
      '',
      [
        Validators.required,
        Validators.minLength(CONTACT_LIMITS.name.min),
        Validators.maxLength(CONTACT_LIMITS.name.max),
      ],
    ],
    email: ['', [Validators.required, Validators.email]],
    subject: [
      '',
      [
        Validators.required,
        Validators.minLength(CONTACT_LIMITS.subject.min),
        Validators.maxLength(CONTACT_LIMITS.subject.max),
      ],
    ],
    message: [
      '',
      [
        Validators.required,
        Validators.minLength(CONTACT_LIMITS.message.min),
        Validators.maxLength(CONTACT_LIMITS.message.max),
      ],
    ],
  });

  ngOnInit(): void {
    this.previousTitle = this.title.getTitle();
    this.title.setTitle('Nous écrire | Game Time');

    const user = this.userService.currentUserSig();
    if (user?.email && !user.isAnonymous) {
      this.form.controls.email.setValue(user.email);
    }
  }

  ngOnDestroy(): void {
    this.title.setTitle(this.previousTitle);
  }

  fieldError(key: keyof typeof this.form.controls): string {
    const control = this.form.controls[key];
    if (!control.touched || control.valid) {
      return '';
    }
    if (control.hasError('required')) {
      return 'Champ requis';
    }
    if (control.hasError('email')) {
      return 'Adresse e-mail invalide';
    }
    if (control.hasError('minlength')) {
      return `Au moins ${control.getError('minlength').requiredLength} caractères`;
    }
    if (control.hasError('maxlength')) {
      return `Au plus ${control.getError('maxlength').requiredLength} caractères`;
    }
    return 'Valeur invalide';
  }

  submit(): void {
    if (this.form.invalid || this.sending()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.sending.set(true);
    this.support
      .sendContactMessage({
        name: value.name.trim(),
        email: value.email.trim(),
        subject: value.subject.trim(),
        message: value.message.trim(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.sent.set(true);
        },
        error: (error) => {
          this.sending.set(false);
          this.toastr.handleError(error, true);
        },
      });
  }

  writeAgain(): void {
    this.form.controls.subject.reset();
    this.form.controls.message.reset();
    this.sent.set(false);
  }
}
