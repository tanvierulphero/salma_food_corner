import type { InventoryCategory, InventoryItem } from './documentComputerLedger';

export type PurchaseStatus = 'paid' | 'partial' | 'due';

export interface PurchaseLineItem {
  id: string;
  inventoryId?: string;
  name: string;
  category?: InventoryCategory;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface PurchasePayment {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  time?: string;
  note?: string;
  createdAt: number;
}

export interface PurchaseRecord {
  id: string;
  supplierName: string;
  supplierPhone?: string;
  invoiceNo?: string;
  date: string; // YYYY-MM-DD
  time?: string;
  items: PurchaseLineItem[];
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: PurchaseStatus;
  payments: PurchasePayment[];
  stockUpdated: boolean;
  costUpdated: boolean;
  expenseLogged: boolean;
  note?: string;
  createdAt: number;
}

export interface PurchaseLineInput {
  id?: string;
  inventoryId?: string;
  name: string;
  category?: InventoryCategory;
  quantity: number;
  unitPrice: number;
}

export interface CreatePurchaseInput {
  supplierName: string;
  supplierPhone?: string;
  invoiceNo?: string;
  date: string;
  time?: string;
  items: PurchaseLineInput[];
  paidAmount: number;
  stockUpdated: boolean;
  costUpdated: boolean;
  expenseLogged: boolean;
  note?: string;
  now?: number;
}

export interface SupplierDueSummary {
  supplierName: string;
  supplierPhone?: string;
  dueAmount: number;
  billCount: number;
}

export interface PurchaseSummary {
  totalPurchased: number;
  totalPaid: number;
  totalDue: number;
  totalBills: number;
  dueBillsCount: number;
  paidBillsCount: number;
  supplierDues: SupplierDueSummary[];
}

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function resolvePurchaseStatus(totalAmount: number, paidAmount: number): PurchaseStatus {
  const total = Math.max(0, roundMoney(totalAmount));
  const paid = Math.max(0, roundMoney(paidAmount));
  if (total === 0 || paid >= total) return 'paid';
  if (paid <= 0) return 'due';
  return 'partial';
}

export function calculatePurchaseTotals(
  items: Array<Pick<PurchaseLineInput, 'quantity' | 'unitPrice'>>,
  paidAmountInput: number
): {
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  totalQty: number;
  status: PurchaseStatus;
} {
  let totalAmount = 0;
  let totalQty = 0;

  for (const item of items) {
    const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? Math.floor(item.quantity) : 0;
    const price = Number.isFinite(item.unitPrice) && item.unitPrice >= 0 ? item.unitPrice : 0;
    totalQty += qty;
    totalAmount += qty * price;
  }

  totalAmount = roundMoney(totalAmount);
  const rawPaid = Number.isFinite(paidAmountInput) ? paidAmountInput : 0;
  const paidAmount = Math.min(totalAmount, Math.max(0, roundMoney(rawPaid)));
  const dueAmount = Math.max(0, roundMoney(totalAmount - paidAmount));
  const status = resolvePurchaseStatus(totalAmount, paidAmount);

  return {
    totalAmount,
    paidAmount,
    dueAmount,
    totalQty,
    status,
  };
}

export function validatePurchaseInput(input: {
  supplierName: string;
  date: string;
  items: PurchaseLineInput[];
  paidAmount: number;
}): { ok: boolean; error?: string } {
  if (!input.supplierName.trim()) {
    return { ok: false, error: 'সাপ্লায়ার বা দোকানের নাম লিখুন।' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date.trim())) {
    return { ok: false, error: 'সঠিক তারিখ নির্বাচন করুন।' };
  }
  if (!input.items.length) {
    return { ok: false, error: 'কমপক্ষে একটি পণ্য যোগ করুন।' };
  }

  let total = 0;
  for (let i = 0; i < input.items.length; i += 1) {
    const row = input.items[i];
    if (!row.name.trim()) {
      return { ok: false, error: `${i + 1} নম্বর সারিতে পণ্যের নাম লিখুন বা তালিকা থেকে বাছাই করুন।` };
    }
    if (!Number.isFinite(row.quantity) || Math.floor(row.quantity) <= 0) {
      return { ok: false, error: `"${row.name.trim()}" এর সঠিক পরিমাণ লিখুন (কমপক্ষে ১)।` };
    }
    if (!Number.isFinite(row.unitPrice) || row.unitPrice < 0) {
      return { ok: false, error: `"${row.name.trim()}" এর সঠিক ক্রয়মূল্য লিখুন।` };
    }
    total += Math.floor(row.quantity) * row.unitPrice;
  }

  total = roundMoney(total);
  if (total <= 0) {
    return { ok: false, error: 'মোট ক্রয়মূল্য ০ এর বেশি হতে হবে।' };
  }

  if (!Number.isFinite(input.paidAmount) || input.paidAmount < 0) {
    return { ok: false, error: 'পরিশোধিত টাকার পরিমাণ সঠিক নয়।' };
  }

  if (roundMoney(input.paidAmount) > total) {
    return { ok: false, error: 'পরিশোধিত টাকা মোট বিলের চেয়ে বেশি হতে পারবে না।' };
  }

  return { ok: true };
}

export function createPurchaseRecord(input: CreatePurchaseInput): PurchaseRecord {
  const now = input.now ?? Date.now();
  const normalizedItems: PurchaseLineItem[] = input.items.map((item, idx) => {
    const quantity = Math.floor(item.quantity);
    const unitPrice = roundMoney(item.unitPrice);
    return {
      id: item.id?.trim() || `pi-${now}-${idx}`,
      inventoryId: item.inventoryId?.trim() || undefined,
      name: item.name.trim(),
      category: item.category,
      quantity,
      unitPrice,
      lineTotal: roundMoney(quantity * unitPrice),
    };
  });

  const totals = calculatePurchaseTotals(normalizedItems, input.paidAmount);
  const payments: PurchasePayment[] =
    totals.paidAmount > 0
      ? [
          {
            id: `pp-${now}-0`,
            amount: totals.paidAmount,
            date: input.date.trim(),
            time: input.time,
            note: 'ক্রয়ের সময় নগদ পরিশোধ',
            createdAt: now,
          },
        ]
      : [];

  return {
    id: `pur-${now}`,
    supplierName: input.supplierName.trim(),
    supplierPhone: input.supplierPhone?.trim() || undefined,
    invoiceNo: input.invoiceNo?.trim() || undefined,
    date: input.date.trim(),
    time: input.time,
    items: normalizedItems,
    totalAmount: totals.totalAmount,
    paidAmount: totals.paidAmount,
    dueAmount: totals.dueAmount,
    status: totals.status,
    payments,
    stockUpdated: input.stockUpdated,
    costUpdated: input.costUpdated,
    expenseLogged: input.expenseLogged,
    note: input.note?.trim() || undefined,
    createdAt: now,
  };
}

export function applyPurchaseDuePayment(
  record: PurchaseRecord,
  paymentInput: {
    amount: number;
    date: string;
    time?: string;
    note?: string;
    now?: number;
  }
): { ok: boolean; error?: string; updated?: PurchaseRecord; payment?: PurchasePayment } {
  const currentDue = Math.max(0, roundMoney(record.totalAmount - record.paidAmount));
  if (currentDue <= 0) {
    return { ok: false, error: 'এই বিলে কোনো বাকি নেই।' };
  }
  const amount = roundMoney(paymentInput.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'সঠিক পরিশোধের পরিমাণ লিখুন।' };
  }
  if (amount > currentDue) {
    return { ok: false, error: `বাকি টাকার (৳ ${currentDue.toLocaleString('en-US')}) চেয়ে বেশি দেওয়া যাবে না।` };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentInput.date.trim())) {
    return { ok: false, error: 'সঠিক তারিখ নির্বাচন করুন।' };
  }

  const now = paymentInput.now ?? Date.now();
  const payment: PurchasePayment = {
    id: `pp-${now}`,
    amount,
    date: paymentInput.date.trim(),
    time: paymentInput.time,
    note: paymentInput.note?.trim() || 'বাকি পরিশোধ',
    createdAt: now,
  };

  const nextPaid = roundMoney(record.paidAmount + amount);
  const nextDue = Math.max(0, roundMoney(record.totalAmount - nextPaid));
  const updated: PurchaseRecord = {
    ...record,
    paidAmount: nextPaid,
    dueAmount: nextDue,
    status: resolvePurchaseStatus(record.totalAmount, nextPaid),
    payments: [...(record.payments || []), payment],
  };

  return { ok: true, updated, payment };
}

