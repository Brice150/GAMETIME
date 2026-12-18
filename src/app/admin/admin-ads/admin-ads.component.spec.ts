import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../../testing/test-providers';
import { AdsReport, ReportTable } from '../../core/interfaces/admin';
import { AdConfigService } from '../../core/services/ad-config.service';
import { AdminApiService } from '../../core/services/admin-api.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { AdminAdsComponent } from './admin-ads.component';

const table = (
  rows: Record<string, string | number>[],
  dimension: string,
): ReportTable => ({
  currency: 'EUR',
  columns: [dimension, 'ESTIMATED_EARNINGS', 'IMPRESSIONS', 'CLICKS'],
  rows,
  totals: {
    ESTIMATED_EARNINGS: 3.5,
    IMPRESSIONS: 1000,
    CLICKS: 4,
    IMPRESSIONS_CTR: 0.004,
    PAGE_VIEWS: 800,
    PAGE_VIEWS_RPM: 4.3,
  },
});

const report: AdsReport = {
  configured: true,
  account: 'accounts/pub-1',
  days: 30,
  generatedAt: 1,
  byDay: table(
    [
      { DATE: '2026-12-01', ESTIMATED_EARNINGS: 1.5 },
      { DATE: '2026-12-02', ESTIMATED_EARNINGS: 0 },
      { DATE: '2026-12-03', ESTIMATED_EARNINGS: 2 },
    ],
    'DATE',
  ),
  byUnit: table(
    [
      {
        AD_UNIT_NAME: 'Accueil',
        ESTIMATED_EARNINGS: 3.5,
        IMPRESSIONS: 1000,
        CLICKS: 4,
        IMPRESSIONS_CTR: 0.004,
      },
    ],
    'AD_UNIT_NAME',
  ),
};

describe('AdminAdsComponent', () => {
  const toastr = { info: vi.fn(), error: vi.fn(), handleError: vi.fn() };

  async function build(api: Record<string, unknown> = {}) {
    await TestBed.configureTestingModule({
      imports: [AdminAdsComponent],
      providers: appTestProviders([
        override(ToastrHelperService, toastr),
        override(AdminApiService, {
          adsReport: () => of(report),
          analytics: () =>
            of([
              {
                id: 'd',
                day: 'd',
                events: {
                  consent_accepted: 3,
                  consent_refused: 1,
                  ad_shown_home: 10,
                  ad_shown_results: 5,
                },
              },
            ]),
          ...api,
        }),
      ]),
    }).compileComponents();
    const fixture = TestBed.createComponent(AdminAdsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('presente les revenus, les blocs et l audience', async () => {
    const fixture = await build();
    const page = fixture.componentInstance;
    const text = fixture.nativeElement.textContent as string;

    expect(page.earningsMax()).toBe(2);
    expect(page.byUnit()?.rows).toHaveLength(1);
    expect(page.total(page.byDay(), 'CLICKS')).toBe(4);
    expect(page.total(null, 'CLICKS')).toBe(0);
    expect(page.money(3.5)).toContain('3,50');
    expect(page.dayLabel('2026-12-03')).toBe('03/12');
    expect(page.dayLabel(undefined)).toBe('');
    expect(page.dayLabel('total')).toBe('total');
    expect(page.audience()).toMatchObject({
      accepted: 3,
      refused: 1,
      acceptRate: 0.75,
    });
    expect(page.audience().shown[0]).toMatchObject({
      placement: 'home',
      value: 10,
      width: '100%',
    });
    expect(text).toContain('Accueil');
    expect(text).toContain('accounts/pub-1');
  });

  it('invite a configurer AdSense sans acces', async () => {
    const fixture = await build({ adsReport: () => of({ configured: false }) });
    expect(fixture.componentInstance.byDay()).toBeNull();
    expect(fixture.componentInstance.byUnit()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain(
      'Renseignez l’accès AdSense',
    );
  });

  it('affiche l erreur du rapport et une audience vide', async () => {
    const fixture = await build({
      adsReport: () => throwError(() => new Error('Accès AdSense refusé')),
      analytics: () => throwError(() => new Error('refus')),
    });
    expect(fixture.componentInstance.reportError()).toBe(
      'Accès AdSense refusé',
    );
    expect(fixture.componentInstance.audience().acceptRate).toBeNull();
  });

  it('affiche une periode sans revenu', async () => {
    const fixture = await build({
      adsReport: () =>
        of({
          ...report,
          byDay: table([], 'DATE'),
          byUnit: table([], 'AD_UNIT_NAME'),
        }),
    });
    expect(fixture.nativeElement.textContent).toContain('Aucun revenu');
    expect(fixture.nativeElement.textContent).toContain('Aucun bloc actif');
  });

  it('change de periode et force l actualisation', async () => {
    const adsReport = vi.fn(() => of(report));
    const fixture = await build({ adsReport });
    fixture.componentInstance.setDays(90);
    fixture.componentInstance.loadReport(true);
    expect(adsReport).toHaveBeenCalledWith(90, false);
    expect(adsReport).toHaveBeenCalledWith(90, true);
  });

  it('enregistre la configuration et l applique aussitot', async () => {
    const setAdsConfig = vi.fn(() => of(undefined));
    const fixture = await build({ setAdsConfig });
    const page = fixture.componentInstance;
    page.patch({ enabled: true, client: 'ca-pub-1234567890123456' });
    page.patchSlot('home', ' 123 ');

    page.save();

    expect(setAdsConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: true,
        client: 'ca-pub-1234567890123456',
        slots: expect.objectContaining({ home: '123' }),
      }),
    );
    expect(TestBed.inject(AdConfigService).enabled()).toBe(true);
    expect(toastr.info).toHaveBeenCalled();
  });

  it('signale un refus d enregistrement', async () => {
    const fixture = await build({
      setAdsConfig: () => throwError(() => new Error('Bloc invalide')),
    });
    fixture.componentInstance.save();
    expect(fixture.componentInstance.saving()).toBe(false);
    expect(toastr.error).toHaveBeenCalledWith('Bloc invalide');
  });

  it('enregistre puis retire l acces AdSense', async () => {
    const setCredentials = vi.fn((credentials: { clientId: string }) =>
      of({ configured: !!credentials.clientId }),
    );
    const fixture = await build({ setAdsenseCredentials: setCredentials });
    const page = fixture.componentInstance;
    page.clientId = ' id ';
    page.clientSecret = 'secret';
    page.refreshToken = 'token';

    page.saveCredentials();
    expect(setCredentials).toHaveBeenCalledWith({
      clientId: 'id',
      clientSecret: 'secret',
      refreshToken: 'token',
    });
    expect(page.clientSecret).toBe('');
    expect(toastr.info).toHaveBeenCalledWith(
      'Accès AdSense enregistré',
      'Publicité',
    );

    page.saveCredentials(true);
    expect(setCredentials).toHaveBeenLastCalledWith({
      clientId: '',
      clientSecret: '',
      refreshToken: '',
    });
    expect(toastr.info).toHaveBeenCalledWith(
      'Accès AdSense retiré',
      'Publicité',
    );
  });

  it('signale des identifiants refuses', async () => {
    const fixture = await build({
      setAdsenseCredentials: () =>
        throwError(() => new Error('Identifiants refusés')),
    });
    fixture.componentInstance.saveCredentials();
    expect(fixture.componentInstance.savingCredentials()).toBe(false);
    expect(toastr.error).toHaveBeenCalledWith('Identifiants refusés');
  });
});
