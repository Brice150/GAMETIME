import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { getEntreprise } from '../../../../assets/data/entreprise';
import { ConsentService } from '../../../core/services/consent.service';
import { UserService } from '../../../core/services/user.service';
import { LEGAL_DOCUMENTS } from '../../../infos/legal-documents';
import { PUBLIC_SECTIONS } from '../public-topbar/public-links';

// Pied des pages publiques : presentation, sections de l'accueil, compte et
// documents legaux. Les documents restent lisibles une fois connecte : les
// liens de compte s'adaptent.
@Component({
  selector: 'app-public-footer',
  imports: [RouterLink],
  templateUrl: './public-footer.component.html',
  styleUrl: './public-footer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicFooterComponent {
  readonly consent = inject(ConsentService);
  private readonly userService = inject(UserService);

  readonly sections = PUBLIC_SECTIONS;
  readonly documents = LEGAL_DOCUMENTS;
  readonly contactEmail = getEntreprise().email;
  readonly year = new Date().getFullYear();
  readonly loggedIn = computed(() => !!this.userService.currentUserSig());
}
