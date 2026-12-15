import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomerBakiEntry,
  applyBakiPayment,
  applyLoanRepayment,
  buildTelecomPeriodReport,
  buildTelecomReportCsv,
  calculateLossSummary,
  calculateSavingsByFund,
  calculateTelecomSummary,
  canDeleteInventoryItem,
  computeCustomerLedgerRows,
  createBakiCustomer,
  createSeedBaki,
  createSeedInventory,
  createSeedLoans,
  createSeedSavings,
  createSeedTransactions,
  deductInventoryStock,
  deleteCustomerBakiEntry,
  filterBakiCustomers,
  getLoanRepaymentsWithSerial,
  getNextLoanInstallmentNumber,
  hasInventoryItemSales,
  normalizeCustomerBakiRecords,
  recordBakiSaleForCustomer,
  shiftYearMonth,
  shiftYmd,
  stripTelecomDemoData,
  updateBakiCustomerProfile,
  updateCustomerBakiEntry,
  validateLossInput,
  addTelecomTool,
  calculateToolPerformance,
  deleteTelecomTool,
  normalizeTelecomTools,
  resolveTelecomTxTitle,
  calculateHouseholdSummary,
  filterHouseholdTransactions,
  isHouseholdTx,
  INVENTORY_CATEGORIES,
  RECHARGE_COMMISSION_TYPES,
  SHOP_SERVICE_TYPES,
  type BakiRecord,
  type InventoryItem,
  type LoanRecord,
  type LossRecord,
  type SavingsFundItem,
  type SavingsRecord,
  type TelecomTx,
  type TelecomToolItem,
} from './telecomLedger';

test('inventory categories, recharge commissions, and shop services exclude MFS', () => {
  const joined = [
    ...INVENTORY_CATEGORIES,
    ...RECHARGE_COMMISSION_TYPES,
    ...SHOP_SERVICE_TYPES,
  ]
    .join(' ')
    .toLowerCase();
  assert.equal(joined.includes('mfs'), false);
  assert.equal(joined.includes('বিকাশ'), false);
  assert.equal(joined.includes('নগদ'), false);
  assert.equal(RECHARGE_COMMISSION_TYPES.includes('অফার বিক্রয়ের কমিশন'), true);
  assert.equal(RECHARGE_COMMISSION_TYPES.includes('কোম্পানি থেকে প্রাপ্ত কমিশন'), true);
  assert.equal(RECHARGE_COMMISSION_TYPES.includes('সিম বিক্রয়ের কমিশন'), true);
  assert.equal(SHOP_SERVICE_TYPES.includes('ফটোকপি'), true);
  assert.equal(SHOP_SERVICE_TYPES.includes('ডকুমেন্ট প্রিন্ট'), true);
  assert.equal(SHOP_SERVICE_TYPES.includes('ছবি'), true);
  assert.equal(SHOP_SERVICE_TYPES.includes('অনলাইন আবেদন'), true);
  assert.equal(SHOP_SERVICE_TYPES.includes('মোবাইল সার্ভিস'), true);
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

  const invalidDateLoan = applyLoanRepayment(loans, 'l1', 1000, 'invalid-date');
  assert.equal(invalidDateLoan.ok, false);

  const paidLoan = applyLoanRepayment(loans, 'l1', 3000, '2026-12-05', 'ডিসেম্বর কিস্তি');
  assert.equal(paidLoan.ok, true);
  assert.equal(paidLoan.updatedLoans[0].paidAmount, 5000);
  assert.equal(paidLoan.updatedLoans[0].repayments[0].date, '2026-12-05');
  assert.equal(paidLoan.updatedLoans[0].repayments[0].note, 'ডিসেম্বর কিস্তি');
});

test('summary calculates shop services, recharge commissions, tools profit, baki, loan, multiple savings funds, and cash in hand', () => {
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
    { id: 't5', kind: 'recharge_income', title: 'GP Offer', category: 'অফার বিক্রয়ের কমিশন', commissionType: 'অফার বিক্রয়ের কমিশন', amount: 300, date: '2026-11-30', createdAt: 5 },
    { id: 't6', kind: 'recharge_income', title: 'Robi Target', category: 'কোম্পানি থেকে প্রাপ্ত কমিশন', commissionType: 'কোম্পানি থেকে প্রাপ্ত কমিশন', amount: 500, date: '2026-11-30', createdAt: 6 },
    { id: 't7', kind: 'recharge_income', title: 'BL SIM', category: 'সিম বিক্রয়ের কমিশন', commissionType: 'সিম বিক্রয়ের কমিশন', amount: 200, date: '2026-11-30', createdAt: 7 },
    { id: 't8', kind: 'service_income', title: 'ফটোকপি', category: 'ফটোকপি', serviceType: 'ফটোকপি', amount: 150, date: '2026-11-30', createdAt: 8 },
    { id: 't9', kind: 'service_income', title: 'ডকুমেন্ট প্রিন্ট', category: 'ডকুমেন্ট প্রিন্ট', serviceType: 'ডকুমেন্ট প্রিন্ট', amount: 100, date: '2026-11-30', createdAt: 9 },
    { id: 't10', kind: 'service_income', title: 'পাসপোর্ট ছবি', category: 'ছবি', serviceType: 'ছবি', amount: 120, date: '2026-11-30', createdAt: 10 },
    { id: 't11', kind: 'service_income', title: 'কলেজ ভর্তি আবেদন', category: 'অনলাইন আবেদন', serviceType: 'অনলাইন আবেদন', amount: 230, date: '2026-11-30', createdAt: 11 },
    { id: 't12', kind: 'service_income', title: 'মোবাইল স্পিকার সার্ভিস', category: 'মোবাইল সার্ভিস', serviceType: 'মোবাইল সার্ভিস', amount: 400, date: '2026-11-30', createdAt: 12 },
  ];
  const bakiRecords: BakiRecord[] = [
    { id: 'b1', customerName: 'A', phone: '017', description: 'Part', totalAmount: 1000, paidAmount: 400, date: '2026-11-30', payments: [], createdAt: 1 },
  ];
  const loans: LoanRecord[] = [
    { id: 'l1', lenderName: 'Bank', lenderType: 'ব্যাংক', principalAmount: 5000, totalPayable: 5500, paidAmount: 1500, installmentType: 'মাসিক', startDate: '2026-11-30', repayments: [], createdAt: 1 },
  ];
  const fundsList: SavingsFundItem[] = [
    { id: 'sf-1', name: 'ব্যাংক ডিপিএস', createdAt: 1 },
    { id: 'sf-2', name: 'জরুরি ফান্ড', createdAt: 2 },
  ];
  const savings: SavingsRecord[] = [
    { id: 's1', fundId: 'sf-1', fundName: 'ব্যাংক ডিপিএস', action: 'deposit', amount: 1200, date: '2026-11-30', createdAt: 1 },
    { id: 's2', fundId: 'sf-1', fundName: 'ব্যাংক ডিপিএস', action: 'withdraw', amount: 200, date: '2026-11-30', createdAt: 2 },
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
  assert.equal(summary.rechargeIncome, 1000);
  assert.equal(summary.rechargeOfferCommission, 300);
  assert.equal(summary.rechargeCompanyCommission, 500);
  assert.equal(summary.rechargeSimCommission, 200);
  assert.equal(summary.serviceIncome, 1000);
  assert.equal(summary.servicePhotocopy, 150);
  assert.equal(summary.servicePrint, 100);
  assert.equal(summary.servicePhoto, 120);
  assert.equal(summary.serviceOnlineApp, 230);
  assert.equal(summary.serviceMobileService, 400);
  assert.equal(summary.totalSalesAndToolsIncome, 3800);
  assert.equal(summary.dailyExpense, 400);
  assert.equal(summary.inventoryCostValue, 800);
  assert.equal(summary.lowStockCount, 1);
  assert.equal(summary.totalBakiRemaining, 600);
  assert.equal(summary.totalLoanRemaining, 4000);
  assert.equal(summary.netSavingsBalance, 1000);
  // Cash in hand = (1000 + 800 + 1000 + 1000 + 400 + 5000) - (400 + 200 + 1500 + 1200) = 9200 - 3300 = 5900
  // (regular 'withdraw' does NOT auto-credit Cash in Hand; only 'to_cash' brings savings back into Cash)
  assert.equal(summary.cashInHand, 5900);

  const funds = calculateSavingsByFund(savings, fundsList);
  assert.equal(funds.length, 2);
  assert.equal(funds[0].fundName, 'ব্যাংক ডিপিএস');
  assert.equal(funds[0].balance, 1000);
  assert.equal(funds[1].fundName, 'জরুরি ফান্ড');
  assert.equal(funds[1].balance, 0);
});

