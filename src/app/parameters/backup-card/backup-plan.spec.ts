import { describe, expect, it } from 'vitest';
import { buildPlayer } from '../../../testing/test-providers';
import { Review } from '../../core/interfaces/support';
import {
  ImportState,
  parseBackup,
  planImport,
  planSize,
  planSummary,
} from './backup-plan';

const state = (patch: Partial<ImportState> = {}): ImportState => ({
  player: buildPlayer({ animal: '🐶', friendIds: ['ami'] }),
  review: null,
  theme: 'system',
  ...patch,
});

const backup = {
  player: {
    username: 'Ancien',
    animal: '🦊',
    shareActivity: false,
    friendIds: ['ami', 'perdu', 'u1', 'perdu', 42],
    stats: [{ gameName: 'motus', medalsNumber: 99 }],
  },
  review: { rating: 4, comment: 'Très bon jeu entre amis' },
  preferences: { theme: 'dark' },
};

describe('parseBackup', () => {
  it('lit une sauvegarde Game Time', () => {
    expect(parseBackup(JSON.stringify(backup))).toEqual(backup);
  });

  it('refuse un fichier illisible ou sans joueur', () => {
    expect(() => parseBackup('pas du json')).toThrow('sauvegarde Game Time');
    expect(() => parseBackup('[]')).toThrow('sauvegarde Game Time');
    expect(() => parseBackup('{"player":null}')).toThrow(
      'sauvegarde Game Time',
    );
  });
});

describe('planImport', () => {
  it('sans mise a jour, ne restaure que ce qui manque', () => {
    const plan = planImport(backup, state(), false);

    expect(plan.profile).toEqual({});
    expect(plan.theme).toBeNull();
    // Aucun avis aujourd'hui : il est restaure.
    expect(plan.review).toEqual({
      rating: 4,
      comment: 'Très bon jeu entre amis',
    });
    // Ni l'ami actuel, ni soi-meme, ni les doublons, ni un identifiant faux.
    expect(plan.friendIds).toEqual(['perdu']);
    expect(plan.outdated).toBe(4);
    expect(planSize(plan)).toBe(2);
  });

  it('avec mise a jour, remplace le profil, l apparence et l avis', () => {
    const review = {
      rating: 2,
      comment: 'Ancienne version de l avis',
    } as Review;
    const plan = planImport(backup, state({ review }), true);

    expect(plan.profile).toEqual({
      animal: '🦊',
      username: 'Ancien',
      shareActivity: false,
    });
    expect(plan.theme).toBe('dark');
    expect(plan.review?.rating).toBe(4);
    expect(planSummary(plan)).toContain('3 réglage(s) du profil');
    expect(planSummary(plan)).toContain('l’apparence');
    expect(planSummary(plan)).toContain('1 demande(s) d’ami');
  });

  it('ne reprend jamais les medailles ni un avatar inconnu', () => {
    const plan = planImport(
      { player: { animal: '💣', stats: [{ medalsNumber: 999 }] } },
      state(),
      true,
    );

    expect(plan.profile).toEqual({});
    expect(planSize(plan)).toBe(0);
  });

  it('laisse au compte admin son nom, ses amis et son avis', () => {
    const plan = planImport(
      backup,
      state({ player: buildPlayer({ isAdmin: true, animal: '🐶' }) }),
      true,
    );

    expect(plan.profile).toEqual({ animal: '🦊' });
    expect(plan.review).toBeNull();
    expect(plan.friendIds).toEqual([]);
  });

  it('ignore un avis trop court', () => {
    const plan = planImport(
      { player: {}, review: { rating: 5, comment: 'Top' } },
      state(),
      true,
    );

    expect(plan.review).toBeNull();
  });
});