export function applyPurchaseToInventory(
  inventory: InventoryItem[],
  items: PurchaseLineItem[],
  options: { updateStock: boolean; updateUnitCost: boolean; now?: number }
): { updatedInventory: InventoryItem[]; updatedCount: number } {
  if (!options.updateStock && !options.updateUnitCost) {
    return { updatedInventory: inventory, updatedCount: 0 };
  }

  const now = options.now ?? Date.now();
  const qtyById = new Map<string, number>();
  const latestCostById = new Map<string, number>();

  for (const line of items) {
    if (!line.inventoryId) continue;
    qtyById.set(line.inventoryId, (qtyById.get(line.inventoryId) ?? 0) + line.quantity);
    if (line.unitPrice > 0) {
      latestCostById.set(line.inventoryId, line.unitPrice);
    }
  }

  if (qtyById.size === 0) {
    return { updatedInventory: inventory, updatedCount: 0 };
  }

  let updatedCount = 0;
  const updatedInventory = inventory.map((prod) => {
    const addedQty = qtyById.get(prod.id);
    if (addedQty === undefined) return prod;
    const nextStock = options.updateStock ? prod.stock + addedQty : prod.stock;
    const nextCost =
      options.updateUnitCost && latestCostById.has(prod.id)
        ? latestCostById.get(prod.id)!
        : prod.purchasePrice;
    if (nextStock !== prod.stock || nextCost !== prod.purchasePrice) {
      updatedCount += 1;
      return {
        ...prod,
        stock: nextStock,
        purchasePrice: nextCost,
        updatedAt: now,
      };
    }
    return prod;
  });

  return { updatedInventory, updatedCount };
}

