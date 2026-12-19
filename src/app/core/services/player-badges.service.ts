import { computed, inject, Injectable } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';
import { BadgeCounts, badgesOf } from '../badges';
import { Review, Ticket } from '../interfaces/support';
import { getTotalMedalsNumber } from '../utils/medals.util';
import { PlayerService } from './player.service';
import { SupportService } from './support.service';

/**
 * Badges du joueur connecte, deduits de sa fiche, de son avis et de ses
 * suggestions. Fourni par la page Parametres : les ecoutes s'arretent quand
 * on la quitte.
 */
@Injectable()
export class PlayerBadgesService {
  private readonly playerService = inject(PlayerService);
  private readonly support = inject(SupportService);

  private readonly uid = computed(
    () => this.playerService.currentPlayerSig()?.userId ?? '',
  );

  readonly review = toSignal<Review | undefined, undefined>(
    toObservable(this.uid).pipe(
      switchMap((uid) =>
        uid
          ? this.support.myReview(uid).pipe(catchError(() => of(undefined)))
          : of(undefined),
      ),
    ),
    { initialValue: undefined },
  );

  /** `null` tant que la premiere reponse n'est pas arrivee. */
  readonly tickets = toSignal<Ticket[] | null, null>(
    toObservable(this.uid).pipe(
      switchMap((uid) =>
        uid
          ? this.support
              .myTickets(uid)
              .pipe(catchError(() => of([] as Ticket[])))
          : of([] as Ticket[]),
      ),
    ),
    { initialValue: null },
  );

  readonly counts = computed<BadgeCounts>(() => {
    const player = this.playerService.currentPlayerSig();
    return {
      champion: getTotalMedalsNumber(player ?? undefined),
      sociable: player?.friendIds?.length ?? 0,
      reviewer: this.review() ? 1 : 0,
      contributor: this.tickets()?.length ?? 0,
    };
  });

  readonly badges = computed(() => badgesOf(this.counts()));
  readonly earned = computed(() =>
    this.badges().filter((badge) => badge.earned),
  );
}
