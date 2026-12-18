import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Ecran affiche a tous, sauf a l'admin, pendant une maintenance. */
@Component({
  selector: 'app-maintenance',
  imports: [DatePipe],
  templateUrl: './maintenance.component.html',
  styleUrl: './maintenance.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceComponent {
  readonly endsAt = input<number | null>(null);
}
