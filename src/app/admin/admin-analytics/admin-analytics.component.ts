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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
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
  JOIN_EVENTS,
  totalOf,
} from './analytics-series';
import { PageSkeletonComponent } from '../../shared/components/page-skeleton/page-skeleton.component';

/**
 * Trois vues separees plutot qu'une longue page, comme dans Life Rise : qui
 * joue, d'ou viennent les nouveaux comptes, et comment les joueurs en font
 * venir d'autres dans leurs rooms.
 */
export type AnalyticsView = 'utilisateurs' | 'acquisition' | 'invitations';

export const ANALYTICS_VIEWS: {
  value: AnalyticsView;
  label: string;
  icon: string;
}[] = [
  { value: 'utilisateurs', label: 'Utilisateurs', icon: 'bxs-user' },
  { value: 'acquisition', label: 'Acquisition', icon: 'bx-trending-up' },
  { value: 'invitations', label: 'Invitations', icon: 'bxs-door-open' },
];

/** Courbes proposees dans chaque vue. */
const VIEW_METRICS: Record<AnalyticsView, DailyMetric[]> = {
  utilisateurs: ['active', 'gamesFinished'],
  acquisition: ['visits', 'signups'],
  invitations: ['roomsCreated', 'joins'],
};

const SHARING_EVENTS = [
  'invite_sent',
  'link_shared',
  'link_copied',
  'code_copied',
  'qr_shown',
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

function isView(value: string | null): value is AnalyticsView {
  return ANALYTICS_VIEWS.some((view) => view.value === value);
}

@Component({
  selector: 'app-admin-analytics',
  imports: [PageSkeletonComponent, NgTemplateOutlet, RouterLink],
  templateUrl: './admin-analytics.component.html',
  styleUrls: ['../admin-shared.css', './admin-analytics.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAnalyticsComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  readonly views = ANALYTICS_VIEWS;
  readonly periods = [7, 30, 90];
  readonly count = count;
  readonly percent = percent;
  readonly barWidth = barWidth;

  /** Lu dans l'URL : un lien ou le retour arriere rouvre le bon onglet. */
  readonly view = toSignal(
    this.route.queryParamMap.pipe(
      map((params): AnalyticsView => {
        const value = params.get('vue');
        return isView(value) ? value : 'utilisateurs';
      }),
    ),
    { initialValue: 'utilisateurs' as AnalyticsView },
  );

  readonly days = signal(30);
  /** Courbe choisie a la main ; a defaut, la premiere de la vue. */
  private readonly chosenMetric = signal<DailyMetric | null>(null);
  readonly metrics = computed(() =>
    DAILY_METRICS.filter((item) =>
      VIEW_METRICS[this.view()].includes(item.value),
    ),
  );
  readonly metric = computed<DailyMetric>(() => {
    const chosen = this.chosenMetric();
    const allowed = VIEW_METRICS[this.view()];
    return chosen && allowed.includes(chosen) ? chosen : allowed[0];
  });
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
    const roomsCreated = totalOf(rows, 'roomsCreated');
    const joins = totalOf(rows, 'joins');
    const events = this.eventTotals();
    return {
      activeAvg: Math.round(active / this.days()),
      players: rows.reduce((total, row) => total + (row.players ?? 0), 0),
      gamesFinished: totalOf(rows, 'gamesFinished'),
      signups,
      visits,
      conversion: ratio(signups, visits),
      roomsCreated,
      joins,
      joinsPerRoom: roomsCreated ? joins / roomsCreated : 0,
      invitesSent: events['invite_sent'] ?? 0,
      shares:
        (events['link_shared'] ?? 0) +
        (events['link_copied'] ?? 0) +
        (events['code_copied'] ?? 0) +
        (events['qr_shown'] ?? 0),
      roomLinkVisits: this.pageTotals()['room_link'] ?? 0,
    };
  });

  readonly games = computed(() =>
    this.labelled(sumCounters(this.rows().map((row) => row.games)), gameLabel),
  );
  readonly roomsByGame = computed(() =>
    this.labelled(
      sumCounters(this.rows().map((row) => row.roomsByGame)),
      gameLabel,
    ),
  );
  readonly referrers = computed(() =>
    this.labelled(
      sumCounters(this.rows().map((row) => row.referrers)),
      sourceLabel,
    ),
  );
  readonly signupSources = computed(() =>
    this.labelled(
      sumCounters(this.rows().map((row) => row.signupSources)),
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
  /** Comment les joueurs entrent dans une room qu'ils n'ont pas creee. */
  readonly joins = computed(() =>
    this.labelled(
      this.events(JOIN_EVENTS)
        .filter((event) => event.value)
        .sort((a, b) => b.value - a.value),
      (key) => EVENT_LABELS[key] ?? key,
    ),
  );
  readonly sharing = computed(() => this.events(SHARING_EVENTS));
  readonly product = computed(() => this.events(PRODUCT_EVENTS));

  private readonly eventTotals = computed(() =>
    Object.fromEntries(
      sumCounters(this.rows().map((row) => row.events)).map((entry) => [
        entry.key,
        entry.value,
      ]),
    ),
  );
  private readonly pageTotals = computed(() =>
    Object.fromEntries(
      sumCounters(this.rows().map((row) => row.pages)).map((entry) => [
        entry.key,
        entry.value,
      ]),
    ),
  );

  ngOnInit(): void {
    this.load();
  }

  setDays(days: number): void {
    this.days.set(days);
    this.load();
  }

  setMetric(metric: DailyMetric): void {
    this.chosenMetric.set(metric);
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

  /** Moyenne lisible, a une decimale. */
  decimal(value: number): string {
    return new Intl.NumberFormat('fr-FR', {
      maximumFractionDigits: 1,
    }).format(value);
  }

  /** Lien d'un sous-onglet : la vue par defaut garde une URL nue. */
  viewQuery(view: AnalyticsView): Record<string, string> {
    return view === 'utilisateurs' ? {} : { vue: view };
  }

  private events(keys: string[]) {
    const totals = this.eventTotals();
    return keys.map((key) => ({
      key,
      label: EVENT_LABELS[key] ?? key,
      value: totals[key] ?? 0,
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
