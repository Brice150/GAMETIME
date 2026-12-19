import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, of } from 'rxjs';
import { SupportService } from '../../core/services/support.service';

@Component({
  selector: 'app-admin-support',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './admin-support.component.html',
  styleUrl: './admin-support.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminSupportComponent {
  private readonly support = inject(SupportService);
  private readonly tickets = toSignal(
    this.support.allTickets().pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  private readonly reviews = toSignal(
    this.support.allReviews().pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  private readonly messages = toSignal(
    this.support.allMessages().pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  readonly pendingTickets = computed(
    () => this.tickets().filter((ticket) => ticket.status === 'pending').length,
  );
  readonly pendingReviews = computed(
    () => this.reviews().filter((review) => review.status === 'pending').length,
  );
  readonly newMessages = computed(
    () => this.messages().filter((message) => message.status === 'new').length,
  );
}
