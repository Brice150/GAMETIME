import { Clipboard } from '@angular/cdk/clipboard';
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
import { SafeUrl } from '@angular/platform-browser';
import { QRCodeComponent } from 'angularx-qrcode';
import { CohortRow, MarketingStats } from '../../core/interfaces/admin';
import { AdminApiService } from '../../core/services/admin-api.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import {
  callableMessage,
  count,
  percent,
  PROVIDER_LABELS,
  ratio,
  sourceLabel,
} from '../admin-format';
import {
  buildUtmUrl,
  LANDING_PAGES,
  slugify,
  SOURCE_PRESETS,
} from './utm-link';
import { PageSkeletonComponent } from '../../shared/components/page-skeleton/page-skeleton.component';

export type CohortView = 'source' | 'campaign' | 'provider';

@Component({
  selector: 'app-admin-marketing',
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    PageSkeletonComponent,
    QRCodeComponent,
  ],
  templateUrl: './admin-marketing.component.html',
  styleUrls: ['../admin-shared.css', './admin-marketing.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminMarketingComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly clipboard = inject(Clipboard);
  private readonly destroyRef = inject(DestroyRef);

  readonly landings = LANDING_PAGES;
  readonly presets = SOURCE_PRESETS;
  readonly count = count;
  readonly percent = percent;
  readonly ratio = ratio;

  readonly landing = signal('/');
  readonly preset = signal(SOURCE_PRESETS[0].source);
  readonly medium = signal(SOURCE_PRESETS[0].medium);
  readonly campaign = signal('');
  readonly qrUrl = signal<SafeUrl | null>(null);

  readonly link = computed(() =>
    buildUtmUrl({
      landing: this.landing(),
      source: this.preset(),
      medium: this.medium(),
      campaign: this.campaign(),
    }),
  );

  readonly qrFileName = computed(
    () =>
      `game-time-${slugify(this.preset())}${
        this.campaign() ? `-${slugify(this.campaign())}` : ''
      }.png`,
  );

  readonly loading = signal(true);
  readonly stats = signal<MarketingStats | null>(null);
  readonly view = signal<CohortView>('source');

  readonly cohorts = computed<(CohortRow & { label: string })[]>(() => {
    const stats = this.stats();
    if (!stats) return [];
    switch (this.view()) {
      case 'source':
        return stats.bySource.map((row) => ({
          ...row,
          label: sourceLabel(row.key),
        }));
      case 'campaign':
        return stats.byCampaign.map((row) => ({ ...row, label: row.key }));
      case 'provider':
        return stats.byProvider.map((row) => ({
          ...row,
          label:
            PROVIDER_LABELS[row.key as keyof typeof PROVIDER_LABELS] ?? row.key,
        }));
    }
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .marketingStats()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stats) => {
          this.stats.set(stats);
          this.loading.set(false);
        },
        error: (error) => {
          this.loading.set(false);
          this.toastr.error(callableMessage(error));
        },
      });
  }

  choosePreset(source: string): void {
    this.preset.set(source);
    const preset = SOURCE_PRESETS.find((item) => item.source === source);
    if (preset) {
      this.medium.set(preset.medium);
    }
  }

  copyLink(): void {
    if (this.clipboard.copy(this.link())) {
      this.toastr.info('Lien de campagne copié', 'Marketing');
    }
  }
}
