import { isPlatformBrowser } from '@angular/common';
import {
  DOCUMENT,
  inject,
  Injectable,
  Injector,
  PLATFORM_ID,
} from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';

/** Pages comptees a l'ouverture (meme liste que la fonction `trackAnalytics`). */
export type AnalyticsPage =
  | 'welcome'
  | 'room_link'
  | 'infos/cgu'
  | 'infos/confidentialite'
  | 'infos/cookies'
  | 'infos/mentions-legales';

export type AnalyticsEvent =
  | 'active'
  | 'room_created'
  | 'room_joined_code'
  | 'room_joined_link'
  | 'room_joined_invitation'
  | 'room_joined_friend'
  | 'invite_sent'
  | 'link_shared'
  | 'link_copied'
  | 'code_copied'
  | 'qr_shown'
  | 'game_restarted'
  | 'guest_linked'
  | 'install_accepted'
  | 'install_refused'
  | 'consent_accepted'
  | 'consent_refused'
  | 'ad_shown_home'
  | 'ad_shown_ranking'
  | 'ad_shown_waitingRoom'
  | 'ad_shown_results'
  | 'ticket_created'
  | 'review_sent';

export interface Attribution {
  source: string;
  medium?: string;
  campaign?: string;
  landing?: string;
}

const ATTRIBUTION_KEY = 'attribution';
const ACTIVE_KEY = 'analyticsActiveDay';

const SEARCH_ENGINES: Record<string, string> = {
  google: 'google',
  bing: 'bing',
  duckduckgo: 'duckduckgo',
  yahoo: 'yahoo',
  ecosia: 'ecosia',
  qwant: 'qwant',
};

const SOCIAL_NETWORKS: Record<string, string> = {
  facebook: 'facebook',
  'fb.': 'facebook',
  instagram: 'instagram',
  linkedin: 'linkedin',
  'lnkd.in': 'linkedin',
  't.co': 'x',
  'twitter.': 'x',
  'x.com': 'x',
  reddit: 'reddit',
  youtube: 'youtube',
  'youtu.be': 'youtube',
  tiktok: 'tiktok',
  discord: 'discord',
  twitch: 'twitch',
};

/** Origines admises en `utm_source` (meme liste que le serveur). */
const KNOWN_SOURCES = new Set([
  'qr',
  'ads',
  'campaign',
  'email',
  ...Object.values(SEARCH_ENGINES),
  ...Object.values(SOCIAL_NETWORKS),
]);

/**
 * Deduit l'origine d'une visite : parametres de campagne d'abord, puis lien
 * de room, puis site precedent. Rien d'autre que ce nom n'est conserve.
 */
export function detectSource(
  url: URL,
  referrer: string,
  ownHost: string,
): Attribution {
  const params = url.searchParams;
  const utmSource = (params.get('utm_source') ?? '').trim().toLowerCase();
  const medium = (params.get('utm_medium') ?? '').trim().toLowerCase();
  const campaign = (params.get('utm_campaign') ?? '').trim().toLowerCase();
  const extra = {
    ...(medium ? { medium } : {}),
    ...(campaign ? { campaign } : {}),
  };

  if (utmSource) {
    return {
      source: KNOWN_SOURCES.has(utmSource)
        ? utmSource
        : campaign
          ? 'campaign'
          : 'other',
      ...extra,
    };
  }
  if (campaign) {
    return { source: 'campaign', ...extra };
  }
  if (url.pathname.startsWith('/room/')) {
    return { source: 'room_link' };
  }

  let host = '';
  try {
    host = referrer ? new URL(referrer).hostname.toLowerCase() : '';
  } catch {
    host = '';
  }
  if (!host || host === ownHost) {
    return { source: 'direct' };
  }
  const engine = Object.keys(SEARCH_ENGINES).find((key) => host.includes(key));
  if (engine) {
    return { source: SEARCH_ENGINES[engine] };
  }
  const network = Object.keys(SOCIAL_NETWORKS).find((key) =>
    host.includes(key),
  );
  return { source: network ? SOCIAL_NETWORKS[network] : 'other' };
}

/** Page d'arrivee comptee, d'apres le chemin de l'adresse. */
export function landingPage(pathname: string): AnalyticsPage | undefined {
  if (pathname === '/' || pathname === '') return 'welcome';
  if (pathname.startsWith('/room/')) return 'room_link';
  const info = pathname.match(/^\/infos\/([a-z-]+)/)?.[1];
  const pages: AnalyticsPage[] = [
    'infos/cgu',
    'infos/confidentialite',
    'infos/cookies',
    'infos/mentions-legales',
  ];
  return pages.find((page) => page === `infos/${info}`);
}

function parisDay(date = new Date()): string {
  return new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Mesure d'audience sans traceur : des compteurs anonymes par jour, tenus
 * par le serveur. Aucune erreur ne remonte au joueur : une mesure perdue ne
 * doit jamais gener le jeu.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private pageTracked = false;

  /**
   * Premiere ouverture de l'onglet : retient l'origine de la visite (pour
   * l'inscription a venir) et compte la page d'arrivee.
   */
  startVisit(): void {
    if (!this.isBrowser || this.pageTracked) {
      return;
    }
    this.pageTracked = true;

    const location = this.document.location;
    const url = new URL(location.href);
    const attribution = detectSource(
      url,
      this.document.referrer,
      location.hostname,
    );
    const landing = landingPage(url.pathname);

    if (!this.storedAttribution()) {
      this.store(ATTRIBUTION_KEY, {
        ...attribution,
        ...(landing ? { landing } : {}),
      });
    }

    if (landing) {
      this.call('trackAnalytics', {
        page: landing,
        referrer: attribution.source,
      });
    }
  }

  track(event: AnalyticsEvent, game?: string): void {
    if (!this.isBrowser) {
      return;
    }
    this.call('trackAnalytics', { event, ...(game ? { game } : {}) });
  }

  /** Un navigateur connecte compte une fois par jour. */
  trackActiveDay(): void {
    if (!this.isBrowser) {
      return;
    }
    const today = parisDay();
    if (this.read(ACTIVE_KEY) === today) {
      return;
    }
    this.store(ACTIVE_KEY, today);
    this.track('active');
  }

  /** Inscription : le serveur note l'origine retenue a la premiere visite. */
  recordSignup(): void {
    if (!this.isBrowser) {
      return;
    }
    this.call('recordSignup', {
      attribution: this.storedAttribution() ?? { source: 'direct' },
    });
  }

  storedAttribution(): Attribution | null {
    const value = this.read(ATTRIBUTION_KEY);
    if (!value) return null;
    try {
      const parsed = JSON.parse(value) as Attribution;
      return typeof parsed?.source === 'string' ? parsed : null;
    } catch {
      return null;
    }
  }

  private call(name: string, data: object): void {
    const functions = this.injector.get(Functions, null);
    if (!functions) {
      return;
    }
    try {
      httpsCallable(functions, name)(data).catch(() => undefined);
    } catch {
      // Fonctions indisponibles : la mesure est simplement perdue.
    }
  }

  private read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private store(key: string, value: unknown): void {
    try {
      localStorage.setItem(
        key,
        typeof value === 'string' ? value : JSON.stringify(value),
      );
    } catch {
      // Stockage indisponible : rien n'est retenu.
    }
  }
}
