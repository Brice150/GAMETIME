import { EnvironmentProviders, Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appTestProviders,
  buildPlayer,
  overrideProvider as override,
} from '../../testing/test-providers';
import { Player } from '../core/interfaces/player';
import { PlayerService } from '../core/services/player.service';
import { SupportService } from '../core/services/support.service';
import { ParametersComponent } from './parameters.component';

/** La rubrique demandee dans l'URL, comme l'entete la pose. */
const atSection = (rubrique: string | null): Provider => ({
  provide: ActivatedRoute,
  useValue: {
    queryParamMap: of(convertToParamMap(rubrique ? { rubrique } : {})),
    snapshot: {
      queryParamMap: convertToParamMap(rubrique ? { rubrique } : {}),
    },
  },
});

describe('ParametersComponent', () => {
  let fixture: ComponentFixture<ParametersComponent>;

  async function build(
    extra: (Provider | EnvironmentProviders)[] = [],
    player?: Player,
  ): Promise<ParametersComponent> {
    await TestBed.configureTestingModule({
      imports: [ParametersComponent],
      providers: appTestProviders(extra),
    }).compileComponents();

    if (player) {
      TestBed.inject(PlayerService).currentPlayerSig.set(player);
    }
    fixture = TestBed.createComponent(ParametersComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const element = () => fixture.nativeElement as HTMLElement;
  const navLabels = () =>
    [...element().querySelectorAll('.settings-item .settings-label')].map(
      (label) => label.textContent?.trim(),
    );

  afterEach(() => TestBed.resetTestingModule());

  it('range les rubriques d un joueur dans l ordre de Life Rise', async () => {
    await build();

    expect(navLabels()).toEqual([
      'Mon profil',
      'Compte et sécurité',
      'Apparence',
      'Notifications push',
      'Amis',
      'Badges',
      'Sauvegarde des données',
    ]);
  });

  it('ouvre Mon profil par defaut pour un joueur', async () => {
    const component = await build();

    expect(component.activeSection().key).toBe('profil');
    expect(element().querySelector('app-profile-card')).toBeTruthy();
  });

  it('donne a l admin ses rubriques, sans amis, badges ni sauvegarde', async () => {
    const component = await build(
      [],
      buildPlayer({ isAdmin: true, username: 'Admin' }),
    );

    expect(navLabels()).toEqual([
      'Application',
      'Transfert admin',
      'Mon profil',
      'Compte et sécurité',
      'Apparence',
      'Notifications push',
    ]);
    expect(component.activeSection().key).toBe('application');
    expect(element().textContent).toContain('Administrateur');
  });

  it('ouvre la rubrique demandee dans l URL', async () => {
    const component = await build([atSection('amis')]);

    expect(component.activeSection().key).toBe('amis');
    expect(element().querySelector('app-friends')).toBeTruthy();
  });

  it('ignore une rubrique reservee a l admin pour un joueur', async () => {
    const component = await build([atSection('transfert')]);

    expect(component.activeSection().key).toBe('profil');
  });

  it('change de rubrique en remplacant l URL', async () => {
    const component = await build();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);

    component.selectSection('badges');

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { rubrique: 'badges' },
      replaceUrl: true,
    });
  });

  it('signale les demandes d ami et compte les amis', async () => {
    const component = await build(
      [],
      buildPlayer({ friendIds: ['a', 'b', 'c'], friendRequestIds: ['d'] }),
    );

    const friends = component.sections().find((item) => item.key === 'amis');
    expect(friends).toMatchObject({ count: 3, alert: 1 });
    expect(element().querySelector('.settings-alert')?.textContent).toContain(
      '1',
    );
  });

  it('affiche les badges obtenus sur la carte d identite', async () => {
    const component = await build(
      [
        override(SupportService, {
          myReview: () => of({ rating: 5, comment: 'Super jeu !' }),
          myTickets: () => of([]),
        }),
      ],
      buildPlayer({
        stats: [
          { gameName: 'motus', medalsNumber: 2, lastSuccessRetrieved: 0 },
        ],
      }),
    );

    expect(component.earnedBadges().map((badge) => badge.key)).toEqual([
      'champion',
      'reviewer',
    ]);
    expect(
      component.sections().find((item) => item.key === 'badges')?.count,
    ).toBe('2/4');
    expect(element().querySelector('.identity')?.textContent).toContain(
      'Évaluateur',
    );
  });
});
