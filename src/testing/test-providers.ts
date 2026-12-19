import {
  EnvironmentProviders,
  Provider,
  ProviderToken,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { EMPTY, of } from 'rxjs';
import { Player } from '../app/core/interfaces/player';
import { Room } from '../app/core/interfaces/room';
import { FriendService } from '../app/core/services/friend.service';
import { GameApiService } from '../app/core/services/game-api.service';
import { InvitationService } from '../app/core/services/invitation.service';
import { LocalStorageService } from '../app/core/services/local-storage.service';
import { NotificationService } from '../app/core/services/notification.service';
import { PlayerService } from '../app/core/services/player.service';
import { PwaInstallService } from '../app/core/services/pwa-install.service';
import { PwaUpdateService } from '../app/core/services/pwa-update.service';
import { RoomService } from '../app/core/services/room.service';
import { ThemeService } from '../app/core/services/theme.service';
import { ToastrHelperService } from '../app/core/services/toastr-helper.service';
import { UserService } from '../app/core/services/user.service';
import { AnalyticsService } from '../app/core/services/analytics.service';
import { AdminAccessService } from '../app/core/services/admin-access.service';
import { SupportService } from '../app/core/services/support.service';
import { AdminApiService } from '../app/core/services/admin-api.service';

export function buildPlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p1',
    userId: 'u1',
    username: 'Test',
    animal: '🐱',
    isAdmin: false,
    stats: [
      { gameName: 'motus', medalsNumber: 3 },
      { gameName: 'drapeaux', medalsNumber: 2 },
      { gameName: 'marques', medalsNumber: 1 },
    ],
    currentRoomWins: [],
    finishDate: null,
    durationMs: null,
    isReady: false,
    friendIds: [],
    friendRequestIds: [],
    ...overrides,
  };
}

export function buildRoom(overrides: Partial<Room> = {}): Room {
  return {
    id: 'r1',
    gameName: 'motus',
    playerIds: ['u1'],
    userId: 'u1',
    isStarted: false,
    showFirstLetter: false,
    stepsNumber: 3,
    categoryFilter: 1,
    isWordLengthIncreasing: true,
    startWordLength: 5,
    responses: ['CHAT', 'CHIEN', 'CHEVAL'],
    prompts: ['', '', ''],
    media: ['', '', ''],
    startDate: null,
    startAgainNumber: 0,
    roomCode: 'ABCD',
    ...overrides,
  };
}

/**
 * Doublures de tous les services applicatifs : aucun test de composant ne
 * touche Firebase, et un test de creation tient en quelques lignes.
 *
 * `getRoom` ne renvoie rien volontairement : la page room deroule sinon toute
 * sa logique de partie, ce qui n'est pas l'objet d'un test de creation.
 */
