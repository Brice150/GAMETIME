import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { catchError, filter, Observable, of, switchMap, tap } from 'rxjs';
import {
  Ticket,
  TICKET_STATUSES,
  TICKET_TYPE_LABELS,
  TICKET_TYPES,
  TicketStatus,
  TicketType,
} from '../../core/interfaces/support';
import { SupportService } from '../../core/services/support.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { since } from '../admin-format';
import {
  AdminTicketDialogComponent,
  TicketDialogResult,
} from './admin-ticket-dialog.component';

@Component({
  selector: 'app-admin-tickets',
  imports: [],
  templateUrl: './admin-tickets.component.html',
  styleUrls: ['../admin-shared.css', './admin-tickets.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminTicketsComponent {
  private readonly support = inject(SupportService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly types = TICKET_TYPES;
  readonly typeLabels = TICKET_TYPE_LABELS;
  readonly since = since;

  readonly loaded = signal(false);
  readonly tickets = toSignal(
    this.support.allTickets().pipe(
      tap(() => this.loaded.set(true)),
      catchError((error) => {
        this.loaded.set(true);
        this.toastr.handleError(error);
        return of([] as Ticket[]);
      }),
    ),
    { initialValue: [] as Ticket[] },
  );

  readonly type = signal<TicketType | 'all'>('all');

  readonly columns = computed(() => {
    const type = this.type();
    const tickets = this.tickets().filter(
      (ticket) => type === 'all' || ticket.type === type,
    );
    return TICKET_STATUSES.map((status) => ({
      ...status,
      tickets: tickets.filter((ticket) => ticket.status === status.value),
    }));
  });

  typeIcon(type: TicketType): string {
    return TICKET_TYPES.find((item) => item.value === type)?.icon ?? 'bxs-bulb';
  }

  open(ticket: Ticket): void {
    this.dialog
      .open(AdminTicketDialogComponent, { data: ticket })
      .afterClosed()
      .pipe(
        filter((result): result is TicketDialogResult => !!result),
        switchMap((result) => {
          const changes: { status?: TicketStatus; adminComment?: string } = {};
          if (result.status !== ticket.status) changes.status = result.status;
          if (result.adminComment !== (ticket.adminComment ?? '')) {
            changes.adminComment = result.adminComment;
          }
          return Object.keys(changes).length
            ? this.support.updateTicket(ticket.id, changes)
            : of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.toastr.info('Suggestion mise à jour', 'Support'),
        error: (error) => this.toastr.handleError(error, true),
      });
  }

  move(ticket: Ticket, status: TicketStatus, event?: Event): void {
    event?.stopPropagation();
    this.run(
      this.support.updateTicket(ticket.id, { status }),
      status === 'refused' ? 'Suggestion refusée' : 'Suggestion publiée',
    );
  }

  remove(ticket: Ticket, event: Event): void {
    event.stopPropagation();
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
        next: () => this.toastr.info('Suggestion supprimée', 'Support'),
        error: (error) => this.toastr.handleError(error, true),
      });
  }

  private run(action: Observable<void>, done: string): void {
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.toastr.info(done, 'Support'),
      error: (error) => this.toastr.handleError(error, true),
    });
  }
}
