import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AdminAccessService } from '../services/admin-access.service';
import { PlayerService } from '../services/player.service';

// La fiche (`isAdmin`) ouvre la page, le jeton (claim `admin`) autorise les
// lectures et les fonctions : les deux sont alignes avant d'entrer.
export const adminGuard: CanActivateFn = async () => {
  const playerService = inject(PlayerService);
  const adminAccess = inject(AdminAccessService);
  const router = inject(Router);

  try {
    const player = await firstValueFrom(playerService.playerReady$);

    if (player?.isAdmin && (await adminAccess.ensure(player))) {
      return true;
    }
    router.navigate(['/accueil']);
    return false;
  } catch {
    router.navigate(['/']);
    return false;
  }
};
