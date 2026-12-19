import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { LoadingService } from '../../../core/services/loading.service';
import { SkeletonComponent } from '../skeleton/skeleton.component';

/**
 * Silhouette d'une page, ou d'un bloc, pendant son premier chargement.
 * - cards : grille de cartes (accueil, succes)
 * - list : une liste de lignes (classement, amis, tickets)
 * - stats : indicateurs puis liste (pages d'administration)
 * - settings : identite, menu des rubriques et rubrique ouverte
 * - room : une salle de jeu, joueurs puis zone de jeu
 *
 * Tant qu'elle est affichee, la barre de progression du haut l'est aussi.
 */
export type PageSkeletonLayout =
  'cards' | 'list' | 'stats' | 'settings' | 'room';

@Component({
  selector: 'app-page-skeleton',
  imports: [SkeletonComponent],
  templateUrl: './page-skeleton.component.html',
  styleUrl: './page-skeleton.component.css',
  host: {
    role: 'status',
    'aria-busy': 'true',
    'aria-label': 'Chargement',
    '[class.compact]': 'compact()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageSkeletonComponent implements OnInit, OnDestroy {
  private readonly loading = inject(LoadingService);

  readonly layout = input<PageSkeletonLayout>('cards');
  /** Nombre de cartes ou de lignes. */
  readonly items = input(6);
  /** Bloc integre a une page ou a un dialogue : ni marge ni largeur de page. */
  readonly compact = input(false);

  readonly itemList = computed(() =>
    Array.from({ length: this.items() }, (_, index) => index),
  );

  /** Largeurs variees pour que les lignes ne forment pas un bloc uniforme. */
  readonly widths = ['72%', '58%', '84%', '64%', '46%', '78%', '52%', '68%'];

  ngOnInit(): void {
    this.loading.show();
  }

  ngOnDestroy(): void {
    this.loading.hide();
  }
}
