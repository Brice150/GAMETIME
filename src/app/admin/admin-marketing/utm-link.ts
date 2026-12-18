export const SITE_URL = 'https://game-time-64133.web.app';

export interface UtmForm {
  landing: string;
  source: string;
  medium: string;
  campaign: string;
}

export const LANDING_PAGES: { value: string; label: string }[] = [
  { value: '/', label: 'Accueil public' },
  { value: '/infos/cgu', label: 'CGU' },
];

/**
 * Origines reconnues par la mesure : une autre valeur serait comptee
 * « campagne » ou « autre ».
 */
export const SOURCE_PRESETS: {
  source: string;
  medium: string;
  label: string;
}[] = [
  { source: 'instagram', medium: 'social', label: 'Instagram' },
  { source: 'facebook', medium: 'social', label: 'Facebook' },
  { source: 'tiktok', medium: 'social', label: 'TikTok' },
  { source: 'discord', medium: 'social', label: 'Discord' },
  { source: 'reddit', medium: 'social', label: 'Reddit' },
  { source: 'youtube', medium: 'video', label: 'YouTube' },
  { source: 'twitch', medium: 'video', label: 'Twitch' },
  { source: 'email', medium: 'email', label: 'E-mail' },
  { source: 'qr', medium: 'print', label: 'Affiche (QR code)' },
  { source: 'ads', medium: 'cpc', label: 'Publicité payante' },
];

/** Minuscules, sans accents ni espaces : des valeurs stables dans les stats. */
export function slugify(value: string, max = 40): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max);
}

export function buildUtmUrl(form: UtmForm, site = SITE_URL): string {
  const landing = form.landing.startsWith('/') ? form.landing : '/';
  const url = new URL(landing, site);
  const params: [string, string][] = [
    ['utm_source', slugify(form.source)],
    ['utm_medium', slugify(form.medium, 20)],
    ['utm_campaign', slugify(form.campaign)],
  ];
  params
    .filter(([, value]) => value)
    .forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}
