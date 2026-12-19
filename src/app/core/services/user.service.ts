import { inject, Injectable, signal } from '@angular/core';
import {
  Auth,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  user,
  UserCredential,
} from '@angular/fire/auth';
import { firstValueFrom, from, Observable, throwError } from 'rxjs';
import { Credentials, User } from '../interfaces/user';
import { GameApiService } from './game-api.service';

/** Erreur levee quand l'adresse d'un compte email n'est pas confirmee. */
export const EMAIL_NOT_VERIFIED = 'auth/email-not-verified';
/** Erreur levee quand on redemande la confirmation d'une adresse confirmee. */
export const EMAIL_ALREADY_VERIFIED = 'auth/email-already-verified';

function authError(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code });
}

// Codes rendus quand le compte vise par une liaison existe deja : on bascule
// alors dessus et le serveur y reprend la progression de l'invite.
const EXISTING_ACCOUNT_CODES = [
  'auth/credential-already-in-use',
  'auth/account-exists-with-different-credential',
  'auth/email-already-in-use',
];

@Injectable({ providedIn: 'root' })
export class UserService {
  auth = inject(Auth);
  gameApi = inject(GameApiService);
  user$ = user(this.auth);
  currentUserSig = signal<User | null | undefined>(undefined);
  // URL demandee avant la connexion : un lien de room partage ne doit pas
  // etre perdu par le passage sur la page d'accueil.
  redirectUrl: string | null = null;
  private popupWarmedUp = false;

  // Firebase charge un iframe `gapi` avant d'ouvrir la fenetre de connexion.
  // Au tout premier passage sur le site rien n'est en cache : cette attente
  // consomme l'autorisation d'ouvrir une fenetre accordee par le clic, et la
  // connexion Google echoue en `auth/popup-blocked` jusqu'a un rechargement
  // force. Prechauffe des l'affichage de la page de connexion, l'iframe est
  // deja pret et la fenetre s'ouvre dans le clic.
  warmUpSignInPopup(): void {
    if (this.popupWarmedUp || typeof window === 'undefined') {
      return;
    }

    this.popupWarmedUp = true;

    const resolver = (
      this.auth as unknown as {
        _popupRedirectResolver?: {
          _initialize?: (auth: unknown) => Promise<unknown>;
        };
      }
    )._popupRedirectResolver;

    // Un echec n'a aucune consequence visible : la connexion reprend le
    // chemin habituel, simplement sans l'avance prise.
    resolver?._initialize?.(this.auth).catch(() => {
      this.popupWarmedUp = false;
    });
  }

  signInWithGoogle(): Observable<UserCredential> {
    const provider = new GoogleAuthProvider();
    const promise = signInWithPopup(this.auth, provider);
    return from(promise);
  }

  /**
   * Inscription par email, comme sur Life Rise : le compte est cree, un lien
   * de confirmation part, puis la session est fermee. Le joueur n'entre
   * qu'une fois son adresse confirmee, par `signInWithEmail`.
   */
  register(credentials: Credentials): Observable<void> {
    const promise = createUserWithEmailAndPassword(
      this.auth,
      credentials.email,
      credentials.password,
    ).then(async (response) => {
      await sendEmailVerification(response.user);
      await signOut(this.auth);
    });
    return from(promise);
  }

  /** Connexion par email ; refusee tant que l'adresse n'est pas confirmee. */
  signInWithEmail(credentials: Credentials): Observable<UserCredential> {
    const promise = signInWithEmailAndPassword(
      this.auth,
      credentials.email,
      credentials.password,
    ).then(async (response) => {
      if (!response.user.emailVerified) {
        await signOut(this.auth);
        throw authError(EMAIL_NOT_VERIFIED);
      }
      return response;
    });
    return from(promise);
  }

  /**
   * Renvoie le lien de confirmation. Il faut une session pour l'envoyer :
   * elle est ouverte le temps de l'envoi, puis refermee.
   */
  resendVerificationEmail(credentials: Credentials): Observable<void> {
    const promise = signInWithEmailAndPassword(
      this.auth,
      credentials.email,
      credentials.password,
    ).then(async (response) => {
      const alreadyVerified = response.user.emailVerified;
      if (!alreadyVerified) {
        await sendEmailVerification(response.user);
      }
      await signOut(this.auth);
      if (alreadyVerified) {
        throw authError(EMAIL_ALREADY_VERIFIED);
      }
    });
    return from(promise);
  }

  passwordReset(email: string): Observable<void> {
    return from(sendPasswordResetEmail(this.auth, email));
  }

  /** Le compte se connecte (aussi) par email et mot de passe. */
  isPasswordProvider(): boolean {
    return !!this.auth.currentUser?.providerData?.some(
      (provider) => provider.providerId === 'password',
    );
  }

