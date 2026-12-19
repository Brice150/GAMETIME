import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  PLATFORM_ID,
  signal,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { getEntreprise } from '../../assets/data/entreprise';
import { LetterTilesComponent } from '../shared/components/letter-tiles/letter-tiles.component';
import { PublicFooterComponent } from '../shared/components/public-footer/public-footer.component';
import { PublicTopbarComponent } from '../shared/components/public-topbar/public-topbar.component';
import { CountUpDirective } from './motions/count-up.directive';
import { MotionGridComponent } from './motions/motion-grid/motion-grid.component';
import { MotionInstallComponent } from './motions/motion-install/motion-install.component';
import { MotionLobbyComponent } from './motions/motion-lobby/motion-lobby.component';
import { MotionRaceComponent } from './motions/motion-race/motion-race.component';
import { MotionRankingComponent } from './motions/motion-ranking/motion-ranking.component';
import { MotionVoteComponent } from './motions/motion-vote/motion-vote.component';
import { WelcomeReviewsComponent } from './welcome-reviews/welcome-reviews.component';

export interface ShowcaseGame {
  name: string;
  icon: string;
  universe: string;
  text: string;
  clue: string;
  answer: string;
}

export interface WelcomeStep {
  icon: string;
  title: string;
  text: string;
}

export interface FaqEntry {
  icon: string;
  question: string;
  answer: string;
}

// Un exemple par jeu : l'enonce tel que le joueur le voit, et la reponse
// attendue, ecrite en cases comme dans la grille.
export const SHOWCASE_GAMES: ShowcaseGame[] = [
  {
    name: 'Motus',
    icon: 'bxs-objects-horizontal-left',
    universe: 'Mots',
    text: 'Aucun indice : seule la longueur du mot est connue, et sa première lettre si vous le souhaitez.',
    clue: 'S · · · ·',
    answer: 'Sucre',
  },
  {
    name: 'Anagrammes',
    icon: 'bx-shuffle',
    universe: 'Mots',
    text: 'Toutes les lettres sont là, dans le désordre. À vous de les remettre dans le bon ordre.',
    clue: 'N · I · C · H · E',
    answer: 'Chien',
  },
  {
    name: 'Drapeaux',
    icon: 'bxs-flag',
    universe: 'Géographie',
    text: 'Un drapeau s’affiche, trouvez le pays. Filtrez par continent pour corser ou adoucir la partie.',
    clue: 'Un disque rouge sur fond blanc',
    answer: 'Japon',
  },
  {
    name: 'Capitales',
    icon: 'bxs-landmark',
    universe: 'Géographie',
    text: 'Un pays est donné, trouvez sa capitale. Là aussi, un continent suffit pour réviser.',
    clue: 'Italie',
    answer: 'Rome',
  },
  {
    name: 'Marques',
    icon: 'bxs-package',
    universe: 'Culture',
    text: 'Un logo, un nom à retrouver : voitures, numérique, mode ou alimentation.',
    clue: 'Un logo aux quatre anneaux',
    answer: 'Audi',
  },
  {
    name: 'Éléments',
    icon: 'bx-atom',
    universe: 'Culture',
    text: 'Un symbole chimique, l’élément à nommer. Choisissez une famille du tableau périodique.',
    clue: 'Fe',
    answer: 'Fer',
  },
];

export const WELCOME_STEPS: WelcomeStep[] = [
  {
    icon: 'bxs-user-circle',
    title: 'Connectez-vous',
    text: 'Avec votre email, Google ou en invité : vous jouez en un instant.',
  },
  {
    icon: 'bxs-door-open',
    title: 'Ouvrez un salon',
    text: 'Partagez son code, son lien ou son QR code, ou invitez vos amis.',
  },
  {
    icon: 'bxs-trophy',
    title: 'Jouez et grimpez',
    text: 'Gagnez des médailles, débloquez des succès et montez au classement.',
  },
];

