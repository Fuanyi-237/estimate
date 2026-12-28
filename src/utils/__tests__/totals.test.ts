import { calcSubtotal, calcTotals, lineAmount } from '../totals';
import type { LineItem } from '../../types';

function item(overrides: Partial<LineItem>): LineItem {
  return {
    id: 1,
    documentId: 1,
    name: 'Item',
    qty: 1,
    unitId: 1,
    unitName: 'unit',
    unitPrice: 100,
    discount: 0,
    ...overrides,
  };
}

describe('lineAmount', () => {
  it('computes qty * unitPrice without discount', () => {
    expect(lineAmount(item({ qty: 3, unitPrice: 50 }))).toBe(150);
  });

  it('applies per-line discount percent', () => {
    expect(lineAmount(item({ qty: 2, unitPrice: 100, discount: 10 }))).toBe(180);
  });

  it('clamps discount above 100 to zero amount', () => {
    expect(lineAmount(item({ qty: 1, unitPrice: 100, discount: 150 }))).toBe(0);
  });

  it('clamps negative discount to zero', () => {
    expect(lineAmount(item({ qty: 1, unitPrice: 100, discount: -20 }))).toBe(100);
  });

  it('treats missing discount as 0', () => {
    const i = item({ qty: 1, unitPrice: 100 });
    delete i.discount;
    expect(lineAmount(i)).toBe(100);
  });
});

describe('calcSubtotal', () => {
  it('sums discounted line amounts', () => {
    const items = [
      item({ id: 1, qty: 1, unitPrice: 100 }),
      item({ id: 2, qty: 1, unitPrice: 100, discount: 50 }),
    ];
    expect(calcSubtotal(items)).toBe(150);
  });
});

describe('calcTotals', () => {
  it('applies document discount then tax on the remainder', () => {
    const items = [item({ qty: 1, unitPrice: 1000 })];
    // subtotal 1000, discount 10% -> 900, tax 20% -> 180, total 1080
    const t = calcTotals(items, 20, 10);
    expect(t.subtotal).toBe(1000);
    expect(t.discount).toBe(100);
    expect(t.taxable).toBe(900);
    expect(t.tax).toBe(180);
    expect(t.total).toBe(1080);
  });

  it('never produces negative taxable when discount exceeds subtotal', () => {
    const items = [item({ qty: 1, unitPrice: 100 })];
    const t = calcTotals(items, 0, 150);
    expect(t.taxable).toBe(0);
    expect(t.tax).toBe(0);
    expect(t.total).toBe(0);
  });
});
