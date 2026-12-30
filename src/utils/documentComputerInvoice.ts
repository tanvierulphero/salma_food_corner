import type { InventoryItem } from './documentComputerLedger';

export type SalesInvoiceStatus = 'paid' | 'partial' | 'due';
export type InvoiceItemSource = 'inventory' | 'custom_service' | 'custom_product';
export type InvoicePaperSize = 'a4' | 'a5' | 'thermal80';
export type InvoiceRotation = 0 | 90 | 180 | 270;

export interface InvoiceShopSettings {
  shopName: string;
  tagline: string;
  phone: string;
  address: string;
  footerNote: string;
}

export const DEFAULT_INVOICE_SHOP_SETTINGS: InvoiceShopSettings = {
  shopName: 'ডকুমেন্ট কম্পিউটার',
  tagline: 'অনলাইন প্রিন্ট, সার্ভিস, ফটোকপি ও মোবাইল এক্সেসরিজ',
  phone: '',
  address: '',
  footerNote: 'আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!',
};

export interface SalesInvoiceItem {
  id: string;
  source: InvoiceItemSource;
  inventoryId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
  lineCost: number;
}

export interface SalesInvoicePayment {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  time?: string;
  note?: string;
  createdAt: number;
}

export interface SalesInvoiceRecord {
  id: string;
  invoiceNo: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  bakiCustomerId?: string;
  date: string; // YYYY-MM-DD
  time?: string;
  items: SalesInvoiceItem[];
  subtotal: number;
  discount: number;
  totalAmount: number;
  totalCost: number;
  totalProfit: number;
  paidAmount: number;
  dueAmount: number;
  status: SalesInvoiceStatus;
  payments: SalesInvoicePayment[];
  stockDeducted: boolean;
  incomeLogged: boolean;
  bakiSynced: boolean;
  note?: string;
  lastRotation?: InvoiceRotation;
  lastPaperSize?: InvoicePaperSize;
  createdAt: number;
}

export interface SalesInvoiceLineInput {
  id?: string;
  source: InvoiceItemSource;
  inventoryId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  unitCost?: number;
}

export interface SalesInvoiceSummary {
  totalBilled: number;
  totalCollected: number;
  totalDue: number;
  totalDiscount: number;
  totalInvoices: number;
  dueInvoicesCount: number;
  paidInvoicesCount: number;
}

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function normalizeRotation(deg: number): InvoiceRotation {
  const normalized = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) {
    return normalized;
  }
  return 0;
}

export function rotateInvoiceAngle(
  current: InvoiceRotation,
  delta: -90 | 90
): InvoiceRotation {
  return normalizeRotation(current + delta);
}

