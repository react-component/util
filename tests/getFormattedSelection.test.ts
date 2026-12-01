import { getFormattedSelection } from '../src';
import type { SelectionRange } from '../src';

const caret = (position: number): SelectionRange => ({
  start: position,
  end: position,
});

describe('getFormattedSelection', () => {
  it.each<[string, string, number, string, number]>([
    ['unchanged text', '12', 1, '12', 1],
    ['an appended suffix', '5', 1, '5%', 1],
    ['an uppercase character typed in the middle', 'AbC', 2, 'ABC', 2],
    ['an uppercase character typed at the end', 'Ab', 2, 'AB', 2],
    ['a prepended prefix', '1', 1, '$ 1', 3],
    ['a prefix and thousands separators', '123456', 3, '$ 123,456', 6],
    ['a removed separator', '12,34', 3, '1,234', 3],
    ['a caret at the start', '1', 0, '$ 1', 0],
    ['an empty origin', '', 0, '$ ', 0],
  ])('keeps the caret with %s', (_, originStr, position, targetStr, result) => {
    expect(
      getFormattedSelection(originStr, caret(position), targetStr),
    ).toEqual(caret(result));
  });

  it.each<[string, string, number, string, number]>([
    // `$ ` typed `9` before the prefix
    ['a character typed before a prefix', '9$ ', 1, '$ 9', 3],
    // `AB-DE` typed `c` after `B`
    ['uppercase characters regrouped in pairs', 'ABc-DE', 3, 'AB-CD-E', 4],
    // `AA-AA` typed `a` after the second `A`
    ['repeated characters', 'AAa-AA', 3, 'AA-AA-A', 4],
  ])(
    'finds the characters before the caret in order when both sides change with %s',
    (_, originStr, position, targetStr, result) => {
      expect(
        getFormattedSelection(originStr, caret(position), targetStr),
      ).toEqual(caret(result));
    },
  );

  it('skips characters removed by the formatter', () => {
    expect(getFormattedSelection('AB11c-DE', caret(5), 'AB-CD-E')).toEqual(
      caret(4),
    );
  });

  it('moves the caret to the start when no character before it is left', () => {
    expect(getFormattedSelection('abc', caret(1), 'xyz')).toEqual(caret(0));
  });

  it('adjusts each edge of a selection', () => {
    expect(
      getFormattedSelection('1234', { start: 1, end: 3 }, '1,234'),
    ).toEqual({ start: 1, end: 4 });
  });

  it('does not return a selection that ends before it starts', () => {
    expect(getFormattedSelection('a-b', { start: 1, end: 2 }, 'b-a')).toEqual(
      caret(3),
    );
  });

  it('clamps offsets outside the original text', () => {
    expect(getFormattedSelection('ab', { start: -1, end: 10 }, 'AB')).toEqual({
      start: 0,
      end: 2,
    });
  });

  it('does not modify the selection', () => {
    const selection = Object.freeze(caret(1));
    getFormattedSelection('9$ ', selection, '$ 9');
    expect(selection).toEqual(caret(1));
  });
});
