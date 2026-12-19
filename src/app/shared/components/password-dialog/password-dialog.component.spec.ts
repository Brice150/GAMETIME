import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appTestProviders } from '../../../../testing/test-providers';
import {
  PasswordDialogComponent,
  PasswordDialogMode,
} from './password-dialog.component';

describe('PasswordDialogComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function build(mode: PasswordDialogMode) {
    const close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PasswordDialogComponent],
      providers: appTestProviders([
        { provide: MAT_DIALOG_DATA, useValue: mode },
        { provide: MatDialogRef, useValue: { close } },
      ]),
    }).compileComponents();
    const fixture = TestBed.createComponent(PasswordDialogComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, close };
  }

  it('demande l ancien mot de passe pour le changer', async () => {
    const { fixture, component, close } = await build('change');
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('Mot de passe actuel');
    component.confirm();
    expect(close).not.toHaveBeenCalled();
    expect(component.fieldError('currentPassword')).toBe('Ce champ est requis');

    component.form.patchValue({
      currentPassword: 'ancien',
      password: 'nouveau',
      passwordConfirmation: 'nouveau',
    });
    component.confirm();
    expect(close).toHaveBeenCalledWith({
      email: '',
      currentPassword: 'ancien',
      password: 'nouveau',
    });
  });

  it('demande une adresse pour lier un compte invite', async () => {
    const { fixture, component, close } = await build('link');

    expect(component.title).toBe('Lier une adresse email');
    component.form.patchValue({
      email: 'joueur@example.com',
      password: 'secret1',
      passwordConfirmation: 'autre12',
    });
    component.form.get('passwordConfirmation')?.markAsTouched();
    fixture.detectChanges();
    expect(component.mismatch()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Les mots de passe ne correspondent pas',
    );

    component.form.patchValue({ passwordConfirmation: 'secret1' });
    component.confirm();
    expect(close).toHaveBeenCalledWith({
      email: 'joueur@example.com',
      currentPassword: '',
      password: 'secret1',
    });
  });

  it('se ferme sans rien sur Annuler', async () => {
    const { component, close } = await build('set');

    expect(component.title).toBe('Définir un mot de passe');
    component.cancel();
    expect(close).toHaveBeenCalledWith(false);
  });
});
