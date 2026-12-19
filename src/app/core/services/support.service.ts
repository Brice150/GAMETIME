import { inject, Injectable } from '@angular/core';
import {
  arrayRemove,
  arrayUnion,
  collection,
  collectionData,
  deleteDoc,
  doc,
  docData,
  Firestore,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { combineLatest, from, map, Observable } from 'rxjs';
import {
  ContactMessage,
  ContactMessageStatus,
  Review,
  ReviewStatus,
  Ticket,
  TICKET_STATUSES,
  TicketStatus,
  TicketType,
} from '../interfaces/support';

const PUBLIC_STATUSES = TICKET_STATUSES.map((status) => status.value).filter(
  (status) => status !== 'pending',
);

export function byVotesThenDate(a: Ticket, b: Ticket): number {
  return (
    (b.voters?.length ?? 0) - (a.voters?.length ?? 0) ||
    b.createdAt - a.createdAt
  );
}

/**
 * Suggestions et avis des joueurs. Une suggestion passe par une fonction
 * (moderation, limite de debit, alerte de l'admin) ; un avis s'ecrit
 * directement, les regles en verifiant la forme.
 */
@Injectable({ providedIn: 'root' })
export class SupportService {
  private readonly firestore = inject(Firestore);
  private readonly functions = inject(Functions);
  private readonly tickets = collection(this.firestore, 'tickets');
  private readonly reviews = collection(this.firestore, 'reviews');
  private readonly messages = collection(this.firestore, 'contactMessages');

  /**
   * Suggestions visibles d'un joueur : celles publiees par l'admin, et les
   * siennes encore en attente. Deux requetes, chacune autorisee par les
   * regles telle quelle.
   */
  playerTickets(uid: string): Observable<Ticket[]> {
    const published = collectionData(
      query(this.tickets, where('status', 'in', PUBLIC_STATUSES)),
    ) as Observable<Ticket[]>;
    const mine = collectionData(
      query(
        this.tickets,
        where('userId', '==', uid),
        where('status', '==', 'pending'),
      ),
    ) as Observable<Ticket[]>;
    return combineLatest([published, mine]).pipe(
      map(([all, pending]) => [...pending, ...all].sort(byVotesThenDate)),
    );
  }

  /** Toutes les suggestions d'un joueur, quel que soit leur statut. */
  myTickets(uid: string): Observable<Ticket[]> {
    return (
      collectionData(
        query(this.tickets, where('userId', '==', uid)),
      ) as Observable<Ticket[]>
    ).pipe(map((tickets) => [...tickets].sort(byVotesThenDate)));
  }

  allTickets(): Observable<Ticket[]> {
    return (collectionData(this.tickets) as Observable<Ticket[]>).pipe(
      map((tickets) => [...tickets].sort(byVotesThenDate)),
    );
  }

  createTicket(ticket: {
    type: TicketType;
    title: string;
    description: string;
  }): Observable<{ id: string }> {
    return from(httpsCallable(this.functions, 'createTicket')(ticket)).pipe(
      map((result) => result.data as { id: string }),
    );
  }

  toggleVote(ticket: Ticket, uid: string): Observable<void> {
    const voted = ticket.voters?.includes(uid);
    return from(
      updateDoc(doc(this.tickets, ticket.id), {
        voters: voted ? arrayRemove(uid) : arrayUnion(uid),
      }),
    );
  }

  /** Reserve a l'admin : l'auteur est prevenu par push du changement. */
  updateTicket(
    id: string,
    changes: { status?: TicketStatus; adminComment?: string },
  ): Observable<void> {
    return from(
      updateDoc(doc(this.tickets, id), { ...changes, updatedAt: Date.now() }),
    );
  }

  deleteTicket(id: string): Observable<void> {
    return from(deleteDoc(doc(this.tickets, id)));
  }

  myReview(uid: string): Observable<Review | undefined> {
    return docData(doc(this.reviews, uid)) as Observable<Review | undefined>;
  }

  saveReview(
    review: Pick<
      Review,
      'userId' | 'username' | 'animal' | 'rating' | 'comment'
    >,
    createdAt?: number,
  ): Observable<void> {
    const now = Date.now();
    const data: Review = {
      ...review,
      username: review.username.slice(0, 40),
      animal: review.animal.slice(0, 16),
      comment: review.comment.trim(),
      status: 'pending',
      createdAt: createdAt ?? now,
      updatedAt: now,
    };
    return from(setDoc(doc(this.reviews, review.userId), data));
  }

  deleteReview(uid: string): Observable<void> {
    return from(deleteDoc(doc(this.reviews, uid)));
  }

  /**
   * Avis publies, pour l'accueil, du plus recent au plus ancien. Lecture
   * ponctuelle au serveur : une ecoute s'arretant au premier resultat
   * pouvait rendre celui du cache local (vide ou perime) et masquer un avis
   * fraichement publie. Hors ligne, `getDocs` se rabat sur le cache.
   */
  publishedReviews(): Observable<Review[]> {
    return from(
      getDocs(query(this.reviews, where('status', '==', 'published'))),
    ).pipe(
      map((snapshot) =>
        snapshot.docs
          .map((document) => document.data() as Review)
          .sort(
            (a, b) =>
              (b.publishedAt ?? b.updatedAt) - (a.publishedAt ?? a.updatedAt),
          ),
      ),
    );
  }

  allReviews(): Observable<Review[]> {
    return (collectionData(this.reviews) as Observable<Review[]>).pipe(
      map((reviews) => [...reviews].sort((a, b) => b.updatedAt - a.updatedAt)),
    );
  }

  setReviewStatus(uid: string, status: ReviewStatus): Observable<void> {
    const now = Date.now();
    return from(
      updateDoc(doc(this.reviews, uid), {
        status,
        updatedAt: now,
        publishedAt: status === 'published' ? now : null,
      }),
    );
  }

  /** Ouvert sans compte : la fonction range le message et previent l'admin. */
  sendContactMessage(message: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }): Observable<{ id: string }> {
    return from(
      httpsCallable(this.functions, 'sendContactMessage')(message),
    ).pipe(map((result) => result.data as { id: string }));
  }

  allMessages(): Observable<ContactMessage[]> {
    return (collectionData(this.messages) as Observable<ContactMessage[]>).pipe(
      map((messages) =>
        [...messages].sort((a, b) => b.createdAt - a.createdAt),
      ),
    );
  }

  setMessageStatus(id: string, status: ContactMessageStatus): Observable<void> {
    return from(
      updateDoc(doc(this.messages, id), { status, updatedAt: Date.now() }),
    );
  }

  deleteMessage(id: string): Observable<void> {
    return from(deleteDoc(doc(this.messages, id)));
  }
}
