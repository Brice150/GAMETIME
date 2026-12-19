import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { filter, map, Observable, of, switchMap, take } from 'rxjs';
import { Player } from '../../core/interfaces/player';
import { PlayerService } from '../../core/services/player.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import {
  normalizeUsername,
  suggestAvailableUsername,
} from '../../core/utils/username.util';
import { UserDialogComponent } from '../../shared/components/user-dialog/user-dialog.component';

/**
 * Rubrique Mon profil : un seul profil par compte, son nom et son avatar.
 * Le compte admin ne change que son avatar.
 */
@Component({
  selector: 'app-profile-card',
  templateUrl: './profile-card.component.html',
  styleUrl: '../param-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileCardComponent {
  private readonly playerService = inject(PlayerService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly player = input.required<Player>();
  readonly saving = signal(false);

  // Premier pseudo libre a partir de celui demande : `wanted` lui-meme s'il
  // est disponible.
  private availableUsername(players: Player[], wanted: string): string {
    const currentUserId = this.player().userId;
    const takenKeys = new Set(
      players
        .filter((player) => player.userId !== currentUserId)
        .map((player) => normalizeUsername(player.username)),
    );

    return suggestAvailableUsername(wanted, takenKeys);
  }

  /** Pseudo a proposer a la place de celui demande, `null` s'il est libre. */
  private conflict(wanted: string): Observable<string | null> {
    if (
      this.player().isAdmin ||
      normalizeUsername(wanted) === normalizeUsername(this.player().username)
    ) {
      return of(null);
    }
    // Le pseudo est la cle de recherche des amis : deux homonymes le
    // rendraient inutilisable.
    return this.playerService.getAllPlayers().pipe(
      take(1),
      map((players) => {
        const suggestion = this.availableUsername(players, wanted);
        return normalizeUsername(suggestion) !== normalizeUsername(wanted)
          ? suggestion
          : null;
      }),
    );
  }

  edit(prefilledUsername?: string): void {
    const current = this.player();

    this.dialog
      .open(UserDialogComponent, {
        data: prefilledUsername
          ? { ...current, username: prefilledUsername }
          : current,
      })
      .afterClosed()
      .pipe(
        filter((result): result is Player => !!result),
        switchMap((formValue) => {
          this.saving.set(true);
          // Le nom du compte admin ne bouge pas, quoi que renvoie le dialogue.
          const username = current.isAdmin
            ? current.username
            : formValue.username.trim();
          return this.conflict(username).pipe(
            switchMap((suggestion) =>
              suggestion
                ? of(suggestion)
                : this.playerService
                    .updatePlayerFields(current.id, {
                      username,
                      animal: formValue.animal,
                    })
                    .pipe(map(() => null)),
            ),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (suggestion) => {
          this.saving.set(false);
          if (suggestion) {
            this.toastr.error(
              `Ce nom est déjà pris. Essayez « ${suggestion} »`,
            );
            // Rouvrir prerempli evite de tout retaper.
            this.edit(suggestion);
            return;
          }
          this.toastr.info('Profil modifié', 'Profil');
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.toastr.handleError(error);
        },
      });
  }
}
