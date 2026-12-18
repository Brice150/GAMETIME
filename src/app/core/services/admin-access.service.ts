import { inject, Injectable } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { Player } from '../interfaces/player';

/**
 * Le droit d'administration vit dans le jeton (claim `admin`), seul lu par
 * les regles et les fonctions. La fiche (`isAdmin`) ne sert qu'a l'affichage :
 * quand les deux divergent, le serveur tranche puis le jeton est rafraichi.
 */
@Injectable({ providedIn: 'root' })
export class AdminAccessService {
  private readonly auth = inject(Auth);
  private readonly functions = inject(Functions);

  async hasClaim(): Promise<boolean> {
    const user = this.auth.currentUser;
    if (!user) {
      return false;
    }
    const token = await user.getIdTokenResult();
    return token.claims['admin'] === true;
  }

  /** Rend vrai si le compte connecte est bien administrateur. */
  async ensure(player: Player | null | undefined): Promise<boolean> {
    const user = this.auth.currentUser;
    if (!user || user.isAnonymous) {
      return false;
    }
    const claim = await this.hasClaim();
    if (claim === !!player?.isAdmin) {
      return claim;
    }
    try {
      await httpsCallable(this.functions, 'syncAdminClaim')({});
      await user.getIdToken(true);
      return this.hasClaim();
    } catch {
      return claim;
    }
  }
}
