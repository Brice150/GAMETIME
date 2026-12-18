import { gameMap } from '../../assets/data/games';
import { AccountProvider } from '../core/interfaces/admin';

const NUMBER = new Intl.NumberFormat('fr-FR');

export function count(value: number | null | undefined): string {
  return NUMBER.format(value ?? 0);
}

export function shortDate(time: number | Date | null | undefined): string {
  if (!time) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(time);
}

export function dateTime(time: number | Date | null | undefined): string {
  if (!time) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(time);
}

/** « il y a 3 j » : l'anciennete compte plus que la date exacte. */
export function since(
  time: number | null | undefined,
  now = Date.now(),
): string {
  if (!time) return 'jamais';
  const minutes = Math.round((now - time) / 60000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 60) return `il y a ${days} j`;
  return `il y a ${Math.round(days / 30)} mois`;
}

export function percent(ratio: number | null | undefined): string {
  return ratio === null || ratio === undefined || !Number.isFinite(ratio)
    ? '—'
    : `${Math.round(ratio * 1000) / 10} %`;
}

export function ratio(part: number, total: number): number | null {
  return total ? part / total : null;
}

export function money(
  value: number | string | null | undefined,
  currency: string | null,
): string {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: currency || 'EUR',
  }).format(Number.isFinite(amount) ? amount : 0);
}

export const PROVIDER_LABELS: Record<AccountProvider, string> = {
  google: 'Google',
  github: 'GitHub',
  guest: 'Invité',
  other: 'Autre',
};

export const PROVIDER_ICONS: Record<AccountProvider, string> = {
  google: 'bxl-google',
  github: 'bxl-github',
  guest: 'bxs-user-x',
  other: 'bxs-user',
};

export const SOURCE_LABELS: Record<string, string> = {
  direct: 'Accès direct',
  room_link: 'Lien de room',
  invitation: 'Invitation',
  qr: 'QR code',
  ads: 'Publicité',
  campaign: 'Campagne',
  email: 'E-mail',
  google: 'Google',
  bing: 'Bing',
  duckduckgo: 'DuckDuckGo',
  yahoo: 'Yahoo',
  ecosia: 'Ecosia',
  qwant: 'Qwant',
  facebook: 'Facebook',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  x: 'X',
  reddit: 'Reddit',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  discord: 'Discord',
  twitch: 'Twitch',
  other: 'Autre site',
  unknown: 'Inconnue',
};

export function sourceLabel(key: string | null | undefined): string {
  if (!key) return '—';
  return SOURCE_LABELS[key] ?? key;
}

export const PAGE_LABELS: Record<string, string> = {
  welcome: 'Accueil public',
  room_link: 'Lien de room',
  infos_cgu: 'CGU',
  infos_confidentialite: 'Confidentialité',
  infos_cookies: 'Cookies',
  'infos_mentions-legales': 'Mentions légales',
};

export const EVENT_LABELS: Record<string, string> = {
  active: 'Joueurs actifs (jour)',
  room_created: 'Rooms créées',
  room_joined_code: 'Rejoint par code',
  room_joined_link: 'Rejoint par lien',
  room_joined_invitation: 'Rejoint par invitation',
  room_joined_friend: 'Rejoint un ami',
  invite_sent: 'Invitations envoyées',
  link_shared: 'Liens partagés',
  link_copied: 'Liens copiés',
  code_copied: 'Codes copiés',
  qr_shown: 'QR codes affichés',
  game_restarted: 'Parties relancées',
  guest_linked: 'Invités convertis',
  install_accepted: 'Installation acceptée',
  install_refused: 'Installation refusée',
  consent_accepted: 'Consentement accepté',
  consent_refused: 'Consentement refusé',
  ad_shown_home: 'Pub accueil',
  ad_shown_ranking: 'Pub classement',
  ad_shown_waitingRoom: 'Pub salle d’attente',
  ad_shown_results: 'Pub résultats',
  ticket_created: 'Suggestions envoyées',
  review_sent: 'Avis envoyés',
};

export function gameLabel(key: string | null | undefined): string {
  if (!key) return 'Non choisi';
  return gameMap[key]?.label ?? key;
}

export function gameIcon(key: string | null | undefined): string {
  return (key && gameMap[key]?.icon) || 'bx bxs-joystick';
}

/** Message d'une erreur de fonction appelable, lisible par l'admin. */
export function callableMessage(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message: unknown }).message)
      : '';
  return message || 'Action impossible';
}

/** Somme de compteurs par cle sur plusieurs jours, du plus grand au plus petit. */
export function sumCounters(
  maps: (Record<string, number> | undefined)[],
): { key: string; value: number }[] {
  const totals = new Map<string, number>();
  for (const map of maps) {
    for (const [key, value] of Object.entries(map ?? {})) {
      totals.set(key, (totals.get(key) ?? 0) + (Number(value) || 0));
    }
  }
  return [...totals.entries()]
    .map(([key, value]) => ({ key, value }))
    .filter((entry) => entry.value > 0)
    .sort((a, b) => b.value - a.value);
}

/** Largeur relative d'une barre, en pourcentage du maximum. */
export function barWidth(value: number, max: number): string {
  return `${max ? Math.max(2, Math.round((value / max) * 100)) : 0}%`;
}

export const AUDIT_LABELS: Record<string, string> = {
  disablePlayer: 'Compte bloqué',
  enablePlayer: 'Compte débloqué',
  deletePlayer: 'Compte supprimé',
  setAppConfig: 'Annonce ou maintenance',
  setAdsConfig: 'Configuration publicitaire',
  setAdsenseCredentials: 'Accès AdSense enregistré',
  clearAdsenseCredentials: 'Accès AdSense retiré',
  transferAdmin: 'Droits admin transférés',
};

export function auditLabel(action: string): string {
  return AUDIT_LABELS[action] ?? action;
}
