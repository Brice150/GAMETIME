export interface AdminSection {
  path: string;
  label: string;
  icon: string;
}

/** Sections de l'administration, affichees dans l'entete du compte admin. */
export const ADMIN_SECTIONS: AdminSection[] = [
  { path: 'joueurs', label: 'Joueurs', icon: 'bxs-user-detail' },
  { path: 'parties', label: 'Parties', icon: 'bxs-joystick' },
  { path: 'analytics', label: 'Analytics', icon: 'bx-line-chart' },
  { path: 'marketing', label: 'Marketing', icon: 'bxs-megaphone' },
  { path: 'publicite', label: 'Publicité', icon: 'bxs-dollar-circle' },
  { path: 'support', label: 'Support', icon: 'bxs-message-dots' },
  { path: 'sante', label: 'Santé', icon: 'bxs-first-aid' },
  { path: 'systeme', label: 'Système', icon: 'bxs-cog' },
];
