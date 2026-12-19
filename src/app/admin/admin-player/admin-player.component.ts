import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { filter, Observable, switchMap } from 'rxjs';
import { games } from '../../../assets/data/games';
import { PlayerDetails } from '../../core/interfaces/admin';
import { Player } from '../../core/interfaces/player';
import {
  REVIEW_STATUS_LABELS,
  ReviewStatus,
  TICKET_STATUS_LABELS,
  TicketStatus,
} from '../../core/interfaces/support';
import { AdminApiService } from '../../core/services/admin-api.service';
import { LocalStorageService } from '../../core/services/local-storage.service';
import { PlayerService } from '../../core/services/player.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { UserAdminDialogComponent } from '../../shared/components/user-admin-dialog/user-admin-dialog.component';
import {
  callableMessage,
  count,
  dateTime,
  gameIcon,
  gameLabel,
  PROVIDER_ICONS,
  PROVIDER_LABELS,
  shortDate,
  since,
  sourceLabel,
} from '../admin-format';
import { PageSkeletonComponent } from '../../shared/components/page-skeleton/page-skeleton.component';

@Component({
  selector: 'app-admin-player',
  imports: [RouterLink, PageSkeletonComponent],
  templateUrl: './admin-player.component.html',
  styleUrls: ['../admin-shared.css', './admin-player.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPlayerComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly playerService = inject(PlayerService);
  private readonly localStorage = inject(LocalStorageService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly providerLabels = PROVIDER_LABELS;
  readonly providerIcons = PROVIDER_ICONS;
  readonly sourceLabel = sourceLabel;
  readonly shortDate = shortDate;
  readonly dateTime = dateTime;
  readonly since = since;
  readonly count = count;
  readonly gameLabel = gameLabel;
  readonly gameIcon = gameIcon;

  readonly uid = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly details = signal<PlayerDetails | null>(null);

  readonly player = computed(
    () => this.details()?.player as unknown as Player | null,
  );

  readonly medals = computed(() => {
    const stats = this.player()?.stats ?? [];
    return games.map((game) => ({
      key: game.key,
      label: game.label,
      icon: game.icon,
      medals:
        stats.find((stat) => stat.gameName === game.key)?.medalsNumber ?? 0,
    }));
  });

  readonly totalMedals = computed(() =>
    this.medals().reduce((sum, game) => sum + game.medals, 0),
  );

  /** Succes et regularite, tenus par le serveur. */
  readonly progress = computed(() => {
    const player = this.player();
    const progress = player?.progress ?? {};
    return [
      {
        key: 'streak',
        icon: 'bxs-flame',
        label: 'Série en cours',
        value: this.days(progress.streak),
      },
      {
        key: 'bestStreak',
        icon: 'bxs-trophy',
        label: 'Meilleure série',
        value: this.days(progress.bestStreak),
      },
      {
        key: 'perfectGames',
        icon: 'bxs-star',
        label: 'Parties parfaites',
        value: count(progress.perfectGames),
      },
      {
        key: 'multiplayerGames',
        icon: 'bxs-group',
        label: 'Parties à plusieurs',
        value: count(progress.multiplayerGames),
      },
    ];
  });

  readonly lastPlayedAt = computed(() => {
    const value = (this.details()?.player as { lastPlayedAt?: unknown } | null)
      ?.lastPlayedAt;
    // Horodatage serveur, rendu en date ISO par la fonction.
    const time =
      typeof value === 'number'
        ? value
        : typeof value === 'string'
          ? Date.parse(value)
          : NaN;
    return Number.isFinite(time) ? time : null;
  });

  /** Absent vaut actif : les fiches anciennes restent visibles des amis. */
  readonly sharesActivity = computed(
    () => this.player()?.shareActivity !== false,
  );

  readonly isSelf = computed(
    () => this.playerService.currentPlayerSig()?.userId === this.uid(),
  );

  private days(value: number | undefined): string {
    const total = value ?? 0;
    return `${count(total)} jour${total > 1 ? 's' : ''}`;
  }

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.uid.set(params.get('uid') ?? '');
        this.load();
      });
  }

  load(): void {
    this.loading.set(true);
    this.api
      .playerDetails(this.uid())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (details) => {
          this.details.set(details);
          this.loading.set(false);
        },
        error: (error) => {
          this.loading.set(false);
          this.details.set(null);
          this.toastr.error(callableMessage(error));
        },
      });
  }

  ticketStatus(status: string): string {
    return TICKET_STATUS_LABELS[status as TicketStatus] ?? status;
  }

  reviewStatus(status: string): string {
    return REVIEW_STATUS_LABELS[status as ReviewStatus] ?? status;
  }

  /** Dates renvoyees au format ISO par les fonctions. */
  iso(value: string | undefined): string {
    return value ? dateTime(Date.parse(value)) : '—';
  }

  stars(rating: number): string {
    return '★'.repeat(rating) + '☆'.repeat(Math.max(0, 5 - rating));
  }

  editPlayer(): void {
    const player = this.player();
    if (!player) {
      return;
    }
    // Copie profonde : la fenetre modifie la fiche qu'on lui confie.
    const copy = structuredClone(player);
    this.dialog
      .open(UserAdminDialogComponent, { data: copy })
      .afterClosed()
      .pipe(
        filter((result): result is Player => !!result),
        // Seuls les champs edites sont ecrits : les dates de la fiche
        // arrivent ici sous forme de texte.
        switchMap((result) =>
          this.playerService.updatePlayerFields(player.id, {
            username: result.username,
            animal: result.animal,
            stats: result.stats,
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toastr.info('Joueur modifié', 'Joueur');
          this.load();
        },
        error: (error) => this.toastr.handleError(error, true),
      });
  }

  toggleDisabled(): void {
    const details = this.details();
    if (!details) {
      return;
    }
    const disabled = !details.account.disabled;
    this.confirm(
      disabled
        ? 'bloquer ce compte (il sera déconnecté)'
        : 'débloquer ce compte',
      () => this.api.setPlayerDisabled(this.uid(), disabled),
      disabled ? 'Compte bloqué' : 'Compte débloqué',
      () => this.load(),
    );
  }

  deletePlayer(): void {
    this.confirm(
      'supprimer définitivement ce compte et toutes ses données',
      () => this.api.deletePlayer(this.uid()),
      'Compte supprimé',
      () => void this.router.navigate(['/admin/joueurs']),
    );
  }

  joinRoom(roomId: string): void {
    this.localStorage.newGame(roomId);
    void this.router.navigate(['/room', roomId]);
  }

  private confirm(
    action: string,
    run: () => Observable<void>,
    done: string,
    then: () => void,
  ): void {
    this.dialog
      .open(ConfirmationDialogComponent, { data: action })
      .afterClosed()
      .pipe(
        filter((ok: boolean) => ok),
        switchMap(() => {
          this.busy.set(true);
          return run();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toastr.info(done, 'Joueur');
          then();
        },
        error: (error) => {
          this.busy.set(false);
          this.toastr.error(callableMessage(error));
        },
      });
  }
}
