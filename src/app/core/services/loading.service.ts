import { Injectable, signal } from '@angular/core';
import {
  defer,
  finalize,
  MonoTypeOperatorFunction,
  Observable,
  tap,
} from 'rxjs';

/**
 * Barre de progression en haut de l'ecran, comme sur Life Rise : chaque
 * chargement en cours s'y inscrit (navigation, silhouette affichee, requete
 * suivie) et la barre reste visible tant qu'il en reste un. Elle n'apparait
 * qu'apres un court delai, pour qu'un chargement servi par le cache ne la
 * fasse pas clignoter.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  static readonly SHOW_DELAY = 180;
  private count = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  readonly isLoading = signal(false);

  show(): void {
    this.count++;
    if (this.count === 1 && this.timer === null && !this.isLoading()) {
      this.timer = setTimeout(() => {
        this.timer = null;
        if (this.count > 0) {
          this.isLoading.set(true);
        }
      }, LoadingService.SHOW_DELAY);
    }
  }

  hide(): void {
    this.count = Math.max(0, this.count - 1);
    if (this.count === 0) {
      if (this.timer !== null) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      this.isLoading.set(false);
    }
  }

  /** Inscrit un flux jusqu'a sa premiere valeur, son erreur ou sa fin. */
  track<T>(): MonoTypeOperatorFunction<T> {
    return (source: Observable<T>) =>
      defer(() => {
        this.show();
        let settled = false;
        const settle = () => {
          if (!settled) {
            settled = true;
            this.hide();
          }
        };
        return source.pipe(
          tap({ next: settle, error: settle, complete: settle }),
          finalize(settle),
        );
      });
  }
}