export function summarizePurchases(purchases: PurchaseRecord[]): PurchaseSummary {
  let totalPurchased = 0;
  let totalPaid = 0;
  let totalDue = 0;
  let dueBillsCount = 0;
  let paidBillsCount = 0;

  const supplierMap = new Map<string, SupplierDueSummary>();

  for (const rec of purchases) {
    const total = Math.max(0, roundMoney(rec.totalAmount));
    const paid = Math.min(total, Math.max(0, roundMoney(rec.paidAmount)));
    const due = Math.max(0, roundMoney(total - paid));

    totalPurchased += total;
    totalPaid += paid;
    totalDue += due;

    if (due > 0) {
      dueBillsCount += 1;
      const key = rec.supplierName.trim().toLowerCase();
      const existing = supplierMap.get(key);
      if (existing) {
        existing.dueAmount = roundMoney(existing.dueAmount + due);
        existing.billCount += 1;
        if (!existing.supplierPhone && rec.supplierPhone) {
          existing.supplierPhone = rec.supplierPhone;
        }
      } else {
        supplierMap.set(key, {
          supplierName: rec.supplierName.trim(),
          supplierPhone: rec.supplierPhone,
          dueAmount: due,
          billCount: 1,
        });
      }
    } else {
      paidBillsCount += 1;
    }
  }

  const supplierDues = Array.from(supplierMap.values()).sort((a, b) => b.dueAmount - a.dueAmount);

  return {
    totalPurchased: roundMoney(totalPurchased),
    totalPaid: roundMoney(totalPaid),
    totalDue: roundMoney(totalDue),
    totalBills: purchases.length,
    dueBillsCount,
    paidBillsCount,
    supplierDues,
  };
}
