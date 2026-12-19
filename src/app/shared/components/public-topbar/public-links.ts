export interface PublicSection {
  id: string;
  label: string;
}

// Ancres de la page d'accueil, reprises par la barre du haut et le pied de
// page : depuis un document legal, elles ramenent sur la bonne section.
export const PUBLIC_SECTIONS: PublicSection[] = [
  { id: 'jeux', label: 'Les jeux' },
  { id: 'fonctionnalites', label: 'Fonctionnalités' },
  { id: 'comment', label: 'Comment jouer' },
  { id: 'questions', label: 'Questions' },
];
