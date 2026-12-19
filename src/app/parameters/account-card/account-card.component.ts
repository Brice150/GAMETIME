import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { catchError, filter, Observable, of, switchMap } from 'rxjs';
import { UserCredential } from '@angular/fire/auth';
import { AnalyticsService } from '../../core/services/analytics.service';
import { GameApiService } from '../../core/services/game-api.service';
import { LocalStorageService } from '../../core/services/local-storage.service';
import { PlayerService } from '../../core/services/player.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { UserService } from '../../core/services/user.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { PrivacyCardComponent } from '../privacy-card/privacy-card.component';

type LinkProvider = 'google' | 'github';

const PROVIDERS: Record<string, { label: string; icon: string }> = {
  'google.com': { label: 'Google', icon: 'bxl-google' },
  'github.com': { label: 'GitHub', icon: 'bxl-github' },
};

/**
 * Rubrique Compte et securite : connexion du compte, liaison d'un compte
 * invite, confidentialite et suppression du compte.
 */
@Component({
  selector: 'app-account-card',
  imports: [PrivacyCardComponent],
  templateUrl: './account-card.component.html',
  styleUrls: ['../param-card.css', './account-card.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountCardComponent {
  private readonly userService = inject(UserService);
  private readonly playerService = inject(PlayerService);
  private readonly gameApi = inject(GameApiService);
  private readonly localStorageService = inject(LocalStorageService);
  private readonly analytics = inject(AnalyticsService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly busy = signal(false);

  readonly isGuest = computed(
    () =>
      !!this.userService.currentUserSig()?.isAnonymous ||
      !!this.userService.auth.currentUser?.isAnonymous,
  );
  readonly isAdmin = computed(
    () => !!this.playerService.currentPlayerSig()?.isAdmin,
  );
  readonly email = computed(() =>
    this.isGuest()
      ? 'Compte invité'
      : (this.userService.currentUserSig()?.email ??
        this.userService.auth.currentUser?.email ??
        '—'),
  );
  readonly provider = computed(() => {
    // Relu a chaque changement de l'utilisateur : une liaison change le
    // fournisseur sans recharger la page.
    this.userService.currentUserSig();
    if (this.isGuest()) {
      return { label: 'Invité', icon: 'bxs-user-x' };
    }
    const id = this.userService.auth.currentUser?.providerData[0]?.providerId;
    return (id && PROVIDERS[id]) || { label: 'Compte', icon: 'bxs-user' };
  });

  constructor() {
    // Lier un compte invite passe par la meme fenetre que la connexion :
    // elle a besoin de la meme avance.
    if (this.isGuest()) {
      this.userService.warmUpSignInPopup();
    }
  }

  link(provider: LinkProvider): void {
    const link$: Observable<UserCredential> =
      provider === 'google'
        ? this.userService.linkAnonymousAccountWithGoogle()
        : this.userService.linkAnonymousAccountWithGithub();
    const label = provider === 'google' ? 'Google' : 'GitHub';

    this.busy.set(true);
    link$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (credential) => {
        this.busy.set(false);
        this.userService.currentUserSig.set({
          email: credential.user.email ?? 'Compte invité',
          isAnonymous: false,
        });
        this.analytics.track('guest_linked');
        this.toastr.info(`Compte lié avec ${label}`, 'Compte');
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.toastr.handleError(error);
      },
    });
  }

  deleteAccount(): void {
    this.dialog
      .open(ConfirmationDialogComponent, {
        data: 'supprimer définitivement votre compte et toutes vos données',
      })
      .afterClosed()
      .pipe(
        filter((ok: boolean) => ok),
        switchMap(() => {
          this.busy.set(true);
          return this.gameApi.deleteAccount();
        }),
        // Le compte n'existe plus : la deconnexion ne fait que vider la
        // session locale, son echec ne change rien.
        switchMap(() => {
          this.localStorageService.clearLocalStorage();
          return this.userService
            .logout()
            .pipe(catchError(() => of(undefined)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          void this.router.navigate(['/']);
          this.toastr.info('Compte et données supprimés', 'Compte');
        },
        error: (error: HttpErrorResponse) => {
          this.busy.set(false);
          this.toastr.handleError(error);
        },
      });
  }
}
