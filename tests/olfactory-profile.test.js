import { describe, it, expect } from 'vitest';

// algo.js attaches to LPF on a root object. In vitest there's no window, so load it against globalThis.
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.LPF = globalThis.LPF || {};
await import('../js/lang-fa.js');
await import('../js/algo.js');
const A = globalThis.LPF.algo;
const FA = globalThis.LPF.fa;

describe('olfactoryProfile + moodScore (Phase 2)', () => {
  it('builds a 7-axis vector from accords weighted by percent', () => {
    // A perfume that is 100% amber + 80% vanilla should be strongly warm + oriental + sweet.
    const p = {
      id: 'amber-vanilla', name: 'Amber Vanilla', brand: 'Test',
      family: 'Oriental Vanilla',
      accords: [
        { nameEn: 'amber', nameFa: 'کهربایی', percent: 100 },
        { nameEn: 'vanilla', nameFa: 'وانیل', percent: 80 },
      ],
      top: [], heart: [], base: [],
    };
    A.prepare(p, FA);
    const v = p._prof.vec;
    expect(v.warmth).toBeGreaterThan(2);    // amber(2×1.0) + vanilla(1×0.8) + family oriental(+0.5) ≈ 3.3
    expect(v.oriental).toBeGreaterThan(2);  // amber(2×1.0) + vanilla(1×0.8) + family oriental(+1) ≈ 3.8
    expect(v.sweet).toBeGreaterThan(1);     // amber(1×1.0) + vanilla(2×0.8) ≈ 2.6
  });

  it('scores a citrus perfume highest for the "fresh" and "calm" moods, amber for "warm-night"', () => {
    const citrus = A.prepare({ id: 'citrus', name: 'Citrus Splash', brand: 'T', family: 'Citrus',
      accords: [{ nameEn: 'citrus', percent: 100 }, { nameEn: 'fresh', percent: 60 }], top: [], heart: [], base: [] }, FA);
    const amber = A.prepare({ id: 'amber', name: 'Amber Oud', brand: 'T', family: 'Oriental Vanilla',
      accords: [{ nameEn: 'amber', percent: 100 }, { nameEn: 'oud', percent: 70 }, { nameEn: 'warm spicy', percent: 50 }], top: [], heart: [], base: [] }, FA);

    // Citrus should fit "fresh" + "calm" better than amber does.
    expect(A.moodScore(citrus, 'fresh')).toBeGreaterThan(A.moodScore(amber, 'fresh'));
    expect(A.moodScore(citrus, 'calm')).toBeGreaterThan(A.moodScore(amber, 'calm'));
    // Amber should fit "warm-night" far better than citrus does.
    expect(A.moodScore(amber, 'warm-night')).toBeGreaterThan(A.moodScore(citrus, 'warm-night'));
    // And the absolute fit for the matching perfume should be high.
    expect(A.moodScore(amber, 'warm-night')).toBeGreaterThan(0.6);
    expect(A.moodScore(citrus, 'fresh')).toBeGreaterThan(0.6);
  });

  it('returns a score in [0, 1] and 0 for an unknown mood key', () => {
    const p = A.prepare({ id: 'x', name: 'X', brand: 'T', family: 'Woody',
      accords: [{ nameEn: 'woody', percent: 100 }], top: [], heart: [], base: [] }, FA);
    const s = A.moodScore(p, 'formal');
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(1);
    expect(A.moodScore(p, 'nonexistent-mood')).toBe(0);
  });

  it('maps Fragrantica families to the smaller Larsi famGroup set', () => {
    expect(A.olfactoryProfile({ family: 'Oriental Vanilla', accords: [] }).famGroup).toBe('Oriental');
    expect(A.olfactoryProfile({ family: 'Woody Aromatic', accords: [] }).famGroup).toBe('Woody');
    expect(A.olfactoryProfile({ family: 'Citrus', accords: [] }).famGroup).toBe('Fresh');
    expect(A.olfactoryProfile({ family: 'Floral Fruity', accords: [] }).famGroup).toBe('Floral');
  });

  it('derives season scores that put a warm oriental in winter and a citrus in summer', () => {
    const warm = A.olfactoryProfile({ family: 'Oriental Vanilla',
      accords: [{ nameEn: 'amber', percent: 100 }, { nameEn: 'vanilla', percent: 80 }] });
    const citrus = A.olfactoryProfile({ family: 'Citrus',
      accords: [{ nameEn: 'citrus', percent: 100 }] });
    expect(warm.seasonScore.winter).toBeGreaterThan(warm.seasonScore.summer);
    expect(citrus.seasonScore.summer).toBeGreaterThan(citrus.seasonScore.winter);
  });
});
