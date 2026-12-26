import { getDecimal } from '../src';

describe('getDecimal', () => {
  it.each([
    [0, 0],
    [42, 0],
    [-1.25, 2],
    [0.000001, 6],
    [1e-8, 8],
    [-1.25e-7, 9],
    [1.25e21, 0],
    [1e-101, 101],
    [Number.MIN_VALUE, 324],
  ])('counts the decimal places in %s', (value, expected) => {
    expect(getDecimal(value)).toBe(expected);
  });
});
