import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPurchaseDuePayment,
  applyPurchaseToInventory,
  calculatePurchaseTotals,
  createPurchaseRecord,
  summarizePurchases,
  validatePurchaseInput,
} from './documentComputerPurchase';
import type { InventoryItem } from './documentComputerLedger';

test('calculatePurchaseTotals computes subtotal, due, qty, and status accurately', () => {
  const partial = calculatePurchaseTotals(
    [
      { quantity: 10, unitPrice: 120 },
      { quantity: 5, unitPrice: 60 },
    ],
    1000
  );
  assert.equal(partial.totalAmount, 1500);
  assert.equal(partial.paidAmount, 1000);
  assert.equal(partial.dueAmount, 500);
  assert.equal(partial.totalQty, 15);
  assert.equal(partial.status, 'partial');

  const fullPaid = calculatePurchaseTotals([{ quantity: 2, unitPrice: 250 }], 900);
  assert.equal(fullPaid.paidAmount, 500);
  assert.equal(fullPaid.dueAmount, 0);
  assert.equal(fullPaid.status, 'paid');

  const fullDue = calculatePurchaseTotals([{ quantity: 4, unitPrice: 100 }], -50);
  assert.equal(fullDue.paidAmount, 0);
  assert.equal(fullDue.dueAmount, 400);
  assert.equal(fullDue.status, 'due');
});

test('validatePurchaseInput catches missing supplier, invalid date, empty items, and overpayment', () => {
  assert.equal(
    validatePurchaseInput({
      supplierName: '   ',
      date: '2026-12-30',
      items: [{ name: 'A4 Paper', quantity: 2, unitPrice: 300 }],
      paidAmount: 0,
    }).ok,
    false
  );

  assert.equal(
    validatePurchaseInput({
      supplierName: 'Rahman Traders',
      date: '30-12-2026',
      items: [{ name: 'A4 Paper', quantity: 2, unitPrice: 300 }],
      paidAmount: 0,
    }).ok,
    false
  );

  assert.equal(
    validatePurchaseInput({
      supplierName: 'Rahman Traders',
      date: '2026-12-30',
      items: [],
      paidAmount: 0,
    }).ok,
    false
  );

  assert.equal(
    validatePurchaseInput({
      supplierName: 'Rahman Traders',
      date: '2026-12-30',
      items: [{ name: 'A4 Paper', quantity: 2, unitPrice: 300 }],
      paidAmount: 700,
    }).ok,
    false
  );

  assert.equal(
    validatePurchaseInput({
      supplierName: 'Rahman Traders',
      date: '2026-12-30',
      items: [{ name: 'A4 Paper', quantity: 2, unitPrice: 300 }],
      paidAmount: 400,
    }).ok,
    true
  );
});

test('createPurchaseRecord and applyPurchaseDuePayment track payments and status transitions', () => {
  const rec = createPurchaseRecord({
    supplierName: 'Rahman Traders',
    supplierPhone: '01711000000',
    invoiceNo: 'INV-101',
    date: '2026-12-30',
    time: '10:00 AM',
    items: [
      { inventoryId: 'inv-1', name: 'Type-C Cable', quantity: 10, unitPrice: 80 },
      { name: 'Shipping Charge', quantity: 1, unitPrice: 50 },
    ],
    paidAmount: 300,
    stockUpdated: true,
    costUpdated: true,
    expenseLogged: true,
    now: 1000,
  });

  assert.equal(rec.totalAmount, 850);
  assert.equal(rec.paidAmount, 300);
  assert.equal(rec.dueAmount, 550);
  assert.equal(rec.status, 'partial');
  assert.equal(rec.payments.length, 1);

  const overpay = applyPurchaseDuePayment(rec, {
    amount: 600,
    date: '2026-12-31',
    now: 2000,
  });
  assert.equal(overpay.ok, false);

  const pay1 = applyPurchaseDuePayment(rec, {
    amount: 250,
    date: '2026-12-31',
    note: 'বিকাশে দিয়েছি',
    now: 2001,
  });
  assert.equal(pay1.ok, true);
  assert.equal(pay1.updated!.paidAmount, 550);
  assert.equal(pay1.updated!.dueAmount, 300);
  assert.equal(pay1.updated!.status, 'partial');
  assert.equal(pay1.updated!.payments.length, 2);

  const pay2 = applyPurchaseDuePayment(pay1.updated!, {
    amount: 300,
    date: '2027-01-01',
    now: 3000,
  });
  assert.equal(pay2.ok, true);
  assert.equal(pay2.updated!.paidAmount, 850);
  assert.equal(pay2.updated!.dueAmount, 0);
  assert.equal(pay2.updated!.status, 'paid');
});

