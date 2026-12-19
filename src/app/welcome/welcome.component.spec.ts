import { EnvironmentProviders, PLATFORM_ID, Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appTestProviders } from '../../testing/test-providers';
import { SCROLL_TOP_THRESHOLD, WelcomeComponent } from './welcome.component';

/**
 * `IntersectionObserver` de jsdom n'observe rien : celui-ci retient son
 * rappel, pour que le test decide lui-meme qu'un bloc entre dans le champ.
 * Les blocs `@defer` et les compteurs en creent aussi : celui des
 * apparitions se reconnait a son seuil.
 */
class CapturingObserver {
  static instances: CapturingObserver[] = [];
  readonly observed: Element[] = [];
  readonly unobserved: Element[] = [];

  static get reveal(): CapturingObserver | undefined {
    return CapturingObserver.instances.find(
      (observer) => observer.options?.threshold === 0.2,
    );
  }

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    CapturingObserver.instances.push(this);
  }

  observe(element: Element): void {
    this.observed.push(element);
  }

  unobserve(element: Element): void {
    this.unobserved.push(element);
  }

  disconnect(): void {
    /* rien a defaire */
  }
}

describe('WelcomeComponent', () => {
  const nativeObserver = globalThis.IntersectionObserver;

  async function buildFixture(
    extra: (Provider | EnvironmentProviders)[] = [],
  ): Promise<ComponentFixture<WelcomeComponent>> {
    await TestBed.configureTestingModule({
      imports: [WelcomeComponent],
      providers: appTestProviders(extra),
    }).compileComponents();

    const fixture = TestBed.createComponent(WelcomeComponent);
    fixture.detectChanges();
    return fixture;
  }

  async function build(
    extra: (Provider | EnvironmentProviders)[] = [],
  ): Promise<WelcomeComponent> {
    return (await buildFixture(extra)).componentInstance;
  }

  beforeEach(() => {
    CapturingObserver.instances = [];
    globalThis.IntersectionObserver =
      CapturingObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    globalThis.IntersectionObserver = nativeObserver;
    TestBed.resetTestingModule();
  });

  it('se cree', async () => {
    expect(await build()).toBeTruthy();
  });

  describe('apparition au defilement', () => {
    it('observe chaque bloc a reveler', async () => {
      const component = await build();

      expect(CapturingObserver.reveal?.observed.length).toBe(
        component.revealed().length,
      );
    });

    it('revele un bloc entre dans le champ, et cesse de l observer', async () => {
      await build();
      const observer = CapturingObserver.reveal!;
      const visible = observer.observed[0] as HTMLElement;
      const offscreen = observer.observed[1] as HTMLElement;

      observer.callback(
        [
          { isIntersecting: true, target: visible },
          { isIntersecting: false, target: offscreen },
        ] as unknown as IntersectionObserverEntry[],
        observer as unknown as IntersectionObserver,
      );

      expect(visible.classList.contains('visible')).toBe(true);
      expect(visible.style.getPropertyValue('--reveal-delay')).toBe('0s');
      expect(observer.unobserved).toEqual([visible]);
      expect(offscreen.classList.contains('visible')).toBe(false);
    });

    it('n observe rien au prerendu', async () => {
      await build([{ provide: PLATFORM_ID, useValue: 'server' }]);

      expect(CapturingObserver.reveal).toBeUndefined();
    });
  });

  describe('contenu', () => {
    it('mene a la page de connexion depuis le hero et l appel final', async () => {
      const fixture = await buildFixture();
      const element = fixture.nativeElement as HTMLElement;

      const ctas = Array.from(
        element.querySelectorAll('main a.btn.primary'),
      ).map((link) => link.getAttribute('href'));
      expect(ctas).toEqual(['/connexion', '/connexion']);
    });

    it('presente chaque jeu avec son exemple', async () => {
      const fixture = await buildFixture();
      const element = fixture.nativeElement as HTMLElement;

      expect(element.querySelectorAll('.game-card').length).toBe(6);
      expect(element.querySelectorAll('.faq-item').length).toBe(
        fixture.componentInstance.faq.length,
      );
      expect(element.querySelectorAll('.step').length).toBe(3);
    });

    it('pose les ancres reprises par la barre du haut', async () => {
      const element = (await buildFixture()).nativeElement as HTMLElement;

      for (const id of ['jeux', 'fonctionnalites', 'comment', 'questions']) {
        expect(element.querySelector(`#${id}`), id).toBeTruthy();
      }
    });
  });

  describe('retour en haut', () => {
    afterEach(() => {
      Object.defineProperty(window, 'scrollY', {
        value: 0,
        configurable: true,
      });
    });

    it('n apparait qu apres un long defilement', async () => {
      const fixture = await buildFixture();
      const component = fixture.componentInstance;

      Object.defineProperty(window, 'scrollY', {
        value: SCROLL_TOP_THRESHOLD + 1,
        configurable: true,
      });
      window.dispatchEvent(new Event('scroll'));
      fixture.detectChanges();

      expect(component.showScrollTop()).toBe(true);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.scroll-top'),
      ).toBeTruthy();

      Object.defineProperty(window, 'scrollY', {
        value: 0,
        configurable: true,
      });
      component.onScroll();
      expect(component.showScrollTop()).toBe(false);
    });

    it('remonte en douceur', async () => {
      const component = await build();
      const scrollTo = vi
        .spyOn(window, 'scrollTo')
        .mockImplementation(() => undefined);

      component.scrollToTop();

      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    });
  });
});
