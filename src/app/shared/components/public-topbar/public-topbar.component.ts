import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeService } from '../../../core/services/theme.service';
import { UserService } from '../../../core/services/user.service';
import { PUBLIC_SECTIONS } from './public-links';

// Barre des pages publiques (accueil, documents legaux). Connecte, le joueur
// a deja l'en-tete de l'application : la barre ne s'affiche alors pas.
// « Jouer » mene a la connexion ; a cote, le bouton du mode clair / sombre.
@Component({
  selector: 'app-public-topbar',
  imports: [RouterLink],
  templateUrl: './public-topbar.component.html',
  styleUrl: './public-topbar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicTopbarComponent {
  private readonly userService = inject(UserService);
  readonly themeService = inject(ThemeService);
  readonly sections = PUBLIC_SECTIONS;
  readonly visible = computed(() => !this.userService.currentUserSig());
  readonly isDark = computed(() => this.themeService.theme() === 'dark');
  readonly themeLabel = computed(() =>
    this.isDark() ? 'Passer en mode clair' : 'Passer en mode sombre',
  );
}
