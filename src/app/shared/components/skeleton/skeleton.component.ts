import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

/** Bloc neutre qui pulse a la place d'un contenu en cours de chargement. */
@Component({
  selector: 'app-skeleton',
  template: '',
  styles: `
    :host {
      display: block;
      flex-shrink: 0;
      max-width: 100%;
      background-color: var(--surface-3);
      animation: skeleton-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
    }

    @keyframes skeleton-pulse {
      50% {
        opacity: 0.5;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      :host {
        animation: none;
      }
    }
  `,
  host: {
    'aria-hidden': 'true',
    '[style.width]': 'width()',
    '[style.height]': 'height()',
    '[style.border-radius]': 'radius()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkeletonComponent {
  readonly width = input('100%');
  readonly height = input('14px');
  readonly shape = input<'line' | 'block' | 'circle' | 'pill'>('line');

  readonly radius = computed(() => {
    switch (this.shape()) {
      case 'circle':
      case 'pill':
        return 'var(--r-pill)';
      case 'block':
        return 'var(--r-md)';
      default:
        return 'var(--r-xs)';
    }
  });
}
