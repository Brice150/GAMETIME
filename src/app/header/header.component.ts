import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { catchError, combineLatest, filter, map, of, switchMap } from 'rxjs';
import { gameMap } from '../../assets/data/games';
import { ADMIN_SECTIONS } from '../admin/admin-sections';
import { NavLink } from '../core/interfaces/nav-link';
import { Player } from '../core/interfaces/player';
import { LocalStorageService } from '../core/services/local-storage.service';
import { RoomService } from '../core/services/room.service';
import { SupportService } from '../core/services/support.service';
import { MedalsNumberPipe } from '../shared/pipes/medals-number.pipe';

@Component({
  selector: 'app-header',
  imports: [RouterModule, MedalsNumberPipe],
  host: { '(document:keydown.escape)': 'closeDrawer()' },
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderComponent implements OnInit {
  router = inject(Router);
  roomService = inject(RoomService);
  localStorageService = inject(LocalStorageService);
  destroyRef = inject(DestroyRef);
  private readonly support = inject(SupportService);
  player = input.required<Player>();
  readonly logoutEvent = output<void>();

  /** Le compte admin ne joue pas : son entete ne mene qu'a l'administration. */
  readonly isAdmin = computed(() => !!this.player().isAdmin);

  /** Suggestions et avis qui attendent une decision de l'admin. */
  readonly pendingSupport = toSignal(
    toObservable(this.isAdmin).pipe(
      switchMap((admin) =>
        admin
          ? combineLatest([
              this.support.allTickets(),
              this.support.allReviews(),
            ]).pipe(
              map(
                ([tickets, reviews]) =>
                  tickets.filter((ticket) => ticket.status === 'pending')
                    .length +
                  reviews.filter((review) => review.status === 'pending')
                    .length,
              ),
              catchError(() => of(0)),
            )
          : of(0),
      ),
    ),
    { initialValue: 0 },
  );

  // Ni l'URL ni localStorage ne sont reactifs : relus a chaque navigation.
  private readonly currentUrl = signal(this.router.url);
  private readonly storedRoomId = signal(this.localStorageService.getRoomId());

  readonly room = computed(() => this.roomService.currentRoomSig());

  /** Tiroir de navigation, sur telephone et tablette. */
  readonly drawerOpen = signal(false);

  readonly homePath = computed(() => (this.isAdmin() ? '/admin' : '/accueil'));
  readonly roleLabel = computed(() =>
    this.isAdmin() ? 'Administrateur' : 'Joueur',
  );

  readonly isRoomPage = computed(
    () => !!this.room() && this.currentUrl().startsWith('/room'),
  );

  // Les titres sont ecrits en dur : l'URL est sans accent.
  private readonly titlesByPath: Record<string, string> = {
    '/accueil': 'Accueil',
    '/parametres': 'Paramètres',
    '/classement': 'Classement',
    '/suggestions': 'Suggestions',
  };

  readonly pageTitle = computed(() => {
    const url = this.currentUrl();

    if (this.isRoomPage()) {
      const room = this.room()!;
      return gameMap[room.gameName]?.label ?? room.roomCode;
    }
    if (url.startsWith('/admin')) {
      const section = ADMIN_SECTIONS.find((item) =>
        url.startsWith(`/admin/${item.path}`),
      );
      return section?.label ?? 'Admin';
    }
    if (url.startsWith('/infos')) {
      return 'Infos légales';
    }
    if (url === '/' || url.startsWith('/room')) {
      return 'Game Time';
    }
    return this.titlesByPath[url] ?? url.replace('/', '');
  });

  readonly pendingRequestsNumber = computed(
    () => this.player().friendRequestIds?.length ?? 0,
  );

  /** Pastille du menu mobile : ce qui attend une action du compte. */
  readonly menuBadge = computed(() =>
    this.isAdmin() ? this.pendingSupport() : this.pendingRequestsNumber(),
  );

  readonly navLinks = computed<NavLink[]>(() => {
    if (this.isAdmin()) {
      const pendingSupport = this.pendingSupport();
      return ADMIN_SECTIONS.map((section) => ({
        path: `/admin/${section.path}`,
        label: section.label,
        icon: section.icon,
        exact: false,
        ...(section.path === 'support' ? { badge: pendingSupport } : {}),
      }));
    }

    const pendingRequests = this.pendingRequestsNumber();

    const links: NavLink[] = [
      { path: '/accueil', label: 'Accueil', icon: 'bxs-home', exact: true },
      {
        path: '/classement',
        label: 'Classement',
        icon: 'bxs-trophy',
        exact: true,
      },
    ];

    const roomId = this.storedRoomId();
    if (roomId) {
      links.push({
        path: `/room/${roomId}`,
        label: 'Room',
        icon: 'bx-play',
        exact: true,
      });
    }

    links.push({
      path: '/suggestions',
      label: 'Suggestions',
      icon: 'bxs-bulb',
      exact: true,
    });

    // Ajoute en dernier : « Paramètres » se retrouve juste avant
    // « Déconnexion », les deux entrees de compte restant cote a cote.
    links.push({
      path: '/parametres',
      label: 'Paramètres',
      icon: 'bxs-cog',
      exact: true,
      badge: pendingRequests,
    });

    return links;
  });

  ngOnInit(): void {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.currentUrl.set(this.router.url);
        this.storedRoomId.set(this.localStorageService.getRoomId());
        this.drawerOpen.set(false);
      });
  }

  toggleDrawer(): void {
    this.drawerOpen.update((open) => !open);
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  logout(): void {
    this.drawerOpen.set(false);
    this.logoutEvent.emit();
  }
}