test('stripTelecomDemoData clears all demo seed items while preserving real user records', () => {
  const realProduct: InventoryItem = {
    id: 'inv-1760000000000',
    name: 'Real Cable',
    category: 'এক্সেসরিজ',
    purchasePrice: 100,
    sellingPrice: 180,
    stock: 10,
    lowStockAlert: 2,
    updatedAt: 1,
  };
  const realTx: TelecomTx = {
    id: 'tx-1760000000000',
    kind: 'service_income',
    title: 'ফটোকপি',
    category: 'ফটোকপি',
    serviceType: 'ফটোকপি',
    amount: 250,
    date: '2026-11-30',
    createdAt: 1,
  };

  const cleaned = stripTelecomDemoData({
    inventory: [...createSeedInventory('2026-11-30'), realProduct],
    transactions: [...createSeedTransactions('2026-11-30'), realTx],
    bakiRecords: createSeedBaki('2026-11-30'),
    loans: createSeedLoans('2026-11-30'),
    savings: createSeedSavings('2026-11-30'),
  });

  assert.equal(cleaned.changed, true);
  assert.equal(cleaned.inventory.length, 1);
  assert.equal(cleaned.inventory[0].id, realProduct.id);
  assert.equal(cleaned.transactions.length, 1);
  assert.equal(cleaned.transactions[0].id, realTx.id);
  assert.equal(cleaned.bakiRecords.length, 0);
  assert.equal(cleaned.loans.length, 0);
  assert.equal(cleaned.savings.length, 0);

  const zeroSummary = calculateTelecomSummary({
    inventory: [],
    transactions: [],
    bakiRecords: [],
    loans: [],
    savings: [],
  });
  assert.equal(zeroSummary.cashInHand, 0);
  assert.equal(zeroSummary.totalLoanRemaining, 0);
  assert.equal(zeroSummary.inventoryCostValue, 0);
});

test('buildTelecomPeriodReport aggregates weekly, monthly, and yearly data and timeline rows accurately', () => {
  const transactions: TelecomTx[] = [
    { id: 't1', kind: 'service_income', title: 'ফটোকপি', category: 'ফটোকপি', serviceType: 'ফটোকপি', amount: 200, date: '2026-12-01', createdAt: 10 },
    { id: 't2', kind: 'recharge_income', title: 'অফার', category: 'অফার বিক্রয়ের কমিশন', commissionType: 'অফার বিক্রয়ের কমিশন', amount: 300, date: '2026-11-27', createdAt: 9 },
    { id: 't3', kind: 'tools_income', title: 'UnlockTool', category: 'টুলস সার্ভিস', amount: 500, date: '2026-11-10', createdAt: 8 },
    { id: 't4', kind: 'expense', title: 'বিদ্যুৎ বিল', category: 'দৈনিক খরচ', amount: 150, date: '2026-11-29', createdAt: 7 },
    { id: 't5', kind: 'income', title: 'চার্জার বিক্রি', category: 'পণ্য বিক্রি', amount: 1000, date: '2026-05-15', createdAt: 6 },
    { id: 't6', kind: 'income', title: 'গত বছর', category: 'পণ্য বিক্রি', amount: 999, date: '2025-12-31', createdAt: 5 },
  ];

  const bakiRecords: BakiRecord[] = [
    {
      id: 'b1',
      customerName: 'Karim',
      phone: '017',
      description: 'Cable',
      totalAmount: 1000,
      paidAmount: 400,
      date: '2026-11-10',
      payments: [{ id: 'bp1', amount: 400, date: '2026-11-28' }],
      createdAt: 1,
    },
  ];

  const loans: LoanRecord[] = [
    {
      id: 'l1',
      lenderName: 'Bank',
      lenderType: 'ব্যাংক',
      principalAmount: 10000,
      totalPayable: 11000,
      paidAmount: 1000,
      installmentType: 'মাসিক',
      startDate: '2026-11-05',
      repayments: [{ id: 'lr1', amount: 1000, date: '2026-11-30' }],
      createdAt: 1,
    },
  ];

  const savings: SavingsRecord[] = [
    { id: 's1', fundName: 'দোকান সেভিংস ফান্ড', action: 'deposit', amount: 600, date: '2026-11-28', createdAt: 1 },
    { id: 's2', fundName: 'দোকান সেভিংস ফান্ড', action: 'withdraw', amount: 100, date: '2026-11-29', createdAt: 2 },
  ];

  // Weekly ending 2026-12-01 (covers 2026-11-25 .. 2026-12-01)
  const weekly = buildTelecomPeriodReport({
    period: 'weekly',
    anchorDate: '2026-12-01',
    transactions,
    bakiRecords,
    loans,
    savings,
  });
  assert.equal(weekly.startDate, '2026-11-25');
  assert.equal(weekly.endDate, '2026-12-01');
  assert.equal(weekly.totalIncome, 500);
  assert.equal(weekly.totalExpense, 150);
  assert.equal(weekly.netOperatingProfit, 350);
  assert.equal(weekly.bakiCollectedInPeriod, 400);
  assert.equal(weekly.loanRepaidInPeriod, 1000);
  assert.equal(weekly.savingsDepositedInPeriod, 600);
  assert.equal(weekly.savingsWithdrawnInPeriod, 100);
  assert.equal(weekly.timelineRows.length, 7);
  assert.equal(
    weekly.timelineRows.reduce((s, r) => s + r.income, 0),
    weekly.totalIncome
  );

  // Monthly for 2026-11
  const monthly = buildTelecomPeriodReport({
    period: 'monthly',
    anchorDate: '2026-12-01',
    anchorMonth: '2026-11',
    transactions,
    bakiRecords,
    loans,
    savings,
  });
  assert.equal(monthly.totalIncome, 800); // 300 + 500
  assert.equal(monthly.totalExpense, 150);
  assert.equal(monthly.bakiBilledInPeriod, 1000);
  assert.equal(monthly.loanTakenInPeriod, 10000);
  assert.equal(
    monthly.timelineRows.reduce((s, r) => s + r.income, 0),
    monthly.totalIncome
  );

  // Yearly for 2026
  const yearly = buildTelecomPeriodReport({
    period: 'yearly',
    anchorDate: '2026-12-01',
    anchorYear: '2026',
    transactions,
    bakiRecords,
    loans,
    savings,
  });
  assert.equal(yearly.totalIncome, 2000); // 200 + 300 + 500 + 1000 (excludes 2025-12-31)
  assert.equal(yearly.timelineRows.length, 12);
  assert.equal(
    yearly.timelineRows.reduce((s, r) => s + r.income, 0),
    yearly.totalIncome
  );

  assert.equal(shiftYmd('2026-12-01', -6), '2026-11-25');
  assert.equal(shiftYearMonth('2026-01', -1), '2025-12');

  const csv = buildTelecomReportCsv(weekly);
  assert.equal(csv.includes('মোট আয়'), true);
  assert.equal(csv.includes('500'), true);
});

