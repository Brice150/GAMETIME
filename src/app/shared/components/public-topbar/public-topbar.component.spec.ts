import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeService } from '../../../core/services/theme.service';
import { UserService } from '../../../core/services/user.service';
import { PublicTopbarComponent } from './public-topbar.component';

describe('PublicTopbarComponent', () => {
  async function build(loggedIn: boolean): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [PublicTopbarComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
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

    const fixture = TestBed.createComponent(PublicTopbarComponent);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('mene un visiteur a la page de connexion', async () => {
    const element = await build(false);
    const actions = Array.from(
      element.querySelectorAll('.topbar-actions a'),
    ).map((link) => link.getAttribute('href'));

    expect(actions).toEqual(['/connexion']);
  });

  it('bascule entre mode clair et mode sombre', async () => {
    const element = await build(false);
    const theme = TestBed.inject(ThemeService);
    const button = element.querySelector<HTMLButtonElement>(
      '.topbar-actions button',
    )!;
    const before = theme.theme();

    button.click();
    TestBed.tick();

    expect(theme.theme()).not.toBe(before);
    expect(button.getAttribute('aria-label')).toBe(
      theme.theme() === 'dark'
        ? 'Passer en mode clair'
        : 'Passer en mode sombre',
    );
    expect(button.querySelector('i')!.classList).toContain(
      theme.theme() === 'dark' ? 'bxs-sun' : 'bxs-moon',
    );
    theme.setMode('system');
  });

  it('liste les sections de l accueil', async () => {
    const element = await build(false);

    expect(element.querySelectorAll('.topbar-nav a').length).toBe(4);
  });

  it('s efface une fois connecte, l en-tete du jeu prenant le relais', async () => {
    expect((await build(true)).querySelector('.topbar')).toBeNull();
  });
});
