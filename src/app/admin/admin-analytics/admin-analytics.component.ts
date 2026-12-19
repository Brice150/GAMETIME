import { NgTemplateOutlet } from '@angular/common';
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
import { AnalyticsDay } from '../../core/interfaces/admin';
import { AdminApiService } from '../../core/services/admin-api.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import {
  barWidth,
  count,
  EVENT_LABELS,
  gameLabel,
  PAGE_LABELS,
  percent,
  PROVIDER_LABELS,
  ratio,
  sourceLabel,
  sumCounters,
} from '../admin-format';
import {
  DAILY_METRICS,
  DailyMetric,
  dailySeries,
  totalOf,
} from './analytics-series';
import { PageSkeletonComponent } from '../../shared/components/page-skeleton/page-skeleton.component';

const SHARING_EVENTS = [
  'invite_sent',
  'link_shared',
  'link_copied',
  'code_copied',
  'room_joined_code',
  'room_joined_link',
  'room_joined_invitation',
  'room_joined_friend',
];

const PRODUCT_EVENTS = [
  'room_created',
  'game_restarted',
  'guest_linked',
  'install_accepted',
  'install_refused',
  'ticket_created',
  'review_sent',
];

@Component({
  selector: 'app-admin-analytics',
  imports: [PageSkeletonComponent, NgTemplateOutlet],
  templateUrl: './admin-analytics.component.html',
  styleUrls: ['../admin-shared.css', './admin-analytics.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAnalyticsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);

  readonly periods = [7, 30, 90];
  readonly metrics = DAILY_METRICS;
  readonly count = count;
  readonly percent = percent;
  readonly barWidth = barWidth;

  readonly days = signal(30);
  readonly metric = signal<DailyMetric>('active');
  readonly loading = signal(true);
  readonly rows = signal<AnalyticsDay[]>([]);

  readonly series = computed(() =>
    dailySeries(this.rows(), this.days(), this.metric()),
  );
  readonly seriesMax = computed(() =>
    Math.max(0, ...this.series().map((point) => point.value)),
  );

  readonly totals = computed(() => {
    const rows = this.rows();
    const active = totalOf(rows, 'active');
    const signups = totalOf(rows, 'signups');
    const visits = totalOf(rows, 'visits');
    return {
      activeAvg: Math.round(active / this.days()),
      players: rows.reduce((total, row) => total + (row.players ?? 0), 0),
      gamesFinished: totalOf(rows, 'gamesFinished'),
      signups,
      visits,
      conversion: ratio(signups, visits),
      roomsCreated: rows.reduce(
        (total, row) => total + (row.events?.['room_created'] ?? 0),
        0,
      ),
    };
  });

  readonly games = computed(() =>
    this.labelled(sumCounters(this.rows().map((row) => row.games)), gameLabel),
  );
  readonly referrers = computed(() =>
    this.labelled(
      sumCounters(this.rows().map((row) => row.referrers)),
      sourceLabel,
    ),
  );
  readonly pages = computed(() =>
    this.labelled(
      sumCounters(this.rows().map((row) => row.pages)),
      (key) => PAGE_LABELS[key] ?? key,
    ),
  );
  readonly providers = computed(() =>
    this.labelled(
      sumCounters(this.rows().map((row) => row.signupProviders)),
      (key) => PROVIDER_LABELS[key as keyof typeof PROVIDER_LABELS] ?? key,
    ),
  );
  readonly sharing = computed(() => this.events(SHARING_EVENTS));
  readonly product = computed(() => this.events(PRODUCT_EVENTS));

  ngOnInit(): void {
    this.load();
  }

  setDays(days: number): void {
    this.days.set(days);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .analytics(this.days())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.rows.set(rows);
          this.loading.set(false);
        },
        error: (error) => {
          this.loading.set(false);
          this.toastr.handleError(error);
        },
      });
  }

  dayLabel(day: string): string {
    const [, month, date] = day.split('-');
    return `${date}/${month}`;
  }

  private events(keys: string[]) {
    const totals = sumCounters(this.rows().map((row) => row.events));
    return keys.map((key) => ({
      key,
      label: EVENT_LABELS[key] ?? key,
      value: totals.find((entry) => entry.key === key)?.value ?? 0,
    }));
  }

  private labelled(
    entries: { key: string; value: number }[],
    label: (key: string) => string,
  ) {
    const max = entries[0]?.value ?? 0;
    return entries.map((entry) => ({
      ...entry,
      label: label(entry.key),
      width: barWidth(entry.value, max),
    }));
  }
}
