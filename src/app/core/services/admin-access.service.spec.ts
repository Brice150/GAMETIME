import { TestBed } from '@angular/core/testing';
import { Auth } from '@angular/fire/auth';
import { Functions } from '@angular/fire/functions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Player } from '../interfaces/player';
import { AdminAccessService } from './admin-access.service';

const sync = vi.fn<(data: unknown) => Promise<{ data: object }>>(() =>
  Promise.resolve({ data: {} }),
);

vi.mock('@angular/fire/functions', () => ({
  Functions: class {},
  httpsCallable: () => sync,
}));

describe('AdminAccessService', () => {
  let claims: Record<string, unknown>;

  function build(user: object | null): AdminAccessService {
    TestBed.configureTestingModule({
      providers: [
        { provide: Auth, useValue: { currentUser: user } },
        { provide: Functions, useValue: {} },
      ],
    });
    return TestBed.inject(AdminAccessService);
  }

  const user = (extra: object = {}) => ({
    isAnonymous: false,
    getIdTokenResult: () => Promise.resolve({ claims }),
    getIdToken: vi.fn(() => {
      claims = { admin: true };
      return Promise.resolve('jeton');
    }),
    ...extra,
  });

  const player = (isAdmin: boolean) => ({ isAdmin }) as Player;

  beforeEach(() => {
    claims = {};
    sync.mockClear();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('refuse sans compte ou avec un invite', async () => {
    expect(await build(null).hasClaim()).toBe(false);
    TestBed.resetTestingModule();
    expect(await build(null).ensure(player(true))).toBe(false);
    TestBed.resetTestingModule();
    expect(await build(user({ isAnonymous: true })).ensure(player(true))).toBe(
      false,
    );
  });

  it('ne sollicite pas le serveur quand jeton et fiche concordent', async () => {
    expect(await build(user()).ensure(player(false))).toBe(false);
    TestBed.resetTestingModule();
    expect(await build(user()).ensure(undefined)).toBe(false);
    expect(sync).not.toHaveBeenCalled();
  });

  it('resynchronise le jeton quand il diverge de la fiche', async () => {
    const account = user();
    expect(await build(account).ensure(player(true))).toBe(true);
    expect(sync).toHaveBeenCalledOnce();
    expect(account.getIdToken).toHaveBeenCalledWith(true);
  });

  it('garde le jeton courant si la synchronisation echoue', async () => {
    sync.mockRejectedValueOnce(new Error('hors ligne'));
    expect(await build(user()).ensure(player(true))).toBe(false);
  });
});
