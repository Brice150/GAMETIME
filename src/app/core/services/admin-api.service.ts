import { inject, Injectable } from '@angular/core';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  Firestore,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { from, map, Observable } from 'rxjs';
import {
  AdsReport,
  AnalyticsDay,
  AuditEntry,
  MarketingStats,
  PlayerDetails,
  PlayerRow,
} from '../interfaces/admin';
import { AdsConfig, AppConfig } from '../interfaces/app-config';

export interface ErrorLog {
  id: string;
  message: string;
  stack?: string | null;
  url?: string;
  userAgent?: string;
  userId?: string | null;
  createdAt?: { toDate(): Date } | null;
}

/** Jour au fuseau de Paris, `AAAA-MM-JJ` : la cle des compteurs du serveur. */
export function parisDay(date: Date): string {
  return new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Acces de l'admin : fonctions reservees (claim `admin`) et lectures des
 * collections que seules les regles admin ouvrent.
 */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly functions = inject(Functions);
  private readonly firestore = inject(Firestore);

  private call<T>(name: string, data: object = {}): Observable<T> {
    const callable = httpsCallable<object, T>(this.functions, name);
    return from(callable(data)).pipe(map((result) => result.data));
  }

  listPlayers(): Observable<{ rows: PlayerRow[]; truncated: boolean }> {
    return this.call('adminListPlayers');
  }

  playerDetails(uid: string): Observable<PlayerDetails> {
    return this.call('adminPlayerDetails', { uid });
  }

  setPlayerDisabled(uid: string, disabled: boolean): Observable<void> {
    return this.call('adminSetPlayerDisabled', { uid, disabled });
  }

  deletePlayer(uid: string): Observable<void> {
    return this.call('adminDeletePlayer', { uid });
  }

  setAppConfig(config: AppConfig): Observable<void> {
    return this.call('adminSetAppConfig', config);
  }

  setAdsConfig(config: AdsConfig): Observable<void> {
    return this.call('adminSetAdsConfig', config);
  }

  setAdsenseCredentials(credentials: {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
  }): Observable<{ configured: boolean }> {
    return this.call('adminSetAdsenseCredentials', credentials);
  }

  adsReport(days: number, refresh = false): Observable<AdsReport> {
    return this.call('adminAdsReport', { days, refresh });
  }

  marketingStats(): Observable<MarketingStats> {
    return this.call('adminMarketingStats');
  }

  transferAdmin(email: string): Observable<{ email: string }> {
    return this.call('transferAdmin', { email });
  }

  /** Compteurs des `days` derniers jours, du plus ancien au plus recent. */
  analytics(days: number): Observable<AnalyticsDay[]> {
    const start = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
    return from(
      getDocs(
        query(
          collection(this.firestore, 'analytics'),
          where(documentId(), '>=', parisDay(start)),
          orderBy(documentId()),
          limit(days),
        ),
      ),
    ).pipe(
      map((snapshot) =>
        snapshot.docs.map(
          (document) =>
            ({
              id: document.id,
              day: document.id,
              ...document.data(),
            }) as AnalyticsDay,
        ),
      ),
    );
  }

  errors(max = 300): Observable<ErrorLog[]> {
    return from(
      getDocs(
        query(
          collection(this.firestore, 'errors'),
          orderBy('createdAt', 'desc'),
          limit(max),
        ),
      ),
    ).pipe(
      map((snapshot) =>
        snapshot.docs.map(
          (document) => ({ ...document.data(), id: document.id }) as ErrorLog,
        ),
      ),
    );
  }

  deleteErrors(ids: string[]): Observable<void> {
    return from(
      Promise.all(
        ids.map((id) => deleteDoc(doc(this.firestore, `errors/${id}`))),
      ).then(() => undefined),
    );
  }

  audit(max = 50): Observable<AuditEntry[]> {
    return from(
      getDocs(
        query(
          collection(this.firestore, 'adminAudit'),
          orderBy('createdAt', 'desc'),
          limit(max),
        ),
      ),
    ).pipe(
      map((snapshot) =>
        snapshot.docs.map((document) => {
          const data = document.data();
          return {
            ...data,
            id: document.id,
            createdAt: data['createdAt']?.toDate?.().toISOString(),
          } as AuditEntry;
        }),
      ),
    );
  }
}
