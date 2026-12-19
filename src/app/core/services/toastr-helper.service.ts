import { Injectable, inject } from '@angular/core';
import { toast } from 'ngx-sonner';
import { Observable, Subject } from 'rxjs';
import { LoggingService } from './logging.service';

// Rien de ce que renvoie Firebase n'est lisible par un joueur : les codes
// connus sont traduits, le reste est journalise et remplace par un message
// generique.
const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Identifiants incorrects',
  'auth/wrong-password': 'Identifiants incorrects',
  'auth/user-not-found': 'Identifiants incorrects',
  'auth/invalid-email': 'Adresse email invalide',
  'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse',
  'auth/weak-password': 'Mot de passe trop court (6 caractères minimum)',
  'auth/too-many-requests': 'Trop de tentatives, réessayez dans un instant',
  'auth/network-request-failed': 'Connexion impossible, vérifiez votre réseau',
  'auth/popup-blocked':
    'La fenêtre de connexion a été bloquée par le navigateur',
  'auth/requires-recent-login': 'Reconnectez-vous pour effectuer cette action',
  'auth/account-exists-with-different-credential':
    'Un compte existe déjà avec une autre méthode de connexion',
  'auth/user-disabled': 'Ce compte a été désactivé',
  'auth/email-not-verified':
    'Adresse non confirmée : cliquez sur le lien reçu par email',
  'auth/email-already-verified':
    'Adresse déjà confirmée, vous pouvez vous connecter',
  'auth/credential-already-in-use': 'Ce compte est déjà lié à un autre joueur',
  'auth/provider-already-linked': 'Un mot de passe est déjà défini',
  'auth/missing-password': 'Mot de passe requis',
  unavailable: 'Service momentanément indisponible, réessayez',
  unauthenticated: 'Connexion requise',
  'not-found': 'Élément introuvable',
};

// Situations normales : le joueur ferme la fenetre de connexion.
const SILENT = [
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
];

// Une ecoute Firestore coupee a la deconnexion rend ce refus : le taire est
// juste. Mais sur une action declenchee par un clic, le taire donnait un
// bouton qui semble ne rien faire, d'ou `reportPermissionDenied`.
const PERMISSION_DENIED = [
  'Missing or insufficient permissions.',
  'permission-denied',
];

@Injectable({ providedIn: 'root' })
export class ToastrHelperService {
  private logging = inject(LoggingService);

  error(message: string): void {
    toast.error('Erreur', { description: message });
  }

  info(message: string, title: string): void {
    toast.info(title, { description: message });
  }

  installPrompt(): Observable<'install' | 'never'> {
    const result = new Subject<'install' | 'never'>();
    const answer = (value: 'install' | 'never'): void => {
      result.next(value);
      result.complete();
    };

    toast.info('Installation', {
      description:
        'Installez Game Time sur votre appareil pour y revenir en un geste.',
      duration: Infinity,
      action: { label: 'Installer', onClick: () => answer('install') },
      cancel: { label: 'Ne plus demander', onClick: () => answer('never') },
      onDismiss: () => result.complete(),
    });

    return result.asObservable();
  }

  handleError(error: unknown, reportPermissionDenied = false): void {
    this.logging.logError(error);

    const identifier = this.identify(error);

    if (SILENT.some((pattern) => identifier.includes(pattern))) {
      return;
    }

    if (PERMISSION_DENIED.some((pattern) => identifier.includes(pattern))) {
      if (reportPermissionDenied) {
        this.error(
          'Action refusée : droits insuffisants, reconnectez-vous puis réessayez',
        );
      }
      return;
    }

    this.error(this.translate(identifier));
  }

  private identify(error: unknown): string {
    const candidate = error as { code?: unknown; message?: unknown };
    const code = typeof candidate?.code === 'string' ? candidate.code : '';
    const message =
      typeof candidate?.message === 'string' ? candidate.message : '';

    return `${code} ${message}`.trim();
  }

  private translate(identifier: string): string {
    const known = Object.keys(MESSAGES).find((code) =>
      identifier.includes(code),
    );

    return known
      ? MESSAGES[known]
      : 'Une erreur est survenue, réessayez dans un instant';
  }
}