test('sold inventory items are permanently protected from deletion across cash and baki sales', () => {
  const unsold: InventoryItem = {
    id: 'inv-unsold',
    name: 'Test Case',
    category: 'এক্সেসরিজ',
    purchasePrice: 50,
    sellingPrice: 120,
    stock: 10,
    lowStockAlert: 2,
    updatedAt: 1,
  };

  // Restock-only expense does not count as a sale
  const restockOnlyTx: TelecomTx[] = [
    {
      id: 'tx-exp',
      kind: 'expense',
      title: 'Test Case স্টক ক্রয়',
      category: 'স্টক ক্রয়',
      amount: 250,
      inventoryId: 'inv-unsold',
      date: '2026-12-01',
      createdAt: 1,
    },
  ];
  assert.equal(hasInventoryItemSales(unsold, restockOnlyTx, []), false);
  assert.equal(canDeleteInventoryItem(unsold, restockOnlyTx, []).ok, true);

  // Deducting stock on sale sets soldCount and blocks deletion even if tx/baki cleared later
  const saleRes = deductInventoryStock([unsold], 'inv-unsold', 2);
  assert.equal(saleRes.ok, true);
  const soldItem = saleRes.updatedInventory[0];
  assert.equal(soldItem.soldCount, 2);
  assert.equal(hasInventoryItemSales(soldItem, [], []), true);
  const delCheck = canDeleteInventoryItem(soldItem, [], []);
  assert.equal(delCheck.ok, false);
  assert.ok(delCheck.error);

  // Legacy cash sale transaction or baki sale record without soldCount also blocks deletion
  const legacyCashTx: TelecomTx[] = [
    {
      id: 'tx-sale',
      kind: 'income',
      title: 'Test Case বিক্রি',
      category: 'পণ্য বিক্রি',
      amount: 120,
      inventoryId: 'inv-unsold',
      date: '2026-12-01',
      createdAt: 2,
    },
  ];
  assert.equal(canDeleteInventoryItem(unsold, legacyCashTx, []).ok, false);

  const bakiSale: BakiRecord[] = [
    {
      id: 'baki-sale',
      customerName: 'Rahim',
      phone: '017',
      description: 'Test Case (1 পিস)',
      totalAmount: 120,
      paidAmount: 0,
      inventoryId: 'inv-unsold',
      date: '2026-12-01',
      payments: [],
      createdAt: 3,
    },
  ];
  assert.equal(canDeleteInventoryItem(unsold, [], bakiSale).ok, false);
});

test('financial loss validation, summary metrics, and period report aggregation work accurately', () => {
  assert.equal(
    validateLossInput({ whatLost: '', reason: 'পড়ে গেছে', amount: 500, date: '2026-12-01' }).ok,
    false
  );
  assert.equal(
    validateLossInput({ whatLost: 'ডিসপ্লে', reason: '   ', amount: 500, date: '2026-12-01' }).ok,
    false
  );
  assert.equal(
    validateLossInput({ whatLost: 'ডিসপ্লে', reason: 'পড়ে গেছে', amount: 0, date: '2026-12-01' }).ok,
    false
  );
  assert.equal(
    validateLossInput({ whatLost: 'ডিসপ্লে', reason: 'পড়ে গেছে', amount: 500, date: 'invalid' }).ok,
    false
  );
  assert.equal(
    validateLossInput({ whatLost: 'ডিসপ্লে', reason: 'পড়ে গেছে', amount: 500, date: '2026-12-01' }).ok,
    true
  );

  const losses: LossRecord[] = [
    {
      id: 'loss-1',
      whatLost: 'স্যামসাং ডিসপ্লে নষ্ট',
      reason: 'ফিটিং করার সময় হাত থেকে পড়ে ভেঙে গেছে',
      amount: 1200,
      date: '2026-12-01',
      createdAt: 3,
    },
    {
      id: 'loss-2',
      whatLost: 'ভুল নম্বরে রিচার্জ',
      reason: 'কাস্টমার ভুল নম্বর দেওয়ায় টাকা ফেরত আসেনি',
      amount: 300,
      date: '2026-12-02',
      createdAt: 2,
    },
    {
      id: 'loss-3',
      whatLost: 'পুরনো হেডফোন নষ্ট',
      reason: 'পানির কারণে নষ্ট হয়েছে',
      amount: 500,
      date: '2026-11-15',
      createdAt: 1,
    },
  ];

  const lossSummary = calculateLossSummary(losses, '2026-12-01');
  assert.equal(lossSummary.totalLoss, 2000);
  assert.equal(lossSummary.todayLoss, 1200);
  assert.equal(lossSummary.thisMonthLoss, 1500);
  assert.equal(lossSummary.lossCount, 3);

  const fullSummary = calculateTelecomSummary({
    inventory: [],
    transactions: [],
    bakiRecords: [],
    loans: [],
    savings: [],
    losses,
  });
  assert.equal(fullSummary.totalLoss, 2000);
  assert.equal(fullSummary.lossCount, 3);
  assert.equal(fullSummary.cashInHand, 0);

  const decReport = buildTelecomPeriodReport({
    period: 'monthly',
    anchorDate: '2026-12-01',
    anchorMonth: '2026-12',
    transactions: [],
    bakiRecords: [],
    loans: [],
    savings: [],
    losses,
  });
  assert.equal(decReport.totalLossInPeriod, 1500);
  assert.equal(decReport.lossCountInPeriod, 2);

  const csv = buildTelecomReportCsv(decReport);
  assert.equal(csv.includes('আর্থিক ক্ষতি'), true);
  assert.equal(csv.includes('1500'), true);
});

