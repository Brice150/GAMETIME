import { EnvironmentProviders, Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  buildPlayer,
  buildRoom,
  overrideProvider as override,
} from '../../testing/test-providers';
import { Player } from '../core/interfaces/player';
import { ContactMessage, Review, Ticket } from '../core/interfaces/support';
import { SupportService } from '../core/services/support.service';
import { LocalStorageService } from '../core/services/local-storage.service';
import { HeaderComponent } from './header.component';

describe('HeaderComponent', () => {
  async function buildFixture(
    player: Player = buildPlayer(),
    extra: (Provider | EnvironmentProviders)[] = [],
  ): Promise<ComponentFixture<HeaderComponent>> {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: appTestProviders(extra),
    }).compileComponents();

    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.componentRef.setInput('player', player);
    fixture.detectChanges();
    return fixture;
  }

  async function build(
    player?: Player,
    extra?: (Provider | EnvironmentProviders)[],
  ): Promise<HeaderComponent> {
    return (await buildFixture(player, extra)).componentInstance;
  }

  /** Le titre est calcule sur l'URL, lue a l'ouverture de l'entete. */
  function atUrl(url: string): void {
    vi.spyOn(Router.prototype, 'url', 'get').mockReturnValue(url);
  }

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('se cree', async () => {
    expect(await build()).toBeTruthy();
  });

  describe('titre de page', () => {
    it('nomme les pages connues', async () => {
      atUrl('/parametres');
      expect((await build()).pageTitle()).toBe('Paramètres');
    });

    it('nomme la section admin ouverte', async () => {
      atUrl('/admin/joueurs/u2');
      expect((await build()).pageTitle()).toBe('Joueurs');
    });

    it('retombe sur Admin hors section connue', async () => {
      atUrl('/admin');
      expect((await build()).pageTitle()).toBe('Admin');
    });

    it('garde le nom de l application a la racine', async () => {
      atUrl('/');
      expect((await build()).pageTitle()).toBe('Game Time');
    });

    it('annonce le jeu de la room ouverte', async () => {
      atUrl('/room/r1');
      const component = await build();
      component.roomService.currentRoomSig.set(
        buildRoom({ gameName: 'drapeaux' }),
      );

      expect(component.isRoomPage()).toBe(true);
      expect(component.pageTitle()).toBe('Drapeaux');
    });

    it('retombe sur le code quand le jeu n est pas encore choisi', async () => {
      atUrl('/room/r1');
      const component = await build();
      component.roomService.currentRoomSig.set(buildRoom({ gameName: '' }));

      expect(component.pageTitle()).toBe('ABCD');
    });

    it('reste generique sur une room pas encore chargee', async () => {
      atUrl('/room/r1');
      const component = await build();

      expect(component.isRoomPage()).toBe(false);
      expect(component.pageTitle()).toBe('Game Time');
    });

    it('nomme les documents legaux', async () => {
      atUrl('/infos/cgu');
      expect((await build()).pageTitle()).toBe('Infos légales');
    });

    it('reprend l URL pour une page sans titre declare', async () => {
      atUrl('/inconnue');
      expect((await build()).pageTitle()).toBe('inconnue');
    });
  });

  describe('navigation', () => {
    it('propose accueil, classement, succes et parametres', async () => {
      const component = await build();

      expect(component.navLinks().map((link) => link.path)).toEqual([
        '/accueil',
        '/classement',
        '/succes',
        '/parametres',
      ]);
    });

    it('ajoute la room memorisee', async () => {
      const component = await build(buildPlayer(), [
        override(LocalStorageService, { getRoomId: () => 'r1' }),
      ]);

      expect(component.navLinks().map((link) => link.path)).toEqual([
        '/accueil',
        '/classement',
        '/succes',
        '/room/r1',
        '/parametres',
      ]);
    });

    it('ne propose au compte admin que les sections admin', async () => {
      const fixture = await buildFixture(buildPlayer({ isAdmin: true }), [
        override(LocalStorageService, { getRoomId: () => 'r1' }),
        override(SupportService, {
          allTickets: () =>
            of([
              { status: 'pending' },
              { status: 'todo' },
            ] as unknown as Ticket[]),
          allReviews: () => of([{ status: 'pending' }] as Review[]),
          allMessages: () =>
            of([{ status: 'new' }, { status: 'done' }] as ContactMessage[]),
        }),
      ]);
      const component = fixture.componentInstance;

      expect(component.navLinks().map((link) => link.path)).toEqual([
        '/admin/joueurs',
        '/admin/publicite',
        '/admin/analytics',
        '/admin/marketing',
        '/admin/support',
        '/admin/sante',
        '/parametres',
      ]);
      expect(component.pendingSupport()).toBe(3);
      expect(
        component.navLinks().find((link) => link.path === '/admin/support')
          ?.badge,
      ).toBe(3);
      expect(component.menuBadge()).toBe(3);
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('.nav-desktop.admin'),
      ).toBeTruthy();
    });

    it('garde l entete admin si le support est illisible', async () => {
      const component = await build(buildPlayer({ isAdmin: true }), [
        override(SupportService, {
          allTickets: () => throwError(() => new Error('refus')),
          allReviews: () => of([]),
        }),
      ]);

      expect(component.pendingSupport()).toBe(0);
      expect(component.menuBadge()).toBe(0);
    });

    it('signale les demandes d amis en attente', async () => {
      const component = await build(
        buildPlayer({ friendRequestIds: ['u2', 'u3'] }),
      );

      expect(component.pendingRequestsNumber()).toBe(2);
      expect(component.navLinks().at(-1)?.badge).toBe(2);
    });

    it('relit URL et room memorisee a chaque navigation', async () => {
      let roomId: string | null = null;
      const component = await build(buildPlayer(), [
        provideRouter([{ path: 'accueil', children: [] }]),
        override(LocalStorageService, { getRoomId: () => roomId }),
      ]);

      expect(component.navLinks().map((link) => link.path)).not.toContain(
        '/room/r1',
      );

      // Ni l'URL ni le stockage local ne sont reactifs : seule la navigation
      // les fait relire.
      roomId = 'r1';
      await TestBed.inject(Router).navigateByUrl('/accueil');

      expect(component.pageTitle()).toBe('Accueil');
      expect(component.navLinks().map((link) => link.path)).toContain(
        '/room/r1',
      );
    });
  });

  describe('tiroir mobile', () => {
    it('s ouvre, se ferme et se referme a la navigation', async () => {
      const fixture = await buildFixture(buildPlayer(), [
        provideRouter([{ path: 'accueil', children: [] }]),
      ]);
      const component = fixture.componentInstance;
      const drawer = () =>
        fixture.nativeElement.querySelector('.drawer') as HTMLElement;

      expect(drawer().classList).not.toContain('open');
      component.toggleDrawer();
      fixture.detectChanges();
      expect(drawer().classList).toContain('open');
      expect(drawer().hasAttribute('inert')).toBe(false);

      (
        fixture.nativeElement.querySelector('.drawer-backdrop') as HTMLElement
      ).click();
      fixture.detectChanges();
      expect(component.drawerOpen()).toBe(false);

      component.toggleDrawer();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(component.drawerOpen()).toBe(false);

      component.toggleDrawer();
      await TestBed.inject(Router).navigateByUrl('/accueil');
      expect(component.drawerOpen()).toBe(false);
    });

    it('presente le compte et son role', async () => {
      const fixture = await buildFixture(
        buildPlayer({ username: 'Lea', animal: '🦊', isAdmin: true }),
      );
      const text = fixture.nativeElement.textContent as string;

      expect(fixture.componentInstance.homePath()).toBe('/admin');
      expect(text).toContain('Lea');
      expect(text).toContain('Administrateur');
      expect(text).toContain('🦊');
    });

    it('rentre a l accueil pour un joueur sans animal', async () => {
      const fixture = await buildFixture(buildPlayer({ animal: '' }));

      expect(fixture.componentInstance.homePath()).toBe('/accueil');
      expect(fixture.componentInstance.roleLabel()).toBe('Joueur');
      expect(fixture.nativeElement.textContent).toContain('🎮');
    });

    it('ferme le tiroir en se deconnectant', async () => {
      const component = await build();
      component.toggleDrawer();
      component.logout();
      expect(component.drawerOpen()).toBe(false);
    });
  });

  it('remonte la demande de deconnexion', async () => {
    const component = await build();
    const emitted = vi.fn();
    component.logoutEvent.subscribe(emitted);

    component.logout();

    expect(emitted).toHaveBeenCalled();
  });
});
