import { EnvironmentProviders, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  buildPlayer,
  overrideProvider as override,
} from '../../../testing/test-providers';
import { Player } from '../../core/interfaces/player';
import { PlayerService } from '../../core/services/player.service';
import { ToastrHelperService } from '../../core/services/toastr-helper.service';
import { ProfileCardComponent } from './profile-card.component';

describe('ProfileCardComponent', () => {
  async function build(
    player: Player = buildPlayer(),
    extra: (Provider | EnvironmentProviders)[] = [],
  ): Promise<ProfileCardComponent> {
    await TestBed.configureTestingModule({
      imports: [ProfileCardComponent],
      providers: appTestProviders(extra),
    }).compileComponents();

    const fixture = TestBed.createComponent(ProfileCardComponent);
    fixture.componentRef.setInput('player', player);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function stubDialog(component: ProfileCardComponent, answer: unknown) {
    return vi
      .spyOn(component.dialog, 'open')
      .mockReturnValue({ afterClosed: () => of(answer) } as never);
  }

  const toastr = () => TestBed.inject(ToastrHelperService);
  const playerService = () => TestBed.inject(PlayerService);

  afterEach(() => TestBed.resetTestingModule());

  it('enregistre un pseudo disponible et un nouvel avatar', async () => {
    const component = await build();
    stubDialog(component, { username: ' Nouveau ', animal: '🦊' });
    const update = vi.spyOn(playerService(), 'updatePlayerFields');
    const info = vi.spyOn(toastr(), 'info');

    component.edit();

    expect(update).toHaveBeenCalledWith('p1', {
      username: 'Nouveau',
      animal: '🦊',
    });
    expect(info).toHaveBeenCalledWith('Profil modifié', 'Profil');
    expect(component.saving()).toBe(false);
  });

  it('propose une variante quand le pseudo est deja pris', async () => {
    const component = await build(buildPlayer(), [
      override(PlayerService, {
        getAllPlayers: () =>
          of([
            buildPlayer({ id: 'p2', userId: 'u2', username: 'Pris' }),
            buildPlayer({ id: 'p1', userId: 'u1', username: 'Test' }),
          ]),
      }),
    ]);
    const error = vi.spyOn(toastr(), 'error');
    const open = vi
      .spyOn(component.dialog, 'open')
      .mockReturnValueOnce({
        afterClosed: () => of({ username: 'Pris', animal: '🦊' }),
      } as never)
      .mockReturnValue({ afterClosed: () => of(null) } as never);

    component.edit();

    expect(error).toHaveBeenCalledWith(
      'Ce nom est déjà pris. Essayez « Pris2 »',
    );
    // La fenetre est rouverte, preremplie avec la variante proposee.
    expect(open.mock.calls[1][1]?.data).toMatchObject({ username: 'Pris2' });
  });

  it('garde le nom du compte admin et ne change que son avatar', async () => {
    const admin = buildPlayer({ isAdmin: true, username: 'Admin' });
    const component = await build(admin);
    stubDialog(component, { username: 'Pirate', animal: '🐙' });
    const all = vi.spyOn(playerService(), 'getAllPlayers');
    const update = vi.spyOn(playerService(), 'updatePlayerFields');

    component.edit();

    expect(all).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith('p1', {
      username: 'Admin',
      animal: '🐙',
    });
  });

  it('ne modifie rien quand la fenetre est fermee', async () => {
    const component = await build();
    stubDialog(component, null);
    const update = vi.spyOn(playerService(), 'updatePlayerFields');

    component.edit();

    expect(update).not.toHaveBeenCalled();
  });

  it('signale un refus d enregistrement', async () => {
    const component = await build();
    stubDialog(component, { username: 'Test', animal: '🦊' });
    vi.spyOn(playerService(), 'updatePlayerFields').mockReturnValue(
      throwError(() => new Error('refus')),
    );
    const handleError = vi.spyOn(toastr(), 'handleError');

    component.edit();

    expect(handleError).toHaveBeenCalled();
    expect(component.saving()).toBe(false);
  });
});
