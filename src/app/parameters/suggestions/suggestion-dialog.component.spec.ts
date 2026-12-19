import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appTestProviders } from '../../../testing/test-providers';
import { SuggestionDialogComponent } from './suggestion-dialog.component';

describe('SuggestionDialogComponent', () => {
  const close = vi.fn();

  async function build() {
    await TestBed.configureTestingModule({
      imports: [SuggestionDialogComponent],
      providers: appTestProviders([
        { provide: MatDialogRef, useValue: { close } },
      ]),
    }).compileComponents();
    const fixture = TestBed.createComponent(SuggestionDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => {
    close.mockClear();
    TestBed.resetTestingModule();
  });

  it('refuse un titre trop court ou vide', async () => {
    const fixture = await build();
    const dialog = fixture.componentInstance;
    dialog.form.patchValue({ title: 'ab' });
    dialog.submit();
    fixture.detectChanges();
    expect(close).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain(
      'Au moins 3 caractères',
    );

    dialog.form.patchValue({ title: '     ' });
    dialog.submit();
    expect(close).not.toHaveBeenCalled();
  });

  it('renvoie une proposition nettoyee', async () => {
    const fixture = await build();
    const dialog = fixture.componentInstance;
    dialog.form.setValue({
      type: 'game',
      title: ' Capitales ',
      description: ' Avec cartes ',
    });
    dialog.submit();
    expect(close).toHaveBeenCalledWith({
      type: 'game',
      title: 'Capitales',
      description: 'Avec cartes',
    });
  });
});