export function generateNextInvoiceNumber(existing: Array<Pick<SalesInvoiceRecord, 'invoiceNo'>>): string {
  let maxNum = 0;
  for (const inv of existing) {
    const match = /INV-(\d+)/i.exec(inv.invoiceNo || '');
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  const next = maxNum + 1;
  return `INV-${String(next).padStart(3, '0')}`;
}

export function resolveSalesInvoiceStatus(
  totalAmount: number,
  paidAmount: number
): SalesInvoiceStatus {
  const total = Math.max(0, roundMoney(totalAmount));
  const paid = Math.max(0, roundMoney(paidAmount));
  if (total === 0 || paid >= total) return 'paid';
  if (paid <= 0) return 'due';
  return 'partial';
}

export function calculateInvoiceTotals(
  items: Array<Pick<SalesInvoiceLineInput, 'quantity' | 'unitPrice' | 'unitCost'>>,
  discountInput: number,
  paidAmountInput: number
): {
  subtotal: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  totalQty: number;
  totalCost: number;
  totalProfit: number;
  status: SalesInvoiceStatus;
} {
  let subtotal = 0;
  let totalQty = 0;
  let totalCost = 0;

  for (const item of items) {
    const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? Math.floor(item.quantity) : 0;
    const price = Number.isFinite(item.unitPrice) && item.unitPrice >= 0 ? item.unitPrice : 0;
    const cost =
      item.unitCost !== undefined && Number.isFinite(item.unitCost) && item.unitCost >= 0
        ? item.unitCost
        : 0;
    totalQty += qty;
    subtotal += qty * price;
    totalCost += qty * cost;
  }

  subtotal = roundMoney(subtotal);
  totalCost = roundMoney(totalCost);
  const rawDiscount = Number.isFinite(discountInput) ? discountInput : 0;
  const discount = Math.min(subtotal, Math.max(0, roundMoney(rawDiscount)));
  const totalAmount = Math.max(0, roundMoney(subtotal - discount));
  const rawPaid = Number.isFinite(paidAmountInput) ? paidAmountInput : 0;
  const paidAmount = Math.min(totalAmount, Math.max(0, roundMoney(rawPaid)));
  const dueAmount = Math.max(0, roundMoney(totalAmount - paidAmount));
  const totalProfit = Math.max(0, roundMoney(totalAmount - totalCost));
  const status = resolveSalesInvoiceStatus(totalAmount, paidAmount);

  return {
    subtotal,
    discount,
    totalAmount,
    paidAmount,
    dueAmount,
    totalQty,
    totalCost,
    totalProfit,
    status,
  };
}

export function validateSalesInvoiceInput(input: {
  customerName: string;
  date: string;
  items: SalesInvoiceLineInput[];
  discount: number;
  paidAmount: number;
  inventory?: InventoryItem[];
  deductStock?: boolean;
}): { ok: boolean; error?: string } {
  if (!input.customerName.trim()) {
    return { ok: false, error: 'কাস্টমারের নাম লিখুন।' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date.trim())) {
    return { ok: false, error: 'সঠিক তারিখ নির্বাচন করুন।' };
  }
  if (!input.items.length) {
    return { ok: false, error: 'কমপক্ষে একটি পণ্য বা সার্ভিস যোগ করুন।' };
  }

  let subtotal = 0;
  const requestedByInvId = new Map<string, number>();

  for (let i = 0; i < input.items.length; i += 1) {
    const row = input.items[i];
    if (!row.name.trim()) {
      return { ok: false, error: `${i + 1} নম্বর সারিতে পণ্য বা সার্ভিসের নাম লিখুন।` };
    }
    if (!Number.isFinite(row.quantity) || Math.floor(row.quantity) <= 0) {
      return { ok: false, error: `"${row.name.trim()}" এর সঠিক পরিমাণ লিখুন (কমপক্ষে ১)।` };
    }
    if (!Number.isFinite(row.unitPrice) || row.unitPrice < 0) {
      return { ok: false, error: `"${row.name.trim()}" এর সঠিক দর লিখুন।` };
    }
    const qty = Math.floor(row.quantity);
    subtotal += qty * row.unitPrice;
    if (row.source === 'inventory' && row.inventoryId) {
      requestedByInvId.set(
        row.inventoryId,
        (requestedByInvId.get(row.inventoryId) ?? 0) + qty
      );
    }
  }

  subtotal = roundMoney(subtotal);
  if (subtotal <= 0) {
    return { ok: false, error: 'মোট বিলের পরিমাণ ০ এর বেশি হতে হবে।' };
  }

  if (!Number.isFinite(input.discount) || input.discount < 0) {
    return { ok: false, error: 'ডিসকাউন্টের পরিমাণ সঠিক নয়।' };
  }
  if (roundMoney(input.discount) > subtotal) {
    return { ok: false, error: 'ডিসকাউন্ট মোট বিলের চেয়ে বেশি হতে পারবে না।' };
  }

  const netTotal = Math.max(0, roundMoney(subtotal - input.discount));
  if (!Number.isFinite(input.paidAmount) || input.paidAmount < 0) {
    return { ok: false, error: 'নগদ পরিশোধের পরিমাণ সঠিক নয়।' };
  }
  if (roundMoney(input.paidAmount) > netTotal) {
    return { ok: false, error: 'নগদ জমা মোট বিলের চেয়ে বেশি হতে পারবে না।' };
  }

  if (input.deductStock && input.inventory) {
    for (const [invId, reqQty] of requestedByInvId.entries()) {
      const prod = input.inventory.find((p) => p.id === invId);
      if (prod && reqQty > prod.stock) {
        return {
          ok: false,
          error: `"${prod.name}" এর পর্যাপ্ত স্টক নেই (আছে: ${prod.stock} পিস, চেয়েছেন: ${reqQty} পিস)।`,
        };
      }
    }
  }

  return { ok: true };
}

export function createSalesInvoiceRecord(input: {
  invoiceNo: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  bakiCustomerId?: string;
  date: string;
  time?: string;
  items: SalesInvoiceLineInput[];
  discount: number;
  paidAmount: number;
  stockDeducted: boolean;
  incomeLogged: boolean;
  bakiSynced: boolean;
  note?: string;
  now?: number;
}): SalesInvoiceRecord {
  const now = input.now ?? Date.now();
  const normalizedItems: SalesInvoiceItem[] = input.items.map((item, idx) => {
    const quantity = Math.floor(item.quantity);
    const unitPrice = roundMoney(item.unitPrice);
    const unitCost =
      item.unitCost !== undefined && Number.isFinite(item.unitCost) && item.unitCost >= 0
        ? roundMoney(item.unitCost)
        : 0;
    return {
      id: item.id?.trim() || `si-${now}-${idx}`,
      source: item.source,
      inventoryId: item.source === 'inventory' ? item.inventoryId?.trim() || undefined : undefined,
      name: item.name.trim(),
      quantity,
      unitPrice,
      unitCost,
      lineTotal: roundMoney(quantity * unitPrice),
      lineCost: roundMoney(quantity * unitCost),
    };
  });

  const totals = calculateInvoiceTotals(normalizedItems, input.discount, input.paidAmount);
  const payments: SalesInvoicePayment[] =
    totals.paidAmount > 0
      ? [
          {
            id: `sp-${now}-0`,
            amount: totals.paidAmount,
            date: input.date.trim(),
            time: input.time,
            note: 'ইনভয়েস করার সময় নগদ জমা',
            createdAt: now,
          },
        ]
      : [];

  return {
    id: `invrec-${now}`,
    invoiceNo: input.invoiceNo.trim(),
    customerName: input.customerName.trim(),
    customerPhone: input.customerPhone?.trim() || undefined,
    customerAddress: input.customerAddress?.trim() || undefined,
    bakiCustomerId: input.bakiCustomerId?.trim() || undefined,
    date: input.date.trim(),
    time: input.time,
    items: normalizedItems,
    subtotal: totals.subtotal,
    discount: totals.discount,
    totalAmount: totals.totalAmount,
    totalCost: totals.totalCost,
    totalProfit: totals.totalProfit,
    paidAmount: totals.paidAmount,
    dueAmount: totals.dueAmount,
    status: totals.status,
    payments,
    stockDeducted: input.stockDeducted,
    incomeLogged: input.incomeLogged,
    bakiSynced: input.bakiSynced,
    note: input.note?.trim() || undefined,
    lastRotation: 0,
    lastPaperSize: 'a4',
    createdAt: now,
  };
}

export function deductInvoiceItemsFromInventory(
  inventory: InventoryItem[],
  items: SalesInvoiceItem[],
  now = Date.now()
): { updatedInventory: InventoryItem[]; deductedCount: number } {
  const qtyById = new Map<string, number>();
  for (const item of items) {
    if (item.source !== 'inventory' || !item.inventoryId) continue;
    qtyById.set(item.inventoryId, (qtyById.get(item.inventoryId) ?? 0) + item.quantity);
  }
  if (qtyById.size === 0) {
    return { updatedInventory: inventory, deductedCount: 0 };
  }

  let deductedCount = 0;
  const updatedInventory = inventory.map((prod) => {
    const qty = qtyById.get(prod.id);
    if (!qty) return prod;
    deductedCount += 1;
    return {
      ...prod,
      stock: Math.max(0, prod.stock - qty),
      soldCount: (prod.soldCount ?? 0) + qty,
      updatedAt: now,
    };
  });

  return { updatedInventory, deductedCount };
}

export function applyInvoiceDuePayment(
  record: SalesInvoiceRecord,
  paymentInput: {
    amount: number;
    date: string;
    time?: string;
    note?: string;
    now?: number;
  }
): {
  ok: boolean;
  error?: string;
  updated?: SalesInvoiceRecord;
  payment?: SalesInvoicePayment;
} {
  const currentDue = Math.max(0, roundMoney(record.totalAmount - record.paidAmount));
  if (currentDue <= 0) {
    return { ok: false, error: 'এই ইনভয়েসে কোনো বাকি নেই।' };
  }
  const amount = roundMoney(paymentInput.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'সঠিক টাকার পরিমাণ লিখুন।' };
  }
  if (amount > currentDue) {
    return {
      ok: false,
      error: `বাকি টাকার (৳ ${currentDue.toLocaleString('en-US')}) চেয়ে বেশি জমা দেওয়া যাবে না।`,
    };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentInput.date.trim())) {
    return { ok: false, error: 'সঠিক তারিখ নির্বাচন করুন।' };
  }

  const now = paymentInput.now ?? Date.now();
  const payment: SalesInvoicePayment = {
    id: `sp-${now}`,
    amount,
    date: paymentInput.date.trim(),
    time: paymentInput.time,
    note: paymentInput.note?.trim() || 'ইনভয়েস বাকি আদায়',
    createdAt: now,
  };

  const nextPaid = roundMoney(record.paidAmount + amount);
  const nextDue = Math.max(0, roundMoney(record.totalAmount - nextPaid));
  const updated: SalesInvoiceRecord = {
    ...record,
    paidAmount: nextPaid,
    dueAmount: nextDue,
    status: resolveSalesInvoiceStatus(record.totalAmount, nextPaid),
    payments: [...(record.payments || []), payment],
  };

  return { ok: true, updated, payment };
}

export function summarizeSalesInvoices(invoices: SalesInvoiceRecord[]): SalesInvoiceSummary {
  let totalBilled = 0;
  let totalCollected = 0;
  let totalDue = 0;
  let totalDiscount = 0;
  let dueInvoicesCount = 0;
  let paidInvoicesCount = 0;

  for (const inv of invoices) {
    const total = Math.max(0, roundMoney(inv.totalAmount));
    const paid = Math.min(total, Math.max(0, roundMoney(inv.paidAmount)));
    const due = Math.max(0, roundMoney(total - paid));

    totalBilled += total;
    totalCollected += paid;
    totalDue += due;
    totalDiscount += Math.max(0, roundMoney(inv.discount || 0));

    if (due > 0) {
      dueInvoicesCount += 1;
    } else {
      paidInvoicesCount += 1;
    }
  }

  return {
    totalBilled: roundMoney(totalBilled),
    totalCollected: roundMoney(totalCollected),
    totalDue: roundMoney(totalDue),
    totalDiscount: roundMoney(totalDiscount),
    totalInvoices: invoices.length,
    dueInvoicesCount,
    paidInvoicesCount,
  };
}