test('customer-centric baki khata organizes due/gave and partial/full payments under each customer with running balance', () => {
  // 1) Create customer with empty initial balance
  const created = createBakiCustomer([], {
    customerName: 'করিম স্টোর',
    phone: '01755001122',
    address: 'চৌরাস্তা',
    date: '2026-12-01',
  });
  assert.equal(created.ok, true);
  assert.ok(created.customer);
  assert.equal(created.updatedRecords.length, 1);
  assert.equal(created.customer.totalAmount, 0);
  assert.equal(created.customer.paidAmount, 0);

  // Duplicate customer prevention
  const dup = createBakiCustomer(created.updatedRecords, {
    customerName: 'করিম স্টোর',
    phone: '01755001122',
    date: '2026-12-01',
  });
  assert.equal(dup.ok, false);

  const custId = created.customer.id;

  // 2) Add first due (বাকি / দিলাম)
  const step1 = addCustomerBakiEntry(created.updatedRecords, custId, {
    type: 'due',
    amount: 1500,
    date: '2026-12-01',
    description: 'স্যামসাং ডিসপ্লে',
  });
  assert.equal(step1.ok, true);
  assert.equal(step1.updatedRecords[0].totalAmount, 1500);
  assert.equal(step1.updatedRecords[0].paidAmount, 0);

  // 3) Add partial payment (জমা / পেলাম আংশিকভাবে)
  const step2 = addCustomerBakiEntry(step1.updatedRecords, custId, {
    type: 'payment',
    amount: 600,
    date: '2026-12-02',
    description: 'আংশিক নগদ জমা',
  });
  assert.equal(step2.ok, true);
  assert.equal(step2.updatedRecords[0].totalAmount, 1500);
  assert.equal(step2.updatedRecords[0].paidAmount, 600);

  // 4) Add second due + another partial payment
  const step3 = addCustomerBakiEntry(step2.updatedRecords, custId, {
    type: 'due',
    amount: 400,
    date: '2026-12-03',
    description: 'ফাস্ট চার্জার',
  });
  const step4 = addCustomerBakiEntry(step3.updatedRecords, custId, {
    type: 'payment',
    amount: 300,
    date: '2026-12-04',
    description: 'আংশিক বিকাশ জমা',
  });
  assert.equal(step4.updatedRecords[0].totalAmount, 1900);
  assert.equal(step4.updatedRecords[0].paidAmount, 900);

  // Running balance check (newest first)
  const rows = computeCustomerLedgerRows(step4.updatedRecords[0]);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].runningBalance, 1000); // after -300 on 12-04
  assert.equal(rows[1].runningBalance, 1300); // after +400 on 12-03
  assert.equal(rows[2].runningBalance, 900);  // after -600 on 12-02
  assert.equal(rows[3].runningBalance, 1500); // after +1500 on 12-01

  // 5) Edit and delete entry updates customer totals cleanly
  const edited = updateCustomerBakiEntry(step4.updatedRecords, custId, rows[0].id, {
    type: 'payment',
    amount: 500,
    date: '2026-12-04',
    description: 'আপডেটেড জমা',
  });
  assert.equal(edited.ok, true);
  assert.equal(edited.updatedRecords[0].paidAmount, 1100);

  const deleted = deleteCustomerBakiEntry(edited.updatedRecords, custId, rows[0].id);
  assert.equal(deleted.ok, true);
  assert.equal(deleted.updatedRecords[0].paidAmount, 600);

  // 6) Update customer profile
  const renamed = updateBakiCustomerProfile(deleted.updatedRecords, custId, {
    customerName: 'করিম টেলিকম',
    phone: '01755001122',
    address: 'নতুন বাজার',
  });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.updatedRecords[0].customerName, 'করিম টেলিকম');

  // 7) Inventory baki sale attaches directly to existing customer + protects inventory item
  const soldRes = recordBakiSaleForCustomer(renamed.updatedRecords, {
    customerId: custId,
    customerName: 'করিম টেলিকম',
    phone: '01755001122',
    productName: 'Earphone',
    quantity: 1,
    totalAmount: 500,
    paidNow: 200,
    inventoryId: 'inv-protected-1',
    date: '2026-12-05',
  });
  assert.equal(soldRes.ok, true);
  assert.equal(soldRes.customerId, custId);
  assert.equal(soldRes.updatedRecords[0].totalAmount, 2400); // 1900 + 500
  assert.equal(soldRes.updatedRecords[0].paidAmount, 800);   // 600 + 200
  assert.equal(
    hasInventoryItemSales(
      {
        id: 'inv-protected-1',
        name: 'Earphone',
        category: 'এক্সেসরিজ',
        purchasePrice: 300,
        sellingPrice: 500,
        stock: 3,
        lowStockAlert: 1,
        updatedAt: 1,
      },
      [],
      soldRes.updatedRecords
    ),
    true
  );

  // 8) Period report accurately scopes per-entry dates within a customer
  const dec5Report = buildTelecomPeriodReport({
    period: 'weekly',
    anchorDate: '2026-12-05',
    transactions: [],
    bakiRecords: soldRes.updatedRecords,
    loans: [],
    savings: [],
  });
  assert.equal(dec5Report.bakiBilledInPeriod, 2400);
  assert.equal(dec5Report.bakiCollectedInPeriod, 800);

  // 9) Legacy flat BakiRecords sharing the same phone merge cleanly under 1 customer
  const legacy: BakiRecord[] = [
    {
      id: 'leg-1',
      customerName: 'রফিক',
      phone: '01811223344',
      description: 'ব্যাটারি',
      totalAmount: 500,
      paidAmount: 100,
      date: '2026-11-20',
      payments: [{ id: 'p1', amount: 100, date: '2026-11-21', note: 'আংশিক' }],
      createdAt: 10,
    },
    {
      id: 'leg-2',
      customerName: 'রফিক',
      phone: '01811223344',
      description: 'কেবল',
      totalAmount: 300,
      paidAmount: 0,
      date: '2026-11-22',
      payments: [],
      createdAt: 20,
    },
  ];
  const migrated = normalizeCustomerBakiRecords(legacy);
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].totalAmount, 800);
  assert.equal(migrated[0].paidAmount, 100);
  assert.equal(migrated[0].entries?.length, 3);
});

