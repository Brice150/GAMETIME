import { EnvironmentProviders, Provider, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../testing/test-providers';
import { ToastrHelperService } from '../core/services/toastr-helper.service';
import {
  EMAIL_ALREADY_VERIFIED,
  EMAIL_NOT_VERIFIED,
  UserService,
} from '../core/services/user.service';
import { fieldError, passwordsMatch } from './auth-form';
import { ForgotComponent } from './forgot/forgot.component';
import { LoginComponent } from './login/login.component';
import { RegisterComponent } from './register/register.component';

const coded = (code: string) => throwError(() => ({ code }));

async function render<T>(
  component: Type<T>,
  extra: (Provider | EnvironmentProviders)[] = [],
): Promise<ComponentFixture<T>> {
  await TestBed.configureTestingModule({
    imports: [component],
    providers: appTestProviders(extra),
  }).compileComponents();
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  return fixture;
}

const toastr = () => TestBed.inject(ToastrHelperService);
const text = (fixture: ComponentFixture<unknown>) =>
  (fixture.nativeElement as HTMLElement).textContent ?? '';

afterEach(() => TestBed.resetTestingModule());

describe('auth-form', () => {
  it('decrit l erreur de chaque champ touche', () => {
    const control = new FormControl('');
    expect(fieldError(control)).toBe('');
    control.markAsTouched();
    control.setErrors({ required: true });
    expect(fieldError(control)).toBe('Ce champ est requis');
    control.setErrors({ email: true });
    expect(fieldError(control)).toBe('Adresse email invalide');
    control.setErrors({ minlength: true });
    expect(fieldError(control)).toContain('minimum');
    control.setErrors({ maxlength: true });
    expect(fieldError(control)).toContain('maximum');
    control.setErrors({ autre: true });
    expect(fieldError(control)).toBe('Valeur invalide');
    expect(fieldError(null)).toBe('');
  });

  it('compare le mot de passe et sa confirmation', () => {
    const group = new FormGroup({
      password: new FormControl('secret1'),
      passwordConfirmation: new FormControl(''),
    });
    expect(passwordsMatch(group)).toBeNull();
    group.controls.passwordConfirmation.setValue('autre');
    expect(passwordsMatch(group)).toEqual({ passwordMismatch: true });
    group.controls.passwordConfirmation.setValue('secret1');
    expect(passwordsMatch(group)).toBeNull();
  });
});

describe('LoginComponent', () => {
  const fill = (component: LoginComponent) =>
    component.form.setValue({
      email: 'joueur@example.com',
      password: 'secret1',
    });

  it('refuse un formulaire incomplet', async () => {
    const signIn = vi.fn();
    const fixture = await render(LoginComponent, [
      override(UserService, { signInWithEmail: signIn }),
    ]);
    fixture.componentInstance.login();
    fixture.componentInstance.resendVerification();
    fixture.detectChanges();

    expect(signIn).not.toHaveBeenCalled();
    expect(fixture.componentInstance.fieldError('email')).toBe(
      'Ce champ est requis',
    );
  });

  it('annonce la connexion reussie', async () => {
    const fixture = await render(LoginComponent);
    const component = fixture.componentInstance;
    const authenticated = vi.fn();
    component.authenticated.subscribe(authenticated);
    fill(component);

    component.login();

    expect(authenticated).toHaveBeenCalled();
    expect(component.busy()).toBe(false);
  });

  it('propose de renvoyer la confirmation d une adresse non confirmee', async () => {
    vi.useFakeTimers();
    const fixture = await render(LoginComponent, [
      override(UserService, {
        signInWithEmail: () => coded(EMAIL_NOT_VERIFIED),
      }),
    ]);
    const component = fixture.componentInstance;
    const handleError = vi.spyOn(toastr(), 'handleError');
    fill(component);

    component.login();
    fixture.detectChanges();

    expect(component.emailNotVerified()).toBe(true);
    expect(component.invalid()).toBe(true);
    expect(handleError).toHaveBeenCalled();
    expect(text(fixture)).toContain('Renvoyer l’email de confirmation');
    vi.advanceTimersByTime(600);
    expect(component.invalid()).toBe(false);
    vi.useRealTimers();
  });

  it('renvoie le lien de confirmation', async () => {
    const fixture = await render(LoginComponent);
    const component = fixture.componentInstance;
    const info = vi.spyOn(toastr(), 'info');
    fill(component);
    component.emailNotVerified.set(true);

    component.resendVerification();

    expect(component.emailNotVerified()).toBe(false);
    expect(info).toHaveBeenCalledWith(
      'Un nouveau lien de confirmation a été envoyé à joueur@example.com',
      'Vérification',
    );
  });

  it('referme l invitation si l adresse est deja confirmee', async () => {
    const fixture = await render(LoginComponent, [
      override(UserService, {
        resendVerificationEmail: () => coded(EMAIL_ALREADY_VERIFIED),
      }),
    ]);
    const component = fixture.componentInstance;
    fill(component);
    component.emailNotVerified.set(true);

    component.resendVerification();

    expect(component.emailNotVerified()).toBe(false);
  });

  it('garde l invitation sur un autre echec d envoi', async () => {
    const fixture = await render(LoginComponent, [
      override(UserService, {
        resendVerificationEmail: () => coded('auth/too-many-requests'),
      }),
    ]);
    const component = fixture.componentInstance;
    const handleError = vi.spyOn(toastr(), 'handleError');
    fill(component);
    component.emailNotVerified.set(true);

    component.resendVerification();

    expect(component.emailNotVerified()).toBe(true);
    expect(handleError).toHaveBeenCalled();
  });

  it('signale de mauvais identifiants et affiche le mot de passe', async () => {
    const fixture = await render(LoginComponent, [
      override(UserService, {
        signInWithEmail: () => coded('auth/invalid-credential'),
      }),
    ]);
    const component = fixture.componentInstance;
    fill(component);

    component.login();

    expect(component.emailNotVerified()).toBe(false);
    (
      (fixture.nativeElement as HTMLElement).querySelector(
        '.reveal',
      ) as HTMLElement
    ).click();
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('input[formControlName=password]')
        ?.getAttribute('type'),
    ).toBe('text');
  });
});