  /**
   * Change le mot de passe d'un compte email, apres avoir verifie l'ancien :
   * Firebase exige une connexion recente pour cette operation.
   */
  changePassword(current: string, next: string): Observable<void> {
    const currentUser = this.auth.currentUser;
    if (!currentUser?.email) {
      return throwError(() => new Error('Aucun utilisateur connecté.'));
    }
    const credential = EmailAuthProvider.credential(currentUser.email, current);
    const promise = reauthenticateWithCredential(currentUser, credential).then(
      () => updatePassword(currentUser, next),
    );
    return from(promise);
  }

  /**
   * Ajoute un mot de passe a un compte Google, pour se connecter aussi par
   * email. Firebase exige une connexion recente : a defaut, la fenetre Google
   * revient le temps de la confirmer.
   */
  setPassword(password: string): Observable<void> {
    const currentUser = this.auth.currentUser;
    if (!currentUser?.email) {
      return throwError(() => new Error('Aucun utilisateur connecté.'));
    }
    const credential = EmailAuthProvider.credential(
      currentUser.email,
      password,
    );
    const promise = linkWithCredential(currentUser, credential)
      .catch(async (error: { code?: string }) => {
        if (error.code !== 'auth/requires-recent-login') {
          throw error;
        }
        await reauthenticateWithPopup(currentUser, new GoogleAuthProvider());
        return linkWithCredential(currentUser, credential);
      })
      .then(() => undefined);
    return from(promise);
  }

  signInAsGuest(): Observable<UserCredential> {
    return from(signInAnonymously(this.auth));
  }

  linkAnonymousAccountWithGoogle(): Observable<UserCredential> {
    const provider = new GoogleAuthProvider();
    return this.linkAnonymousAccountWithProvider(provider);
  }

  /**
   * Lie un compte invite a une adresse email. Le joueur reste connecte et
   * garde tout ; un lien de confirmation part pour ses prochaines connexions.
   */
  linkAnonymousAccountWithEmail(
    credentials: Credentials,
  ): Observable<UserCredential> {
    const credential = EmailAuthProvider.credential(
      credentials.email,
      credentials.password,
    );
    return this.linkAnonymousAccount(
      (currentUser) =>
        linkWithCredential(currentUser, credential).then(async (result) => {
          await sendEmailVerification(result.user);
          return result;
        }),
      () =>
        signInWithEmailAndPassword(
          this.auth,
          credentials.email,
          credentials.password,
        ),
    );
  }

  private linkAnonymousAccountWithProvider(
    provider: GoogleAuthProvider,
  ): Observable<UserCredential> {
    return this.linkAnonymousAccount(
      (currentUser) => linkWithPopup(currentUser, provider),
      () => signInWithPopup(this.auth, provider),
    );
  }

  /**
   * Liaison d'un compte invite. Si le compte vise existe deja, on bascule
   * dessus (`signInExisting`) et le serveur y reprend la progression.
   */
  private linkAnonymousAccount(
    link: (
      currentUser: NonNullable<Auth['currentUser']>,
    ) => Promise<UserCredential>,
    signInExisting: () => Promise<UserCredential>,
  ): Observable<UserCredential> {
    const currentUser = this.auth.currentUser;

    if (!currentUser) {
      return throwError(() => new Error('Aucun utilisateur connecté.'));
    }

    if (!currentUser.isAnonymous) {
      return throwError(
        () => new Error('Le compte courant n est pas un compte temporaire.'),
      );
    }

    // Le jeton du compte invite est preleve avant tout changement de compte :
    // c'est la seule preuve que la fonction de migration acceptera ensuite.
    const guestIdTokenPromise = currentUser.getIdToken();

    const promise = link(currentUser)
      .catch(async (error: { code?: string; message?: string }) => {
        if (error.code && EXISTING_ACCOUNT_CODES.includes(error.code)) {
          const guestIdToken = await guestIdTokenPromise;
          const existingAccountCredential = await signInExisting();

          // La reprise de progression se fait cote serveur : le client n'a
          // plus le droit d'ecrire sur la fiche du compte invite.
          await firstValueFrom(this.gameApi.linkGuestAccount(guestIdToken));

          return existingAccountCredential;
        }

        throw error;
      })
      .then((userCredential) => {
        this.currentUserSig.set({
          email: userCredential.user.email ?? 'Compte invité',
          isAnonymous: false,
        });

        return userCredential;
      });

    return from(promise);
  }

  logout(): Observable<void> {
    const promise = signOut(this.auth);
    this.currentUserSig.set(null);

    return from(promise);
  }
}
