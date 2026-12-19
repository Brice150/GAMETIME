import { TestBed } from '@angular/core/testing';
import { Auth, UserCredential } from '@angular/fire/auth';
import { firstValueFrom, Observable, of } from 'rxjs';
import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameApiService } from './game-api.service';
import {
  EMAIL_ALREADY_VERIFIED,
  EMAIL_NOT_VERIFIED,
  UserService,
} from './user.service';

// Le SDK d'authentification est remplace au niveau du module : le service appelle ses fonctions
// directement, et aucune fenetre ne peut s'ouvrir sous jsdom.
const signInWithPopup = vi.fn((_auth: unknown, provider: { id: string }) =>
  Promise.resolve({ user: { email: 'repris@example.com' }, provider }),
);
const linkWithPopup = vi.fn((_user: unknown, provider: { id: string }) =>
  Promise.resolve({ user: { email: 'lie@example.com' }, provider }),
);
const signInAnonymously = vi.fn(() =>
  Promise.resolve({ user: { email: null } }),
);
const signOut = vi.fn(() => Promise.resolve());
const emailUser = (emailVerified: boolean) => ({
  user: { email: 'joueur@example.com', emailVerified },
});
const createUserWithEmailAndPassword = vi.fn(() =>
  Promise.resolve(emailUser(false)),
);
const signInWithEmailAndPassword = vi.fn(() =>
  Promise.resolve(emailUser(true)),
);
const sendEmailVerification = vi.fn(() => Promise.resolve());
const sendPasswordResetEmail = vi.fn(() => Promise.resolve());
const linkWithCredential = vi.fn(() =>
  Promise.resolve({ user: { email: 'lie@example.com' } }),
);
const reauthenticateWithCredential = vi.fn(() => Promise.resolve());
const reauthenticateWithPopup = vi.fn(() => Promise.resolve());
const updatePassword = vi.fn(() => Promise.resolve());

vi.mock('@angular/fire/auth', () => ({
  Auth: class {},
  GoogleAuthProvider: class {
    id = 'google';
  },
  EmailAuthProvider: {
    credential: (email: string, password: string) => ({ email, password }),
  },
  createUserWithEmailAndPassword: () => createUserWithEmailAndPassword(),
  signInWithEmailAndPassword: () => signInWithEmailAndPassword(),
  sendEmailVerification: () => sendEmailVerification(),
  sendPasswordResetEmail: () => sendPasswordResetEmail(),
  linkWithCredential: () => linkWithCredential(),
  reauthenticateWithCredential: () => reauthenticateWithCredential(),
  reauthenticateWithPopup: () => reauthenticateWithPopup(),
  updatePassword: () => updatePassword(),
  user: () => of(null),
  signInWithPopup: (auth: unknown, provider: { id: string }) =>
    signInWithPopup(auth, provider),
  linkWithPopup: (currentUser: unknown, provider: { id: string }) =>
    linkWithPopup(currentUser, provider),
  signInAnonymously: () => signInAnonymously(),
  signOut: () => signOut(),
}));

