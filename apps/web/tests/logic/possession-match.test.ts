import { describe, it, expect } from 'vitest';
import {
  answerMatches,
  candidatesForName,
  candidatesForRiddle,
  levenshteinAtMost1,
  normalise,
} from '../../src/logic/possession-match';
import type { Riddle } from '../../src/logic/possession-bank';

function riddle(primaryAnswer: string, alternatives: readonly string[] = []): Riddle {
  return { id: 'E1', tier: 'easy', category: 'night', primaryAnswer, alternatives, text: 'x' };
}

function verdict(reply: string, primary: string, alternatives: readonly string[] = []) {
  return answerMatches(reply, candidatesForRiddle(riddle(primary, alternatives)));
}

describe('normalise (Requirement 5.1)', () => {
  it('lowercases and drops a leading article', () => {
    expect(normalise('The Ghost')).toBe('ghost');
    expect(normalise('an owl')).toBe('owl');
    expect(normalise('A  Bat')).toBe('bat');
  });

  it('keeps a lone article as the answer', () => {
    expect(normalise('the')).toBe('the');
  });

  it('strips hyphens and apostrophes', () => {
    expect(normalise("Jack-o'-lantern")).toBe('jackolantern');
  });
});

describe('answerMatches: articles, hyphens, apostrophes (5.1)', () => {
  it('ignores a leading article in the reply', () => {
    expect(verdict('the witch', 'witch')).toBe('exact');
  });

  it("matches Jack-o'-lantern however it is typed", () => {
    for (const reply of ["Jack-o'-lantern", 'jack o lantern', 'JACKOLANTERN', "the jack-o'-lantern"]) {
      expect(verdict(reply, "jack-o'-lantern")).toBe('exact');
    }
  });
});

describe('answerMatches: plurals and alternatives (5.1)', () => {
  it('accepts primary plus s and es', () => {
    expect(verdict('ghosts', 'ghost')).toBe('exact');
    expect(verdict('witches', 'witch')).toBe('exact');
  });

  it('accepts an alternative', () => {
    expect(verdict('tomb', 'grave', ['tomb'])).toBe('exact');
  });

  it('does not pluralise alternatives', () => {
    expect(verdict('tombs', 'grave', ['tomb'])).toBe('none');
  });

  it('a demon name has a single candidate and no plural form', () => {
    expect(candidatesForName('Azazel')).toHaveLength(1);
    expect(answerMatches('Azazel', candidatesForName('Azazel'))).toBe('exact');
  });
});

describe('answerMatches: typo rule (5.3, 5.5)', () => {
  it('a neighbour swap is two edits and does not match', () => {
    expect(verdict('wicth', 'witch')).toBe('none');
  });

  it('one substitution, insertion or deletion matches a 5-letter source', () => {
    expect(verdict('ghast', 'ghost')).toBe('typo');
    expect(verdict('ghoost', 'ghost')).toBe('typo');
    expect(verdict('ghos', 'ghost')).toBe('typo');
  });

  it('two edits on a 5-letter source do not match', () => {
    expect(verdict('gxoxt', 'ghost')).toBe('none');
  });

  it('a 4-letter source allows no typo', () => {
    expect(verdict('moan', 'moon')).toBe('none');
    expect(verdict('moo', 'moon')).toBe('none');
    expect(verdict('moons', 'moon')).toBe('exact');
  });

  it('the same slip is forgiven once the source has 5 letters', () => {
    expect(verdict('mooon', 'moon')).toBe('none');
    expect(verdict('crapt', 'crypt')).toBe('typo');
  });

  it('an exact hit is reported as exact, not typo', () => {
    expect(verdict('ghost', 'ghost')).toBe('exact');
  });
});

describe('answerMatches: empty replies (5.4)', () => {
  it('empty, blank and punctuation-only replies never match', () => {
    for (const reply of ['', '   ', '...', "-'-", '?!', '123', 'the ...']) {
      expect(verdict(reply, 'ghost')).toBe('none');
    }
  });

  it('an empty reply does not typo-match a 1-letter candidate', () => {
    expect(answerMatches('', [{ normalised: 'a', sourceLetters: 5 }])).toBe('none');
  });
});

describe('levenshteinAtMost1', () => {
  it('accepts distance 0 and 1', () => {
    expect(levenshteinAtMost1('abc', 'abc')).toBe(true);
    expect(levenshteinAtMost1('abc', 'abd')).toBe(true);
    expect(levenshteinAtMost1('abc', 'ab')).toBe(true);
    expect(levenshteinAtMost1('bc', 'abc')).toBe(true);
  });

  it('rejects distance 2 and length gaps', () => {
    expect(levenshteinAtMost1('abc', 'acb')).toBe(false);
    expect(levenshteinAtMost1('abc', 'a')).toBe(false);
  });
});
