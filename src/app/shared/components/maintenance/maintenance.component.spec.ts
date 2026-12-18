import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { appTestProviders } from '../../../../testing/test-providers';
import { MaintenanceComponent } from './maintenance.component';

describe('MaintenanceComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function build(endsAt: number | null) {
    await TestBed.configureTestingModule({
      imports: [MaintenanceComponent],
      providers: appTestProviders(),
    }).compileComponents();
    const fixture = TestBed.createComponent(MaintenanceComponent);
    fixture.componentRef.setInput('endsAt', endsAt);
    fixture.detectChanges();
    return fixture.nativeElement.textContent as string;
  }

  it('annonce l heure de retour quand elle est connue', async () => {
    expect(await build(new Date(2030, 0, 2, 9, 30).getTime())).toContain(
      'Retour prévu le',
    );
  });

  it('invite a patienter sinon', async () => {
    expect(await build(null)).toContain('Revenez dans quelques instants');
  });
});
