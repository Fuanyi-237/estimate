import type * as SQLite from 'expo-sqlite';
import { getDb } from './db';
import type {
  BusinessProfile,
  Customer,
  Document,
  DocumentType,
  Letterhead,
  LineItem,
  Unit,
} from '../types';

function toIsoNow(): string {
  return new Date().toISOString();
}

export async function listUnits(): Promise<Unit[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; name: string; is_default: number }>(
    'SELECT id, name, is_default FROM units ORDER BY is_default DESC, name ASC'
  );
  return rows.map((r) => ({ id: r.id, name: r.name, isDefault: !!r.is_default }));
}

export async function addUnit(name: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT INTO units (name, is_default) VALUES (?, 0)', [name.trim()]);
}

export async function deleteUnit(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM units WHERE id = ? AND is_default = 0', [id]);
}

export async function listCustomers(): Promise<Customer[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Customer>('SELECT id, name, phone, email FROM customers ORDER BY name ASC');
  return rows;
}

export async function upsertCustomer(customer: Omit<Customer, 'id'> & { id?: number }): Promise<number> {
  const db = await getDb();
  const trimmed = customer.name.trim();
  const dupe = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM customers WHERE name = ? COLLATE NOCASE AND id != ?',
    [trimmed, customer.id ?? -1]
  );
  if (dupe) {
    throw new Error('A customer with this name already exists');
  }
  if (customer.id) {
    await db.runAsync('UPDATE customers SET name = ?, phone = ?, email = ? WHERE id = ?', [
      trimmed,
      customer.phone ?? null,
      customer.email ?? null,
      customer.id,
    ]);
    return customer.id;
  }
  const res = await db.runAsync('INSERT INTO customers (name, phone, email) VALUES (?, ?, ?)', [
    trimmed,
    customer.phone ?? null,
    customer.email ?? null,
  ]);
  return Number(res.lastInsertRowId);
}

export async function deleteCustomer(id: number): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE documents SET customer_id = NULL WHERE customer_id = ?', [id]);
    await db.runAsync('DELETE FROM customers WHERE id = ?', [id]);
  });
}

const DOCUMENT_SELECT = `
  SELECT d.id, d.type, d.number, d.customer_id as customerId, d.customer_name as customerName,
         d.created_at as createdAt, d.notes, d.status, d.currency,
         d.tax_rate as taxRate, d.discount_rate as discountRate,
         d.due_date as dueDate, d.valid_until as validUntil, d.paid,
         (SELECT COALESCE(SUM(li.qty * li.unit_price), 0) FROM line_items li WHERE li.document_id = d.id) as subtotal
  FROM documents d
`;

function mapDocumentRow(r: any): Document {
  const subtotal = Number(r.subtotal ?? 0);
  const discount = subtotal * (r.discountRate / 100);
  const taxable = Math.max(0, subtotal - discount);
  const tax = taxable * (r.taxRate / 100);
  return {
    ...r,
    paid: !!r.paid,
    total: taxable + tax,
  };
}

export async function listDocuments(): Promise<Document[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<any>(`${DOCUMENT_SELECT} ORDER BY d.id DESC`);
  return rows.map(mapDocumentRow);
}

export async function getDocument(id: number): Promise<Document | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<any>(`${DOCUMENT_SELECT} WHERE d.id = ?`, [id]);
  return row ? mapDocumentRow(row) : null;
}

