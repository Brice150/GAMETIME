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
import {
  IsActiveMatchOptions,
  NavigationEnd,
  Router,
  RouterModule,
} from '@angular/router';
import {
  catchError,
  combineLatest,
  distinctUntilChanged,
  EMPTY,
  filter,
  map,
  of,
  switchMap,
} from 'rxjs';
import { gameMap } from '../../assets/data/games';
import { ADMIN_SECTIONS } from '../admin/admin-sections';
import { NavLink } from '../core/interfaces/nav-link';
import { Player } from '../core/interfaces/player';
import { LocalStorageService } from '../core/services/local-storage.service';
import { RoomService } from '../core/services/room.service';
import { SupportService } from '../core/services/support.service';
import { ToastrHelperService } from '../core/services/toastr-helper.service';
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
  private readonly toastrHelper = inject(ToastrHelperService);
  player = input.required<Player>();
  readonly logoutEvent = output<void>();

  /** Le compte admin ne joue pas : son entete ne mene qu'a l'administration. */
  readonly isAdmin = computed(() => !!this.player().isAdmin);

  /** Suggestions, avis et messages qui attendent l'admin. */
  readonly pendingSupport = toSignal(
    toObservable(this.isAdmin).pipe(
      switchMap((admin) =>
        admin
          ? combineLatest([
              this.support.allTickets(),
              this.support.allReviews(),
              this.support.allMessages(),
            ]).pipe(
              map(
                ([tickets, reviews, messages]) =>
                  tickets.filter((ticket) => ticket.status === 'pending')
                    .length +
                  reviews.filter((review) => review.status === 'pending')
                    .length +
                  messages.filter((message) => message.status === 'new').length,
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

  /** Le profil de l'entete ouvre directement sa rubrique des parametres. */
  readonly profileQuery = { rubrique: 'profil' };

  // Les titres sont ecrits en dur : l'URL est sans accent.
  private readonly titlesByPath: Record<string, string> = {
    '/accueil': 'Accueil',
    '/parametres': 'Paramètres',
    '/classement': 'Classement',
    '/succes': 'Succès',
  };

  readonly pageTitle = computed(() => {
    // La rubrique des parametres passe en parametre d'URL : sans effet sur
    // le titre.
    const url = this.currentUrl().split('?')[0];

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
      return [
        ...ADMIN_SECTIONS.map((section) => ({
          path: `/admin/${section.path}`,
          label: section.label,
          icon: section.icon,
          exact: false,
          ...(section.path === 'support' ? { badge: pendingSupport } : {}),
        })),
        // Comme pour un joueur : les reglages ferment la navigation, juste
        // avant la deconnexion.
        {
          path: '/parametres',
          label: 'Paramètres',
          icon: 'bxs-cog',
          exact: true,
        },
      ];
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
      { path: '/succes', label: 'Succès', icon: 'bxs-medal', exact: true },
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

  /**
   * Une entree « exacte » ignore les parametres d'URL : Parametres reste
   * actif quelle que soit la rubrique ouverte.
   */
  matchOptions(link: NavLink): IsActiveMatchOptions {
    return {
      paths: link.exact ? 'exact' : 'subset',
      queryParams: 'ignored',
      fragment: 'ignored',
      matrixParams: 'ignored',
    };
  }

  /**
   * Room memorisee pendant qu'on navigue ailleurs. Sur sa page, la room
   * surveille deja son propre sort : seule l'URL compte ici, la room n'etant
   * pas encore chargee juste apres y etre entre.
   */
  private readonly watchedRoomId = computed(() =>
    this.currentUrl().startsWith('/room') ? null : this.storedRoomId(),
  );

  constructor() {
    // Si l'hote supprime la room, ou nous en exclut, pendant qu'on est sur
    // une autre page, l'entree Room disparait aussitot de la navigation,
    // sans attendre un clic qui ne menerait plus nulle part.
    toObservable(this.watchedRoomId)
      .pipe(
        distinctUntilChanged(),
        switchMap((roomId) =>
          roomId
            ? this.roomService.getRoom(roomId).pipe(
                switchMap((room) => {
                  if (room) {
                    const uid = this.player().userId;
                    return of(
                      uid && room.playerIds && !room.playerIds.includes(uid)
                        ? ('kicked' as const)
                        : null,
                    );
                  }
                  return this.roomService.roomExistsOnServer(roomId).pipe(
                    map((exists) => (exists ? null : ('deleted' as const))),
                    catchError(() => of(null)),
                  );
                }),
                filter((outcome) => !!outcome),
                catchError(() => EMPTY),
              )
            : EMPTY,
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => {
        this.localStorageService.clearLocalStorage();
        this.storedRoomId.set(null);
        this.toastrHelper.error(
          outcome === 'kicked'
            ? 'Vous avez été exclu de la room'
            : "L'hôte a supprimé la room",
        );
      });
  }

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
