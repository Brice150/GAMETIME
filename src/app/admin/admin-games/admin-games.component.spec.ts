import { EnvironmentProviders, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  buildPlayer,
  buildRoom,
  overrideProvider as override,
} from '../../../testing/test-providers';
import { PlayerService } from '../../core/services/player.service';
import { RoomService } from '../../core/services/room.service';
import { AdminGamesComponent } from './admin-games.component';

const alice = buildPlayer({
  id: 'p1',
  userId: 'u1',
  username: 'Alice',
  stats: [{ gameName: 'motus', medalsNumber: 10, lastSuccessRetrieved: 0 }],
});

const bob = buildPlayer({
  id: 'p2',
  userId: 'u2',
  username: 'Bob',
  stats: [{ gameName: 'motus', medalsNumber: 2, lastSuccessRetrieved: 0 }],
});

/** Une page peuplee : sous deux joueurs, la page reste en chargement. */
const populated = (rooms = [buildRoom()]): Provider[] => [
  override(RoomService, { getRooms: () => of(rooms) }),
  override(PlayerService, { getAllPlayers: () => of([alice, bob]) }),
];

describe('AdminGamesComponent', () => {
  async function build(
    extra: (Provider | EnvironmentProviders)[] = [],
  ): Promise<AdminGamesComponent> {
    await TestBed.configureTestingModule({
      imports: [AdminGamesComponent],
      providers: appTestProviders(extra),
    }).compileComponents();

    const fixture = TestBed.createComponent(AdminGamesComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  /** Fenetre modale rendue sans l'ouvrir : seule sa reponse compte. */
  function stubDialog(component: AdminGamesComponent, answer: unknown) {
    return vi
      .spyOn(component.dialog, 'open')
      .mockReturnValue({ afterClosed: () => of(answer) } as never);
  }

  afterEach(() => TestBed.resetTestingModule());

  it('se cree', async () => {
    expect(await build()).toBeTruthy();
  });

  it('patiente tant qu il n y a pas de quoi remplir la page', async () => {
    const component = await build();

    expect(component.loading()).toBe(true);
  });

  describe('chargement', () => {
    it('recense rooms, joueurs et occupants', async () => {
      const rooms = [
        buildRoom({ id: 'r1', playerIds: ['u1', 'u2'] }),
        buildRoom({ id: 'r2', isStarted: true, playerIds: ['u1'] }),
      ];
      const component = await build(populated(rooms));

      expect(component.loading()).toBe(false);
      expect(component.rooms().map((room) => room.id)).toEqual(['r2', 'r1']);
      expect(component.startedRoomsNumber()).toBe(1);
      expect(component.waitingRoomsNumber()).toBe(1);
      expect(component.playersByRoom()['r1'].map((p) => p.id)).toEqual([
        'p1',
        'p2',
      ]);
      expect(component.playersByRoom()['r2'].map((p) => p.id)).toEqual(['p1']);
    });

    it('ignore les identifiants sans joueur connu', async () => {
      const component = await build(
        populated([buildRoom({ id: 'r1', playerIds: ['fantome'] })]),
      );

      expect(component.playersByRoom()['r1']).toEqual([]);
    });

    it('accepte une room sans liste de participants', async () => {
      const component = await build(
        populated([buildRoom({ id: 'r1', playerIds: undefined as never })]),
      );

      expect(component.playersByRoom()['r1']).toEqual([]);
    });

    it('signale un echec de chargement', async () => {
      const component = await build([
        override(RoomService, {
          getRooms: () => throwError(() => new Error('refus')),
        }),
      ]);

      expect(component.loading()).toBe(false);
    });
  });

  describe('tris', () => {
    it('place les parties en cours devant, puis les rooms les plus peuplees', async () => {
      const component = await build();

      const sorted = component.sortRooms([
        buildRoom({ id: 'seule', playerIds: ['u1'] }),
        buildRoom({ id: 'lancee', isStarted: true }),
        buildRoom({ id: 'peuplee', playerIds: ['u1', 'u2'] }),
        buildRoom({ id: 'vide', playerIds: undefined as never }),
      ]);

      expect(sorted.map((room) => room.id)).toEqual([
        'lancee',
        'peuplee',
        'seule',
        'vide',
      ]);
    });
  });

  describe('suppression de room', () => {
    it('supprime apres confirmation', async () => {
      const component = await build(populated());
      stubDialog(component, true);
      const deleteRoom = vi.spyOn(component.roomService, 'deleteRoom');
      const info = vi.spyOn(component.toastrHelper, 'info');

      component.deleteRoom('r1');

      expect(deleteRoom).toHaveBeenCalledWith('r1');
      expect(info).toHaveBeenCalledWith('La room a été supprimée', 'Room');
      expect(component.loading()).toBe(false);
    });

    it('ne supprime rien sans confirmation', async () => {
      const component = await build(populated());
      stubDialog(component, false);
      const deleteRoom = vi.spyOn(component.roomService, 'deleteRoom');

      component.deleteRoom('r1');

      expect(deleteRoom).not.toHaveBeenCalled();
    });

    it('signale un refus de suppression', async () => {
      const component = await build(populated());
      stubDialog(component, true);
      vi.spyOn(component.roomService, 'deleteRoom').mockReturnValue(
        throwError(() => new Error('refus')),
      );
      const handleError = vi.spyOn(component.toastrHelper, 'handleError');

      component.deleteRoom('r1');

      expect(handleError).toHaveBeenCalled();
      expect(component.loading()).toBe(false);
    });
  });

  describe('menage des rooms inactives', () => {
    async function withStaleRooms(): Promise<AdminGamesComponent> {
      return build([
        ...populated([buildRoom({ id: 'r1' }), buildRoom({ id: 'r2' })]),
        override(RoomService, {
          getRooms: () =>
            of([buildRoom({ id: 'r1' }), buildRoom({ id: 'r2' })]),
          isStale: () => true,
        }),
      ]);
    }

    it('ne propose rien quand aucune room n est inactive', async () => {
      const component = await build(populated());
      const open = vi.spyOn(component.dialog, 'open');

      component.purgeStaleRooms();

      expect(component.staleRooms()).toEqual([]);
      expect(open).not.toHaveBeenCalled();
    });

    it('supprime les rooms inactives une a une', async () => {
      const component = await withStaleRooms();
      stubDialog(component, true);
      const deleteRoom = vi.spyOn(component.roomService, 'deleteRoom');
      const info = vi.spyOn(component.toastrHelper, 'info');

      component.purgeStaleRooms();

      expect(deleteRoom).toHaveBeenCalledTimes(2);
      expect(info).toHaveBeenCalledWith('2 rooms supprimées', 'Rooms');
      expect(component.loading()).toBe(false);
    });

    it('ne supprime rien sans confirmation', async () => {
      const component = await withStaleRooms();
      stubDialog(component, false);
      const deleteRoom = vi.spyOn(component.roomService, 'deleteRoom');

      component.purgeStaleRooms();

      expect(deleteRoom).not.toHaveBeenCalled();
    });

    it('signale un refus de menage', async () => {
      const component = await withStaleRooms();
      stubDialog(component, true);
      vi.spyOn(component.roomService, 'deleteRoom').mockReturnValue(
        throwError(() => new Error('refus')),
      );
      const handleError = vi.spyOn(component.toastrHelper, 'handleError');

      component.purgeStaleRooms();

      expect(handleError).toHaveBeenCalled();
      expect(component.loading()).toBe(false);
    });
  });

  it('rejoint une room comme n importe quel joueur', async () => {
    const component = await build(populated());
    const newGame = vi.spyOn(component.localStorageService, 'newGame');
    const navigate = vi
      .spyOn(component.router, 'navigate')
      .mockResolvedValue(true);

    component.joinRoom('r1');

    expect(newGame).toHaveBeenCalledWith('r1');
    expect(navigate).toHaveBeenCalledWith(['/room', 'r1']);
  });
});
