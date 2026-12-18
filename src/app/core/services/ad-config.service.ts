import { computed, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  AD_PLACEMENTS,
  AdPlacement,
  AdsConfig,
} from '../interfaces/app-config';

/** Valeurs de `environment.ads`, en attendant celles de `config/ads`. */
export function defaultAdsConfig(): AdsConfig {
  const ads = environment.ads;
  return {
    enabled: ads.enabled,
    client: ads.client,
    cmp: ads.cmp,
    slots: { ...ads.slots },
  };
}

/** Lit un document `config/ads` : tout champ absent ou invalide est ignore. */
export function mergeAdsConfig(data: unknown, fallback: AdsConfig): AdsConfig {
  if (!data || typeof data !== 'object') {
    return fallback;
  }
  const stored = data as Partial<Record<keyof AdsConfig, unknown>>;
  const rawSlots = (stored.slots ?? {}) as Record<string, unknown>;
  const slots = { ...fallback.slots };
  for (const placement of AD_PLACEMENTS) {
    if (typeof rawSlots[placement] === 'string') {
      slots[placement] = rawSlots[placement] as string;
    }
  }
  return {
    enabled:
      typeof stored.enabled === 'boolean' ? stored.enabled : fallback.enabled,
    client: typeof stored.client === 'string' ? stored.client : fallback.client,
    cmp:
      stored.cmp === 'internal' || stored.cmp === 'google'
        ? stored.cmp
        : fallback.cmp,
    slots,
    updatedAt:
      typeof stored.updatedAt === 'number' ? stored.updatedAt : undefined,
  };
}

/**
 * Configuration publicitaire courante. Elle part de `environment.ads`, puis
 * suit `config/ads` des que `AppConfigService` l'a lu : l'admin active ou
 * coupe la publicite sans redeploiement.
 */
@Injectable({ providedIn: 'root' })
export class AdConfigService {
  readonly config = signal<AdsConfig>(defaultAdsConfig());
  readonly enabled = computed(() => this.config().enabled);
  private readonly listeners: (() => void)[] = [];

  slot(placement: AdPlacement): string {
    return this.config().slots[placement] ?? '';
  }

  apply(data: unknown): void {
    this.config.set(mergeAdsConfig(data, this.config()));
    this.listeners.forEach((listener) => listener());
  }

  /** Previent un service qui doit agir des que la publicite s'active. */
  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }
}
