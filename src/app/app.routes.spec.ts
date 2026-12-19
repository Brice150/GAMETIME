import { Type } from '@angular/core';
import { Route } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { routes } from './app.routes';
import { adminGuard } from './core/guards/admin.guard';
import { noUserGuard } from './core/guards/no-user.guard';
import { playerAreaGuard } from './core/guards/player-area.guard';
import { userGuard } from './core/guards/user.guard';

const routeFor = (path: string): Route =>
  routes.find((route) => route.path === path)!;

describe('routes', () => {
  it('reserve l accueil et la connexion aux visiteurs', () => {
    expect(routeFor('').canActivate).toEqual([noUserGuard]);
    expect(routeFor('connexion').canActivate).toEqual([noUserGuard]);
  });

  it('demande un compte pour les pages de jeu', () => {
    for (const path of ['accueil', 'classement', 'succes']) {
      expect(routeFor(path).canActivate, path).toEqual([
        userGuard,
        playerAreaGuard,
      ]);
    }
  });

  it('ouvre les parametres au compte admin', () => {
    expect(routeFor('parametres').canActivate).toEqual([userGuard]);
  });

  it('renvoie les suggestions vers les parametres', () => {
    expect(routeFor('suggestions').redirectTo).toBe(
      '/parametres?rubrique=badges',
    );
  });

  it('ouvre les rooms au compte admin, qui les rejoint depuis l administration', () => {
    expect(routeFor('room/:id').canActivate).toEqual([userGuard]);
  });

  it('reserve l administration aux administrateurs', () => {
    expect(routeFor('admin').canActivate).toEqual([adminGuard]);
  });

  it('laisse les documents legaux ouverts a tous', () => {
    expect(routeFor('infos/:infoType').canActivate).toBeUndefined();
  });

  it('renvoie a l accueil toute adresse inconnue', () => {
    expect(routeFor('**')).toMatchObject({
      redirectTo: 'accueil',
      pathMatch: 'full',
    });
  });

  it('charge le composant de chaque page', async () => {
    const loaders = routes
      .map((route) => route.loadComponent)
      .filter((load): load is () => Promise<Type<unknown>> => !!load);

    expect(loaders.length).toBe(10);

    for (const load of loaders) {
      expect(await load()).toBeTruthy();
    }
  }, 30000);

  it('charge chaque page de l administration', async () => {
    const children = (await (
      routeFor('admin').loadChildren as () => Promise<Route[]>
    )()) as Route[];
    const flat = children.flatMap((route) => [
      route,
      ...(route.children ?? []),
    ]);
    const loaders = flat
      .map((route) => route.loadComponent)
      .filter((load): load is () => Promise<Type<unknown>> => !!load);

    expect(loaders.length).toBe(10);
    for (const load of loaders) {
      expect(await load()).toBeTruthy();
    }
  }, 30000);
});
