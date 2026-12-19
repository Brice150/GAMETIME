import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { PlayerBadgesService } from '../core/services/player-badges.service';
import { PlayerService } from '../core/services/player.service';
import { UserService } from '../core/services/user.service';
import { AccountCardComponent } from './account-card/account-card.component';
import { ApplicationCardComponent } from './application-card/application-card.component';
import { BackupCardComponent } from './backup-card/backup-card.component';
import { BadgesCardComponent } from './badges-card/badges-card.component';
import { FriendsComponent } from './friends/friends.component';
import { NotificationsCardComponent } from './notifications-card/notifications-card.component';
import { ProfileCardComponent } from './profile-card/profile-card.component';
import { ThemeCardComponent } from './theme-card/theme-card.component';
import { TransferCardComponent } from './transfer-card/transfer-card.component';
import { PageSkeletonComponent } from '../shared/components/page-skeleton/page-skeleton.component';

export type ParamSectionKey =
  | 'application'
  | 'transfert'
  | 'profil'
  | 'compte'
  | 'apparence'
  | 'notifications'
  | 'amis'
  | 'badges'
  | 'sauvegarde';

export interface ParamSection {
  key: ParamSectionKey;
  title: string;
  icon: string;
  /** Pastille rouge : quelque chose attend le joueur. */
  alert?: number;
  /** Compteur discret : la taille de la rubrique. */
  count?: number | string;
}

/** Rubriques utiles au compte admin, qui ne joue pas. */
export const ADMIN_PARAM_SECTIONS: ParamSectionKey[] = [
  'application',
  'transfert',
  'apparence',
  'notifications',
  'profil',
  'compte',
];

/** Rubriques reservees au compte admin. */
const ADMIN_ONLY: ParamSectionKey[] = ['application', 'transfert'];

/**
 * Parametres : un menu de rubriques a gauche (en bandeau defilant sur
 * telephone), la rubrique ouverte a droite. La rubrique vit dans l'URL
 * (`?rubrique=profil`) : l'entete y mene directement, et un lien partage ou
 * un retour arriere rouvre la bonne.
 */
@Component({
  selector: 'app-parameters',
  imports: [
    PageSkeletonComponent,
    AccountCardComponent,
    ApplicationCardComponent,
    BackupCardComponent,
    BadgesCardComponent,
    FriendsComponent,
    NotificationsCardComponent,
    ProfileCardComponent,
    ThemeCardComponent,
    TransferCardComponent,
  ],
  providers: [PlayerBadgesService],
  templateUrl: './parameters.component.html',
  styleUrl: './parameters.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParametersComponent {
  private readonly playerService = inject(PlayerService);
  private readonly userService = inject(UserService);
  private readonly badgesService = inject(PlayerBadgesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly player = this.playerService.currentPlayerSig;
  readonly isAdmin = computed(() => !!this.player()?.isAdmin);
  readonly isGuest = computed(
    () =>
      !!this.userService.currentUserSig()?.isAnonymous ||
      !!this.userService.auth.currentUser?.isAnonymous,
  );
  readonly email = computed(() =>
    this.isGuest()
      ? 'Compte invité'
      : (this.userService.currentUserSig()?.email ?? ''),
  );
  readonly earnedBadges = this.badgesService.earned;

  private readonly requested = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('rubrique'))),
    { initialValue: this.route.snapshot.queryParamMap.get('rubrique') },
  );

  readonly sections = computed<ParamSection[]>(() => {
    const player = this.player();
    const admin = this.isAdmin();
    const badges = this.badgesService.badges();
    const earned = badges.filter((badge) => badge.earned).length;
    const friends = player?.friendIds?.length ?? 0;
    const requests = player?.friendRequestIds?.length ?? 0;

    // Meme ordre que Life Rise : reglages de l'application, puis le profil
    // et ses liens, enfin le compte et ses donnees.
    const all: ParamSection[] = [
      { key: 'application', title: 'Application', icon: 'bxs-cog' },
      { key: 'transfert', title: 'Transfert admin', icon: 'bx-transfer' },
      { key: 'apparence', title: 'Apparence', icon: 'bxs-palette' },
      { key: 'notifications', title: 'Notifications push', icon: 'bxs-bell' },
      { key: 'profil', title: 'Mon profil', icon: 'bxs-user-circle' },
      {
        key: 'amis',
        title: 'Amis',
        icon: 'bxs-group',
        count: friends || undefined,
        alert: requests || undefined,
      },
      {
        key: 'badges',
        title: 'Badges',
        icon: 'bxs-award',
        count: `${earned}/${badges.length}`,
      },
      { key: 'compte', title: 'Compte et sécurité', icon: 'bxs-lock-alt' },
      { key: 'sauvegarde', title: 'Sauvegarde des données', icon: 'bxs-save' },
    ];

    return all.filter((section) =>
      admin
        ? ADMIN_PARAM_SECTIONS.includes(section.key)
        : !ADMIN_ONLY.includes(section.key),
    );
  });

  readonly activeSection = computed<ParamSection>(() => {
    const sections = this.sections();
    const requested = this.requested();
    // Sans rubrique : la premiere, Application pour l'admin, Apparence
    // pour un joueur.
    return sections.find((section) => section.key === requested) ?? sections[0];
  });

  selectSection(key: ParamSectionKey): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { rubrique: key },
      replaceUrl: true,
    });
  }
}
