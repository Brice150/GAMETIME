import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { filter, firstValueFrom, take } from 'rxjs';
import { PlayerService } from '../services/player.service';
import { UserService } from '../services/user.service';

/**
 * Le compte administrateur ne joue pas : les pages joueur le renvoient vers
 * l'administration. Un visiteur sans compte est laisse a `userGuard`.
 */
export const playerAreaGuard: CanActivateFn = async (): Promise<
  boolean | UrlTree
> => {
  const userService = inject(UserService);
  const playerService = inject(PlayerService);
  const router = inject(Router);

  const user = await firstValueFrom(
    toObservable(userService.currentUserSig).pipe(
      filter((value) => value !== undefined),
      take(1),
    ),
  );
  if (!user) {
    return true;
  }
  try {
    const player = await firstValueFrom(playerService.playerReady$);
    return player.isAdmin ? router.createUrlTree(['/admin']) : true;
  } catch {
    return true;
  }
};
