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
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AccountProvider, PlayerRow } from '../../core/interfaces/admin';
import { AdminApiService } from '../../core/services/admin-api.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { normalizeUsername } from '../../core/utils/username.util';
import {
  count,
  PROVIDER_ICONS,
  PROVIDER_LABELS,
  since,
  sourceLabel,
} from '../admin-format';
import { AdminGamesComponent } from '../admin-games/admin-games.component';
import { PageSkeletonComponent } from '../../shared/components/page-skeleton/page-skeleton.component';

/** Sous-onglets de Joueurs : la liste des comptes, ou les rooms en cours. */
export type PlayersView = 'joueurs' | 'parties';

export type PlayerSort = 'recent' | 'active' | 'games' | 'medals' | 'name';
export type PlayerFilter = 'all' | AccountProvider | 'disabled' | 'inactive';

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 50;

@Component({
  selector: 'app-admin-players',
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    PageSkeletonComponent,
    RouterLink,
    AdminGamesComponent,
  ],
  templateUrl: './admin-players.component.html',
  styleUrls: ['../admin-shared.css', './admin-players.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPlayersComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toastr = inject(ToastrHelperService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  /** Lu dans l'URL : un lien ou le retour arriere rouvre le bon onglet. */
  readonly view = toSignal(
    this.route.queryParamMap.pipe(
      map((params): PlayersView =>
        params.get('vue') === 'parties' ? 'parties' : 'joueurs',
      ),
    ),
    { initialValue: 'joueurs' as PlayersView },
  );

  readonly providerLabels = PROVIDER_LABELS;
  readonly providerIcons = PROVIDER_ICONS;
  readonly sourceLabel = sourceLabel;
  readonly since = since;
  readonly count = count;

  readonly loading = signal(true);
  readonly rows = signal<PlayerRow[]>([]);
  readonly truncated = signal(false);
  readonly search = signal('');
  readonly filter = signal<PlayerFilter>('all');
  readonly sort = signal<PlayerSort>('recent');
  readonly limit = signal(PAGE_SIZE);

  readonly stats = computed(() => {
    const rows = this.rows();
    const now = Date.now();
    const recent = (time: number | null, days: number) =>
      !!time && now - time <= days * DAY_MS;
    return {
      total: rows.length,
      newThisWeek: rows.filter((row) => recent(row.createdAt, 7)).length,
      active7: rows.filter((row) => recent(row.lastPlayedAt, 7)).length,
      active30: rows.filter((row) => recent(row.lastPlayedAt, 30)).length,
      guests: rows.filter((row) => row.provider === 'guest').length,
      neverPlayed: rows.filter((row) => !row.gamesPlayed).length,
    };
  });

  readonly filtered = computed(() => {
    const query = normalizeUsername(this.search());
    const filter = this.filter();
    const now = Date.now();
    const rows = this.rows().filter((row) => {
      if (
        query &&
        !normalizeUsername(row.username).includes(query) &&
        !(row.email ?? '').toLowerCase().includes(query) &&
        !row.uid.toLowerCase().includes(query)
      ) {
        return false;
      }
      switch (filter) {
        case 'all':
          return true;
        case 'disabled':
          return row.disabled;
        case 'inactive':
          return !row.lastPlayedAt || now - row.lastPlayedAt > 30 * DAY_MS;
        default:
          return row.provider === filter;
      }
    });
    return sortRows(rows, this.sort());
  });

  readonly visible = computed(() => this.filtered().slice(0, this.limit()));

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .listPlayers()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ rows, truncated }) => {
          this.rows.set(rows);
          this.truncated.set(truncated);
          this.loading.set(false);
        },
        error: (error) => {
          this.loading.set(false);
          this.toastr.handleError(error);
        },
      });
  }

  setSearch(value: string): void {
    this.search.set(value);
    this.limit.set(PAGE_SIZE);
  }

  setFilter(value: PlayerFilter): void {
    this.filter.set(value);
    this.limit.set(PAGE_SIZE);
  }

  showMore(): void {
    this.limit.update((limit) => limit + PAGE_SIZE);
  }

  open(row: PlayerRow): void {
    void this.router.navigate(['/admin/joueurs', row.uid]);
  }
}

export function sortRows(rows: PlayerRow[], sort: PlayerSort): PlayerRow[] {
  const copy = [...rows];
  const desc = (a: number | null, b: number | null) => (b ?? 0) - (a ?? 0);
  switch (sort) {
    case 'recent':
      return copy.sort((a, b) => desc(a.createdAt, b.createdAt));
    case 'active':
      return copy.sort((a, b) => desc(a.lastPlayedAt, b.lastPlayedAt));
    case 'games':
      return copy.sort((a, b) => b.gamesPlayed - a.gamesPlayed);
    case 'medals':
      return copy.sort((a, b) => b.medals - a.medals);
    case 'name':
      return copy.sort((a, b) => a.username.localeCompare(b.username));
  }
}
