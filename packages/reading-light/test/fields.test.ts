import { describe, expect, it } from 'vitest';
import type { Placed } from '../src/engine/rhythm';
import { locate } from '../src/fields';

const line = (texts: string[], y = 0.1): Placed[] =>
  texts.map((text, i) => ({ box: { x: 0.1 + i * 0.12, y, w: 0.1, h: 0.02 }, text, line: 0, block: 0 }));

describe('locate', () => {
  const words = [...line(['Invoice', 'INV-20417', 'Total:', '$513.11']), ...line(['Due', '04/10/2026', 'Qty', '1', '1'], 0.2)];

  it('uses the box when there is one', () => {
    const box = { x: 0.5, y: 0.5, w: 0.1, h: 0.02 };
    expect(locate({ id: 'a', value: 'anything', box }, words)).toEqual([box]);
  });

  it('matches the value against word text, ignoring case and punctuation', () => {
    expect(locate({ id: 'a', value: '513.11', target: undefined }, words)).toEqual([words[3]!.box]);
    expect(locate({ id: 'a', value: 'inv20417' }, words)).toEqual([words[1]!.box]);
  });

  it('matches values of several words, in order', () => {
    expect(locate({ id: 'a', value: 'Total: $513.11' }, words)).toEqual([words[2]!.box, words[3]!.box]);
    expect(locate({ id: 'a', value: '$513.11 Total' }, words)).toBeNull();
  });

  it('does not guess when a value appears more than once', () => {
    expect(locate({ id: 'a', value: '1' }, words)).toBeNull();
  });

  it('returns nothing when there is no text to match', () => {
    const plain = words.map(({ text: _t, ...q }) => q);
    expect(locate({ id: 'a', value: '513.11' }, plain)).toBeNull();
    expect(locate({ id: 'a', value: '  ' }, words)).toBeNull();
  });
});
