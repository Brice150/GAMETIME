import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { QRCodeComponent } from 'angularx-qrcode';
import { take } from 'rxjs';
import { Player } from '../../../core/interfaces/player';
import { Room } from '../../../core/interfaces/room';
import { InvitationService } from '../../../core/services/invitation.service';
import { PlayerService } from '../../../core/services/player.service';
import { ToastrHelperService } from '../../../core/services/toastr-helper.service';
import { AnalyticsService } from '../../../core/services/analytics.service';
import { PageSkeletonComponent } from '../page-skeleton/page-skeleton.component';

@Component({
  selector: 'app-multiplayer-dialog',
  imports: [CommonModule, QRCodeComponent, PageSkeletonComponent],
  templateUrl: './multiplayer-dialog.component.html',
  styleUrl: './multiplayer-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MultiplayerDialogComponent implements OnInit {
  toastrHelper = inject(ToastrHelperService);
  dialogRef = inject(MatDialogRef<MultiplayerDialogComponent>);
  playerService = inject(PlayerService);
  invitationService = inject(InvitationService);
  destroyRef = inject(DestroyRef);
  private readonly analytics = inject(AnalyticsService);
  room = inject<Room>(MAT_DIALOG_DATA);
  readonly roomCode = signal('');
  readonly link = signal('');
  readonly loadingFriends = signal(true);
  readonly friends = signal<Player[]>([]);
  readonly invitedIds = signal<string[]>([]);
  // Sur telephone, copier puis ouvrir sa messagerie est un detour : la feuille
  // de partage du systeme fait le trajet en un geste.
  readonly canShare = typeof navigator !== 'undefined' && !!navigator.share;

  ngOnInit(): void {
    this.roomCode.set(this.room?.roomCode ?? '');
    this.link.set(window.location.href);
    this.loadFriends();
  }

  private loadFriends(): void {
    const friendIds = this.playerService.currentPlayerSig()?.friendIds ?? [];

    if (!friendIds.length) {
      this.loadingFriends.set(false);
      return;
    }

    // Requete ciblee sur les amis : charger toute la collection pour n'en
    // garder que quelques-uns ne passe pas l'echelle.
    this.playerService
      .getPlayers(friendIds)
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (players) => {
          this.friends.set(
            players
              .filter((player) => !player.isAdmin)
              .sort((a, b) => a.username.localeCompare(b.username)),
          );
          this.loadingFriends.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadingFriends.set(false);
          this.toastrHelper.handleError(error);
        },
      });
  }

  isInRoom(friend: Player): boolean {
    return !!friend.userId && !!this.room?.playerIds.includes(friend.userId);
  }

  isInvited(friend: Player): boolean {
    return !!friend.userId && this.invitedIds().includes(friend.userId);
  }

  invite(friend: Player): void {
    const currentPlayer = this.playerService.currentPlayerSig();

    if (!currentPlayer || !friend.userId) {
      return;
    }

    this.invitationService
      .sendInvitation(this.room, currentPlayer, friend.userId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.invitedIds.update((ids) => [...ids, friend.userId!]);
          this.analytics.track('invite_sent');
          this.toastrHelper.info(`${friend.username} a été invité`, 'Room');
        },
        error: (error: HttpErrorResponse) => {
          this.toastrHelper.handleError(error);
        },
      });
  }

  share(): void {
    void navigator
      .share({
        title: 'Game Time',
        text: `Rejoignez ma partie avec le code ${this.roomCode()}`,
        url: this.link(),
      })
      .then(() => this.analytics.track('link_shared'))
      // Partage annule : rien a signaler au joueur.
      .catch(() => undefined);
  }

  copyCode(): void {
    navigator.clipboard.writeText(this.roomCode()).then(() => {
      this.analytics.track('code_copied');
      this.toastrHelper.info('Code de la partie copié', 'Code');
    });
  }

  copyLink(): void {
    navigator.clipboard.writeText(this.link()).then(() => {
      this.analytics.track('link_copied');
      this.toastrHelper.info('Lien de la partie copié', 'Lien');
    });
  }

  cancel(): void {
    this.dialogRef.close(undefined);
  }
}
