import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  Ticket,
  TICKET_STATUSES,
  TICKET_TYPE_LABELS,
  TicketStatus,
} from '../../core/interfaces/support';
import { dateTime } from '../admin-format';

export interface TicketDialogResult {
  status: TicketStatus;
  adminComment: string;
}

/** Fiche d'une suggestion : statut et reponse de l'equipe. */
@Component({
  selector: 'app-admin-ticket-dialog',
  imports: [
    FormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './admin-ticket-dialog.component.html',
  styleUrl: './admin-ticket-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminTicketDialogComponent {
  readonly ticket = inject<Ticket>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<AdminTicketDialogComponent>);
  readonly statuses = TICKET_STATUSES;
  readonly typeLabels = TICKET_TYPE_LABELS;
  readonly dateTime = dateTime;
  status: TicketStatus = this.ticket.status;
  adminComment = this.ticket.adminComment ?? '';

  save(): void {
    const result: TicketDialogResult = {
      status: this.status,
      adminComment: this.adminComment.trim(),
    };
    this.dialogRef.close(result);
  }
}