async function nextDocumentNumber(db: SQLite.SQLiteDatabase, type: DocumentType): Promise<string> {
  const prefix = type === 'quote' ? 'Q' : 'I';
  const now = new Date();
  const base = `${prefix}-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const rows = await db.getAllAsync<{ number: string }>('SELECT number FROM documents');
  const taken = new Set(rows.map((r) => r.number));
  let number = base;
  for (let i = 2; taken.has(number); i++) {
    number = `${base}-${i}`;
  }
  return number;
}

export async function createDocument(type: DocumentType): Promise<number> {
  const db = await getDb();
  const number = await nextDocumentNumber(db, type);
  const currency = await getDefaultCurrency();

  const res = await db.runAsync(
    'INSERT INTO documents (type, number, created_at, status, currency, tax_rate, discount_rate) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [type, number, toIsoNow(), 'draft', currency, 0, 0]
  );
  return Number(res.lastInsertRowId);
}

export async function duplicateDocument(id: number): Promise<number | null> {
  const db = await getDb();
  const src = await getDocument(id);
  if (!src) return null;
  const items = await listLineItems(id);

  let newId = 0;
  await db.withTransactionAsync(async () => {
    const number = await nextDocumentNumber(db, src.type);
    const res = await db.runAsync(
      `INSERT INTO documents (type, number, customer_id, customer_name, created_at, notes, status, currency, tax_rate, discount_rate, due_date, valid_until, paid)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        src.type,
        number,
        src.customerId ?? null,
        src.customerName ?? null,
        toIsoNow(),
        src.notes ?? null,
        'draft',
        src.currency,
        src.taxRate,
        src.discountRate,
        src.dueDate ?? null,
        src.validUntil ?? null,
        src.paid ? 1 : 0,
      ]
    );
    newId = Number(res.lastInsertRowId);
    for (const [i, it] of items.entries()) {
      await db.runAsync(
        'INSERT INTO line_items (document_id, name, qty, unit_id, unit_name, unit_price, category, discount, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [newId, it.name, it.qty, it.unitId, it.unitName, it.unitPrice, it.category ?? null, it.discount ?? 0, it.sortOrder ?? i + 1]
      );
    }
  });
  return newId || null;
}

const DOCUMENT_COLUMNS = {
  type: 'type',
  number: 'number',
  customerId: 'customer_id',
  customerName: 'customer_name',
  notes: 'notes',
  status: 'status',
  currency: 'currency',
  taxRate: 'tax_rate',
  discountRate: 'discount_rate',
  dueDate: 'due_date',
  validUntil: 'valid_until',
  paid: 'paid',
} as const;

export async function updateDocument(doc: Partial<Document> & { id: number }): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  for (const [field, column] of Object.entries(DOCUMENT_COLUMNS)) {
    const value = doc[field as keyof typeof DOCUMENT_COLUMNS];
    if (value !== undefined) {
      sets.push(`${column} = ?`);
      values.push(typeof value === 'boolean' ? (value ? 1 : 0) : (value as string | number | null));
    }
  }
  if (sets.length === 0) return;
  values.push(doc.id);
  await db.runAsync(`UPDATE documents SET ${sets.join(', ')} WHERE id = ?`, values);
}

export async function deleteDocument(id: number): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM line_items WHERE document_id = ?', [id]);
    await db.runAsync('DELETE FROM documents WHERE id = ?', [id]);
  });
}

export async function getNextDocumentNumber(type: DocumentType): Promise<string> {
  return nextDocumentNumber(await getDb(), type);
}

export async function listLineItems(documentId: number): Promise<LineItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<any>(
    'SELECT id, document_id as documentId, name, qty, unit_id as unitId, unit_name as unitName, unit_price as unitPrice, category, discount, sort_order as sortOrder FROM line_items WHERE document_id = ? ORDER BY sort_order ASC, id ASC',
    [documentId]
  );
  return rows;
}

export async function addLineItem(
  documentId: number,
  item: Omit<LineItem, 'id' | 'documentId' | 'sortOrder'>
): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ next: number }>(
    'SELECT COALESCE(MAX(sort_order), 0) + 1 as next FROM line_items WHERE document_id = ?',
    [documentId]
  );
  const res = await db.runAsync(
    'INSERT INTO line_items (document_id, name, qty, unit_id, unit_name, unit_price, category, discount, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      documentId,
      item.name.trim(),
      item.qty,
      item.unitId,
      item.unitName,
      item.unitPrice,
      item.category ?? null,
      item.discount ?? 0,
      row?.next ?? 1,
    ]
  );
  return Number(res.lastInsertRowId);
}

