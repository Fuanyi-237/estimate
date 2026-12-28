import type { LineItem } from '../types';

export function lineAmount(item: LineItem): number {
  const discount = Math.min(100, Math.max(0, item.discount ?? 0));
  return item.qty * item.unitPrice * (1 - discount / 100);
}

export function calcSubtotal(items: LineItem[]): number {
  return items.reduce((sum, i) => sum + lineAmount(i), 0);
}

export function calcTotals(items: LineItem[], taxRate: number, discountRate: number) {
  const subtotal = calcSubtotal(items);
  const discount = subtotal * (discountRate / 100);
  const taxable = Math.max(0, subtotal - discount);
  const tax = taxable * (taxRate / 100);
  const total = taxable + tax;
  return { subtotal, discount, taxable, tax, total };
}