export function appTestProviders(
  extra: (Provider | EnvironmentProviders)[] = [],
): (Provider | EnvironmentProviders)[] {
  const player = buildPlayer();
  const noop = () => undefined;

  return [
    provideZonelessChangeDetection(),
    provideNoopAnimations(),
    provideRouter([]),
    {
      provide: ActivatedRoute,
      useValue: {
        params: of({ id: 'r1' }),
        queryParamMap: of(convertToParamMap({})),
        snapshot: { queryParamMap: convertToParamMap({}) },
      },
    },
    {
      provide: PlayerService,
      useValue: {
        currentPlayerSig: signal<Player | null | undefined>(player),
        currentPlayersSig: signal<Player[]>([player]),
        playerReady$: of(player),
        getPlayer: () => of([player]),
        getPlayers: () => of([player]),
        getAllPlayers: () => of([player]),
        addPlayer: () => of('test@example.com'),
        updatePlayer: () => of(undefined),
        updatePlayerFields: () => of(undefined),
        resetPlayersState: () => of(undefined),
        deletePlayer: () => of(undefined),
      },
    },
    {
      provide: RoomService,
      useValue: {
        currentRoomSig: signal<Room | null | undefined>(undefined),
        getRoom: () => EMPTY,
        roomExistsOnServer: () => of(true),
        getRooms: () => of([]),
        getRoomsByCode: () => of([]),
        getRoomsForPlayers: () => of([]),
        addRoom: () => of('r1'),
        updateRoom: () => of(undefined),
        updateRoomFields: () => of(undefined),
        addPlayerToRoom: () => of(undefined),
        removePlayerFromRoom: () => of(undefined),
        deleteRoom: () => of(undefined),
        deleteUserRooms: () => of(undefined),
        leaveOtherRooms: () => of(undefined),
        isStale: () => false,
        preloadGameData: noop,
        drawRounds: () => Promise.resolve([]),
        generateRoomCode: () => 'ABCD',
        generateUniqueRoomCode: () => of('ABCD'),
      },
    },
    {
      provide: LocalStorageService,
      useValue: {
        getTries: () => null,
        getStartAgainNumber: () => null,
        getRoomId: () => null,
        getElapsedMs: () => null,
        getMedalsSnapshot: () => null,
        saveMedalsSnapshot: noop,
        getPwaInstallDismissed: () => true,
        setPwaInstallDismissed: noop,
        saveTries: noop,
        startTimer: noop,
        newGame: noop,
        clearLocalStorage: noop,
      },
    },
    {
      provide: ToastrHelperService,
      useValue: {
        info: noop,
        error: noop,
        handleError: noop,
        installPrompt: () => EMPTY,
      },
    },
    {
      provide: UserService,
      useValue: {
        auth: { currentUser: null },
        user$: of(null),
        currentUserSig: signal(null),
        redirectUrl: null,
        warmUpSignInPopup: noop,
        signInWithGoogle: () => EMPTY,
        signInAsGuest: () => EMPTY,
        register: () => of(undefined),
        signInWithEmail: () => of({ user: { email: 'test@example.com' } }),
        resendVerificationEmail: () => of(undefined),
        passwordReset: () => of(undefined),
        isPasswordProvider: () => false,
        changePassword: () => of(undefined),
        setPassword: () => of(undefined),
        linkAnonymousAccountWithGoogle: () => EMPTY,
        linkAnonymousAccountWithEmail: () => EMPTY,
        logout: () => of(undefined),
      },
    },
    {
      provide: NotificationService,
      useValue: {
        isSupported: true,
        isBlocked: false,
        requiresInstall: false,
        isPushConfigured: true,
        isEnabled: false,
        isPushAvailable: () => Promise.resolve(true),
        enable: () => Promise.resolve(true),
        disable: () => Promise.resolve(),
        initOnStartup: () => Promise.resolve(),
        notify: noop,
      },
    },
    { provide: PwaUpdateService, useValue: { init: noop } },
    { provide: PwaInstallService, useValue: { init: noop } },
    {
      provide: FriendService,
      useValue: {
        normalizeText: (value: string) => value.trim().toLowerCase(),
        isFriend: () => false,
        hasSentRequestTo: () => false,
        hasRequestFrom: () => false,
        sendRequest: () => of(undefined),
        cancelRequest: () => of(undefined),
        acceptRequest: () => of(undefined),
        declineRequest: () => of(undefined),
        removeFriend: () => of(undefined),
      },
    },
    {
      provide: GameApiService,
      useValue: {
        submitRound: () => EMPTY,
        manageFriendship: () => of(undefined),
        linkGuestAccount: () => of({ migrated: false }),
        deleteAccount: () => of(undefined),
        exportMyData: () => of({}),
      },
    },
    {
      provide: InvitationService,
      useValue: {
        getMyInvitations: () => of([]),
        sendInvitation: () => of(undefined),
        deleteInvitation: () => of(undefined),
      },
    },
    {
      provide: ThemeService,
      useFactory: () => {
        const mode = signal('system');
        return {
          theme: signal('dark'),
          mode,
          setMode: (value: string) => mode.set(value),
          toggle: noop,
        };
      },
    },
    {
      provide: AnalyticsService,
      useValue: {
        startVisit: noop,
        track: noop,
        trackActiveDay: noop,
        recordSignup: noop,
        storedAttribution: () => null,
      },
    },
    {
      provide: AdminAccessService,
      useValue: {
        hasClaim: () => Promise.resolve(false),
        ensure: () => Promise.resolve(false),
      },
    },
    {
      provide: SupportService,
      useValue: {
        playerTickets: () => of([]),
        myTickets: () => of([]),
        allTickets: () => of([]),
        createTicket: () => of({ id: 't1' }),
        toggleVote: () => of(undefined),
        updateTicket: () => of(undefined),
        deleteTicket: () => of(undefined),
        myReview: () => of(undefined),
        saveReview: () => of(undefined),
        deleteReview: () => of(undefined),
        publishedReviews: () => of([]),
        allReviews: () => of([]),
        setReviewStatus: () => of(undefined),
        sendContactMessage: () => of({ id: 'm1' }),
        allMessages: () => of([]),
        setMessageStatus: () => of(undefined),
        deleteMessage: () => of(undefined),
      },
    },
    {
      provide: AdminApiService,
      useValue: {
        listPlayers: () => of({ rows: [], truncated: false }),
        playerDetails: () => EMPTY,
        setPlayerDisabled: () => of(undefined),
        deletePlayer: () => of(undefined),
        migrateAchievements: () => of({ migrated: 2, total: 3 }),
        setAppConfig: () => of(undefined),
        setAdsConfig: () => of(undefined),
        setAdsenseCredentials: () => of({ configured: true }),
        adsReport: () => of({ configured: false }),
        marketingStats: () =>
          of({ total: 0, bySource: [], byCampaign: [], byProvider: [] }),
        transferAdmin: () => of({ email: 'admin@example.com' }),
        analytics: () => of([]),
        errors: () => of([]),
        deleteErrors: () => of(undefined),
      },
    },
    ...extra,
  ];
}

/**
 * Reprend la doublure standard d'un service en n'en changeant que ce qu'un
 * test regarde : redecrire le service entier a chaque cas le rendait fragile
 * au moindre ajout de methode.
 */
export function overrideProvider(
  token: ProviderToken<unknown>,
  patch: Record<string, unknown>,
): Provider {
  const standard = appTestProviders().find(
    (provider) =>
      typeof provider === 'object' &&
      'provide' in provider &&
      provider.provide === token,
  ) as { useValue: object };

  return { provide: token, useValue: { ...standard.useValue, ...patch } };
}
