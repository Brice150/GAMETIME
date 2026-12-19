import { Clipboard } from '@angular/cdk/clipboard';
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
import { RouterLink } from '@angular/router';
import { catchError, filter, of, switchMap, tap } from 'rxjs';
import {
  CONTACT_MESSAGE_STATUS_LABELS,
  ContactMessage,
  ContactMessageStatus,
} from '../../core/interfaces/support';
import { SupportService } from '../../core/services/support.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ConfirmationDialogComponent } from '../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { since } from '../admin-format';

/** Messages de la page Contact : on y repond par e-mail, puis on les classe. */
@Component({
  selector: 'app-admin-messages',
  imports: [RouterLink],
  templateUrl: './admin-messages.component.html',
  styleUrls: ['../admin-shared.css', './admin-messages.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminMessagesComponent {
  private readonly support = inject(SupportService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly clipboard = inject(Clipboard);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);

  readonly statusLabels = CONTACT_MESSAGE_STATUS_LABELS;
  readonly since = since;
  readonly filters: ContactMessageStatus[] = ['new', 'done'];

  readonly loaded = signal(false);
  readonly messages = toSignal(
    this.support.allMessages().pipe(
      tap(() => this.loaded.set(true)),
      catchError((error) => {
        this.loaded.set(true);
        this.toastr.handleError(error);
        return of([] as ContactMessage[]);
      }),
    ),
    { initialValue: [] as ContactMessage[] },
  );

  readonly status = signal<ContactMessageStatus>('new');
  readonly visible = computed(() =>
    this.messages().filter((message) => message.status === this.status()),
  );
  readonly counts = computed(
    () =>
      Object.fromEntries(
        this.filters.map((status) => [
          status,
          this.messages().filter((message) => message.status === status).length,
        ]),
      ) as Record<ContactMessageStatus, number>,
  );

  replyLink(message: ContactMessage): string {
    return `mailto:${message.email}?subject=${encodeURIComponent(
      'Re: ' + message.subject,
    )}`;
  }

  copyEmail(message: ContactMessage): void {
    if (this.clipboard.copy(message.email)) {
      this.toastr.info(message.email, 'Adresse copiée');
    }
  }

  setStatus(message: ContactMessage, status: ContactMessageStatus): void {
    this.support
      .setMessageStatus(message.id, status)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () =>
          this.toastr.info(
            status === 'done' ? 'Message classé' : 'Message remis à traiter',
            'Messages',
          ),
        error: (error) => this.toastr.handleError(error, true),
      });
  }

  remove(message: ContactMessage): void {
    this.dialog
      .open(ConfirmationDialogComponent, {
        data: `supprimer le message de ${message.name}`,
      })
      .afterClosed()
      .pipe(
        filter((ok: boolean) => ok),
        switchMap(() => this.support.deleteMessage(message.id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.toastr.info('Message supprimé', 'Messages'),
        error: (error) => this.toastr.handleError(error, true),
      });
  }
}
