export interface AdminSection {
  path: string;
  label: string;
  icon: string;
}

/**
 * Sections de l'administration, affichees dans l'entete du compte admin.
 * Meme ordre, memes noms et memes icones que dans Life Rise ; la publicite
 * tient la place des revenus et des offres Stripe, absents ici.
 */
export const ADMIN_SECTIONS: AdminSection[] = [
  { path: 'joueurs', label: 'Joueurs', icon: 'bxs-user' },
  { path: 'publicite', label: 'Publicité', icon: 'bxs-chart' },
  { path: 'analytics', label: 'Analytics', icon: 'bxs-bar-chart-alt-2' },
  { path: 'marketing', label: 'Marketing', icon: 'bxs-megaphone' },
  { path: 'support', label: 'Support', icon: 'bxs-bulb' },
  { path: 'sante', label: 'Santé technique', icon: 'bxs-first-aid' },
];
