import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TICKET_TYPES, TicketType } from '../../core/interfaces/support';

export interface SuggestionDraft {
  type: TicketType;
  title: string;
  description: string;
}

@Component({
  selector: 'app-suggestion-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './suggestion-dialog.component.html',
  styleUrl: './suggestion-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuggestionDialogComponent {
  readonly dialogRef = inject(MatDialogRef<SuggestionDialogComponent>);
  readonly types = TICKET_TYPES;
  readonly form = inject(FormBuilder).nonNullable.group({
    type: ['improvement' as TicketType, Validators.required],
    title: [
      '',
      [Validators.required, Validators.minLength(3), Validators.maxLength(120)],
    ],
    description: ['', Validators.maxLength(2000)],
  });

  submit(): void {
    if (this.form.invalid || !this.form.value.title?.trim()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const draft: SuggestionDraft = {
      type: value.type,
      title: value.title.trim(),
      description: value.description.trim(),
    };
    this.dialogRef.close(draft);
  }
}