export async function moveLineItem(documentId: number, itemId: number, direction: -1 | 1): Promise<void> {
  const db = await getDb();
  const items = await listLineItems(documentId);
  const idx = items.findIndex((i) => i.id === itemId);
  const swapIdx = idx + direction;
  if (idx < 0 || swapIdx < 0 || swapIdx >= items.length) return;
  const a = items[idx];
  const b = items[swapIdx];
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE line_items SET sort_order = ? WHERE id = ?', [b.sortOrder ?? 0, a.id]);
    await db.runAsync('UPDATE line_items SET sort_order = ? WHERE id = ?', [a.sortOrder ?? 0, b.id]);
  });
}

const LINE_ITEM_COLUMNS = {
  name: 'name',
  qty: 'qty',
  unitId: 'unit_id',
  unitName: 'unit_name',
  unitPrice: 'unit_price',
  category: 'category',
  discount: 'discount',
} as const;

export async function updateLineItem(item: Partial<LineItem> & { id: number }): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  for (const [field, column] of Object.entries(LINE_ITEM_COLUMNS)) {
    const value = item[field as keyof typeof LINE_ITEM_COLUMNS];
    if (value !== undefined) {
      sets.push(`${column} = ?`);
      values.push(value as string | number | null);
    }
  }
  if (sets.length === 0) return;
  values.push(item.id);
  await db.runAsync(`UPDATE line_items SET ${sets.join(', ')} WHERE id = ?`, values);
}

export async function deleteLineItem(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM line_items WHERE id = ?', [id]);
}

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value]
  );
}

const BUSINESS_PROFILE_KEY = 'business_profile';
const DEFAULT_CURRENCY_KEY = 'default_currency';

export async function getBusinessProfile(): Promise<BusinessProfile> {
  const raw = await getSetting(BUSINESS_PROFILE_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as BusinessProfile;
  } catch {
    return {};
  }
}

export async function saveBusinessProfile(profile: BusinessProfile): Promise<void> {
  await setSetting(BUSINESS_PROFILE_KEY, JSON.stringify(profile));
}

export async function getDefaultCurrency(): Promise<string> {
  return (await getSetting(DEFAULT_CURRENCY_KEY)) || 'XAF';
}

export async function setDefaultCurrency(currency: string): Promise<void> {
  await setSetting(DEFAULT_CURRENCY_KEY, currency.trim().toUpperCase() || 'XAF');
}

const LETTERHEADS_KEY = 'letterheads';
const ACTIVE_LETTERHEAD_KEY = 'active_letterhead_id';

