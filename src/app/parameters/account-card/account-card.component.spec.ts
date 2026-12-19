import { EnvironmentProviders, Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  buildPlayer,
  overrideProvider as override,
} from '../../../testing/test-providers';
import { GameApiService } from '../../core/services/game-api.service';
import { LocalStorageService } from '../../core/services/local-storage.service';
import { PlayerService } from '../../core/services/player.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { UserService } from '../../core/services/user.service';
import { AccountCardComponent } from './account-card.component';

/** Un compte invite : c'est lui qui debloque la liaison de compte. */
const guest = (patch: Record<string, unknown> = {}): Provider =>
  override(UserService, {
    auth: { currentUser: { isAnonymous: true } },
    ...patch,
  });

const credential = { user: { email: 'joueur@example.com' } };

describe('AccountCardComponent', () => {
  let fixture: ComponentFixture<AccountCardComponent>;

  async function build(
    extra: (Provider | EnvironmentProviders)[] = [],
  ): Promise<AccountCardComponent> {
    await TestBed.configureTestingModule({
      imports: [AccountCardComponent],
      providers: appTestProviders(extra),
    }).compileComponents();

    fixture = TestBed.createComponent(AccountCardComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function stubDialog(component: AccountCardComponent, answer: unknown) {
    return vi
      .spyOn(component.dialog, 'open')
      .mockReturnValue({ afterClosed: () => of(answer) } as never);
  }

  const toastr = () => TestBed.inject(ToastrHelperService);
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  afterEach(() => TestBed.resetTestingModule());

  describe('compte invite', () => {
    it('ne propose pas de liaison a un compte permanent', async () => {
      const component = await build();

      expect(component.isGuest()).toBe(false);
      expect(text()).not.toContain('Compte temporaire');
    });

    it('prepare la fenetre de liaison pour un invite', async () => {
      const warmUp = vi.fn();
      const component = await build([guest({ warmUpSignInPopup: warmUp })]);

      expect(component.isGuest()).toBe(true);
      expect(warmUp).toHaveBeenCalled();
      expect(text()).toContain('Compte temporaire');
    });

    it('lie le compte a Google', async () => {
      const component = await build([
        guest({ linkAnonymousAccountWithGoogle: () => of(credential) }),
      ]);
      const info = vi.spyOn(toastr(), 'info');

      component.link('google');

      expect(TestBed.inject(UserService).currentUserSig()).toEqual({
        email: 'joueur@example.com',
        isAnonymous: false,
      });
      expect(info).toHaveBeenCalledWith('Compte lié avec Google', 'Compte');
      expect(component.busy()).toBe(false);
    });

    it('lie le compte a GitHub, meme sans adresse', async () => {
      const component = await build([
        guest({
          linkAnonymousAccountWithGithub: () => of({ user: { email: null } }),
        }),
      ]);
      const info = vi.spyOn(toastr(), 'info');

      component.link('github');

      expect(info).toHaveBeenCalledWith('Compte lié avec GitHub', 'Compte');
      expect(TestBed.inject(UserService).currentUserSig()).toEqual({
        email: 'Compte invité',
        isAnonymous: false,
      });
    });

    it('signale un echec de liaison', async () => {
      const component = await build([
        guest({
          linkAnonymousAccountWithGoogle: () =>
            throwError(() => new Error('refus')),
        }),
      ]);
      const handleError = vi.spyOn(toastr(), 'handleError');

      component.link('google');

      expect(handleError).toHaveBeenCalled();
      expect(component.busy()).toBe(false);
    });
  });

  describe('suppression du compte', () => {
    it('fait tout effacer par le serveur, vide l appareil puis deconnecte', async () => {
      const component = await build();
      stubDialog(component, true);
      const deleteAccount = vi.spyOn(
        TestBed.inject(GameApiService),
        'deleteAccount',
      );
      const clear = vi.spyOn(
        TestBed.inject(LocalStorageService),
        'clearLocalStorage',
      );
      const logout = vi.spyOn(TestBed.inject(UserService), 'logout');
      const navigate = vi
        .spyOn(TestBed.inject(Router), 'navigate')
        .mockResolvedValue(true);
      const info = vi.spyOn(toastr(), 'info');

      component.deleteAccount();

      expect(deleteAccount).toHaveBeenCalled();
      expect(clear).toHaveBeenCalled();
      expect(logout).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/']);
      expect(info).toHaveBeenCalledWith(
        'Compte et données supprimés',
        'Compte',
      );
    });

    it('va au bout meme si la deconnexion resiste', async () => {
      const component = await build();
      stubDialog(component, true);
      vi.spyOn(TestBed.inject(UserService), 'logout').mockReturnValue(
        throwError(() => new Error('refus')),
      );
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const info = vi.spyOn(toastr(), 'info');

      component.deleteAccount();

      expect(info).toHaveBeenCalledWith(
        'Compte et données supprimés',
        'Compte',
      );
    });

    it('ne supprime rien sans confirmation', async () => {
      const component = await build();
      stubDialog(component, false);
      const deleteAccount = vi.spyOn(
        TestBed.inject(GameApiService),
        'deleteAccount',
      );

      component.deleteAccount();

      expect(deleteAccount).not.toHaveBeenCalled();
    });

    it('signale un refus de suppression sans deconnecter', async () => {
      const component = await build();
      stubDialog(component, true);
      vi.spyOn(TestBed.inject(GameApiService), 'deleteAccount').mockReturnValue(
        throwError(() => new Error('refus')),
      );
      const logout = vi.spyOn(TestBed.inject(UserService), 'logout');
      const handleError = vi.spyOn(toastr(), 'handleError');

      component.deleteAccount();

      expect(handleError).toHaveBeenCalled();
      expect(logout).not.toHaveBeenCalled();
      expect(component.busy()).toBe(false);
    });
  });

  it('ne propose pas de supprimer le compte admin', async () => {
    await TestBed.configureTestingModule({
      imports: [AccountCardComponent],
      providers: appTestProviders(),
    }).compileComponents();
    TestBed.inject(PlayerService).currentPlayerSig.set(
      buildPlayer({ isAdmin: true }),
    );
    fixture = TestBed.createComponent(AccountCardComponent);
    fixture.detectChanges();

    expect(text()).toContain('Administrateur');
    expect(text()).not.toContain('Supprimer mon compte');
  });
});
