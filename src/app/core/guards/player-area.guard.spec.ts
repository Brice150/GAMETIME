import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { PlayerService } from '../services/player.service';
import { UserService } from '../services/user.service';
import { playerAreaGuard } from './player-area.guard';

describe('playerAreaGuard', () => {
  afterEach(() => TestBed.resetTestingModule());

  function run(user: unknown, playerReady$: Observable<unknown>) {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: UserService, useValue: { currentUserSig: signal(user) } },
        { provide: PlayerService, useValue: { playerReady$ } },
      ],
    });
    return TestBed.runInInjectionContext(
      () =>
        playerAreaGuard({} as never, {} as never) as Promise<boolean | UrlTree>,
    );
  }

  it('laisse passer un joueur', async () => {
    expect(await run({ uid: 'u1' }, of({ isAdmin: false }))).toBe(true);
  });

  it('renvoie le compte admin vers l administration', async () => {
    const result = await run({ uid: 'u1' }, of({ isAdmin: true }));
    const router = TestBed.inject(Router);
    expect(router.serializeUrl(result as UrlTree)).toBe('/admin');
  });

  it('laisse userGuard traiter un visiteur', async () => {
    expect(await run(null, of({ isAdmin: true }))).toBe(true);
  });

  it('ne bloque pas si la fiche est illisible', async () => {
    expect(
      await run(
        { uid: 'u1' },
        throwError(() => new Error('refus')),
      ),
    ).toBe(true);
  });
});