test('filterBakiCustomers searches by name, phone (with/without dashes), address, entry description, and status', () => {
  const c1: BakiRecord = {
    id: 'c1',
    customerName: 'করিম টেলিকম',
    phone: '01755-001122',
    address: 'চৌরাস্তা বাজার',
    description: 'নিয়মিত ক্রেতা',
    totalAmount: 1000,
    paidAmount: 400,
    date: '2026-12-01',
    payments: [{ id: 'p1', amount: 400, date: '2026-12-01' }],
    entries: [
      { id: 'e1', type: 'due', amount: 1000, date: '2026-12-01', description: 'স্যামসাং ডিসপ্লে', createdAt: 1 },
      { id: 'e2', type: 'payment', amount: 400, date: '2026-12-01', description: 'জমা', createdAt: 2 },
    ],
    createdAt: 1,
  };
  const c2: BakiRecord = {
    id: 'c2',
    customerName: 'হাসান স্টোর',
    phone: '01811998877',
    address: 'স্টেশন রোড',
    description: '',
    totalAmount: 500,
    paidAmount: 500,
    date: '2026-12-01',
    payments: [{ id: 'p2', amount: 500, date: '2026-12-01' }],
    entries: [
      { id: 'e3', type: 'due', amount: 500, date: '2026-12-01', description: 'চার্জার', createdAt: 3 },
      { id: 'e4', type: 'payment', amount: 500, date: '2026-12-01', description: 'পরিশোধ', createdAt: 4 },
    ],
    createdAt: 2,
  };

  assert.equal(filterBakiCustomers([c1, c2], 'হাসান').map((c) => c.id).join(','), 'c2');
  assert.equal(filterBakiCustomers([c1, c2], '01755001122').map((c) => c.id).join(','), 'c1');
  assert.equal(filterBakiCustomers([c1, c2], 'চৌরাস্তা').map((c) => c.id).join(','), 'c1');
  assert.equal(filterBakiCustomers([c1, c2], 'ডিসপ্লে').map((c) => c.id).join(','), 'c1');
  assert.equal(filterBakiCustomers([c1, c2], '', 'due').map((c) => c.id).join(','), 'c1');
  assert.equal(filterBakiCustomers([c1, c2], '', 'settled').map((c) => c.id).join(','), 'c2');
});

test('addTelecomTool and deleteTelecomTool manage software and hardware tools correctly', () => {
  const initial = [
    { id: 't1', name: 'UnlockTool', purchaseDate: '2026-01-01', purchaseCost: 3500, createdAt: 1 },
  ];
  const added = addTelecomTool(initial, {
    name: 'Miracle Box',
    purchaseDate: '2026-12-01',
    purchaseCost: 2000,
    note: 'ডঙ্গল',
  });
  assert.equal(added.ok, true);
  assert.equal(added.updatedTools.length, 2);
  assert.equal(added.updatedTools[0].name, 'Miracle Box');

  // Prevent duplicate names
  const dup = addTelecomTool(added.updatedTools, {
    name: 'unlocktool',
    purchaseDate: '2026-12-01',
    purchaseCost: 100,
  });
  assert.equal(dup.ok, false);

  // Delete tool
  const del = deleteTelecomTool(added.updatedTools, 't1');
  assert.equal(del.ok, true);
  assert.equal(del.updatedTools.length, 1);
  assert.ok(del.updatedTools[0].id.startsWith('tool-'));
});

test('calculateToolPerformance tracks cost recovery, avoids double-counting initial purchase tx, and detects profit', () => {
  const tools: TelecomToolItem[] = [
    { id: 't1', name: 'UnlockTool', purchaseDate: '2026-01-01', purchaseCost: 3000, createdAt: 1 },
    { id: 't2', name: 'Chimera Tool', purchaseDate: '2026-02-01', purchaseCost: 4000, createdAt: 2 },
    { id: 't3', name: 'EFT Pro', purchaseDate: '2026-03-01', purchaseCost: 1500, createdAt: 3 },
  ];

  const txs: TelecomTx[] = [
    // Auto-logged purchase expense for UnlockTool (should not double count with purchaseCost 3000)
    {
      id: 'tx1',
      kind: 'tools_expense',
      title: 'টুলস ক্রয়: UnlockTool',
      category: 'টুলস খরচ',
      amount: 3000,
      toolName: 'UnlockTool',
      date: '2026-01-01',
      createdAt: 1,
    },
    // Extra credit/renewal expense for UnlockTool
    {
      id: 'tx2',
      kind: 'tools_expense',
      title: 'UnlockTool ক্রেডিট',
      category: 'টুলস খরচ',
      amount: 500,
      toolName: 'UnlockTool',
      date: '2026-01-10',
      createdAt: 2,
    },
    // Income for UnlockTool: 4500 total -> totalCost = 3500, profit = +1000
    {
      id: 'tx3',
      kind: 'tools_income',
      title: 'FRP Unlock',
      category: 'টুলস সার্ভিস',
      amount: 4500,
      toolName: 'UnlockTool',
      date: '2026-01-15',
      createdAt: 3,
    },
    // Chimera Tool recovering: 2000 income vs 4000 cost -> 50% recovered, 2000 remaining
    {
      id: 'tx4',
      kind: 'tools_income',
      title: 'IMEI Repair',
      category: 'টুলস সার্ভিস',
      amount: 2000,
      toolName: 'Chimera Tool',
      date: '2026-02-10',
      createdAt: 4,
    },
    // EFT Pro exact breakeven: 1500 income vs 1500 cost
    {
      id: 'tx5',
      kind: 'tools_income',
      title: 'Flash',
      category: 'টুলস সার্ভিস',
      amount: 1500,
      toolName: 'EFT Pro',
      date: '2026-03-05',
      createdAt: 5,
    },
  ];

  const perf = calculateToolPerformance(tools, txs);
  assert.equal(perf.perTool['t1'].totalCost, 3500);
  assert.equal(perf.perTool['t1'].totalIncome, 4500);
  assert.equal(perf.perTool['t1'].netProfit, 1000);
  assert.equal(perf.perTool['t1'].remainingToRecover, 0);
  assert.equal(perf.perTool['t1'].recoveryPercent, 100);
  assert.equal(perf.perTool['t1'].status, 'profit');

  assert.equal(perf.perTool['t2'].totalCost, 4000);
  assert.equal(perf.perTool['t2'].totalIncome, 2000);
  assert.equal(perf.perTool['t2'].remainingToRecover, 2000);
  assert.equal(perf.perTool['t2'].recoveryPercent, 50);
  assert.equal(perf.perTool['t2'].status, 'recovering');

  assert.equal(perf.perTool['t3'].status, 'breakeven');
  assert.equal(perf.perTool['t3'].remainingToRecover, 0);

  assert.equal(perf.totalInvestment, 8500);
  assert.equal(perf.totalExtraExpense, 500);
  assert.equal(perf.totalCost, 9000);
  assert.equal(perf.totalIncome, 8000);
  assert.equal(perf.netProfit, -1000);
  assert.equal(perf.remainingToRecover, 1000);
  assert.equal(perf.profitableCount, 1);
  assert.equal(perf.recoveredCount, 2);
});

