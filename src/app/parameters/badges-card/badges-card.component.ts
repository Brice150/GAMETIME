import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlayerBadgesService } from '../../core/services/player-badges.service';
import { ReviewCardComponent } from '../review-card/review-card.component';
import { SuggestionsComponent } from '../suggestions/suggestions.component';

/**
 * Rubrique Badges : chaque badge avec sa regle exacte et de quoi l'obtenir
 * sur place (lancer une partie, trouver des amis, donner son avis, proposer
 * une idee).
 */
@Component({
  selector: 'app-badges-card',
  imports: [RouterLink, ReviewCardComponent, SuggestionsComponent],
  templateUrl: './badges-card.component.html',
  styleUrls: ['../param-card.css', './badges-card.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BadgesCardComponent {
  private readonly badgesService = inject(PlayerBadgesService);

  readonly badges = this.badgesService.badges;
  readonly earnedCount = computed(
    () => this.badges().filter((badge) => badge.earned).length,
  );
}