test('applyPurchaseToInventory aggregates repeated items and respects flags without mutation', () => {
  const original: InventoryItem[] = [
    {
      id: 'inv-1',
      name: 'Type-C Cable',
      category: 'এক্সেসরিজ',
      purchasePrice: 70,
      sellingPrice: 150,
      stock: 5,
      lowStockAlert: 3,
      updatedAt: 100,
    },
    {
      id: 'inv-2',
      name: 'Earphone',
      category: 'এক্সেসরিজ',
      purchasePrice: 100,
      sellingPrice: 200,
      stock: 2,
      lowStockAlert: 2,
      updatedAt: 100,
    },
  ];

  const rec = createPurchaseRecord({
    supplierName: 'ABC Wholesale',
    date: '2026-12-30',
    items: [
      { inventoryId: 'inv-1', name: 'Type-C Cable', quantity: 4, unitPrice: 80 },
      { inventoryId: 'inv-1', name: 'Type-C Cable', quantity: 6, unitPrice: 85 },
      { name: 'Custom Item', quantity: 2, unitPrice: 50 },
    ],
    paidAmount: 950,
    stockUpdated: true,
    costUpdated: true,
    expenseLogged: true,
    now: 500,
  });

  const res = applyPurchaseToInventory(original, rec.items, {
    updateStock: true,
    updateUnitCost: true,
    now: 999,
  });

  assert.equal(res.updatedCount, 1);
  assert.equal(res.updatedInventory[0].stock, 15);
  assert.equal(res.updatedInventory[0].purchasePrice, 85);
  assert.equal(res.updatedInventory[1].stock, 2);
  // Original untouched
  assert.equal(original[0].stock, 5);
  assert.equal(original[0].purchasePrice, 70);

  const costOnly = applyPurchaseToInventory(original, rec.items, {
    updateStock: false,
    updateUnitCost: true,
    now: 999,
  });
  assert.equal(costOnly.updatedInventory[0].stock, 5);
  assert.equal(costOnly.updatedInventory[0].purchasePrice, 85);
});

test('summarizePurchases totals bills and groups supplier dues case-insensitively', () => {
  const r1 = createPurchaseRecord({
    supplierName: 'Karim Enterprise',
    supplierPhone: '01811111111',
    date: '2026-12-28',
    items: [{ name: 'Paper', quantity: 2, unitPrice: 500 }],
    paidAmount: 400,
    stockUpdated: true,
    costUpdated: false,
    expenseLogged: true,
    now: 1,
  });
  const r2 = createPurchaseRecord({
    supplierName: 'karim enterprise',
    date: '2026-12-29',
    items: [{ name: 'Ink', quantity: 1, unitPrice: 800 }],
    paidAmount: 0,
    stockUpdated: true,
    costUpdated: false,
    expenseLogged: false,
    now: 2,
  });
  const r3 = createPurchaseRecord({
    supplierName: 'Paid Supplier',
    date: '2026-12-30',
    items: [{ name: 'Cable', quantity: 5, unitPrice: 100 }],
    paidAmount: 500,
    stockUpdated: true,
    costUpdated: false,
    expenseLogged: true,
    now: 3,
  });

  const summary = summarizePurchases([r1, r2, r3]);
  assert.equal(summary.totalPurchased, 2300);
  assert.equal(summary.totalPaid, 900);
  assert.equal(summary.totalDue, 1400);
  assert.equal(summary.totalBills, 3);
  assert.equal(summary.dueBillsCount, 2);
  assert.equal(summary.paidBillsCount, 1);
  assert.equal(summary.supplierDues.length, 1);
  assert.equal(summary.supplierDues[0].dueAmount, 1400);
  assert.equal(summary.supplierDues[0].billCount, 2);
  assert.equal(summary.supplierDues[0].supplierPhone, '01811111111');
});
