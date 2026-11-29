import { describe, it, expect } from 'vitest';
import { encode } from '@screech/core';
import { LEVEL_SETTINGS } from '../../src/logic/possession-levels';
import { RIDDLE_BANK, riddlesByTier, type Category } from '../../src/logic/possession-bank';

describe('LEVEL_SETTINGS (Requirement 3.1)', () => {
  it('has exactly the three levels', () => {
    expect(Object.keys(LEVEL_SETTINGS).sort()).toEqual(['adept', 'nightmare', 'novice']);
  });

  it('novice row', () => {
    expect(LEVEL_SETTINGS.novice).toEqual({
      tierPattern: ['easy', 'easy', 'medium'],
      screechLimit: 5,
      hintPlan: [
        { afterWrongAnswers: 1, kind: 'first-letter' },
        { afterWrongAnswers: 2, kind: 'pattern' },
      ],
      strikeLimit: 3,
      nameMinLetters: 4,
      nameMaxLetters: 4,
      fragmentDisplay: 'positioned',
    });
  });

  it('adept row', () => {
    expect(LEVEL_SETTINGS.adept).toEqual({
      tierPattern: ['easy', 'medium', 'hard'],
      screechLimit: 4,
      hintPlan: [{ afterWrongAnswers: 2, kind: 'pattern' }],
      strikeLimit: 3,
      nameMinLetters: 5,
      nameMaxLetters: 6,
      fragmentDisplay: 'reveal-order',
    });
  });

  it('nightmare row', () => {
    expect(LEVEL_SETTINGS.nightmare).toEqual({
      tierPattern: ['medium', 'hard', 'hard'],
      screechLimit: 3,
      hintPlan: [],
      strikeLimit: 2,
      nameMinLetters: 7,
      nameMaxLetters: null,
      fragmentDisplay: 'reveal-order',
    });
  });
});

describe('RIDDLE_BANK (Requirement 4)', () => {
  it('has 60 riddles split 25/20/15 by tier (4.2)', () => {
    expect(RIDDLE_BANK).toHaveLength(60);
    expect(riddlesByTier('easy')).toHaveLength(25);
    expect(riddlesByTier('medium')).toHaveLength(20);
    expect(riddlesByTier('hard')).toHaveLength(15);
  });

  it('uses IDs E1..E25, M1..M20, H1..H15 in order (4.2)', () => {
    const expected = [
      ...Array.from({ length: 25 }, (_, i) => `E${i + 1}`),
      ...Array.from({ length: 20 }, (_, i) => `M${i + 1}`),
      ...Array.from({ length: 15 }, (_, i) => `H${i + 1}`),
    ];
    expect(RIDDLE_BANK.map((x) => x.id)).toEqual(expected);
  });

  it('matches each ID prefix to its tier (4.2)', () => {
    for (const x of RIDDLE_BANK) {
      const expected = x.id.startsWith('E') ? 'easy' : x.id.startsWith('M') ? 'medium' : 'hard';
      expect(x.tier).toBe(expected);
    }
  });

  it.each(['easy', 'medium', 'hard'] as const)('%s tier has at least 6 categories (4.7)', (tier) => {
    const categories = new Set<Category>(riddlesByTier(tier).map((x) => x.category));
    expect(categories.size).toBeGreaterThanOrEqual(6);
  });

  it('longest Riddle_Packet is 68 bytes, from H8 (Appendix A check, 20.2)', () => {
    const sizes = RIDDLE_BANK.map((x) => {
      const packet = encode({ type: 'text', text: x.text });
      if (!packet.ok) throw new Error(`${x.id} does not encode: ${packet.error.message}`);
      return { id: x.id, bytes: packet.value.length };
    });
    const max = Math.max(...sizes.map((s) => s.bytes));
    expect(max).toBe(68);
    expect(sizes.filter((s) => s.bytes === max).map((s) => s.id)).toEqual(['H8']);
  });
});
