import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { AppConfigService } from '../../../core/services/app-config.service';

const DISMISSED_KEY = 'bannerDismissed';

const ICONS = {
  info: 'bxs-info-circle',
  warning: 'bxs-error',
  danger: 'bxs-error-circle',
} as const;

/**
 * Annonce de l'admin (Admin > Système), en tete de toutes les pages. Fermee,
 * elle ne revient que si son texte change.
 */
@Component({
  selector: 'app-system-banner',
  templateUrl: './system-banner.component.html',
  styleUrl: './system-banner.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SystemBannerComponent {
  private readonly appConfig = inject(AppConfigService);
  readonly icons = ICONS;
  private readonly dismissed = signal(this.readDismissed());

  readonly visible = computed(() => {
    const banner = this.appConfig.banner();
    return banner && banner.text !== this.dismissed() ? banner : null;
  });

  dismiss(text: string): void {
    this.dismissed.set(text);
    try {
      localStorage.setItem(DISMISSED_KEY, text);
    } catch {
      // Stockage indisponible : l'annonce reviendra a la prochaine visite.
    }
  }

  private readDismissed(): string | null {
    try {
      return typeof localStorage === 'undefined'
        ? null
        : localStorage.getItem(DISMISSED_KEY);
    } catch {
      return null;
    }
  }
}
