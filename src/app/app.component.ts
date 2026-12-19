import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  computed,
  inject,
  signal,
  OnInit,
  PLATFORM_ID,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  RouterOutlet,
} from '@angular/router';
import { NgxSonnerToaster } from 'ngx-sonner';
import { filter, of, switchMap, take } from 'rxjs';
import { ConsentService } from './core/services/consent.service';
import { PwaInstallService } from './core/services/pwa-install.service';
import { PwaUpdateService } from './core/services/pwa-update.service';
import { UserService } from './core/services/user.service';
import { HeaderComponent } from './header/header.component';
import { ConsentBannerComponent } from './shared/components/consent-banner/consent-banner.component';
import { InvitationsComponent } from './shared/components/invitations/invitations.component';
import { NotificationService } from './core/services/notification.service';
import { PlayerService } from './core/services/player.service';
import { ToastrHelperService } from './core/services/toastr-helper.service';
import { ToasterLabelsDirective } from './shared/directives/toaster-labels.directive';
import { AppConfigService } from './core/services/app-config.service';
import { AnalyticsService } from './core/services/analytics.service';
import { AdminAccessService } from './core/services/admin-access.service';
import { SystemBannerComponent } from './shared/components/system-banner/system-banner.component';
import { MaintenanceComponent } from './shared/components/maintenance/maintenance.component';
import { LoadingService } from './core/services/loading.service';

// Duree du fondu de l'ecran de chargement, alignee sur index.html.
export const SHELL_FADE_MS = 320;
// Filet de securite : si la session ne se resout jamais (reseau coupe),
// l'application finit par s'afficher.
export const SHELL_LOADER_TIMEOUT_MS = 8000;

export function isOpenDuringMaintenance(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  // La connexion reste ouverte : l'administrateur doit pouvoir entrer pour
  // lever la maintenance.
  return (
    path === '/' ||
    path === '' ||
    path === '/connexion' ||
    path.startsWith('/infos/')
  );
}

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    CommonModule,
    HeaderComponent,
    InvitationsComponent,
    ConsentBannerComponent,
    NgxSonnerToaster,
    ToasterLabelsDirective,
    SystemBannerComponent,
    MaintenanceComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent implements OnInit {
  userService = inject(UserService);
  playerService = inject(PlayerService);
  consentService = inject(ConsentService);
  notificationService = inject(NotificationService);
  pwaUpdateService = inject(PwaUpdateService);
  pwaInstallService = inject(PwaInstallService);
  router = inject(Router);
  toastrHelper = inject(ToastrHelperService);
  destroyRef = inject(DestroyRef);
  appConfig = inject(AppConfigService);
  private readonly analytics = inject(AnalyticsService);
  private readonly adminAccess = inject(AdminAccessService);
  readonly loadingService = inject(LoadingService);

  // La maintenance masque l'application a tous, sauf a l'admin qui doit
  // pouvoir la lever depuis son espace.
  // La page d'accueil (connexion) et les documents legaux restent ouverts :
  // l'admin doit pouvoir se connecter, chacun lire les mentions.
  private readonly url = signal(this.router.url);
  readonly maintenanceLocked = computed(
    () =>
      this.appConfig.maintenance() &&
      !this.playerService.currentPlayerSig()?.isAdmin &&
      !isOpenDuringMaintenance(this.url()),
  );
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  ngOnInit(): void {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => this.url.set(event.urlAfterRedirects));

    this.trackNavigations();

    // Mise a jour et installation ne concernent qu'un vrai navigateur ; au
    // prerendu, l'ecoute de session ne rendra jamais de compte connecte, et la
    // page produite est donc celle d'un visiteur anonyme.
    if (this.isBrowser) {
      this.pwaUpdateService.init();
      this.pwaInstallService.init();
      this.appConfig.init();
      this.analytics.startVisit();

      const fallback = setTimeout(
        () => this.removeShellLoader(),
        SHELL_LOADER_TIMEOUT_MS,
      );
      this.destroyRef.onDestroy(() => clearTimeout(fallback));
    }

    this.userService.user$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        switchMap((user) => {
          this.revealWhenSettled();

          if (user) {
            this.userService.currentUserSig.set({
              email: user.email ?? 'Compte invité',
              isAnonymous: user.isAnonymous,
            });
            return this.playerService.getPlayer();
          } else {
            this.userService.currentUserSig.set(null);
            return of([]);
          }
        }),
      )
      .subscribe({
        next: (players) => {
          const player = players[0];
          this.playerService.currentPlayerSig.set(player ?? null);

          // Les jetons FCM expirent : on les rafraichit a chaque ouverture,
          // sinon le push s'arrete silencieusement au bout de quelques
          // semaines.
          if (player) {
            void this.notificationService.initOnStartup();
            this.analytics.trackActiveDay();
            // Aligne le droit admin du jeton sur la fiche (premiere connexion
            // de l'admin, transfert) ; sans effet pour les autres joueurs.
            if (this.isBrowser) {
              void this.adminAccess.ensure(player).catch(() => false);
            }
          }
        },
        error: (error: HttpErrorResponse) => {
          this.revealWhenSettled();
          this.toastrHelper.handleError(error);
        },
      });
  }

  // Une page chargee a la demande s'annonce par la barre du haut : le clic
  // repond tout de suite, meme sur une connexion lente.
  private trackNavigations(): void {
    let pending = false;
    const settle = () => {
      if (pending) {
        pending = false;
        this.loadingService.hide();
      }
    };

    this.router.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        if (event instanceof NavigationStart) {
          if (!pending) {
            pending = true;
            this.loadingService.show();
          }
        } else if (
          event instanceof NavigationEnd ||
          event instanceof NavigationCancel ||
          event instanceof NavigationError
        ) {
          settle();
        }
      });
    this.destroyRef.onDestroy(settle);
  }

  // L'écran de chargement inline (index.html) reste affiché tant que Firebase
  // n'a pas résolu la session, puis tant que le routeur n'a pas fini : un
  // joueur connecté est redirigé de la page d'accueil vers /accueil, et ne
  // doit pas l'apercevoir au passage.
  private revealWhenSettled(): void {
    if (!this.router.currentNavigation()) {
      this.removeShellLoader();
      return;
    }

    this.router.events
      .pipe(
        filter(
          (event) =>
            event instanceof NavigationEnd ||
            event instanceof NavigationCancel ||
            event instanceof NavigationError,
        ),
        take(1),
        takeUntilDestroyed(this.destroyRef),
      )
      // Un tour plus tard : une redirection annule la navigation en cours et
      // n'en lance une autre qu'ensuite.
      .subscribe(() => setTimeout(() => this.revealWhenSettled()));
  }

  // Au prérendu, l'écran reste dans le HTML produit : la page ne s'affiche
  // qu'une fois la session connue. Le document est injecté plutôt que pris du
  // global, faute de `document` au prérendu. Dans le navigateur, l'écran
  // s'efface en fondu avant d'être retiré.
  removeShellLoader(): void {
    const loader = this.document.getElementById('app-shell-loader');

    if (!loader || !this.isBrowser) {
      return;
    }

    loader.classList.add('is-leaving');
    setTimeout(() => loader.remove(), SHELL_FADE_MS);
  }

  logout(): void {
    this.userService
      .logout()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.router.navigate(['/']);
          this.toastrHelper.info('Vous avez été déconnecté', 'Déconnexion');
        },
        error: (error: HttpErrorResponse) => {
          this.toastrHelper.handleError(error);
        },
      });
  }
}