test('calculateTelecomSummary scopes income, expense, breakdowns, and losses to monthFilter while keeping live cashInHand', () => {
  const txs: TelecomTx[] = [
    {
      id: 'm-prev-1',
      kind: 'service_income',
      title: 'আগের মাসের সার্ভিস',
      category: 'সার্ভিস আয়',
      serviceType: 'ফটোকপি',
      amount: 1200,
      date: '2026-11-25',
      createdAt: 1,
    },
    {
      id: 'm-prev-2',
      kind: 'expense',
      title: 'আগের মাসের খরচ',
      category: 'দোকান খরচ',
      amount: 300,
      date: '2026-11-26',
      createdAt: 2,
    },
    {
      id: 'm-cur-1',
      kind: 'service_income',
      title: 'চলতি মাসের প্রিন্ট',
      category: 'সার্ভিস আয়',
      serviceType: 'ডকুমেন্ট প্রিন্ট',
      amount: 500,
      date: '2026-12-01',
      createdAt: 3,
    },
    {
      id: 'm-cur-2',
      kind: 'recharge_income',
      title: 'অফার কমিশন',
      category: 'রিচার্জ কমিশন',
      commissionType: 'অফার বিক্রয়ের কমিশন',
      amount: 250,
      date: '2026-12-02',
      createdAt: 4,
    },
    {
      id: 'm-cur-3',
      kind: 'tools_income',
      title: 'UnlockTool সার্ভিস',
      category: 'টুলস আয়',
      toolName: 'UnlockTool',
      amount: 400,
      date: '2026-12-02',
      createdAt: 5,
    },
    {
      id: 'm-cur-4',
      kind: 'tools_expense',
      title: 'ক্রেডিট',
      category: 'টুলস খরচ',
      toolName: 'UnlockTool',
      amount: 150,
      date: '2026-12-02',
      createdAt: 6,
    },
  ];

  const losses = [
    { id: 'l-prev', whatLost: 'আগের ক্ষতি', reason: 'অন্য', amount: 600, date: '2026-11-10', createdAt: 1 },
    { id: 'l-cur', whatLost: 'নতুন ক্ষতি', reason: 'নষ্ট', amount: 200, date: '2026-12-02', createdAt: 2 },
  ];

  const monthly = calculateTelecomSummary({
    inventory: [],
    transactions: txs,
    bakiRecords: [],
    loans: [],
    savings: [],
    losses,
    monthFilter: '2026-12',
  });

  assert.equal(monthly.serviceIncome, 500);
  assert.equal(monthly.servicePrint, 500);
  assert.equal(monthly.servicePhotocopy, 0);
  assert.equal(monthly.rechargeIncome, 250);
  assert.equal(monthly.toolsIncome, 400);
  assert.equal(monthly.toolsExpense, 150);
  assert.equal(monthly.toolsNetProfit, 250);
  assert.equal(monthly.totalSalesAndToolsIncome, 1150);
  assert.equal(monthly.totalBusinessExpense, 150);
  assert.equal(monthly.operatingProfit, 1000);
  assert.equal(monthly.totalLoss, 200);
  assert.equal(monthly.lossCount, 1);
  // cashInHand reflects all-time real wallet balance: (1200 - 300) + (1150 - 150) = 1900
  assert.equal(monthly.cashInHand, 1900);
});

test('applyLoanRepayment assigns sequential installmentNumber and resolves legacy repayment serials', () => {
  const initialLoan: LoanRecord = {
    id: 'loan-serial-1',
    lenderName: 'আশা এনজিও',
    lenderType: 'এনজিও / কিস্তি',
    principalAmount: 10000,
    totalPayable: 12000,
    paidAmount: 0,
    installmentType: 'মাসিক',
    startDate: '2026-11-01',
    installmentDueDate: '2026-12-05',
    repayments: [],
    createdAt: 1,
  };

  assert.equal(getNextLoanInstallmentNumber(initialLoan.repayments), 1);

  const first = applyLoanRepayment([initialLoan], 'loan-serial-1', 2000, '2026-12-01');
  assert.equal(first.ok, true);
  assert.equal(first.updatedLoans[0].repayments[0].installmentNumber, 1);
  assert.equal(first.updatedLoans[0].repayments[0].note, '1নং কিস্তি পরিশোধ');
  assert.equal(getNextLoanInstallmentNumber(first.updatedLoans[0].repayments), 2);

  const second = applyLoanRepayment(first.updatedLoans, 'loan-serial-1', 2500, '2026-12-10', 'সময়মতো জমা');
  assert.equal(second.ok, true);
  assert.equal(second.updatedLoans[0].repayments[0].installmentNumber, 2);
  assert.equal(second.updatedLoans[0].repayments[0].note, 'সময়মতো জমা');
  assert.equal(getNextLoanInstallmentNumber(second.updatedLoans[0].repayments), 3);

  const serialList = getLoanRepaymentsWithSerial(second.updatedLoans[0].repayments);
  assert.deepEqual(
    serialList.map((rp) => rp.serialNumber),
    [2, 1]
  );

  // Legacy repayments stored newest-first without installmentNumber derive chronological serials
  const legacyRepayments = [
    { id: 'old-2', amount: 1500, date: '2026-11-20' },
    { id: 'old-1', amount: 1500, date: '2026-11-10' },
  ];
  assert.deepEqual(
    getLoanRepaymentsWithSerial(legacyRepayments).map((rp) => rp.serialNumber),
    [2, 1]
  );
  assert.equal(getNextLoanInstallmentNumber(legacyRepayments), 3);
});

test('resolveTelecomTxTitle automatically derives transaction titles when title field is omitted', () => {
  assert.equal(
    resolveTelecomTxTitle({ kind: 'service_income', serviceType: 'অনলাইন আবেদন' }),
    'অনলাইন আবেদন'
  );
  assert.equal(
    resolveTelecomTxTitle({ kind: 'recharge_income', commissionType: 'অফার বিক্রয়ের কমিশন' }),
    'অফার বিক্রয়ের কমিশন'
  );
  assert.equal(
    resolveTelecomTxTitle({ kind: 'tools_income', toolName: 'UnlockTool' }),
    'UnlockTool সার্ভিস'
  );
  assert.equal(
    resolveTelecomTxTitle({ kind: 'tools_expense', toolName: 'Chimera Tool' }),
    'Chimera Tool ক্রেডিট / খরচ'
  );
  assert.equal(
    resolveTelecomTxTitle({ kind: 'expense', note: 'দোকান ভাড়া' }),
    'দোকান ভাড়া'
  );
  assert.equal(resolveTelecomTxTitle({ kind: 'expense' }), 'দৈনিক খরচ');
  assert.equal(
    resolveTelecomTxTitle({ kind: 'income', existingTitle: 'চার্জার বিক্রি (2 পিস)' }),
    'চার্জার বিক্রি (2 পিস)'
  );
});

