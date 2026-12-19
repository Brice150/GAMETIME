import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

export type TileTone = 'plain' | 'accent' | 'success';

interface Tile {
  letter: string;
  index: number;
}

// Mot ecrit en cases de grille, comme dans le jeu : les cases se retournent
// l'une apres l'autre a l'arrivee, puis une vague les souleve de temps en
// temps. Tout est en CSS : le prerendu affiche deja le mot lisible, et un
// navigateur qui reduit les animations n'en joue aucune.
@Component({
  selector: 'app-letter-tiles',
  templateUrl: './letter-tiles.component.html',
  styleUrl: './letter-tiles.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.aria-label]': 'word()',
    role: 'img',
    // Classes une par une : `[class]` effacerait celles posees par le parent.
    '[class.tone-accent]': "tone() === 'accent'",
    '[class.tone-success]': "tone() === 'success'",
    '[style.--start]': 'start() + "ms"',
  },
})
export class LetterTilesComponent {
  readonly word = input.required<string>();
  readonly tone = input<TileTone>('plain');
  // Decalage, en cases, par rapport au debut de l'animation : deux mots
  // poses cote a cote se retournent a la suite.
  readonly offset = input(0);
  readonly start = input(150);

  readonly tiles = computed<Tile[]>(() =>
    this.word()
      .toUpperCase()
      .split('')
      .map((letter, index) => ({ letter, index: index + this.offset() })),
  );
}
