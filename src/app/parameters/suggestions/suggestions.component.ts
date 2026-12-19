import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { catchError, filter, of, switchMap } from 'rxjs';
import {
  Ticket,
  TICKET_STATUS_LABELS,
  TICKET_TYPES,
  TicketStatus,
  VOTABLE_STATUSES,
} from '../../core/interfaces/support';
import { AnalyticsService } from '../../core/services/analytics.service';
import { PlayerService } from '../../core/services/player.service';
import { SupportService } from '../../core/services/support.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import {
  SuggestionDialogComponent,
  SuggestionDraft,
} from './suggestion-dialog.component';
import { PageSkeletonComponent } from '../../shared/components/page-skeleton/page-skeleton.component';

export type SuggestionTab = 'open' | 'progress' | 'done' | 'mine';

export const SUGGESTION_TABS: {
  value: SuggestionTab;
  label: string;
  icon: string;
  statuses: TicketStatus[] | null;
}[] = [
  {
    value: 'open',
    label: 'À voter',
    icon: 'bxs-like',
    statuses: ['analysis', 'todo'],
  },
  {
    value: 'progress',
    label: 'En cours',
    icon: 'bxs-wrench',
    statuses: ['in_progress'],
  },
  {
    value: 'done',
    label: 'Terminées',
    icon: 'bxs-check-circle',
    statuses: ['done'],
  },
  { value: 'mine', label: 'Les miennes', icon: 'bxs-user', statuses: null },
];

/** Message lisible d'une fonction refusee (moderation, limite de debit). */
function reason(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message: unknown }).message)
      : '';
  return message || 'Envoi impossible, réessayez plus tard';
}

@Component({
  selector: 'app-suggestions',
  imports: [PageSkeletonComponent],
  templateUrl: './suggestions.component.html',
  styleUrl: './suggestions.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuggestionsComponent {
  private readonly support = inject(SupportService);
  private readonly playerService = inject(PlayerService);
  private readonly analytics = inject(AnalyticsService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly tabs = SUGGESTION_TABS;
  readonly statusLabels = TICKET_STATUS_LABELS;

  readonly uid = computed(
    () => this.playerService.currentPlayerSig()?.userId ?? '',
  );
  readonly tab = signal<SuggestionTab>('open');
  readonly loading = signal(true);
  readonly tickets = signal<Ticket[]>([]);
  readonly sending = signal(false);

  readonly visible = computed(() => {
    const tab = SUGGESTION_TABS.find((item) => item.value === this.tab())!;
    const uid = this.uid();
    return this.tickets().filter((ticket) =>
      tab.statuses
        ? tab.statuses.includes(ticket.status)
        : ticket.userId === uid,
    );
  });

  readonly counts = computed(
    () =>
      Object.fromEntries(
        SUGGESTION_TABS.map((tab) => [
          tab.value,
          this.tickets().filter((ticket) =>
            tab.statuses
              ? tab.statuses.includes(ticket.status)
              : ticket.userId === this.uid(),
          ).length,
        ]),
      ) as Record<SuggestionTab, number>,
  );

  constructor() {
    toObservable(this.uid)
      .pipe(
        filter((uid) => !!uid),
        switchMap((uid) =>
          this.support.playerTickets(uid).pipe(
            catchError((error) => {
              this.toastr.handleError(error);
              return of([] as Ticket[]);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((tickets) => {
        this.tickets.set(tickets);
        this.loading.set(false);
      });
  }

  typeOf(ticket: Ticket) {
    return TICKET_TYPES.find((type) => type.value === ticket.type)!;
  }

  hasVoted(ticket: Ticket): boolean {
    return ticket.voters?.includes(this.uid()) ?? false;
  }

  canVote(ticket: Ticket): boolean {
    return VOTABLE_STATUSES.includes(ticket.status);
  }

  canDelete(ticket: Ticket): boolean {
    return (
      ticket.userId === this.uid() &&
      (ticket.status === 'pending' || ticket.status === 'analysis')
    );
  }

  vote(ticket: Ticket): void {
    if (!this.canVote(ticket)) {
      return;
    }
    this.support
      .toggleVote(ticket, this.uid())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: (error) => this.toastr.handleError(error) });
  }

  propose(): void {
    this.dialog
      .open(SuggestionDialogComponent)
      .afterClosed()
      .pipe(
        filter((draft): draft is SuggestionDraft => !!draft),
        switchMap((draft) => {
          this.sending.set(true);
          return this.support.createTicket(draft);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.analytics.track('ticket_created');
          this.tab.set('mine');
          this.toastr.info(
            'Merci ! Votre idée sera relue avant d’être soumise au vote.',
            'Suggestion',
          );
        },
        error: (error) => {
          this.sending.set(false);
          this.toastr.error(reason(error));
        },
      });
  }

  remove(ticket: Ticket): void {
    this.dialog
      .open(ConfirmationDialogComponent, {
        data: `supprimer la suggestion « ${ticket.title} »`,
      })
      .afterClosed()
      .pipe(
        filter((ok: boolean) => ok),
        switchMap(() => this.support.deleteTicket(ticket.id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.toastr.info('Suggestion supprimée', 'Suggestion'),
        error: (error) => this.toastr.handleError(error),
      });
  }
}
