export type TicketType = 'improvement' | 'correction' | 'game';

export type TicketStatus =
  'pending' | 'analysis' | 'todo' | 'in_progress' | 'done' | 'refused';

export interface Ticket {
  id: string;
  userId: string;
  authorName: string;
  authorAnimal: string;
  type: TicketType;
  title: string;
  description: string;
  status: TicketStatus;
  voters: string[];
  adminComment?: string;
  createdAt: number;
  updatedAt: number;
}

export const TICKET_TYPES: {
  value: TicketType;
  label: string;
  icon: string;
}[] = [
  { value: 'improvement', label: 'Amélioration', icon: 'bxs-bulb' },
  { value: 'correction', label: 'Correction', icon: 'bxs-bug' },
  { value: 'game', label: 'Nouveau jeu', icon: 'bxs-joystick' },
];

export const TICKET_TYPE_LABELS: Record<TicketType, string> = {
  improvement: 'Amélioration',
  correction: 'Correction',
  game: 'Nouveau jeu',
};

/** Colonnes du tableau, dans l'ordre de vie d'une suggestion. */
export const TICKET_STATUSES: {
  value: TicketStatus;
  label: string;
  icon: string;
}[] = [
  { value: 'pending', label: 'À valider', icon: 'bxs-hourglass' },
  { value: 'analysis', label: 'En analyse', icon: 'bxs-search-alt-2' },
  { value: 'todo', label: 'À faire', icon: 'bxs-calendar' },
  { value: 'in_progress', label: 'En cours', icon: 'bxs-wrench' },
  { value: 'done', label: 'Terminée', icon: 'bxs-check-circle' },
  { value: 'refused', label: 'Refusée', icon: 'bxs-x-circle' },
];

export const TICKET_STATUS_LABELS = Object.fromEntries(
  TICKET_STATUSES.map((status) => [status.value, status.label]),
) as Record<TicketStatus, string>;

/** Statuts ou les joueurs peuvent encore voter : la decision n'est pas prise. */
export const VOTABLE_STATUSES: TicketStatus[] = ['analysis', 'todo'];

export type ReviewStatus = 'pending' | 'published' | 'rejected';

export interface Review {
  userId: string;
  username: string;
  animal: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  createdAt: number;
  updatedAt: number;
  publishedAt?: number | null;
}

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: 'En relecture',
  published: 'Publié',
  rejected: 'Refusé',
};

export const REVIEW_MIN_LENGTH = 10;
export const REVIEW_MAX_LENGTH = 600;

export type ContactMessageStatus = 'new' | 'done';

/** Message laisse depuis la page Contact, avec ou sans compte. */
export interface ContactMessage {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  createdAt: number;
  updatedAt: number;
}

export const CONTACT_MESSAGE_STATUS_LABELS: Record<
  ContactMessageStatus,
  string
> = {
  new: 'À traiter',
  done: 'Traités',
};