test('baki entries, baki payments, baki inventory sales, and loan repayments automatically record 12h time', () => {
  const created = createBakiCustomer([], {
    customerName: 'নাহিদ',
    phone: '01911223344',
    date: '2026-12-04',
  });
  assert.equal(created.ok, true);
  const cid = created.customer!.id;

  const addedDue = addCustomerBakiEntry(created.updatedRecords, cid, {
    type: 'due',
    amount: 700,
    date: '2026-12-04',
    description: 'চার্জার',
  });
  assert.equal(addedDue.ok, true);
  assert.match(addedDue.updatedRecords[0].entries![0].time || '', /^\d{2}:\d{2} (AM|PM)$/);

  const paidBaki = applyBakiPayment(addedDue.updatedRecords, cid, 300, '2026-12-04', 'নগদ');
  assert.equal(paidBaki.ok, true);
  assert.match(paidBaki.updatedRecords[0].payments[0].time || '', /^\d{2}:\d{2} (AM|PM)$/);
  assert.match(paidBaki.updatedRecords[0].entries![0].time || '', /^\d{2}:\d{2} (AM|PM)$/);

  const bakiSale = recordBakiSaleForCustomer(paidBaki.updatedRecords, {
    customerId: cid,
    customerName: 'নাহিদ',
    phone: '01911223344',
    productName: 'Earphone',
    quantity: 1,
    totalAmount: 400,
    paidNow: 100,
    inventoryId: 'inv-time-1',
    date: '2026-12-04',
  });
  assert.equal(bakiSale.ok, true);
  assert.match(bakiSale.updatedRecords[0].entries![0].time || '', /^\d{2}:\d{2} (AM|PM)$/);

  const loanRes = applyLoanRepayment(
    [
      {
        id: 'l-time-1',
        lenderName: 'ব্র্যাক',
        lenderType: 'এনজিও / কিস্তি',
        principalAmount: 5000,
        totalPayable: 5500,
        paidAmount: 0,
        installmentType: 'মাসিক',
        startDate: '2026-12-01',
        repayments: [],
        createdAt: 1,
      },
    ],
    'l-time-1',
    1000,
    '2026-12-04'
  );
  assert.equal(loanRes.ok, true);
  assert.match(loanRes.updatedLoans[0].repayments[0].time || '', /^\d{2}:\d{2} (AM|PM)$/);
});

test('savings deposit reduces cashInHand, regular withdraw does not add to cash, and to_cash explicitly adds back to cashInHand', () => {
  const baseTx: TelecomTx[] = [
    {
      id: 'tx-cash-in',
      kind: 'service_income',
      title: 'ফটোকপি',
      category: 'ফটোকপি',
      serviceType: 'ফটোকপি',
      amount: 10000,
      date: '2026-12-04',
      createdAt: 1,
    },
  ];
  const fundsList: SavingsFundItem[] = [{ id: 'sf-brac', name: 'ব্র্যাক এনজিও', createdAt: 1 }];

  // 1) Deposit 4000 into savings -> cashInHand drops 10000 -> 6000, savings balance = 4000
  const afterDeposit = calculateTelecomSummary({
    inventory: [],
    transactions: baseTx,
    bakiRecords: [],
    loans: [],
    savings: [
      { id: 's1', fundId: 'sf-brac', fundName: 'ব্র্যাক এনজিও', action: 'deposit', amount: 4000, date: '2026-12-04', createdAt: 1 },
    ],
  });
  assert.equal(afterDeposit.cashInHand, 6000);
  assert.equal(afterDeposit.netSavingsBalance, 4000);

  // 2) Regular withdraw 1000 (external use) -> savings drops 4000 -> 3000, cashInHand STAYS 6000
  const afterWithdraw = calculateTelecomSummary({
    inventory: [],
    transactions: baseTx,
    bakiRecords: [],
    loans: [],
    savings: [
      { id: 's1', fundId: 'sf-brac', fundName: 'ব্র্যাক এনজিও', action: 'deposit', amount: 4000, date: '2026-12-04', createdAt: 1 },
      { id: 's2', fundId: 'sf-brac', fundName: 'ব্র্যাক এনজিও', action: 'withdraw', amount: 1000, date: '2026-12-04', createdAt: 2 },
    ],
  });
  assert.equal(afterWithdraw.netSavingsBalance, 3000);
  assert.equal(afterWithdraw.cashInHand, 6000);
  assert.equal(afterWithdraw.totalSavingsBroughtToCash, 0);

  // 3) Bring to cash 1500 ('to_cash' / ক্যাশে আনুন) -> savings drops 3000 -> 1500, cashInHand rises 6000 -> 7500
  const savingsWithCashIn: SavingsRecord[] = [
    { id: 's1', fundId: 'sf-brac', fundName: 'ব্র্যাক এনজিও', action: 'deposit', amount: 4000, date: '2026-12-04', createdAt: 1 },
    { id: 's2', fundId: 'sf-brac', fundName: 'ব্র্যাক এনজিও', action: 'withdraw', amount: 1000, date: '2026-12-04', createdAt: 2 },
    { id: 's3', fundId: 'sf-brac', fundName: 'ব্র্যাক এনজিও', action: 'to_cash', amount: 1500, date: '2026-12-04', createdAt: 3 },
  ];
  const afterToCash = calculateTelecomSummary({
    inventory: [],
    transactions: baseTx,
    bakiRecords: [],
    loans: [],
    savings: savingsWithCashIn,
  });
  assert.equal(afterToCash.netSavingsBalance, 1500);
  assert.equal(afterToCash.cashInHand, 7500);
  assert.equal(afterToCash.totalSavingsBroughtToCash, 1500);

  const byFund = calculateSavingsByFund(savingsWithCashIn, fundsList);
  assert.equal(byFund[0].deposited, 4000);
  assert.equal(byFund[0].withdrawn, 2500);
  assert.equal(byFund[0].broughtToCash, 1500);
  assert.equal(byFund[0].balance, 1500);
});

