import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { Customer, Document, Letterhead, LetterheadTemplate, LineItem } from '../types';
import { calcTotals, lineAmount } from './totals';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "-apple-system, Segoe UI, Roboto, Arial, sans-serif";

function logoImg(logo: string | null | undefined, maxHeight: number): string {
  if (!logo) return '';
  return `<img src="${logo}" style="max-height: ${maxHeight}px; max-width: 180px; object-fit: contain;" />`;
}

function contactLine(lh: Letterhead | null): string {
  if (!lh) return '';
  return [lh.phone, lh.email, lh.address].filter(Boolean).map((l) => esc(l as string)).join(' &nbsp;·&nbsp; ');
}

function headerHtml(lh: Letterhead | null, doc: Document): string {
  if (!lh) {
    return `<h1>${doc.type === 'quote' ? 'Quote' : 'Invoice'} ${esc(doc.number)}</h1>
      <div class="muted">Date: ${esc(new Date(doc.createdAt).toLocaleString())}</div>`;
  }

  const accent = lh.accentColor || '#1e3a8a';
  const name = lh.businessName || lh.name;
  const title = `${doc.type === 'quote' ? 'Quote' : 'Invoice'} ${esc(doc.number)}`;
  const dateLine = `Date: ${esc(new Date(doc.createdAt).toLocaleString())}`;

  switch (lh.template as LetterheadTemplate) {
    case 'modern':
      return `
        <div style="border-top: 6px solid ${accent}; padding-top: 14px;">
          <div class="row" style="align-items: flex-start;">
            <div>
              ${logoImg(lh.logo, 44)}
              <div style="font-size: 20px; font-weight: 800; color: ${accent}; letter-spacing: 0.5px;">${esc(name)}</div>
              ${lh.tagline ? `<div class="muted" style="font-style: italic;">${esc(lh.tagline)}</div>` : ''}
              <div class="muted">${contactLine(lh)}</div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 24px; font-weight: 800; color: ${accent};">${doc.type === 'quote' ? 'QUOTE' : 'INVOICE'}</div>
              <div style="font-size: 13px; color: #555;">${esc(doc.number)}</div>
            </div>
          </div>
          <div class="muted" style="margin-top: 10px;">${dateLine}</div>
        </div>`;

    case 'minimal':
      return `
        <div class="row" style="align-items: flex-start; border-bottom: 1px solid #111; padding-bottom: 10px;">
          <div>
            ${logoImg(lh.logo, 40)}
            <div style="font-size: 15px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px;">${esc(name)}</div>
            ${lh.tagline ? `<div class="muted">${esc(lh.tagline)}</div>` : ''}
          </div>
          <div style="text-align: right;">
            <div class="muted">${contactLine(lh)}</div>
          </div>
        </div>
        <h1 style="margin-top: 18px; font-size: 20px;">${title}</h1>
        <div class="muted">${dateLine}</div>`;

    case 'elegant':
      return `
        <div style="text-align: center; font-family: ${SERIF};">
          ${logoImg(lh.logo, 52)}
          <div style="font-size: 24px; font-weight: 400; letter-spacing: 3px; text-transform: uppercase;">${esc(name)}</div>
          ${lh.tagline ? `<div class="muted" style="font-style: italic;">${esc(lh.tagline)}</div>` : ''}
          <div class="muted" style="margin-top: 4px;">${contactLine(lh)}</div>
          <div style="border-top: 1px solid ${accent}; margin: 12px auto 0; width: 60%;"></div>
          <div style="border-bottom: 1px solid ${accent}; margin-top: 2px; width: 60%;"></div>
        </div>
        <div style="text-align: center; margin-top: 16px;">
          <div style="font-family: ${SERIF}; font-size: 18px; letter-spacing: 2px; text-transform: uppercase;">${doc.type === 'quote' ? 'Quote' : 'Invoice'}</div>
          <div class="muted">${esc(doc.number)} &nbsp;·&nbsp; ${dateLine}</div>
        </div>`;

    case 'classic':
    default:
      return `
        <div style="text-align: center;">
          ${logoImg(lh.logo, 56)}
          <div style="font-size: 20px; font-weight: 700;">${esc(name)}</div>
          ${lh.tagline ? `<div class="muted" style="font-style: italic;">${esc(lh.tagline)}</div>` : ''}
          <div class="muted">${contactLine(lh)}</div>
          <div style="border-top: 2px solid ${accent}; margin: 12px auto 0; width: 100%;"></div>
          <div style="border-bottom: 1px solid ${accent}; margin-top: 2px; width: 100%;"></div>
        </div>
        <div style="text-align: center; margin-top: 14px;">
          <h1 style="margin: 0; font-size: 20px;">${title}</h1>
          <div class="muted">${dateLine}</div>
        </div>`;
  }
}

