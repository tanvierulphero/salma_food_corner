import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyInvoiceDuePayment,
  calculateInvoiceTotals,
  createSalesInvoiceRecord,
  deductInvoiceItemsFromInventory,
  generateNextInvoiceNumber,
  normalizeRotation,
  rotateInvoiceAngle,
  summarizeSalesInvoices,
  validateSalesInvoiceInput,
} from './documentComputerInvoice';
import type { InventoryItem } from './documentComputerLedger';

test('rotateInvoiceAngle wraps cleanly through 0, 90, 180, 270 degrees', () => {
  assert.equal(rotateInvoiceAngle(0, 90), 90);
  assert.equal(rotateInvoiceAngle(90, 90), 180);
  assert.equal(rotateInvoiceAngle(180, 90), 270);
  assert.equal(rotateInvoiceAngle(270, 90), 0);
  assert.equal(rotateInvoiceAngle(0, -90), 270);
  assert.equal(rotateInvoiceAngle(90, -90), 0);
  assert.equal(normalizeRotation(450), 90);
  assert.equal(normalizeRotation(-180), 180);
});

test('generateNextInvoiceNumber increments highest existing INV number', () => {
  assert.equal(generateNextInvoiceNumber([]), 'INV-001');
  assert.equal(
    generateNextInvoiceNumber([
      { invoiceNo: 'INV-001' },
      { invoiceNo: 'INV-012' },
      { invoiceNo: 'INV-007' },
    ]),
    'INV-013'
  );
});

test('calculateInvoiceTotals handles discount, profit, paid, due, and status', () => {
  const res = calculateInvoiceTotals(
    [
      { quantity: 2, unitPrice: 150, unitCost: 80 }, // 300 rev, 160 cost
      { quantity: 3, unitPrice: 50, unitCost: 0 }, // 150 rev, 0 cost
    ],
    50,
    250
  );
  assert.equal(res.subtotal, 450);
  assert.equal(res.discount, 50);
  assert.equal(res.totalAmount, 400);
  assert.equal(res.totalCost, 160);
  assert.equal(res.totalProfit, 240);
  assert.equal(res.paidAmount, 250);
  assert.equal(res.dueAmount, 150);
  assert.equal(res.totalQty, 5);
  assert.equal(res.status, 'partial');
});

test('validateSalesInvoiceInput validates stock sufficiency, discount, and overpayment', () => {
  const inventory: InventoryItem[] = [
    {
      id: 'inv-1',
      name: 'USB Cable',
      category: 'এক্সেসরিজ',
      purchasePrice: 70,
      sellingPrice: 150,
      stock: 3,
      lowStockAlert: 2,
      updatedAt: 1,
    },
  ];

  // Exceeds available stock
  assert.equal(
    validateSalesInvoiceInput({
      customerName: 'Hasan',
      date: '2026-12-30',
      items: [
        { source: 'inventory', inventoryId: 'inv-1', name: 'USB Cable', quantity: 2, unitPrice: 150 },
        { source: 'inventory', inventoryId: 'inv-1', name: 'USB Cable', quantity: 2, unitPrice: 150 },
      ],
      discount: 0,
      paidAmount: 0,
      inventory,
      deductStock: true,
    }).ok,
    false
  );

  // Discount greater than subtotal
  assert.equal(
    validateSalesInvoiceInput({
      customerName: 'Hasan',
      date: '2026-12-30',
      items: [{ source: 'custom_service', name: 'Photocopy', quantity: 10, unitPrice: 5 }],
      discount: 80,
      paidAmount: 0,
    }).ok,
    false
  );

  // Paid greater than net total
  assert.equal(
    validateSalesInvoiceInput({
      customerName: 'Hasan',
      date: '2026-12-30',
      items: [{ source: 'custom_service', name: 'Photocopy', quantity: 10, unitPrice: 5 }],
      discount: 10,
      paidAmount: 45,
    }).ok,
    false
  );

  // Valid hybrid invoice
  assert.equal(
    validateSalesInvoiceInput({
      customerName: 'Hasan',
      date: '2026-12-30',
      items: [
        { source: 'inventory', inventoryId: 'inv-1', name: 'USB Cable', quantity: 2, unitPrice: 150 },
        { source: 'custom_service', name: 'Color Print', quantity: 4, unitPrice: 20 },
      ],
      discount: 30,
      paidAmount: 200,
      inventory,
      deductStock: true,
    }).ok,
    true
  );
});

test('deductInvoiceItemsFromInventory only deducts inventory items without mutating source', () => {
  const original: InventoryItem[] = [
    {
      id: 'inv-1',
      name: 'USB Cable',
      category: 'এক্সেসরিজ',
      purchasePrice: 70,
      sellingPrice: 150,
      stock: 5,
      lowStockAlert: 2,
      soldCount: 1,
      updatedAt: 1,
    },
  ];

  const rec = createSalesInvoiceRecord({
    invoiceNo: 'INV-001',
    customerName: 'Rahim',
    date: '2026-12-30',
    items: [
      { source: 'inventory', inventoryId: 'inv-1', name: 'USB Cable', quantity: 2, unitPrice: 150, unitCost: 70 },
      { source: 'custom_service', name: 'Print', quantity: 5, unitPrice: 10, unitCost: 0 },
    ],
    discount: 0,
    paidAmount: 200,
    stockDeducted: true,
    incomeLogged: true,
    bakiSynced: true,
    now: 100,
  });

  const deducted = deductInvoiceItemsFromInventory(original, rec.items, 999);
  assert.equal(deducted.deductedCount, 1);
  assert.equal(deducted.updatedInventory[0].stock, 3);
  assert.equal(deducted.updatedInventory[0].soldCount, 3);
  assert.equal(original[0].stock, 5);
});

test('applyInvoiceDuePayment and summarizeSalesInvoices update status and totals cleanly', () => {
  const r1 = createSalesInvoiceRecord({
    invoiceNo: 'INV-001',
    customerName: 'Kamal',
    date: '2026-12-30',
    items: [{ source: 'custom_product', name: 'Pen Drive', quantity: 1, unitPrice: 600 }],
    discount: 50,
    paidAmount: 250,
    stockDeducted: false,
    incomeLogged: true,
    bakiSynced: false,
    now: 1,
  });
  assert.equal(r1.totalAmount, 550);
  assert.equal(r1.dueAmount, 300);

  const pay = applyInvoiceDuePayment(r1, {
    amount: 300,
    date: '2026-12-31',
    now: 2,
  });
  assert.equal(pay.ok, true);
  assert.equal(pay.updated!.status, 'paid');
  assert.equal(pay.updated!.dueAmount, 0);
  assert.equal(pay.updated!.payments.length, 2);

  const summary = summarizeSalesInvoices([pay.updated!, r1]);
  assert.equal(summary.totalBilled, 1100);
  assert.equal(summary.totalCollected, 800);
  assert.equal(summary.totalDue, 300);
  assert.equal(summary.totalDiscount, 100);
  assert.equal(summary.paidInvoicesCount, 1);
  assert.equal(summary.dueInvoicesCount, 1);
});
