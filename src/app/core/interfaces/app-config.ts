export type AppMode = 'none' | 'banner' | 'maintenance';
export type BannerLevel = 'info' | 'warning' | 'danger';

export const APP_MODES: AppMode[] = ['none', 'banner', 'maintenance'];
export const BANNER_LEVELS: BannerLevel[] = ['info', 'warning', 'danger'];

export interface AppBanner {
  text: string;
  level: BannerLevel;
}

/** `config/app` : rien, une banniere d'annonce ou la maintenance. */
export interface AppConfig {
  mode: AppMode;
  banner: AppBanner | null;
  maintenanceEndsAt: number | null;
  updatedAt?: number;
}

export const DEFAULT_APP_CONFIG: AppConfig = {
  mode: 'none',
  banner: null,
  maintenanceEndsAt: null,
};

export type AdPlacement = 'home' | 'ranking' | 'waitingRoom' | 'results';

export const AD_PLACEMENTS: AdPlacement[] = [
  'home',
  'ranking',
  'waitingRoom',
  'results',
];

/** `config/ads` : la publicite, reglee depuis Admin > Publicité. */
export interface AdsConfig {
  enabled: boolean;
  client: string;
  cmp: 'google' | 'internal';
  slots: Record<AdPlacement, string>;
  updatedAt?: number;
}
