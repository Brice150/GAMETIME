import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { UserCredential } from '@angular/fire/auth';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, Observable, of, switchMap } from 'rxjs';
import { LoadingService } from '../core/services/loading.service';
import { PlayerService } from '../core/services/player.service';
import { ToastrHelperService } from '../core/services/toastr-helper.service';
import { UserService } from '../core/services/user.service';
import { LetterTilesComponent } from '../shared/components/letter-tiles/letter-tiles.component';
import { ForgotComponent } from './forgot/forgot.component';
import { LoginComponent } from './login/login.component';
import { RegisterComponent } from './register/register.component';

export type AuthMode = 'login' | 'register' | 'forgot';

interface Perk {
  icon: string;
  label: string;
}

// Page de connexion, a part de l'accueil comme sur Life Rise : un lien
// partage (une room, par exemple) y mene directement, et y revient une fois
// le compte pret.
@Component({
  selector: 'app-connexion',
  imports: [
    RouterLink,
    LetterTilesComponent,
    LoginComponent,
    RegisterComponent,
    ForgotComponent,
  ],
  templateUrl: './connexion.component.html',
  styleUrl: './connexion.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnexionComponent implements OnInit {
  userService = inject(UserService);
  playerService = inject(PlayerService);
  router = inject(Router);
  toastrHelper = inject(ToastrHelperService);
  destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly loadingService = inject(LoadingService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly loading = signal(false);

  // Comme sur Life Rise : se connecter, s'inscrire, ou retrouver son mot de
  // passe. `?mode=inscription` ouvre directement l'inscription.
  readonly mode = signal<AuthMode>(
    this.route.snapshot.queryParamMap.get('mode') === 'inscription'
      ? 'register'
      : 'login',
  );
  readonly heading = computed(() =>
    this.mode() === 'register'
      ? 'Créer votre compte'
      : this.mode() === 'forgot'
        ? 'Mot de passe oublié'
        : 'Prêt à jouer ?',
  );
  readonly subtitle = computed(() =>
    this.mode() === 'register'
      ? 'Une adresse email et un mot de passe : votre progression vous suit partout.'
      : this.mode() === 'forgot'
        ? 'Nous vous envoyons un lien pour en choisir un nouveau.'
        : 'Connectez-vous, ou jouez tout de suite en invité : votre progression est sauvegardée.',
  );

  // Le joueur arrive par le lien d'une room : il la rejoindra juste apres.
  readonly roomWaiting = signal(false);

  readonly perks: Perk[] = [
    { icon: 'bxs-joystick', label: 'Six jeux de réflexion, une seule règle' },
    { icon: 'bxs-group', label: 'Des salons privés pour jouer entre amis' },
    { icon: 'bxs-medal', label: 'Médailles, succès et classement' },
    { icon: 'bx-check-circle', label: 'Gratuit, sans rien à installer' },
  ];

  ngOnInit(): void {
    this.roomWaiting.set(!!this.userService.redirectUrl?.startsWith('/room/'));

    if (this.isBrowser) {
      this.userService.warmUpSignInPopup();
    }
  }

  // Retour sur le lien demande avant la connexion (une room partagee, par
  // exemple), sinon accueil.
  navigateAfterLogin(): void {
    const redirectUrl = this.userService.redirectUrl;
    this.userService.redirectUrl = null;
    this.router.navigateByUrl(redirectUrl ?? '/accueil');
  }

  continueWithGoogle(): void {
    this.signIn(this.userService.signInWithGoogle());
  }

  /** Le formulaire email a ouvert la session : reste a preparer la fiche. */
  emailAuthenticated(): void {
    this.signIn(of(null));
  }

  // Google ou email : la session ouverte, la fiche du joueur est creee a sa
  // premiere connexion.
  private signIn(credential$: Observable<UserCredential | null>): void {
    this.loading.set(true);
    credential$
      .pipe(
        switchMap(() => this.playerService.addPlayer()),
        this.loadingService.track(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (email) => {
          this.loading.set(false);
          this.userService.currentUserSig.set({
            email: email ?? 'Compte invité',
            isAnonymous: false,
          });
          this.navigateAfterLogin();
          this.toastrHelper.info('Bienvenue sur Game Time', 'Game Time');
        },
        error: (error: HttpErrorResponse) => {
          this.loading.set(false);
          this.toastrHelper.handleError(error);
        },
      });
  }

  continueAsGuest(): void {
    this.loading.set(true);
    this.userService
      .signInAsGuest()
      .pipe(
        switchMap((userCredential) =>
          this.playerService
            .addPlayer()
            .pipe(map(() => userCredential.user.isAnonymous)),
        ),
        this.loadingService.track(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (isAnonymous) => {
          this.loading.set(false);
          this.userService.currentUserSig.set({
            email: 'Compte invité',
            isAnonymous,
          });
          this.navigateAfterLogin();
          this.toastrHelper.info(
            'Connecté en invité. Tu pourras lier ton compte plus tard.',
            'Mode invité',
          );
        },
        error: (error: HttpErrorResponse) => {
          this.loading.set(false);
          this.toastrHelper.handleError(error);
        },
      });
  }
}
