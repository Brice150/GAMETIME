import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, combineLatest, map, of } from 'rxjs';
import { SupportService } from '../core/services/support.service';

interface AdminSection {
  path: string;
  label: string;
  icon: string;
}

export const ADMIN_SECTIONS: AdminSection[] = [
  { path: 'joueurs', label: 'Joueurs', icon: 'bxs-user-detail' },
  { path: 'parties', label: 'Parties', icon: 'bxs-joystick' },
  { path: 'analytics', label: 'Analytics', icon: 'bx-line-chart' },
  { path: 'marketing', label: 'Marketing', icon: 'bxs-megaphone' },
  { path: 'publicite', label: 'Publicité', icon: 'bxs-dollar-circle' },
  { path: 'support', label: 'Support', icon: 'bxs-message-dots' },
  { path: 'sante', label: 'Santé', icon: 'bxs-first-aid' },
  { path: 'systeme', label: 'Système', icon: 'bxs-cog' },
];

/**
 * Coquille de l'espace admin : une barre d'onglets, chaque section chargee a
 * la demande. Le support affiche ce qui attend une decision.
 */
@Component({
  selector: 'app-admin',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminComponent {
  private readonly support = inject(SupportService);
  readonly sections = ADMIN_SECTIONS;

  readonly pendingSupport = toSignal(
    combineLatest([this.support.allTickets(), this.support.allReviews()]).pipe(
      map(
        ([tickets, reviews]) =>
          tickets.filter((ticket) => ticket.status === 'pending').length +
          reviews.filter((review) => review.status === 'pending').length,
      ),
      catchError(() => of(0)),
    ),
    { initialValue: 0 },
  );
}