function newLetterheadId(): string {
  return `lh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function getLetterheads(): Promise<Letterhead[]> {
  const raw = await getSetting(LETTERHEADS_KEY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as Letterhead[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function saveLetterheads(list: Letterhead[]): Promise<void> {
  await setSetting(LETTERHEADS_KEY, JSON.stringify(list));
}

export async function upsertLetterhead(letterhead: Letterhead): Promise<void> {
  const list = await getLetterheads();
  const idx = list.findIndex((l) => l.id === letterhead.id);
  if (idx >= 0) {
    list[idx] = letterhead;
  } else {
    list.push(letterhead);
  }
  await saveLetterheads(list);
}

export async function deleteLetterhead(id: string): Promise<void> {
  const list = (await getLetterheads()).filter((l) => l.id !== id);
  await saveLetterheads(list);
  if ((await getActiveLetterheadId()) === id) {
    await setSetting(ACTIVE_LETTERHEAD_KEY, list[0]?.id ?? '');
  }
}

export async function getActiveLetterheadId(): Promise<string> {
  return (await getSetting(ACTIVE_LETTERHEAD_KEY)) ?? '';
}

export async function setActiveLetterhead(id: string): Promise<void> {
  await setSetting(ACTIVE_LETTERHEAD_KEY, id);
}

export async function getActiveLetterhead(): Promise<Letterhead | null> {
  const id = await getActiveLetterheadId();
  const list = await getLetterheads();
  return list.find((l) => l.id === id) ?? list[0] ?? null;
}

// One-time migration: seed a letterhead from the legacy business profile.
export async function ensureLetterheads(): Promise<void> {
  if ((await getLetterheads()).length > 0) return;
  const profile = await getBusinessProfile();
  const hasProfile = !!(profile.name || profile.phone || profile.email || profile.address);
  const seed: Letterhead = {
    id: newLetterheadId(),
    name: 'Default',
    template: 'classic',
    businessName: profile.name ?? null,
    phone: profile.phone ?? null,
    email: profile.email ?? null,
    address: profile.address ?? null,
  };
  await saveLetterheads([seed]);
  await setSetting(ACTIVE_LETTERHEAD_KEY, seed.id);
  if (!hasProfile) return;
}

type BackupData = {
  version: number;
  exportedAt: string;
  units: any[];
  customers: any[];
  documents: any[];
  lineItems: any[];
  settings: any[];
};

export async function exportBackup(): Promise<string> {
  const db = await getDb();
  const [units, customers, documents, lineItems, settings] = await Promise.all([
    db.getAllAsync('SELECT * FROM units'),
    db.getAllAsync('SELECT * FROM customers'),
    db.getAllAsync('SELECT * FROM documents'),
    db.getAllAsync('SELECT * FROM line_items'),
    db.getAllAsync('SELECT * FROM settings'),
  ]);
  const data: BackupData = {
    version: 1,
    exportedAt: toIsoNow(),
    units,
    customers,
    documents,
    lineItems,
    settings,
  };
  return JSON.stringify(data, null, 2);
}

export async function importBackup(json: string): Promise<void> {
  let data: BackupData;
  try {
    data = JSON.parse(json) as BackupData;
  } catch {
    throw new Error('File is not valid JSON');
  }
  if (
    !data ||
    !Array.isArray(data.units) ||
    !Array.isArray(data.customers) ||
    !Array.isArray(data.documents) ||
    !Array.isArray(data.lineItems)
  ) {
    throw new Error('File is not a SmartQuote backup');
  }
  const settings = Array.isArray(data.settings) ? data.settings : [];

  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM line_items');
    await db.runAsync('DELETE FROM documents');
    await db.runAsync('DELETE FROM customers');
    await db.runAsync('DELETE FROM units');
    await db.runAsync('DELETE FROM settings');

    for (const u of data.units) {
      await db.runAsync('INSERT INTO units (id, name, is_default) VALUES (?, ?, ?)', [
        u.id,
        u.name,
        u.is_default ?? 0,
      ]);
    }
    for (const c of data.customers) {
      await db.runAsync('INSERT INTO customers (id, name, phone, email) VALUES (?, ?, ?, ?)', [
        c.id,
        c.name,
        c.phone ?? null,
        c.email ?? null,
      ]);
    }
    for (const d of data.documents) {
      await db.runAsync(
        `INSERT INTO documents (id, type, number, customer_id, customer_name, created_at, notes, status, currency, tax_rate, discount_rate, due_date, valid_until, paid)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          d.id,
          d.type,
          d.number,
          d.customer_id ?? null,
          d.customer_name ?? null,
          d.created_at,
          d.notes ?? null,
          d.status,
          d.currency,
          d.tax_rate,
          d.discount_rate,
          d.due_date ?? null,
          d.valid_until ?? null,
          d.paid ?? 0,
        ]
      );
    }
    for (const li of data.lineItems) {
      await db.runAsync(
        'INSERT INTO line_items (id, document_id, name, qty, unit_id, unit_name, unit_price, category, discount, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          li.id,
          li.document_id,
          li.name,
          li.qty,
          li.unit_id,
          li.unit_name,
          li.unit_price,
          li.category ?? null,
          li.discount ?? 0,
          li.sort_order ?? li.id,
        ]
      );
    }
    for (const s of settings) {
      await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', [s.key, s.value]);
    }
  });
}