export async function exportDocumentPdf(
  doc: Document,
  items: LineItem[],
  extras: { letterhead?: Letterhead | null; customer?: Customer | null } = {}
): Promise<void> {
  const totals = calcTotals(items, doc.taxRate, doc.discountRate);
  const lh = extras.letterhead ?? null;
  const customer = extras.customer ?? null;

  const customerLines = [
    customer?.phone ? `Phone: ${customer.phone}` : null,
    customer?.email ? `Email: ${customer.email}` : null,
  ]
    .filter(Boolean)
    .map((l) => `<div class="muted">${esc(l as string)}</div>`)
    .join('');

  const footerName = lh?.businessName || lh?.name || '';
  const footerHtml = `
    <div style="position: fixed; bottom: 0; left: 24px; right: 24px;
      font-family: ${SANS}; font-size: 9px; color: #888;
      display: flex; justify-content: space-between; border-top: 1px solid #e5e7eb; padding-top: 6px;">
      <span>${esc(footerName)}</span>
      <span>${esc(doc.number)} · ${esc(doc.type === 'quote' ? 'Quote' : 'Invoice')}</span>
    </div>`;

  const html = `
  <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <style>
        body { font-family: ${SANS}; padding: 24px; color: #111; }
        .row { display: flex; justify-content: space-between; align-items: baseline; }
        h1 { margin: 0 0 6px 0; font-size: 22px; }
        .muted { color: #555; font-size: 12px; }
        table { width: 100%; border-collapse: collapse; margin-top: 16px; }
        th, td { border: 1px solid #e5e7eb; padding: 10px 8px; font-size: 12px; }
        th { text-align: left; background: #f8fafc; }
        td.num { text-align: right; }
        .totals { margin-top: 16px; width: 280px; margin-left: auto; }
        .totals td { border: none; padding: 6px; }
        .grand { font-weight: 700; font-size: 14px; }
      </style>
    </head>
    <body>
      ${footerHtml}
      ${headerHtml(lh, doc)}

      <div class="muted" style="margin-top: 10px;">
        Customer: ${esc(doc.customerName || customer?.name || '—')}
        ${customerLines}
      </div>
      ${doc.type === 'invoice' && doc.dueDate ? `<div class="muted" style="margin-top: 4px;">Due date: ${esc(doc.dueDate)}</div>` : ''}
      ${doc.type === 'quote' && doc.validUntil ? `<div class="muted" style="margin-top: 4px;">Valid until: ${esc(doc.validUntil)}</div>` : ''}
      ${doc.type === 'invoice' && doc.paid ? `<div class="muted" style="margin-top: 4px; font-weight: 700;">PAID</div>` : ''}

      <table>
        <thead>
          <tr>
            <th style="width: 36%">Item</th>
            <th style="width: 8%">Qty</th>
            <th style="width: 11%">Unit</th>
            <th style="width: 15%" class="num">Unit Price</th>
            <th style="width: 8%" class="num">Disc %</th>
            <th style="width: 22%" class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map(
              (i) => `
            <tr>
              <td>${esc(i.name)}${i.category ? `<div class="muted">${esc(i.category)}</div>` : ''}</td>
              <td class="num">${i.qty}</td>
              <td>${esc(i.unitName)}</td>
              <td class="num">${i.unitPrice}</td>
              <td class="num">${i.discount ? `${i.discount}%` : ''}</td>
              <td class="num">${lineAmount(i).toFixed(2)}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>

      <table class="totals">
        <tr><td>Subtotal</td><td class="num">${totals.subtotal.toFixed(2)} ${esc(doc.currency)}</td></tr>
        <tr><td>Discount (${doc.discountRate}%)</td><td class="num">-${totals.discount.toFixed(2)} ${esc(doc.currency)}</td></tr>
        <tr><td>Tax (${doc.taxRate}%)</td><td class="num">${totals.tax.toFixed(2)} ${esc(doc.currency)}</td></tr>
        <tr><td class="grand">Total</td><td class="num grand">${totals.total.toFixed(2)} ${esc(doc.currency)}</td></tr>
        ${doc.paid ? '<tr><td>Status</td><td class="num grand">PAID</td></tr>' : ''}
      </table>

      ${doc.notes ? `<p class="muted">Notes: ${esc(doc.notes)}</p>` : ''}
    </body>
  </html>`;

  const file = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri);
  }
}