describe('RegisterComponent', () => {
  const fill = (component: RegisterComponent, confirmation = 'secret1') =>
    component.form.setValue({
      email: 'joueur@example.com',
      password: 'secret1',
      passwordConfirmation: confirmation,
    });

  it('refuse deux mots de passe differents', async () => {
    const register = vi.fn();
    const fixture = await render(RegisterComponent, [
      override(UserService, { register }),
    ]);
    const component = fixture.componentInstance;
    fill(component, 'autre12');

    component.register();
    fixture.detectChanges();

    expect(register).not.toHaveBeenCalled();
    expect(component.mismatch()).toBe(true);
    expect(text(fixture)).toContain('Les mots de passe ne correspondent pas');
  });

  it('cree le compte puis attend la confirmation de l adresse', async () => {
    const fixture = await render(RegisterComponent);
    const component = fixture.componentInstance;
    fill(component);

    component.register();
    fixture.detectChanges();

    expect(component.sentTo()).toBe('joueur@example.com');
    expect(text(fixture)).toContain('Vérifiez votre boîte mail');
  });

  it('signale un echec d inscription', async () => {
    const fixture = await render(RegisterComponent, [
      override(UserService, {
        register: () => coded('auth/email-already-in-use'),
      }),
    ]);
    const component = fixture.componentInstance;
    const handleError = vi.spyOn(toastr(), 'handleError');
    fill(component);

    component.register();

    expect(handleError).toHaveBeenCalled();
    expect(component.sentTo()).toBeNull();
  });

  it('entre une fois l adresse confirmee', async () => {
    const fixture = await render(RegisterComponent);
    const component = fixture.componentInstance;
    const authenticated = vi.fn();
    component.authenticated.subscribe(authenticated);
    fill(component);

    component.verified();

    expect(authenticated).toHaveBeenCalled();
  });

  it('rappelle de confirmer l adresse avant d entrer', async () => {
    const fixture = await render(RegisterComponent, [
      override(UserService, {
        signInWithEmail: () => coded(EMAIL_NOT_VERIFIED),
      }),
    ]);
    const component = fixture.componentInstance;
    const handleError = vi.spyOn(toastr(), 'handleError');
    fill(component);

    component.verified();

    expect(handleError).toHaveBeenCalled();
    expect(component.busy()).toBe(false);
  });

  it('renvoie le lien, ou entre si l adresse est deja confirmee', async () => {
    const resend = vi
      .fn()
      .mockReturnValueOnce(of(undefined))
      .mockReturnValueOnce(coded(EMAIL_ALREADY_VERIFIED))
      .mockReturnValueOnce(coded('auth/too-many-requests'));
    const fixture = await render(RegisterComponent, [
      override(UserService, {
        resendVerificationEmail: resend,
        signInWithEmail: () => of({ user: {} }),
      }),
    ]);
    const component = fixture.componentInstance;
    const info = vi.spyOn(toastr(), 'info');
    const handleError = vi.spyOn(toastr(), 'handleError');
    const authenticated = vi.fn();
    component.authenticated.subscribe(authenticated);
    fill(component);
    component.sentTo.set('joueur@example.com');

    component.resendVerification();
    expect(info).toHaveBeenCalledWith(
      'Un nouveau lien de confirmation a été envoyé à joueur@example.com',
      'Vérification',
    );

    component.resendVerification();
    expect(authenticated).toHaveBeenCalled();

    component.resendVerification();
    expect(handleError).toHaveBeenCalled();
  });
});

describe('ForgotComponent', () => {
  it('refuse une adresse vide', async () => {
    const reset = vi.fn();
    const fixture = await render(ForgotComponent, [
      override(UserService, { passwordReset: reset }),
    ]);
    fixture.componentInstance.send();
    fixture.componentInstance.resend();

    expect(reset).not.toHaveBeenCalled();
    expect(fixture.componentInstance.fieldError()).toBe('Ce champ est requis');
  });

  it('envoie le lien puis le renvoie', async () => {
    const reset = vi.fn(() => of(undefined));
    const fixture = await render(ForgotComponent, [
      override(UserService, { passwordReset: reset }),
    ]);
    const component = fixture.componentInstance;
    component.form.setValue({ email: 'joueur@example.com' });

    component.send();
    fixture.detectChanges();
    expect(text(fixture)).toContain('Lien envoyé');

    component.resend();
    expect(reset).toHaveBeenCalledTimes(2);
  });

  it('signale un echec d envoi', async () => {
    const fixture = await render(ForgotComponent, [
      override(UserService, {
        passwordReset: () => coded('auth/invalid-email'),
      }),
    ]);
    const component = fixture.componentInstance;
    const handleError = vi.spyOn(toastr(), 'handleError');
    component.form.setValue({ email: 'joueur@example.com' });

    component.send();

    expect(handleError).toHaveBeenCalled();
    expect(component.sentTo()).toBeNull();
  });

  it('revient a la connexion', async () => {
    const fixture = await render(ForgotComponent);
    const back = vi.fn();
    fixture.componentInstance.back.subscribe(back);

    (
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        'button',
      )[1] as HTMLElement
    ).click();

    expect(back).toHaveBeenCalled();
  });
});
