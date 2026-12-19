import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Memes bornes que Life Rise pour un mot de passe. */
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 40;

/** Le mot de passe et sa confirmation doivent etre identiques. */
export function passwordsMatch(
  group: AbstractControl,
): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirmation = group.get('passwordConfirmation')?.value;
  return confirmation && password !== confirmation
    ? { passwordMismatch: true }
    : null;
}

/** Message d'un champ invalide deja touche, vide sinon. */
export function fieldError(control: AbstractControl | null): string {
  if (!control?.touched || control.valid) {
    return '';
  }
  if (control.hasError('required')) {
    return 'Ce champ est requis';
  }
  if (control.hasError('email')) {
    return 'Adresse email invalide';
  }
  if (control.hasError('minlength')) {
    return `${PASSWORD_MIN} caractères au minimum`;
  }
  if (control.hasError('maxlength')) {
    return `${PASSWORD_MAX} caractères au maximum`;
  }
  return 'Valeur invalide';
}
