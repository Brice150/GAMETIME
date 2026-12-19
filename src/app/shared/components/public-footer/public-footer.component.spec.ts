import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsentService } from '../../../core/services/consent.service';
import { UserService } from '../../../core/services/user.service';
import { PublicFooterComponent } from './public-footer.component';

describe('PublicFooterComponent', () => {
  const openPreferences = vi.fn();

  async function build(
    required: boolean,
    loggedIn = false,
  ): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [PublicFooterComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: ConsentService,
          useValue: { required: () => required, openPreferences },
        },
        {
          provide: UserService,
          useValue: {
            currentUserSig: signal(
              loggedIn ? { email: 'a@b.c', isAnonymous: false } : null,
            ),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(PublicFooterComponent);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  function links(element: HTMLElement, label: string): (string | null)[] {
    return Array.from(
      element.querySelectorAll(`nav[aria-label="${label}"] a`),
    ).map((link) => link.getAttribute('href'));
  }

  afterEach(() => {
    openPreferences.mockClear();
    TestBed.resetTestingModule();
  });

  it('renvoie vers chaque document legal', async () => {
    const element = await build(false);

    expect(links(element, 'Informations légales')).toEqual([
      '/infos/mentions-legales',
      '/infos/cgu',
      '/infos/confidentialite',
      '/infos/cookies',
    ]);
  });

  it('ramene aux sections de l accueil', async () => {
    const element = await build(false);

    expect(links(element, 'Le jeu')).toEqual([
      '/#jeux',
      '/#fonctionnalites',
      '/#comment',
      '/#questions',
    ]);
  });

  it('propose la connexion a un visiteur', async () => {
    const element = await build(false);

    expect(links(element, 'Compte')[0]).toBe('/connexion');
    expect(element.querySelector('.cta')?.getAttribute('href')).toBe(
      '/connexion',
    );
  });

  it('ramene au jeu un joueur connecte', async () => {
    const element = await build(false, true);

    expect(links(element, 'Compte').slice(0, 2)).toEqual([
      '/accueil',
      '/parametres',
    ]);
    expect(element.querySelector('.cta')?.getAttribute('href')).toBe(
      '/accueil',
    );
  });

  it('ne propose de gerer les cookies que s il y en a a gerer', async () => {
    expect((await build(false)).querySelector('nav button')).toBeNull();
  });

  it('rouvre le choix des cookies', async () => {
    const element = await build(true);

    (element.querySelector('nav button') as HTMLButtonElement).click();

    expect(openPreferences).toHaveBeenCalled();
  });
});
