import { describe, expect, it } from 'vitest';
import { buildPlayer } from '../../testing/test-providers';
import {
  ACHIEVEMENTS,
  achievementSummary,
  achievementView,
  achievementViews,
  formatGoal,
  masteryTierReached,
} from './achievements';

const def = (key: string) => ACHIEVEMENTS.find((item) => item.key === key)!;

describe('succes', () => {
  it('suit chaque compteur de la fiche joueur', () => {
    const player = buildPlayer({
      stats: [
        { gameName: 'motus', medalsNumber: 30 },
        { gameName: 'drapeaux', medalsNumber: 0 },
      ],
      gamesPlayed: 11,
      friendIds: ['a', 'b'],
      progress: {
        perfectGames: 2,
        multiplayerGames: 6,
        bestStreak: 8,
      },
    });
    const current = Object.fromEntries(
      achievementViews(player).map((view) => [view.key, view.current]),
    );

    expect(current['maitrise-motus']).toBe(30);
    expect(current['maitrise-drapeaux']).toBe(0);
    expect(current['collection']).toBe(30);
    expect(current['parties']).toBe(11);
    expect(current['polyvalence']).toBe(1);
    expect(current['sans-faute']).toBe(2);
    expect(current['regularite']).toBe(8);
    expect(current['multijoueur']).toBe(6);
    expect(current['amis']).toBe(2);
  });

  it('tolere une fiche sans compteurs', () => {
    const player = buildPlayer({
      stats: undefined as never,
      friendIds: undefined,
      gamesPlayed: undefined,
      progress: undefined,
    });

    expect(achievementViews(player).every((view) => view.current === 0)).toBe(
      true,
    );
  });

  it('mesure l avancee entre deux paliers', () => {
    const view = achievementView(
      def('maitrise-motus'),
      buildPlayer({ stats: [{ gameName: 'motus', medalsNumber: 50 }] }),
    );

    expect(view.level).toBe(1);
    expect(view.next?.key).toBe('argent');
    expect(view.progress).toBe(((50 - 25) / (100 - 25)) * 100);
    expect(view.goalText).toBe('Gagner 100 manches de Motus');
  });

  it('termine un succes au dernier palier', () => {
    const view = achievementView(
      def('polyvalence'),
      buildPlayer({
        stats: ['drapeaux', 'marques', 'motus', 'anagrammes', 'elements'].map(
          (gameName) => ({ gameName, medalsNumber: 1 }),
        ),
      }),
    );

    expect(view.completed).toBe(true);
    expect(view.next).toBeNull();
    expect(view.progress).toBe(100);
    expect(view.tiers.length).toBe(3);
  });

  it('resume points et paliers', () => {
    const summary = achievementSummary(
      achievementViews(buildPlayer({ friendIds: ['a'] })),
    );

    // Un ami, et des medailles dans trois jeux : deux paliers bronze.
    expect(summary.points).toBe(20);
    expect(summary.unlockedTiers).toBe(2);
    expect(summary.completed).toBe(0);
    expect(summary.maxPoints).toBeGreaterThan(summary.points);
  });

  it('formate les grands nombres', () => {
    expect(formatGoal(def('collection'), 10000)).toBe(
      `Réunir ${(10000).toLocaleString('fr-FR')} médailles, tous jeux confondus`,
    );
  });

  it('repere le palier de maitrise franchi par une medaille', () => {
    expect(masteryTierReached('motus', 100)?.tier.key).toBe('argent');
    expect(masteryTierReached('motus', 99)).toBeNull();
    expect(masteryTierReached('inconnu', 25)).toBeNull();
  });
});
