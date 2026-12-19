import { AdsConfig, AppConfig } from './app-config';

export type AccountProvider = 'email' | 'google' | 'github' | 'guest' | 'other';

/** Une ligne de la liste Admin > Joueurs. */
export interface PlayerRow {
  uid: string;
  playerId: string | null;
  username: string;
  animal: string;
  email: string | null;
  provider: AccountProvider;
  disabled: boolean;
  isAdmin: boolean;
  createdAt: number | null;
  lastSignInAt: number | null;
  lastPlayedAt: number | null;
  gamesPlayed: number;
  medals: number;
  friends: number;
  source: string | null;
}

export interface PlayerAccount {
  uid: string;
  email: string | null;
  displayName: string | null;
  provider: AccountProvider;
  disabled: boolean;
  isAdmin: boolean;
  createdAt: number | null;
  lastSignInAt: number | null;
}

/** Un autre joueur cite par une fiche : ami ou demande d'ami. */
export interface PlayerCard {
  uid: string;
  username: string;
  animal: string;
}

export interface PlayerDetails {
  account: PlayerAccount;
  player: (Record<string, unknown> & { id: string }) | null;
  acquisition: {
    source?: string;
    medium?: string;
    campaign?: string;
    landing?: string;
    provider?: string;
    createdAt?: number;
    firstGameAt?: number;
  } | null;
  friends: PlayerCard[];
  /** Demandes d'ami recues, en attente (absent avant cette version). */
  friendRequests?: PlayerCard[];
  tickets: {
    id: string;
    title: string;
    status: string;
    type: string;
    createdAt: number;
  }[];
  review: {
    rating: number;
    comment: string;
    status: string;
    updatedAt: number;
  } | null;
  errors: { id: string; message: string; url?: string; createdAt?: string }[];
  rooms: {
    id: string;
    roomCode: string;
    gameName: string;
    isStarted: boolean;
    isHost: boolean;
  }[];
}

export interface CohortRow {
  key: string;
  signups: number;
  activated: number;
  retained: number;
  active: number;
}

export interface MarketingStats {
  total: number;
  bySource: CohortRow[];
  byCampaign: CohortRow[];
  byProvider: CohortRow[];
}

export interface ReportTable {
  currency: string | null;
  columns: string[];
  rows: Record<string, string | number>[];
  totals: Record<string, string | number>;
}

export type AdsReport =
  | { configured: false }
  | {
      configured: true;
      account: string;
      days: number;
      generatedAt: number;
      byDay: ReportTable;
      byUnit: ReportTable;
    };

export interface AnalyticsDay {
  id: string;
  day: string;
  pages?: Record<string, number>;
  referrers?: Record<string, number>;
  events?: Record<string, number>;
  roomsByGame?: Record<string, number>;
  games?: Record<string, number>;
  gamesFinished?: number;
  players?: number;
  signups?: { total?: number };
  signupSources?: Record<string, number>;
  signupProviders?: Record<string, number>;
  signupCampaigns?: Record<string, number>;
  signupLandings?: Record<string, number>;
}

export type { AdsConfig, AppConfig };
