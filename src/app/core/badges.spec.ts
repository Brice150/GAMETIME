import { describe, expect, it } from 'vitest';
import { BADGES, badgesOf, earnedBadges } from './badges';

describe('badges', () => {
  it('suit l ordre de la rubrique, la contribution en dernier', () => {
    expect(BADGES.map((badge) => badge.key)).toEqual([
      'champion',
      'sociable',
      'reviewer',
      'contributor',
    ]);
  });

  it('decrit chaque badge au singulier ou au pluriel', () => {
    const [champion, sociable, reviewer, contributor] = badgesOf({
      champion: 3,
      sociable: 1,
      contributor: -2,
    });

    expect(champion).toMatchObject({ earned: true, detail: '3 médailles' });
    expect(sociable).toMatchObject({ earned: true, detail: '1 ami' });
    expect(reviewer).toMatchObject({ earned: false, detail: 'À obtenir' });
    expect(contributor).toMatchObject({ earned: false, count: 0 });
  });

  it('ne garde que les badges obtenus', () => {
    expect(earnedBadges({ reviewer: 1 }).map((badge) => badge.key)).toEqual([
      'reviewer',
    ]);
    expect(earnedBadges({})).toEqual([]);
  });
});
