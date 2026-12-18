import {
  afterNextRender,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
} from '@angular/core';

export const TOAST_CLOSE_LABEL = 'Fermer la notification';

/**
 * ngx-sonner écrit en dur « Close toast » sur la croix des toasts : ce
 * libellé lu par les lecteurs d'écran est remplacé par du français à chaque
 * toast affiché.
 */
@Directive({
  selector: '[appToasterLabels]',
})
export class ToasterLabelsDirective {
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const translate = (): void =>
        host
          .querySelectorAll<HTMLElement>(
            `[data-close-button]:not([aria-label="${TOAST_CLOSE_LABEL}"])`,
          )
          .forEach((button) => {
            button.setAttribute('aria-label', TOAST_CLOSE_LABEL);
            button.setAttribute('title', TOAST_CLOSE_LABEL);
          });
      const observer = new MutationObserver(translate);

      observer.observe(host, { childList: true, subtree: true });
      translate();
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
