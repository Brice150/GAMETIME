import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { AdPlacement } from '../../../core/interfaces/app-config';
import { AdConfigService } from '../../../core/services/ad-config.service';
import { AdService } from '../../../core/services/ad.service';
import { AnalyticsService } from '../../../core/services/analytics.service';

/**
 * Bloc publicitaire d'un emplacement. Il n'occupe aucune place tant que la
 * publicite est desactivee, que l'emplacement n'a pas de bloc AdSense
 * (Admin > Publicité) ou que le joueur a refuse.
 */
@Component({
  selector: 'app-ad-slot',
  templateUrl: './ad-slot.component.html',
  styleUrl: './ad-slot.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdSlotComponent {
  adService = inject(AdService);
  private readonly adConfig = inject(AdConfigService);
  private readonly analytics = inject(AnalyticsService);
  readonly placement = input.required<AdPlacement>();
  private shown = false;

  readonly slot = computed(() => {
    this.adConfig.config();
    return this.adConfig.slot(this.placement());
  });

  readonly visible = computed(() => this.adService.ready() && !!this.slot());

  constructor() {
    // Apres rendu : AdSense remplit un `<ins>` deja present dans la page.
    afterRenderEffect(() => {
      if (this.visible()) {
        this.adService.load();
        this.adService.fill();
        if (!this.shown) {
          this.shown = true;
          this.analytics.track(`ad_shown_${this.placement()}`);
        }
      }
    });
  }
}
