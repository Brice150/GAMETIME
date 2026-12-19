import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import {
  catchError,
  concatMap,
  defer,
  filter,
  from,
  last,
  map,
  Observable,
  of,
  switchMap,
  take,
  toArray,
} from 'rxjs';
import { Player } from '../../core/interfaces/player';
import { GameApiService } from '../../core/services/game-api.service';
import { PlayerService } from '../../core/services/player.service';
import { SupportService } from '../../core/services/support.service';
import { ThemeService } from '../../core/services/theme.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import {
  normalizeUsername,
  suggestAvailableUsername,
} from '../../core/utils/username.util';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import {
  ImportPlan,
  parseBackup,
  planImport,
  planSize,
  planSummary,
} from './backup-plan';

/**
 * Rubrique Sauvegarde des donnees : l'export reprend la copie complete du
 * compte (droit a la portabilite), l'import en restaure ce que le joueur a
 * le droit d'ecrire lui-meme.
 */
@Component({
  selector: 'app-backup-card',
  imports: [MatSlideToggleModule],
  templateUrl: './backup-card.component.html',
  styleUrl: '../param-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackupCardComponent {
  private readonly gameApi = inject(GameApiService);
  private readonly playerService = inject(PlayerService);
  private readonly support = inject(SupportService);
  private readonly themeService = inject(ThemeService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  readonly dialog = inject(MatDialog);

  readonly updateExisting = signal(false);
  readonly exporting = signal(false);
  readonly importing = signal(false);
  readonly busy = computed(() => this.exporting() || this.importing());
  readonly isAdmin = computed(
    () => !!this.playerService.currentPlayerSig()?.isAdmin,
  );

  export(): void {
    this.exporting.set(true);
    this.gameApi
      .exportMyData()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.exporting.set(false);
          // L'apparence est un choix de l'appareil : le serveur l'ignore.
          this.download({
            ...data,
            preferences: { theme: this.themeService.mode() },
          });
          this.toastr.info('Vos données ont été exportées', 'Sauvegarde');
        },
        error: (error: HttpErrorResponse) => {
          this.exporting.set(false);
          this.toastr.handleError(error);
        },
      });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.import(file);
    }
    input.value = '';
  }

  import(file: File): void {
    const player = this.playerService.currentPlayerSig();
    if (!player?.userId) {
      return;
    }

    from(file.text())
      .pipe(
        map((text) => parseBackup(text)),
        switchMap((backup) =>
          this.support.myReview(player.userId!).pipe(
            take(1),
            catchError(() => of(undefined)),
            map((review) =>
              planImport(
                backup,
                {
                  player,
                  review: review ?? null,
                  theme: this.themeService.mode(),
                },
                this.updateExisting(),
              ),
            ),
          ),
        ),
        switchMap((plan) => {
          if (!planSize(plan)) {
            this.toastr.info(this.nothingToImport(plan), 'Sauvegarde');
            return of(null);
          }
          return this.dialog
            .open(ConfirmationDialogComponent, {
              data: `importer ${planSummary(plan)}`,
            })
            .afterClosed()
            .pipe(
              filter((ok: boolean) => ok),
              switchMap(() => {
                this.importing.set(true);
                return this.apply(plan, player);
              }),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.importing.set(false);
          if (result) {
            this.toastr.info(result, 'Sauvegarde');
          }
        },
        error: (error: unknown) => {
          this.importing.set(false);
          this.toastr.error(
            error instanceof Error && error.message
              ? error.message
              : 'Import impossible',
          );
        },
      });
  }

  /** Applique le plan, etape par etape ; renvoie le compte rendu. */
  private apply(plan: ImportPlan, player: Player): Observable<string> {
    const notes: string[] = [];

    const profile$ = defer(() => {
      const fields = { ...plan.profile };
      if (!Object.keys(fields).length) {
        return of(undefined);
      }
      return this.freeUsername(fields.username, player).pipe(
        switchMap((username) => {
          if (fields.username && username !== fields.username) {
            notes.push(`nom « ${fields.username} » déjà pris, conservé`);
            delete fields.username;
          }
          return Object.keys(fields).length
            ? this.playerService.updatePlayerFields(player.id, fields)
            : of(undefined);
        }),
      );
    });

    const review$ = defer(() =>
      plan.review
        ? this.support.saveReview({
            userId: player.userId!,
            username: player.username,
            animal: plan.profile.animal ?? player.animal,
            ...plan.review,
          })
        : of(undefined),
    );

    // Un ancien ami a pu supprimer son compte : son echec ne bloque rien.
    const friends$ = from(plan.friendIds).pipe(
      concatMap((id) =>
        this.gameApi.manageFriendship('send', id).pipe(
          map(() => true),
          catchError(() => of(false)),
        ),
      ),
      toArray(),
    );

    return profile$.pipe(
      switchMap(() => review$),
      switchMap(() => friends$),
      last(),
      map((sent) => {
        if (plan.theme) {
          this.themeService.setMode(plan.theme);
        }
        const done = sent.filter(Boolean).length;
        const parts = ['Import terminé'];
        if (plan.friendIds.length) {
          parts.push(`${done} demande(s) d’ami envoyée(s)`);
        }
        return [...parts, ...notes].join(' · ');
      }),
    );
  }

  /** Le nom demande s'il est libre, sinon `null`. */
  private freeUsername(
    wanted: string | undefined,
    player: Player,
  ): Observable<string | null> {
    if (!wanted) {
      return of(null);
    }
    return this.playerService.getAllPlayers().pipe(
      take(1),
      map((players) => {
        const taken = new Set(
          players
            .filter((other) => other.userId !== player.userId)
            .map((other) => normalizeUsername(other.username)),
        );
        const free = suggestAvailableUsername(wanted, taken);
        return normalizeUsername(free) === normalizeUsername(wanted)
          ? wanted
          : null;
      }),
    );
  }

  private nothingToImport(plan: ImportPlan): string {
    return plan.outdated
      ? `Rien à ajouter : ${plan.outdated} réglage(s) diffèrent du fichier, activez « Mettre à jour les éléments existants » pour les remplacer`
      : 'Toutes les données de la sauvegarde sont déjà présentes';
  }

  private download(data: Record<string, unknown>): void {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = this.document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);

    link.href = url;
    link.download = `game-time-sauvegarde-${date}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
