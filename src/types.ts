export type DocumentType = 'quote' | 'invoice';

export type Unit = {
  id: number;
  name: string;
  isDefault: boolean;
};

export type Customer = {
  id: number;
  name: string;
  phone?: string | null;
  email?: string | null;
};

export type DocumentStatus = 'draft' | 'sent' | 'accepted' | 'rejected';

export type Document = {
  id: number;
  type: DocumentType;
  number: string;
  customerId?: number | null;
  customerName?: string | null;
  createdAt: string;
  notes?: string | null;
  status: DocumentStatus;
  currency: string;
  taxRate: number; // percent
  discountRate: number; // percent
  dueDate?: string | null; // ISO date, invoices only
  validUntil?: string | null; // ISO date, quotes only
  paid?: boolean; // invoices only
  total?: number; // computed, list view only
};

export type LineItem = {
  id: number;
  documentId: number;
  name: string;
  qty: number;
  unitId: number;
  unitName: string;
  unitPrice: number;
  category?: string | null;
  discount?: number; // percent, per-line
  sortOrder?: number;
};

export type BusinessProfile = {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
};
