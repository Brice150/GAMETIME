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
import { UserCredential } from '@angular/fire/auth';
import { catchError, filter, Observable, of, switchMap } from 'rxjs';
import { AnalyticsService } from '../../core/services/analytics.service';
import { GameApiService } from '../../core/services/game-api.service';
import { LoadingService } from '../../core/services/loading.service';
import { LocalStorageService } from '../../core/services/local-storage.service';
import { PlayerService } from '../../core/services/player.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { UserService } from '../../core/services/user.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import {
  PasswordDialogComponent,
  PasswordDialogMode,
  PasswordDialogResult,
} from '../../shared/components/password-dialog/password-dialog.component';
import { PrivacyCardComponent } from '../privacy-card/privacy-card.component';

const PROVIDERS: Record<string, { label: string; icon: string }> = {
  password: { label: 'Email', icon: 'bx-envelope' },
  'google.com': { label: 'Google', icon: 'bxl-google' },
  // Comptes ouverts avant le retrait de GitHub : toujours reconnus.
  'github.com': { label: 'GitHub', icon: 'bxl-github' },
};

/**
 * Rubrique Compte et securite, comme sur Life Rise : adresse, connexion et
 * mot de passe, liaison d'un compte invite, confidentialite, puis la zone de
 * danger pour supprimer le compte.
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
  private readonly loadingService = inject(LoadingService);
  private readonly analytics = inject(AnalyticsService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly busy = signal(false);
  /** Relu apres un ajout de mot de passe, sans recharger la page. */
  private readonly revision = signal(0);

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
  readonly hasPassword = computed(() => {
    this.revision();
    this.userService.currentUserSig();
    return this.userService.isPasswordProvider();
  });
  /** Fournisseurs du compte : une liaison en ajoute sans recharger. */
  readonly providers = computed(() => {
    this.revision();
    this.userService.currentUserSig();
    if (this.isGuest()) {
      return [{ label: 'Invité', icon: 'bxs-user-x' }];
    }
    const found = (this.userService.auth.currentUser?.providerData ?? [])
      .map((provider) => PROVIDERS[provider.providerId])
      .filter((provider) => !!provider);
    return found.length ? found : [{ label: 'Compte', icon: 'bxs-user' }];
  });

  constructor() {
    // Lier un compte invite a Google passe par la meme fenetre que la
    // connexion : elle a besoin de la meme avance.
    if (this.isGuest()) {
      this.userService.warmUpSignInPopup();
    }
  }

  linkWithGoogle(): void {
    this.link(this.userService.linkAnonymousAccountWithGoogle(), 'Google');
  }

  linkWithEmail(): void {
    this.openPasswordDialog('link').subscribe((result) =>
      this.link(
        this.userService.linkAnonymousAccountWithEmail({
          email: result.email,
          password: result.password,
        }),
        'votre adresse email',
      ),
    );
  }

  private link(link$: Observable<UserCredential>, label: string): void {
    this.busy.set(true);
    link$
      .pipe(this.loadingService.track(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (credential) => {
          this.busy.set(false);
          this.revision.update((value) => value + 1);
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

  /** Modifier le mot de passe, ou en definir un pour un compte Google. */
  editPassword(): void {
    const change = this.hasPassword();
    this.openPasswordDialog(change ? 'change' : 'set')
      .pipe(
        switchMap((result) => {
          this.busy.set(true);
          const save$ = change
            ? this.userService.changePassword(
                result.currentPassword,
                result.password,
              )
            : this.userService.setPassword(result.password);
          return save$.pipe(this.loadingService.track());
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.revision.update((value) => value + 1);
          this.toastr.info(
            change ? 'Mot de passe modifié' : 'Mot de passe défini',
            'Compte',
          );
        },
        error: (error: HttpErrorResponse) => {
          this.busy.set(false);
          this.toastr.handleError(error);
        },
      });
  }

  private openPasswordDialog(
    mode: PasswordDialogMode,
  ): Observable<PasswordDialogResult> {
    return this.dialog
      .open<
        PasswordDialogComponent,
        PasswordDialogMode,
        PasswordDialogResult | false
      >(PasswordDialogComponent, { data: mode })
      .afterClosed()
      .pipe(
        filter((result): result is PasswordDialogResult => !!result),
        takeUntilDestroyed(this.destroyRef),
      );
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
