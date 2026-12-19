import { EnvironmentProviders, PLATFORM_ID, Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  overrideProvider as override,
} from '../../testing/test-providers';
import { UserService } from '../core/services/user.service';
import { ConnexionComponent } from './connexion.component';

const credential = (isAnonymous = false) => ({
  user: { email: 'joueur@example.com', isAnonymous },
});

describe('ConnexionComponent', () => {
  async function buildFixture(
    extra: (Provider | EnvironmentProviders)[] = [],
  ): Promise<ComponentFixture<ConnexionComponent>> {
    await TestBed.configureTestingModule({
      imports: [ConnexionComponent],
      providers: appTestProviders(extra),
    }).compileComponents();

    const fixture = TestBed.createComponent(ConnexionComponent);
    fixture.detectChanges();
    return fixture;
  }

  async function build(
    extra: (Provider | EnvironmentProviders)[] = [],
  ): Promise<ConnexionComponent> {
    return (await buildFixture(extra)).componentInstance;
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('se cree', async () => {
    expect(await build()).toBeTruthy();
  });

  it('prepare la fenetre de connexion des l ouverture', async () => {
    const warmUp = vi.fn();
    await build([override(UserService, { warmUpSignInPopup: warmUp })]);

    expect(warmUp).toHaveBeenCalled();
  });

  it('ne prepare rien au prerendu', async () => {
    const warmUp = vi.fn();
    await build([
      { provide: PLATFORM_ID, useValue: 'server' },
      override(UserService, { warmUpSignInPopup: warmUp }),
    ]);

    expect(warmUp).not.toHaveBeenCalled();
  });

  describe('lien de room', () => {
    it('annonce la room qui attend le joueur', async () => {
      const fixture = await buildFixture([
        override(UserService, { redirectUrl: '/room/r1' }),
      ]);
      fixture.detectChanges();

      expect(fixture.componentInstance.roomWaiting()).toBe(true);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.pending'),
      ).toBeTruthy();
    });

    it('n annonce rien pour une autre page', async () => {
      const component = await build([
        override(UserService, { redirectUrl: '/classement' }),
      ]);

      expect(component.roomWaiting()).toBe(false);
    });
  });

  describe('connexion', () => {
    it('entre avec Google et souhaite la bienvenue', async () => {
      const component = await build([
        override(UserService, { signInWithGoogle: () => of(credential()) }),
      ]);
      const navigate = vi
        .spyOn(component.router, 'navigateByUrl')
        .mockResolvedValue(true);
      const info = vi.spyOn(component.toastrHelper, 'info');

      component.continueWithGoogle();

      expect(component.userService.currentUserSig()).toEqual({
        email: 'test@example.com',
        isAnonymous: false,
      });
      expect(navigate).toHaveBeenCalledWith('/accueil');
      expect(info).toHaveBeenCalledWith('Bienvenue sur Game Time', 'Game Time');
      expect(component.loading()).toBe(false);
    });

    it('entre apres une connexion par email', async () => {
      const component = await build();
      const navigate = vi
        .spyOn(component.router, 'navigateByUrl')
        .mockResolvedValue(true);
      const addPlayer = vi.spyOn(component.playerService, 'addPlayer');

      component.emailAuthenticated();

      expect(addPlayer).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith('/accueil');
    });

    it('nomme « Compte invité » une fiche sans adresse', async () => {
      const component = await build([
        override(UserService, { signInWithGoogle: () => of(credential()) }),
      ]);
      vi.spyOn(component.router, 'navigateByUrl').mockResolvedValue(true);
      vi.spyOn(component.playerService, 'addPlayer').mockReturnValue(
        of(undefined as unknown as string),
      );

      component.continueWithGoogle();

      expect(component.userService.currentUserSig()).toEqual({
        email: 'Compte invité',
        isAnonymous: false,
      });
    });

    it('revient sur le lien demande avant la connexion', async () => {
      const component = await build([
        override(UserService, {
          signInWithGoogle: () => of(credential()),
          redirectUrl: '/room/r1',
        }),
      ]);
      const navigate = vi
        .spyOn(component.router, 'navigateByUrl')
        .mockResolvedValue(true);

      component.continueWithGoogle();

      expect(navigate).toHaveBeenCalledWith('/room/r1');
      // Consomme : une connexion suivante repart sur l'accueil.
      expect(component.userService.redirectUrl).toBeNull();
    });

    it('signale un echec de connexion', async () => {
      const component = await build([
        override(UserService, {
          signInWithGoogle: () => throwError(() => new Error('refus')),
        }),
      ]);
      const handleError = vi.spyOn(component.toastrHelper, 'handleError');

      component.continueWithGoogle();

      expect(handleError).toHaveBeenCalled();
      expect(component.loading()).toBe(false);
    });
  });

  describe('mode invite', () => {
    it('entre en invite', async () => {
      const component = await build([
        override(UserService, { signInAsGuest: () => of(credential(true)) }),
      ]);
      const navigate = vi
        .spyOn(component.router, 'navigateByUrl')
        .mockResolvedValue(true);
      const info = vi.spyOn(component.toastrHelper, 'info');

      component.continueAsGuest();

      expect(component.userService.currentUserSig()).toEqual({
        email: 'Compte invité',
        isAnonymous: true,
      });
      expect(navigate).toHaveBeenCalledWith('/accueil');
      expect(info).toHaveBeenCalledWith(
        'Connecté en invité. Tu pourras lier ton compte plus tard.',
        'Mode invité',
      );
    });

    it('signale un echec de connexion invite', async () => {
      const component = await build([
        override(UserService, {
          signInAsGuest: () => throwError(() => new Error('refus')),
        }),
      ]);
      const handleError = vi.spyOn(component.toastrHelper, 'handleError');

      component.continueAsGuest();

      expect(handleError).toHaveBeenCalled();
      expect(component.loading()).toBe(false);
    });
  });

  it('bloque les boutons pendant la connexion', async () => {
    const fixture = await buildFixture();
    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();

    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.auth-buttons button',
    );
    expect(buttons.length).toBe(2);
    buttons.forEach((button) =>
      expect((button as HTMLButtonElement).disabled).toBe(true),
    );
  });

  describe('modes', () => {
    const element = (fixture: { nativeElement: unknown }) =>
      fixture.nativeElement as HTMLElement;

    it('passe de la connexion a l inscription puis au mot de passe oublie', async () => {
      const fixture = await buildFixture();
      const component = fixture.componentInstance;
      expect(component.heading()).toBe('Prêt à jouer ?');
      expect(element(fixture).querySelector('app-login')).toBeTruthy();

      (
        element(fixture).querySelectorAll('.auth-tabs button')[1] as HTMLElement
      ).click();
      fixture.detectChanges();
      expect(component.mode()).toBe('register');
      expect(component.heading()).toBe('Créer votre compte');
      expect(element(fixture).querySelector('app-register')).toBeTruthy();

      (
        element(fixture).querySelectorAll('.auth-tabs button')[0] as HTMLElement
      ).click();
      fixture.detectChanges();
      expect(component.mode()).toBe('login');

      component.mode.set('forgot');
      fixture.detectChanges();
      expect(component.heading()).toBe('Mot de passe oublié');
      expect(component.subtitle()).toContain('lien');
      expect(element(fixture).querySelector('app-forgot')).toBeTruthy();
      expect(element(fixture).querySelector('.auth-tabs')).toBeNull();
      expect(element(fixture).querySelector('.auth-buttons')).toBeNull();
    });

    it('ouvre l inscription depuis le lien dedie', async () => {
      const fixture = await buildFixture([
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({ mode: 'inscription' }),
            },
          },
        },
      ]);

      expect(fixture.componentInstance.mode()).toBe('register');
      expect(fixture.componentInstance.subtitle()).toContain('email');
    });
  });
});