export const FAQ_ENTRIES: FaqEntry[] = [
  {
    icon: 'bx-gift',
    question: 'Game Time est-il vraiment gratuit ?',
    answer:
      'Oui, entièrement. Le jeu est financé par quelques emplacements publicitaires. Vous choisissez si nos partenaires peuvent utiliser des cookies, et refuser n’empêche pas de jouer.',
  },
  {
    icon: 'bxs-user-circle',
    question: 'Faut-il créer un compte ?',
    answer:
      'Non : vous pouvez jouer tout de suite en invité. Si vous voulez retrouver votre progression sur un autre appareil, vous liez ensuite une adresse email ou un compte Google depuis vos paramètres, sans rien perdre.',
  },
  {
    icon: 'bxs-group',
    question: 'Comment jouer avec mes amis ?',
    answer:
      'Créez un salon, puis donnez son code à quatre caractères, envoyez son lien ou montrez son QR code. Vos amis inscrits peuvent aussi recevoir une invitation directement dans le jeu.',
  },
  {
    icon: 'bx-user',
    question: 'Peut-on jouer seul ?',
    answer:
      'Oui : lancez un salon sans inviter personne pour vous entraîner, puis ouvrez-le à vos amis quand vous êtes prêt.',
  },
  {
    icon: 'bxs-mobile',
    question: 'Y a-t-il une application à installer ?',
    answer:
      'Rien n’est obligatoire : Game Time se joue dans le navigateur, sur ordinateur comme sur téléphone. Vous pouvez aussi l’ajouter à votre écran d’accueil pour l’ouvrir en plein écran.',
  },
  {
    icon: 'bx-shield-quarter',
    question: 'Que deviennent mes données ?',
    answer:
      'Seules les informations utiles au jeu sont conservées : pseudo, animal, progression et amis. Depuis vos paramètres, vous pouvez exporter une sauvegarde ou supprimer votre compte à tout moment. Le détail est dans la politique de confidentialité.',
  },
];

// Seuil de defilement au-dela duquel le bouton de retour en haut apparait.
export const SCROLL_TOP_THRESHOLD = 700;

@Component({
  selector: 'app-welcome',
  imports: [
    RouterLink,
    WelcomeReviewsComponent,
    PublicTopbarComponent,
    PublicFooterComponent,
    LetterTilesComponent,
    CountUpDirective,
    MotionGridComponent,
    MotionRaceComponent,
    MotionLobbyComponent,
    MotionVoteComponent,
    MotionRankingComponent,
    MotionInstallComponent,
  ],
  templateUrl: './welcome.component.html',
  styleUrls: [
    './welcome.component.css',
    './welcome-sections.css',
    './welcome-motion.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:scroll)': 'onScroll()',
  },
})
export class WelcomeComponent implements AfterViewInit {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly games = SHOWCASE_GAMES;
  readonly steps = WELCOME_STEPS;
  readonly faq = FAQ_ENTRIES;
  readonly contactEmail = getEntreprise().email;
  readonly showScrollTop = signal(false);

  // Tous les blocs qui apparaissent au defilement : bandeau de chiffres,
  // titres de section, cartes, appel final.
  readonly revealed = viewChildren<ElementRef>('reveal');

  // Au prerendu il n'y a ni defilement ni `IntersectionObserver` : les blocs
  // restent dans leur etat initial, et l'hydratation les revele normalement.
  ngAfterViewInit(): void {
    if (!this.isBrowser) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry, index) => {
          if (entry.isIntersecting) {
            const element = entry.target as HTMLElement;
            const relativeDelay = index * 0.12;
            // Variable et non `transition-delay` : pose en direct, le
            // decalage restait sur l'element une fois apparu et retardait
            // aussi ses transitions de survol. Les feuilles de style ne
            // l'appliquent qu'aux proprietes de l'apparition.
            element.style.setProperty('--reveal-delay', `${relativeDelay}s`);
            element.classList.add('visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.2 },
    );

    this.revealed().forEach((element) => {
      observer.observe(element.nativeElement);
    });
  }

  onScroll(): void {
    if (this.isBrowser) {
      this.showScrollTop.set(window.scrollY > SCROLL_TOP_THRESHOLD);
    }
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