describe('UserService', () => {
  let service: UserService;
  let auth: Record<string, unknown>;
  let currentUser: Record<string, unknown> | null;
  let linkGuestAccount: Mock;

  /** Le fournisseur passe a la derniere ouverture de fenetre. */
  function providerOf(call: Mock): string {
    return (call.mock.lastCall![1] as { id: string }).id;
  }

  function build(): UserService {
    TestBed.configureTestingModule({
      providers: [
        { provide: Auth, useValue: auth },
        { provide: GameApiService, useValue: { linkGuestAccount } },
      ],
    });
    return TestBed.inject(UserService);
  }

  beforeEach(() => {
    signInWithPopup.mockClear();
    linkWithPopup.mockClear();
    signInAnonymously.mockClear();
    signOut.mockClear();
    for (const mock of [
      createUserWithEmailAndPassword,
      signInWithEmailAndPassword,
      sendEmailVerification,
      sendPasswordResetEmail,
      linkWithCredential,
      reauthenticateWithCredential,
      reauthenticateWithPopup,
      updatePassword,
    ]) {
      mock.mockClear();
    }
    linkGuestAccount = vi.fn(() => of({ migrated: true }));
    currentUser = {
      isAnonymous: true,
      getIdToken: () => Promise.resolve('jeton-invite'),
    };
    auth = {
      get currentUser() {
        return currentUser;
      },
    };
    service = build();
  });

  it('ouvre la connexion Google', async () => {
    await firstValueFrom(service.signInWithGoogle());

    expect(providerOf(signInWithPopup)).toBe('google');
  });

  describe('compte email', () => {
    const credentials = { email: 'joueur@example.com', password: 'secret1' };

    async function failure(source: Observable<unknown>) {
      return new Promise<{ code?: string; message?: string }>((resolve) =>
        source.subscribe({ error: resolve }),
      );
    }

    it('inscrit, envoie le lien de confirmation et ferme la session', async () => {
      await firstValueFrom(service.register(credentials));

      expect(createUserWithEmailAndPassword).toHaveBeenCalled();
      expect(sendEmailVerification).toHaveBeenCalled();
      expect(signOut).toHaveBeenCalled();
    });

    it('connecte un compte dont l adresse est confirmee', async () => {
      const credential = await firstValueFrom(
        service.signInWithEmail(credentials),
      );

      expect(credential.user.email).toBe('joueur@example.com');
      expect(signOut).not.toHaveBeenCalled();
    });

    it('refuse une adresse non confirmee et ferme la session', async () => {
      signInWithEmailAndPassword.mockResolvedValueOnce(emailUser(false));

      const error = await failure(service.signInWithEmail(credentials));

      expect(error.code).toBe(EMAIL_NOT_VERIFIED);
      expect(signOut).toHaveBeenCalled();
    });

    it('renvoie le lien de confirmation', async () => {
      signInWithEmailAndPassword.mockResolvedValueOnce(emailUser(false));

      await firstValueFrom(service.resendVerificationEmail(credentials));

      expect(sendEmailVerification).toHaveBeenCalled();
      expect(signOut).toHaveBeenCalled();
    });

    it('signale une adresse deja confirmee', async () => {
      const error = await failure(service.resendVerificationEmail(credentials));

      expect(error.code).toBe(EMAIL_ALREADY_VERIFIED);
      expect(sendEmailVerification).not.toHaveBeenCalled();
    });

    it('envoie le lien de reinitialisation', async () => {
      await firstValueFrom(service.passwordReset('joueur@example.com'));

      expect(sendPasswordResetEmail).toHaveBeenCalled();
    });

    it('reconnait un compte a mot de passe', () => {
      expect(service.isPasswordProvider()).toBe(false);
      currentUser = { providerData: [{ providerId: 'password' }] };
      expect(service.isPasswordProvider()).toBe(true);
    });

    it('change le mot de passe apres avoir verifie l ancien', async () => {
      currentUser = { email: 'joueur@example.com' };

      await firstValueFrom(service.changePassword('ancien', 'nouveau'));

      expect(reauthenticateWithCredential).toHaveBeenCalled();
      expect(updatePassword).toHaveBeenCalled();
    });

    it('ajoute un mot de passe a un compte Google', async () => {
      currentUser = { email: 'joueur@example.com' };

      await firstValueFrom(service.setPassword('nouveau'));

      expect(linkWithCredential).toHaveBeenCalledTimes(1);
      expect(reauthenticateWithPopup).not.toHaveBeenCalled();
    });

    it('reconfirme la connexion Google quand Firebase l exige', async () => {
      currentUser = { email: 'joueur@example.com' };
      linkWithCredential.mockRejectedValueOnce({
        code: 'auth/requires-recent-login',
      });

      await firstValueFrom(service.setPassword('nouveau'));

      expect(reauthenticateWithPopup).toHaveBeenCalled();
      expect(linkWithCredential).toHaveBeenCalledTimes(2);
    });

    it('laisse remonter un autre refus d ajout de mot de passe', async () => {
      currentUser = { email: 'joueur@example.com' };
      linkWithCredential.mockRejectedValueOnce({
        code: 'auth/provider-already-linked',
      });

      const error = await failure(service.setPassword('nouveau'));

      expect(error.code).toBe('auth/provider-already-linked');
    });

    it('refuse de toucher au mot de passe sans compte connecte', async () => {
      currentUser = null;

      expect((await failure(service.changePassword('a', 'b'))).message).toBe(
        'Aucun utilisateur connecté.',
      );
      expect((await failure(service.setPassword('b'))).message).toBe(
        'Aucun utilisateur connecté.',
      );
    });
  });

  it('ouvre une session invite', async () => {
    await firstValueFrom(service.signInAsGuest());

    expect(signInAnonymously).toHaveBeenCalled();
  });

  it('deconnecte et oublie le compte aussitot', async () => {
    service.currentUserSig.set({ email: 'a@b.c', isAnonymous: false });

    await firstValueFrom(service.logout());

    expect(signOut).toHaveBeenCalled();
    expect(service.currentUserSig()).toBeNull();
  });

  describe('prechauffage de la fenetre de connexion', () => {
    it('initialise le resolveur une seule fois', () => {
      const initialize = vi.fn(() => Promise.resolve());
      auth['_popupRedirectResolver'] = { _initialize: initialize };

      service.warmUpSignInPopup();
      service.warmUpSignInPopup();

      expect(initialize).toHaveBeenCalledTimes(1);
    });

    it('reessaiera plus tard si le prechauffage echoue', async () => {
      const initialize = vi.fn(() => Promise.reject(new Error('boum')));
      auth['_popupRedirectResolver'] = { _initialize: initialize };

      service.warmUpSignInPopup();
      await Promise.resolve();
      await Promise.resolve();
      service.warmUpSignInPopup();

      expect(initialize).toHaveBeenCalledTimes(2);
    });

    it('ne fait rien quand le SDK n expose aucun resolveur', () => {
      expect(() => service.warmUpSignInPopup()).not.toThrow();
    });
  });

  describe('rattachement d un compte invite', () => {
    it('rattache le compte et retient l adresse obtenue', async () => {
      const credential = await firstValueFrom(
        service.linkAnonymousAccountWithGoogle(),
      );

      expect(providerOf(linkWithPopup)).toBe('google');
      expect((credential as UserCredential).user.email).toBe('lie@example.com');
      expect(service.currentUserSig()).toEqual({
        email: 'lie@example.com',
        isAnonymous: false,
      });
      expect(linkGuestAccount).not.toHaveBeenCalled();
    });

    it('rattache une adresse email et envoie le lien de confirmation', async () => {
      const credential = await firstValueFrom(
        service.linkAnonymousAccountWithEmail({
          email: 'lie@example.com',
          password: 'secret1',
        }),
      );

      expect(linkWithCredential).toHaveBeenCalled();
      expect(sendEmailVerification).toHaveBeenCalled();
      expect((credential as UserCredential).user.email).toBe('lie@example.com');
    });

    it('bascule sur le compte email existant et fait migrer la progression', async () => {
      linkWithCredential.mockRejectedValueOnce({
        code: 'auth/email-already-in-use',
      });

      await firstValueFrom(
        service.linkAnonymousAccountWithEmail({
          email: 'joueur@example.com',
          password: 'secret1',
        }),
      );

      expect(signInWithEmailAndPassword).toHaveBeenCalled();
      expect(linkGuestAccount).toHaveBeenCalledWith('jeton-invite');
    });

    it('refuse quand personne n est connecte', async () => {
      currentUser = null;

      const failure = await new Promise<Error>((resolve) =>
        service.linkAnonymousAccountWithGoogle().subscribe({ error: resolve }),
      );

      expect(failure.message).toBe('Aucun utilisateur connecté.');
    });

    it('refuse quand le compte courant n est pas temporaire', async () => {
      currentUser = { isAnonymous: false };

      const failure = await new Promise<Error>((resolve) =>
        service.linkAnonymousAccountWithGoogle().subscribe({ error: resolve }),
      );

      expect(failure.message).toBe(
        'Le compte courant n est pas un compte temporaire.',
      );
    });

    it('bascule sur le compte existant et fait migrer la progression', async () => {
      linkWithPopup.mockRejectedValueOnce({
        code: 'auth/credential-already-in-use',
      });

      const credential = await firstValueFrom(
        service.linkAnonymousAccountWithGoogle(),
      );

      expect(linkGuestAccount).toHaveBeenCalledWith('jeton-invite');
      expect((credential as UserCredential).user.email).toBe(
        'repris@example.com',
      );
      expect(service.currentUserSig()).toEqual({
        email: 'repris@example.com',
        isAnonymous: false,
      });
    });

    it('bascule aussi sur une autre methode de connexion deja utilisee', async () => {
      linkWithPopup.mockRejectedValueOnce({
        code: 'auth/account-exists-with-different-credential',
      });

      await firstValueFrom(service.linkAnonymousAccountWithGoogle());

      expect(linkGuestAccount).toHaveBeenCalled();
    });

    it('bascule aussi quand l adresse est deja prise', async () => {
      linkWithPopup.mockRejectedValueOnce({
        code: 'auth/email-already-in-use',
      });

      await firstValueFrom(service.linkAnonymousAccountWithGoogle());

      expect(linkGuestAccount).toHaveBeenCalled();
    });

    it('laisse remonter une erreur qui ne vient pas d un compte existant', async () => {
      linkWithPopup.mockRejectedValueOnce({ code: 'auth/popup-blocked' });

      const failure = await new Promise<{ code: string }>((resolve) =>
        service.linkAnonymousAccountWithGoogle().subscribe({ error: resolve }),
      );

      expect(failure.code).toBe('auth/popup-blocked');
      expect(linkGuestAccount).not.toHaveBeenCalled();
    });

    it('retient Compte invite quand le compte repris n a pas d adresse', async () => {
      linkWithPopup.mockResolvedValueOnce({
        user: { email: null },
      } as never);

      await firstValueFrom(service.linkAnonymousAccountWithGoogle());

      expect(service.currentUserSig()).toEqual({
        email: 'Compte invité',
        isAnonymous: false,
      });
    });
  });
});
