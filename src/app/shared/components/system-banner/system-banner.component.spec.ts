import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appTestProviders } from '../../../../testing/test-providers';
import { AppConfigService } from '../../../core/services/app-config.service';
import { SystemBannerComponent } from './system-banner.component';

describe('SystemBannerComponent', () => {
  afterEach(() => {
    localStorage.removeItem('bannerDismissed');
    TestBed.resetTestingModule();
  });

  async function build() {
    await TestBed.configureTestingModule({
      imports: [SystemBannerComponent],
      providers: appTestProviders(),
    }).compileComponents();
    TestBed.inject(AppConfigService).set({
      mode: 'banner',
      banner: { text: 'Nouveau jeu !', level: 'info' },
      maintenanceEndsAt: null,
    });
    const fixture = TestBed.createComponent(SystemBannerComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('affiche l annonce puis la retient une fois fermee', async () => {
    const fixture = await build();
    expect(fixture.nativeElement.textContent).toContain('Nouveau jeu !');

    fixture.componentInstance.dismiss('Nouveau jeu !');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Nouveau jeu !');
    expect(localStorage.getItem('bannerDismissed')).toBe('Nouveau jeu !');
  });
});

describe('SystemBannerComponent sans stockage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('affiche et ferme l annonce meme si le stockage est bloque', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloque');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloque');
    });
    await TestBed.configureTestingModule({
      imports: [SystemBannerComponent],
      providers: appTestProviders(),
    }).compileComponents();
    TestBed.inject(AppConfigService).set({
      mode: 'banner',
      banner: { text: 'Annonce', level: 'warning' },
      maintenanceEndsAt: null,
    });
    const fixture = TestBed.createComponent(SystemBannerComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Annonce');

    fixture.componentInstance.dismiss('Annonce');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Annonce');
  });
});
