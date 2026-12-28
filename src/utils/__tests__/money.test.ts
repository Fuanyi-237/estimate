import { formatMoney, toNumber } from '../money';

describe('toNumber', () => {
  it('parses plain numbers', () => {
    expect(toNumber('42')).toBe(42);
    expect(toNumber('3.14')).toBeCloseTo(3.14);
    expect(toNumber('-5')).toBe(-5);
  });

  it('parses comma decimals', () => {
    expect(toNumber('12,5')).toBe(12.5);
  });

  it('strips whitespace and thousand separators', () => {
    expect(toNumber('1 234,56')).toBe(1234.56);
    expect(toNumber('  10  ')).toBe(10);
  });

  it('returns fallback for invalid input', () => {
    expect(toNumber('abc', 7)).toBe(7);
    expect(toNumber('', 3)).toBe(3);
  });
});

describe('formatMoney', () => {
  it('appends the currency code', () => {
    expect(formatMoney(100, 'XAF')).toMatch(/100.*XAF/);
  });

  it('rounds to at most 2 decimals', () => {
    expect(formatMoney(10.999, 'USD')).toMatch(/11(\.0+)?\s*USD/);
  });
});
