import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import {
  AdsReport,
  AnalyticsDay,
  ReportTable,
} from '../../core/interfaces/admin';
import {
  AD_PLACEMENTS,
  AdPlacement,
  AdsConfig,
} from '../../core/interfaces/app-config';
import { AdConfigService } from '../../core/services/ad-config.service';
import { AdminApiService } from '../../core/services/admin-api.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import {
  barWidth,
  callableMessage,
  count,
  dateTime,
  money,
  percent,
  ratio,
  sumCounters,
} from '../admin-format';
import { PageSkeletonComponent } from '../../shared/components/page-skeleton/page-skeleton.component';

export const PLACEMENT_LABELS: Record<AdPlacement, string> = {
  home: 'Accueil',
  ranking: 'Classement',
  waitingRoom: 'Salle d’attente',
  results: 'Résultats de partie',
};

const CLIENT = /^ca-pub-\d{10,20}$/;
const SLOT = /^\d{0,20}$/;

/** Erreurs du formulaire, avant tout appel au serveur. */
export function adsConfigErrors(config: AdsConfig): string[] {
  const errors: string[] = [];
  if (config.client && !CLIENT.test(config.client)) {
    errors.push('L’identifiant éditeur a la forme ca-pub-0000000000000000.');
  }
  if (config.enabled && !config.client) {
    errors.push('Renseignez l’identifiant éditeur avant d’activer.');
  }
  for (const placement of AD_PLACEMENTS) {
    if (!SLOT.test(config.slots[placement] ?? '')) {
      errors.push(
        `Le bloc « ${PLACEMENT_LABELS[placement]} » ne contient que des chiffres.`,
      );
    }
  }
  return errors;
}

/** Ligne de rapport : valeur numerique d'une colonne. */
function num(
  row: Record<string, string | number> | undefined,
  key: string,
): number {
  return Number(row?.[key] ?? 0) || 0;
}

@Component({
  selector: 'app-admin-ads',
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    PageSkeletonComponent,
  ],
  templateUrl: './admin-ads.component.html',
  styleUrls: ['../admin-shared.css', './admin-ads.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAdsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly adConfig = inject(AdConfigService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);

  readonly placements = AD_PLACEMENTS;
  readonly placementLabels = PLACEMENT_LABELS;
  readonly periods = [7, 30, 90];
  readonly count = count;
  readonly percent = percent;
  readonly dateTime = dateTime;
  readonly barWidth = barWidth;
  readonly num = num;

  // Formulaire de configuration, initialise sur la configuration en vigueur.
  readonly form = signal<AdsConfig>(structuredClone(this.adConfig.config()));
  readonly errors = computed(() => adsConfigErrors(this.form()));
  readonly saving = signal(false);

  // Identifiants AdSense : jamais relus, seulement remplaces.
  clientId = '';
  clientSecret = '';
  refreshToken = '';
  readonly savingCredentials = signal(false);

  readonly days = signal(30);
  readonly loadingReport = signal(true);
  readonly report = signal<AdsReport | null>(null);
  readonly reportError = signal<string | null>(null);

  readonly analytics = signal<AnalyticsDay[]>([]);

  readonly byDay = computed(() => {
    const report = this.report();
    return report?.configured ? report.byDay : null;
  });
  readonly byUnit = computed(() => {
    const report = this.report();
    return report?.configured ? report.byUnit : null;
  });
  readonly currency = computed(() => this.byDay()?.currency ?? 'EUR');

  readonly earningsMax = computed(() =>
    Math.max(
      0,
      ...(this.byDay()?.rows ?? []).map((row) =>
        num(row, 'ESTIMATED_EARNINGS'),
      ),
    ),
  );

  /** Annonces affichees et consentement, d'apres nos propres compteurs. */
  readonly audience = computed(() => {
    const totals = sumCounters(this.analytics().map((day) => day.events));
    const value = (key: string) =>
      totals.find((entry) => entry.key === key)?.value ?? 0;
    const accepted = value('consent_accepted');
    const refused = value('consent_refused');
    const shown = AD_PLACEMENTS.map((placement) => ({
      placement,
      label: PLACEMENT_LABELS[placement],
      value: value(`ad_shown_${placement}`),
    }));
    const maxShown = Math.max(0, ...shown.map((entry) => entry.value));
    return {
      accepted,
      refused,
      acceptRate: ratio(accepted, accepted + refused),
      shown: shown.map((entry) => ({
        ...entry,
        width: barWidth(entry.value, maxShown),
      })),
    };
  });

  ngOnInit(): void {
    this.loadReport();
    this.api
      .analytics(30)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.analytics.set(rows),
        error: () => this.analytics.set([]),
      });
  }

  patch(changes: Partial<AdsConfig>): void {
    this.form.update((form) => ({ ...form, ...changes }));
  }

  patchSlot(placement: AdPlacement, value: string): void {
    this.form.update((form) => ({
      ...form,
      slots: { ...form.slots, [placement]: value.trim() },
    }));
  }

  save(): void {
    if (this.errors().length) {
      return;
    }
    const config: AdsConfig = {
      enabled: this.form().enabled,
      client: this.form().client.trim(),
      cmp: this.form().cmp,
      slots: { ...this.form().slots },
    };
    this.saving.set(true);
    this.api
      .setAdsConfig(config)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          // Effet immediat dans cet onglet ; les joueurs l'auront a leur
          // prochaine ouverture.
          this.adConfig.apply({ ...config, updatedAt: Date.now() });
          this.toastr.info(
            'Configuration publicitaire enregistrée',
            'Publicité',
          );
        },
        error: (error) => {
          this.saving.set(false);
          this.toastr.error(callableMessage(error));
        },
      });
  }

  saveCredentials(remove = false): void {
    const credentials = remove
      ? { clientId: '', clientSecret: '', refreshToken: '' }
      : {
          clientId: this.clientId.trim(),
          clientSecret: this.clientSecret.trim(),
          refreshToken: this.refreshToken.trim(),
        };
    this.savingCredentials.set(true);
    this.api
      .setAdsenseCredentials(credentials)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ configured }) => {
          this.savingCredentials.set(false);
          this.clientId = this.clientSecret = this.refreshToken = '';
          this.toastr.info(
            configured ? 'Accès AdSense enregistré' : 'Accès AdSense retiré',
            'Publicité',
          );
          this.loadReport(true);
        },
        error: (error) => {
          this.savingCredentials.set(false);
          this.toastr.error(callableMessage(error));
        },
      });
  }

  setDays(days: number): void {
    this.days.set(days);
    this.loadReport();
  }

  loadReport(refresh = false): void {
    this.loadingReport.set(true);
    this.reportError.set(null);
    this.api
      .adsReport(this.days(), refresh)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          this.report.set(report);
          this.loadingReport.set(false);
        },
        error: (error) => {
          this.report.set(null);
          this.reportError.set(callableMessage(error));
          this.loadingReport.set(false);
        },
      });
  }

  money(value: number | string | undefined): string {
    return money(value, this.currency());
  }

  total(table: ReportTable | null, key: string): number {
    return num(table?.totals, key);
  }

  dayLabel(day: string | number | undefined): string {
    const [, month, date] = String(day ?? '').split('-');
    return date ? `${date}/${month}` : String(day ?? '');
  }
}
