import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  inject,
  Injectable,
  Injector,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { doc, Firestore, getDoc } from '@angular/fire/firestore';
import {
  APP_MODES,
  AppBanner,
  AppConfig,
  AppMode,
  BANNER_LEVELS,
  BannerLevel,
  DEFAULT_APP_CONFIG,
} from '../interfaces/app-config';
import { AdConfigService } from './ad-config.service';

interface StoredConfig {
  mode?: unknown;
  banner?: { text?: unknown; level?: unknown } | null;
  maintenanceEndsAt?: unknown;
  updatedAt?: number;
}

function readBanner(banner: StoredConfig['banner']): AppBanner | null {
  const text = typeof banner?.text === 'string' ? banner.text.trim() : '';
  if (!text) return null;
  const level = BANNER_LEVELS.includes(banner?.level as BannerLevel)
    ? (banner?.level as BannerLevel)
    : 'info';
  return { text, level };
}

/** Un setTimeout ne depasse pas 2^31 - 1 ms (environ 24 jours). */
const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * Lit `config/app` ; un champ absent ou invalide vaut « aucun ». Une
 * maintenance dont la fin prevue est passee ne bloque plus personne.
 */
export function mergeAppConfig(data: unknown, now = Date.now()): AppConfig {
  const stored = (data ?? {}) as StoredConfig;
  const banner = readBanner(stored.banner);
  const mode = APP_MODES.includes(stored.mode as AppMode)
    ? (stored.mode as AppMode)
    : 'none';
  const endsAt = Number(stored.maintenanceEndsAt);
  if (
    mode === 'maintenance' &&
    Number.isFinite(endsAt) &&
    endsAt > 0 &&
    endsAt <= now
  ) {
    return { ...DEFAULT_APP_CONFIG, updatedAt: stored.updatedAt };
  }
  return {
    mode: mode === 'banner' && !banner ? 'none' : mode,
    banner: mode === 'banner' ? banner : null,
    maintenanceEndsAt:
      mode === 'maintenance' && Number.isFinite(endsAt) && endsAt > 0
        ? endsAt
        : null,
    updatedAt: stored.updatedAt,
  };
}

/**
 * Configuration publique lue au demarrage : banniere d'annonce ou
 * maintenance (`config/app`) et publicite (`config/ads`).
 */
@Injectable({ providedIn: 'root' })
export class AppConfigService {
  private readonly injector = inject(Injector);
  private readonly adConfig = inject(AdConfigService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private endTimer?: ReturnType<typeof setTimeout>;

  private readonly configSig = signal<AppConfig>(DEFAULT_APP_CONFIG);
  readonly config = this.configSig.asReadonly();
  readonly loaded = signal(false);

  readonly maintenance = computed(
    () => this.configSig().mode === 'maintenance',
  );

  readonly maintenanceEndsAt = computed(() =>
    this.maintenance() ? this.configSig().maintenanceEndsAt : null,
  );

  readonly banner = computed(() => {
    const config = this.configSig();
    return config.mode === 'banner' ? config.banner : null;
  });

  init(): void {
    if (!this.isBrowser) {
      return;
    }
    const firestore = this.injector.get(Firestore, null);
    if (!firestore) {
      this.loaded.set(true);
      return;
    }
    const app = getDoc(doc(firestore, 'config/app'))
      .then((snapshot) => this.apply(mergeAppConfig(snapshot.data())))
      .catch(() => undefined);
    const ads = getDoc(doc(firestore, 'config/ads'))
      .then((snapshot) => {
        if (snapshot.exists()) {
          this.adConfig.apply(snapshot.data());
        }
      })
      .catch(() => undefined);
    Promise.all([app, ads]).finally(() => this.loaded.set(true));
  }

  /** Apercu immediat apres un enregistrement depuis l'admin. */
  set(config: AppConfig): void {
    this.apply(mergeAppConfig(config));
  }

  /**
   * A la fin prevue de la maintenance, relit la configuration : la page se
   * debloque d'elle-meme, sauf si l'admin a entre-temps prolonge.
   */
  private apply(config: AppConfig): void {
    this.configSig.set(config);
    clearTimeout(this.endTimer);
    if (config.mode !== 'maintenance' || !config.maintenanceEndsAt) {
      return;
    }
    const delay = config.maintenanceEndsAt - Date.now();
    this.endTimer = setTimeout(
      () => (delay > MAX_TIMER_MS ? this.apply(config) : this.init()),
      Math.min(Math.max(delay, 0) + 1000, MAX_TIMER_MS),
    );
  }
}
