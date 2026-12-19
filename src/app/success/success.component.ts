import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ACHIEVEMENT_CATEGORIES,
  AchievementCategory,
  achievementSummary,
  AchievementView,
  achievementViews,
  TIERS,
} from '../core/achievements';
import { PlayerService } from '../core/services/player.service';
import { ToastrHelperService } from '../core/services/toastr-helper.service';
import { getTotalMedalsNumber } from '../core/utils/medals.util';
import { PageSkeletonComponent } from '../shared/components/page-skeleton/page-skeleton.component';

export type AchievementFilter = 'tous' | AchievementCategory;

/**
 * Page des succes : chaque succes a jusqu'a quatre paliers (bronze, argent,
 * or, platine) qui se debloquent seuls, a mesure que le joueur avance. Les
 * medailles n'en dependent pas : elles comptent les manches gagnees.
 */
@Component({
  selector: 'app-success',
  imports: [PageSkeletonComponent],
  templateUrl: './success.component.html',
  styleUrl: './success.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuccessComponent implements OnInit {
  playerService = inject(PlayerService);
  toastrHelper = inject(ToastrHelperService);
  destroyRef = inject(DestroyRef);

  readonly categories = ACHIEVEMENT_CATEGORIES;
  readonly tiers = TIERS;

  readonly loading = signal(true);
  readonly filter = signal<AchievementFilter>('tous');

  readonly views = computed<AchievementView[]>(() => {
    const player = this.playerService.currentPlayerSig();
    return player ? achievementViews(player) : [];
  });

  readonly summary = computed(() => achievementSummary(this.views()));

  readonly medals = computed(() => {
    const player = this.playerService.currentPlayerSig();
    return player ? getTotalMedalsNumber(player) : 0;
  });

  /** Avancee globale, en pourcentage des points a gagner. */
  readonly completion = computed(() => {
    const { points, maxPoints } = this.summary();
    return maxPoints ? Math.round((points / maxPoints) * 100) : 0;
  });

  /** Paliers debloques, par metal. */
  readonly tierCounts = computed(() =>
    this.tiers.map((tier) => ({
      ...tier,
      count: this.views().filter((view) =>
        view.tiers.some((item) => item.key === tier.key && item.unlocked),
      ).length,
    })),
  );

  /**
   * Les trois succes les plus proches de leur palier suivant : ce qu'il
   * reste a portee, pour donner une raison de relancer une partie.
   */
  readonly closest = computed(() =>
    this.views()
      .filter((view) => !view.completed)
      .sort((a, b) => b.progress - a.progress)
      .slice(0, 3),
  );

  readonly visible = computed(() => {
    const filter = this.filter();
    return filter === 'tous'
      ? this.views()
      : this.views().filter((view) => view.category === filter);
  });

  ngOnInit(): void {
    this.playerService.playerReady$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loading.set(false),
        error: (error: HttpErrorResponse) => {
          this.loading.set(false);
          this.toastrHelper.handleError(error);
        },
      });
  }

  /** Metal du dernier palier debloque, pour teinter la carte. */
  levelKey(view: AchievementView): string {
    return view.level ? view.tiers[view.level - 1].key : 'none';
  }

  unitOf(view: AchievementView, value: number): string {
    return value > 1 ? view.unit[1] : view.unit[0];
  }

  format(value: number): string {
    return value.toLocaleString('fr-FR');
  }
}