test('household expense (সংসার খরচ) reduces cashInHand without skewing business dailyExpense or operatingProfit', () => {
  const txs: TelecomTx[] = [
    {
      id: 'biz-inc',
      kind: 'service_income',
      title: 'ফটোকপি',
      category: 'ফটোকপি',
      serviceType: 'ফটোকপি',
      amount: 3000,
      date: '2026-12-10',
      createdAt: 1,
    },
    {
      id: 'biz-exp',
      kind: 'expense',
      title: 'দোকান বিদ্যুৎ বিল',
      category: 'দৈনিক খরচ',
      amount: 500,
      date: '2026-12-10',
      createdAt: 2,
    },
    {
      id: 'hh-1',
      kind: 'expense',
      title: 'সংসার খরচ (তানভীর) - বাজার খরচ',
      category: 'সংসার খরচ',
      householdCategory: 'বাজার খরচ',
      person: 'Tanvir',
      isHousehold: true,
      amount: 800,
      date: '2026-12-10',
      note: 'মাছ ও সবজি',
      createdAt: 3,
    },
    {
      id: 'hh-2',
      kind: 'expense',
      title: 'সংসার খরচ (তানভীর) - বাসা ভাড়া',
      category: 'সংসার খরচ',
      householdCategory: 'বাসা ভাড়া',
      person: 'Tanvir',
      isHousehold: true,
      amount: 400,
      date: '2026-12-01',
      createdAt: 4,
    },
  ];

  assert.equal(isHouseholdTx(txs[1]), false);
  assert.equal(isHouseholdTx(txs[2]), true);

  const summary = calculateTelecomSummary({
    inventory: [],
    transactions: txs,
    bakiRecords: [],
    loans: [],
    savings: [],
  });

  assert.equal(summary.dailyExpense, 500);
  assert.equal(summary.householdExpense, 1200);
  assert.equal(summary.totalBusinessExpense, 500);
  assert.equal(summary.operatingProfit, 2500); // 3000 - 500 (excludes household expense)
  assert.equal(summary.cashInHand, 1300); // 3000 - (500 + 800 + 400)

  const report = buildTelecomPeriodReport({
    period: 'monthly',
    anchorDate: '2026-12-10',
    anchorMonth: '2026-12',
    transactions: txs,
    bakiRecords: [],
    loans: [],
    savings: [],
  });

  assert.equal(report.dailyExpense, 500);
  assert.equal(report.householdExpense, 1200);
  assert.equal(report.totalExpense, 500);
  assert.equal(report.netOperatingProfit, 2500);
  assert.equal(
    report.timelineRows.reduce((s, r) => s + r.expense, 0),
    report.totalExpense
  );

  const csv = buildTelecomReportCsv(report);
  assert.equal(csv.includes('সংসার খরচ (তানভীর)'), true);
  assert.equal(csv.includes('1200'), true);
});

test('calculateHouseholdSummary and filterHouseholdTransactions compute period totals and search filters accurately', () => {
  const txs: TelecomTx[] = [
    {
      id: 'hh-today',
      kind: 'expense',
      title: 'সংসার খরচ (তানভীর) - বাজার খরচ',
      category: 'সংসার খরচ',
      householdCategory: 'বাজার খরচ',
      person: 'Tanvir',
      isHousehold: true,
      amount: 600,
      date: '2026-12-15',
      note: 'কাঁচা বাজার',
      createdAt: 4,
    },
    {
      id: 'hh-week',
      kind: 'expense',
      title: 'সংসার খরচ (তানভীর) - চিকিৎসা',
      category: 'সংসার খরচ',
      householdCategory: 'চিকিৎসা',
      person: 'Tanvir',
      isHousehold: true,
      amount: 400,
      date: '2026-12-10',
      note: 'ওষুধ',
      createdAt: 3,
    },
    {
      id: 'hh-month',
      kind: 'expense',
      title: 'সংসার খরচ (তানভীর) - বাসা ভাড়া',
      category: 'সংসার খরচ',
      householdCategory: 'বাসা ভাড়া',
      person: 'Tanvir',
      isHousehold: true,
      amount: 5000,
      date: '2026-12-02',
      createdAt: 2,
    },
    {
      id: 'hh-prev-year',
      kind: 'expense',
      title: 'সংসার খরচ (সালমা) - যাতায়াত',
      category: 'সংসার খরচ',
      householdCategory: 'যাতায়াত',
      person: 'Salma',
      isHousehold: true,
      amount: 300,
      date: '2025-11-20',
      createdAt: 1,
    },
    {
      id: 'biz-only',
      kind: 'expense',
      title: 'দোকানের খরচ',
      category: 'দৈনিক খরচ',
      amount: 200,
      date: '2026-12-15',
      createdAt: 5,
    },
  ];

  const hhSummary = calculateHouseholdSummary(txs, '2026-12-15');
  assert.equal(hhSummary.todayExpense, 600);
  assert.equal(hhSummary.todayCount, 1);
  assert.equal(hhSummary.weeklyExpense, 1000); // 12-10 + 12-15
  assert.equal(hhSummary.weeklyCount, 2);
  assert.equal(hhSummary.monthExpense, 6000);
  assert.equal(hhSummary.monthCount, 3);
  assert.equal(hhSummary.yearExpense, 6000);
  assert.equal(hhSummary.yearCount, 3);
  assert.equal(hhSummary.totalExpense, 6300);
  assert.equal(hhSummary.totalCount, 4);

  assert.equal(filterHouseholdTransactions(txs, '', 'all').length, 4);
  assert.equal(filterHouseholdTransactions(txs, '', 'চিকিৎসা').map((t) => t.id).join(','), 'hh-week');
  assert.equal(filterHouseholdTransactions(txs, 'কাঁচা বাজার', 'all').map((t) => t.id).join(','), 'hh-today');
  assert.equal(filterHouseholdTransactions(txs, 'সালমা', 'all').map((t) => t.id).join(','), 'hh-prev-year');
});

test('inventory cash sale credits full sellingPrice to cashInHand while counting profit as income', () => {
  const txs: TelecomTx[] = [
    // Purchased 2 items at 300 each = 600 expense
    {
      id: 'inv-buy',
      kind: 'expense',
      title: 'Charger স্টক ক্রয় (2 পিস)',
      category: 'স্টক ক্রয়',
      amount: 600,
      date: '2026-12-15',
      createdAt: 1,
    },
    // Sold 2 items at 450 each = 900 total sellingPrice, 600 purchase cost -> 300 profit
    {
      id: 'inv-sell',
      kind: 'income',
      title: 'Charger বিক্রি (2 পিস)',
      category: 'পণ্য বিক্রি',
      amount: 300,
      sellingPrice: 900,
      quantity: 2,
      unitCost: 600,
      date: '2026-12-15',
      createdAt: 2,
    },
  ];

  const summary = calculateTelecomSummary({
    inventory: [],
    transactions: txs,
    bakiRecords: [],
    loans: [],
    savings: [],
  });

  assert.equal(summary.dailyIncome, 300); // Profit counted as income
  assert.equal(summary.dailyExpense, 600);
  // cashInHand = 900 (cash received from sale) - 600 (purchase cost) = +300 net cash
  assert.equal(summary.cashInHand, 300);
});


