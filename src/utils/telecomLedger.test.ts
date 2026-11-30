import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBakiPayment,
  applyLoanRepayment,
  calculateSavingsByFund,
  calculateTelecomSummary,
  deductInventoryStock,
  INVENTORY_CATEGORIES,
  type BakiRecord,
  type InventoryItem,
  type LoanRecord,
  type SavingsRecord,
  type TelecomTx,
} from './telecomLedger';

test('inventory categories exclude MFS', () => {
  const joined = INVENTORY_CATEGORIES.join(' ').toLowerCase();
  assert.equal(joined.includes('mfs'), false);
  assert.equal(joined.includes('বিকাশ'), false);
  assert.equal(joined.includes('নগদ'), false);
});

test('inventory stock deduction validates stock and decrements accurately', () => {
  const inventory: InventoryItem[] = [
    {
      id: 'i1',
      name: 'Type-C Cable',
      category: 'এক্সেসরিজ',
      purchasePrice: 100,
      sellingPrice: 200,
      stock: 5,
      lowStockAlert: 2,
      updatedAt: 1,
    },
  ];

  const bad = deductInventoryStock(inventory, 'i1', 6);
  assert.equal(bad.ok, false);
  assert.equal(bad.updatedInventory[0].stock, 5);

  const ok = deductInventoryStock(inventory, 'i1', 2);
  assert.equal(ok.ok, true);
  assert.equal(ok.updatedInventory[0].stock, 3);
});

test('baki payment and loan repayment enforce remaining cap and update balances', () => {
  const baki: BakiRecord[] = [
    {
      id: 'b1',
      customerName: 'Karim',
      phone: '01700000000',
      description: 'Charger',
      totalAmount: 1000,
      paidAmount: 200,
      date: '2026-11-30',
      payments: [],
      createdAt: 1,
    },
  ];
  const overBaki = applyBakiPayment(baki, 'b1', 900, '2026-11-30');
  assert.equal(overBaki.ok, false);

  const paidBaki = applyBakiPayment(baki, 'b1', 500, '2026-11-30', 'Partial');
  assert.equal(paidBaki.ok, true);
  assert.equal(paidBaki.updatedRecords[0].paidAmount, 700);

  const loans: LoanRecord[] = [
    {
      id: 'l1',
      lenderName: 'NGO Loan',
      lenderType: 'এনজিও / কিস্তি',
      principalAmount: 10000,
      totalPayable: 11000,
      paidAmount: 2000,
      installmentType: 'মাসিক',
      startDate: '2026-11-30',
      repayments: [],
      createdAt: 1,
    },
  ];
  const overLoan = applyLoanRepayment(loans, 'l1', 9500, '2026-11-30');
  assert.equal(overLoan.ok, false);

  const paidLoan = applyLoanRepayment(loans, 'l1', 3000, '2026-11-30');
  assert.equal(paidLoan.ok, true);
  assert.equal(paidLoan.updatedLoans[0].paidAmount, 5000);
});

test('summary calculates income, tools profit, baki, loan, savings deposit, and cash in hand', () => {
  const inventory: InventoryItem[] = [
    {
      id: 'i1',
      name: 'Earphone',
      category: 'এক্সেসরিজ',
      purchasePrice: 200,
      sellingPrice: 350,
      stock: 4,
      lowStockAlert: 5,
      updatedAt: 1,
    },
  ];
  const transactions: TelecomTx[] = [
    { id: 't1', kind: 'income', title: 'Sale', category: 'পণ্য বিক্রি', amount: 1000, date: '2026-11-30', createdAt: 1 },
    { id: 't2', kind: 'tools_income', title: 'Unlock', category: 'টুলস সার্ভিস', amount: 800, date: '2026-11-30', createdAt: 2 },
    { id: 't3', kind: 'tools_expense', title: 'Credit', category: 'টুলস খরচ', amount: 200, date: '2026-11-30', createdAt: 3 },
    { id: 't4', kind: 'expense', title: 'Rent', category: 'দৈনিক খরচ', amount: 400, date: '2026-11-30', createdAt: 4 },
  ];
  const bakiRecords: BakiRecord[] = [
    { id: 'b1', customerName: 'A', phone: '017', description: 'Part', totalAmount: 1000, paidAmount: 400, date: '2026-11-30', payments: [], createdAt: 1 },
  ];
  const loans: LoanRecord[] = [
    { id: 'l1', lenderName: 'Bank', lenderType: 'ব্যাংক', principalAmount: 5000, totalPayable: 5500, paidAmount: 1500, installmentType: 'মাসিক', startDate: '2026-11-30', repayments: [], createdAt: 1 },
  ];
  const savings: SavingsRecord[] = [
    { id: 's1', fundName: 'ব্যাংক ডিপিএস', action: 'deposit', amount: 1200, date: '2026-11-30', createdAt: 1 },
    { id: 's2', fundName: 'ব্যাংক ডিপিএস', action: 'withdraw', amount: 200, date: '2026-11-30', createdAt: 2 },
  ];

  const summary = calculateTelecomSummary({
    inventory,
    transactions,
    bakiRecords,
    loans,
    savings,
  });

  assert.equal(summary.dailyIncome, 1000);
  assert.equal(summary.toolsIncome, 800);
  assert.equal(summary.toolsExpense, 200);
  assert.equal(summary.toolsNetProfit, 600);
  assert.equal(summary.dailyExpense, 400);
  assert.equal(summary.inventoryCostValue, 800);
  assert.equal(summary.lowStockCount, 1);
  assert.equal(summary.totalBakiRemaining, 600);
  assert.equal(summary.totalLoanRemaining, 4000);
  assert.equal(summary.netSavingsBalance, 1000);
  // Cash in hand = (1000 + 800 + 400 + 5000 + 200) - (400 + 200 + 1500 + 1200) = 7400 - 3300 = 4100
  assert.equal(summary.cashInHand, 4100);

  const funds = calculateSavingsByFund(savings);
  assert.equal(funds.length, 1);
  assert.equal(funds[0].fundName, 'ব্যাংক ডিপিএস');
  assert.equal(funds[0].balance, 1000);
});
