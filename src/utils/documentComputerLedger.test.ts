import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomerBakiEntry,
  applyBakiPayment,
  applyLoanRepayment,
  buildLowStockCsv,
  buildLowStockReport,
  buildDocumentComputerPeriodReport,
  buildDocumentComputerReportCsv,
  buildTopSellerStockReminders,
  buildTopSellingProductsCsv,
  buildTopSellingProductsReport,
  calculateLossSummary,
  calculateHouseholdSummary,
  calculateSavingsByFund,
  calculateDocumentComputerSummary,
  canDeleteInventoryItem,
  computeCustomerBakiAllocations,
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
  filterHouseholdTransactions,
  getLoanRepaymentsWithSerial,
  getNextLoanInstallmentNumber,
  hasInventoryItemSales,
  isHouseholdTx,
  normalizeCustomerBakiRecords,
  previewBakiPaymentIncome,
  recordBakiSaleForCustomer,
  removeCustomerBakiIncomeTransactions,
  shiftYearMonth,
  shiftYmd,
  stripDocumentComputerDemoData,
  syncCustomerBakiIncomeTransactions,
  updateBakiCustomerProfile,
  updateCustomerBakiEntry,
  validateLossInput,
  addDocumentComputerTool,
  calculateToolPerformance,
  deleteDocumentComputerTool,
  normalizeDocumentComputerTools,
  resolveDocumentComputerTxTitle,
  INVENTORY_CATEGORIES,
  RECHARGE_COMMISSION_TYPES,
  SHOP_SERVICE_TYPES,
  type BakiRecord,
  type InventoryItem,
  type LoanRecord,
  type LossRecord,
  type SavingsFundItem,
  type SavingsRecord,
  type DocumentComputerTx,
  type DocumentComputerToolItem,
} from './documentComputerLedger';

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
  const transactions: DocumentComputerTx[] = [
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

  const summary = calculateDocumentComputerSummary({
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

test('stripDocumentComputerDemoData clears all demo seed items while preserving real user records', () => {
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
  const realTx: DocumentComputerTx = {
    id: 'tx-1760000000000',
    kind: 'service_income',
    title: 'ফটোকপি',
    category: 'ফটোকপি',
    serviceType: 'ফটোকপি',
    amount: 250,
    date: '2026-11-30',
    createdAt: 1,
  };

  const cleaned = stripDocumentComputerDemoData({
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

  const zeroSummary = calculateDocumentComputerSummary({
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

test('buildDocumentComputerPeriodReport aggregates weekly, monthly, and yearly data and timeline rows accurately', () => {
  const transactions: DocumentComputerTx[] = [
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
  const weekly = buildDocumentComputerPeriodReport({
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
  const monthly = buildDocumentComputerPeriodReport({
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
  const yearly = buildDocumentComputerPeriodReport({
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

  const csv = buildDocumentComputerReportCsv(weekly);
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
  const restockOnlyTx: DocumentComputerTx[] = [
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
  const legacyCashTx: DocumentComputerTx[] = [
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

  const fullSummary = calculateDocumentComputerSummary({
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

  const decReport = buildDocumentComputerPeriodReport({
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

  const csv = buildDocumentComputerReportCsv(decReport);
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
    customerName: 'করিম এন্টারপ্রাইজ',
    phone: '01755001122',
    address: 'নতুন বাজার',
  });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.updatedRecords[0].customerName, 'করিম এন্টারপ্রাইজ');

  // 7) Inventory baki sale attaches directly to existing customer + protects inventory item
  const soldRes = recordBakiSaleForCustomer(renamed.updatedRecords, {
    customerId: custId,
    customerName: 'করিম এন্টারপ্রাইজ',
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
  const dec5Report = buildDocumentComputerPeriodReport({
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
    customerName: 'করিম এন্টারপ্রাইজ',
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

test('addDocumentComputerTool and deleteDocumentComputerTool manage software and hardware tools correctly', () => {
  const initial = [
    { id: 't1', name: 'UnlockTool', purchaseDate: '2026-01-01', purchaseCost: 3500, createdAt: 1 },
  ];
  const added = addDocumentComputerTool(initial, {
    name: 'Miracle Box',
    purchaseDate: '2026-12-01',
    purchaseCost: 2000,
    note: 'ডঙ্গল',
  });
  assert.equal(added.ok, true);
  assert.equal(added.updatedTools.length, 2);
  assert.equal(added.updatedTools[0].name, 'Miracle Box');

  // Prevent duplicate names
  const dup = addDocumentComputerTool(added.updatedTools, {
    name: 'unlocktool',
    purchaseDate: '2026-12-01',
    purchaseCost: 100,
  });
  assert.equal(dup.ok, false);

  // Delete tool
  const del = deleteDocumentComputerTool(added.updatedTools, 't1');
  assert.equal(del.ok, true);
  assert.equal(del.updatedTools.length, 1);
  assert.ok(del.updatedTools[0].id.startsWith('tool-'));
});

test('calculateToolPerformance tracks cost recovery, avoids double-counting initial purchase tx, and detects profit', () => {
  const tools: DocumentComputerToolItem[] = [
    { id: 't1', name: 'UnlockTool', purchaseDate: '2026-01-01', purchaseCost: 3000, createdAt: 1 },
    { id: 't2', name: 'Chimera Tool', purchaseDate: '2026-02-01', purchaseCost: 4000, createdAt: 2 },
    { id: 't3', name: 'EFT Pro', purchaseDate: '2026-03-01', purchaseCost: 1500, createdAt: 3 },
  ];

  const txs: DocumentComputerTx[] = [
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

test('calculateDocumentComputerSummary scopes income, expense, breakdowns, and losses to monthFilter while keeping live cashInHand', () => {
  const txs: DocumentComputerTx[] = [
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

  const monthly = calculateDocumentComputerSummary({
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
  // Monthly cash flow for 2026-12 only: (500 + 250 + 400) inflow - 150 outflow = 1000
  assert.equal(monthly.periodCashInflows, 1150);
  assert.equal(monthly.periodCashOutflows, 150);
  assert.equal(monthly.periodNetCash, 1000);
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

test('resolveDocumentComputerTxTitle automatically derives transaction titles when title field is omitted', () => {
  assert.equal(
    resolveDocumentComputerTxTitle({ kind: 'service_income', serviceType: 'অনলাইন আবেদন' }),
    'অনলাইন আবেদন'
  );
  assert.equal(
    resolveDocumentComputerTxTitle({ kind: 'recharge_income', commissionType: 'অফার বিক্রয়ের কমিশন' }),
    'অফার বিক্রয়ের কমিশন'
  );
  assert.equal(
    resolveDocumentComputerTxTitle({ kind: 'tools_income', toolName: 'UnlockTool' }),
    'UnlockTool সার্ভিস'
  );
  assert.equal(
    resolveDocumentComputerTxTitle({ kind: 'tools_expense', toolName: 'Chimera Tool' }),
    'Chimera Tool ক্রেডিট / খরচ'
  );
  assert.equal(
    resolveDocumentComputerTxTitle({ kind: 'expense', note: 'দোকান ভাড়া' }),
    'দোকান ভাড়া'
  );
  assert.equal(resolveDocumentComputerTxTitle({ kind: 'expense' }), 'দৈনিক খরচ');
  assert.equal(
    resolveDocumentComputerTxTitle({ kind: 'income', existingTitle: 'চার্জার বিক্রি (2 পিস)' }),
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
  const baseTx: DocumentComputerTx[] = [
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
  const afterDeposit = calculateDocumentComputerSummary({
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
  const afterWithdraw = calculateDocumentComputerSummary({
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
  const afterToCash = calculateDocumentComputerSummary({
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
  const txs: DocumentComputerTx[] = [
    {
      id: 't-inc',
      kind: 'service_income',
      title: 'ফটোকপি',
      category: 'ফটোকপি',
      serviceType: 'ফটোকপি',
      amount: 5000,
      date: '2026-12-05',
      createdAt: 1,
    },
    {
      id: 't-biz-exp',
      kind: 'expense',
      title: 'দোকান বিদ্যুৎ বিল',
      category: 'দৈনিক খরচ',
      amount: 800,
      date: '2026-12-05',
      createdAt: 2,
    },
    {
      id: 't-hh-exp',
      kind: 'expense',
      title: 'সংসার খরচ: বাজার খরচ',
      category: 'সংসার খরচ',
      householdCategory: 'বাজার খরচ',
      person: 'Tanvir',
      isHousehold: true,
      amount: 1200,
      date: '2026-12-05',
      note: 'সাপ্তাহিক বাজার',
      createdAt: 3,
    },
  ];

  assert.equal(isHouseholdTx(txs[1]), false);
  assert.equal(isHouseholdTx(txs[2]), true);

  const summary = calculateDocumentComputerSummary({
    inventory: [],
    transactions: txs,
    bakiRecords: [],
    loans: [],
    savings: [],
  });
  assert.equal(summary.dailyExpense, 800);
  assert.equal(summary.totalBusinessExpense, 800);
  assert.equal(summary.householdExpense, 1200);
  assert.equal(summary.operatingProfit, 4200); // 5000 - 800
  assert.equal(summary.cashInHand, 3000); // 5000 - 800 - 1200

  const report = buildDocumentComputerPeriodReport({
    period: 'monthly',
    anchorDate: '2026-12-05',
    anchorMonth: '2026-12',
    transactions: txs,
    bakiRecords: [],
    loans: [],
    savings: [],
  });
  assert.equal(report.dailyExpense, 800);
  assert.equal(report.totalExpense, 800);
  assert.equal(report.householdExpense, 1200);
  assert.equal(report.netOperatingProfit, 4200);
  assert.equal(
    report.timelineRows.reduce((s, r) => s + r.expense, 0),
    800
  );

  const csv = buildDocumentComputerReportCsv(report);
  assert.equal(csv.includes('সংসার খরচ (তানভীর)'), true);
  assert.equal(csv.includes('1200'), true);
});

test('calculateHouseholdSummary and filterHouseholdTransactions compute period totals and search filters accurately', () => {
  const txs: DocumentComputerTx[] = [
    {
      id: 'h-today',
      kind: 'expense',
      title: 'সংসার খরচ: বাজার খরচ',
      category: 'সংসার খরচ',
      householdCategory: 'বাজার খরচ',
      person: 'Tanvir',
      isHousehold: true,
      amount: 500,
      date: '2026-12-10',
      note: 'মাছ ও সবজি',
      createdAt: 4,
    },
    {
      id: 'h-week',
      kind: 'expense',
      title: 'সংসার খরচ: ইউটিলিটি বিল',
      category: 'সংসার খরচ',
      householdCategory: 'ইউটিলিটি বিল',
      person: 'Tanvir',
      isHousehold: true,
      amount: 900,
      date: '2026-12-06',
      note: 'গ্যাস বিল',
      createdAt: 3,
    },
    {
      id: 'h-month',
      kind: 'expense',
      title: 'সংসার খরচ: বাসা ভাড়া',
      category: 'সংসার খরচ',
      householdCategory: 'বাসা ভাড়া',
      person: 'Tanvir',
      isHousehold: true,
      amount: 8000,
      date: '2026-12-01',
      note: 'ডিসেম্বর বাসা ভাড়া',
      createdAt: 2,
    },
    {
      id: 'h-prev-year',
      kind: 'expense',
      title: 'সংসার খরচ: যাতায়াত',
      category: 'সংসার খরচ',
      householdCategory: 'যাতায়াত',
      person: 'Tanvir',
      isHousehold: true,
      amount: 300,
      date: '2025-12-20',
      createdAt: 1,
    },
    {
      id: 'biz-only',
      kind: 'expense',
      title: 'দোকান খরচ',
      category: 'দৈনিক খরচ',
      amount: 400,
      date: '2026-12-10',
      createdAt: 5,
    },
  ];

  const hs = calculateHouseholdSummary(txs, '2026-12-10');
  assert.equal(hs.todayExpense, 500);
  assert.equal(hs.todayCount, 1);
  assert.equal(hs.weeklyExpense, 1400); // 12-10 + 12-06
  assert.equal(hs.weeklyCount, 2);
  assert.equal(hs.monthExpense, 9400); // 500 + 900 + 8000
  assert.equal(hs.monthCount, 3);
  assert.equal(hs.yearExpense, 9400);
  assert.equal(hs.totalExpense, 9700);
  assert.equal(hs.totalCount, 4);

  assert.equal(filterHouseholdTransactions(txs).length, 4);
  assert.equal(filterHouseholdTransactions(txs, '', 'ইউটিলিটি বিল').map((t) => t.id).join(','), 'h-week');
  assert.equal(filterHouseholdTransactions(txs, 'মাছ').map((t) => t.id).join(','), 'h-today');
  assert.equal(filterHouseholdTransactions(txs, '01-12-2026').map((t) => t.id).join(','), 'h-month');
});

test('inventory cash sale credits full sellingPrice to cashInHand while counting profit as income', () => {
  const txs: DocumentComputerTx[] = [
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

  const summary = calculateDocumentComputerSummary({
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

test('buildTopSellingProductsReport ranks products across cash and baki sales for 7 days and current month', () => {
  const inventory: InventoryItem[] = [
    {
      id: 'inv-usb',
      name: 'Type-C Cable',
      category: 'এক্সেসরিজ',
      purchasePrice: 80,
      sellingPrice: 150,
      stock: 2,
      lowStockAlert: 5,
      soldCount: 8,
      updatedAt: 1,
    },
    {
      id: 'inv-sim',
      name: 'GP Sim Card',
      category: 'সিম কার্ড',
      purchasePrice: 150,
      sellingPrice: 250,
      stock: 15,
      lowStockAlert: 5,
      soldCount: 4,
      updatedAt: 1,
    },
    {
      id: 'inv-earphone',
      name: 'Wired Earphone',
      category: 'এক্সেসরিজ',
      purchasePrice: 120,
      sellingPrice: 200,
      stock: 0,
      lowStockAlert: 3,
      soldCount: 5,
      updatedAt: 1,
    },
  ];

  const txs: DocumentComputerTx[] = [
    // Cash sale inside last 7 days (2026-12-18 .. 2026-12-24)
    {
      id: 'tx-usb-1',
      kind: 'income',
      title: 'Type-C Cable বিক্রি (5 পিস)',
      category: 'পণ্য বিক্রি',
      amount: 350, // profit
      sellingPrice: 750,
      quantity: 5,
      unitCost: 400,
      inventoryId: 'inv-usb',
      date: '2026-12-22',
      createdAt: 2,
    },
    // Legacy quick-income sale inside 7 days (no sellingPrice field)
    {
      id: 'tx-sim-1',
      kind: 'income',
      title: 'GP Sim Card বিক্রি (4 পিস)',
      category: 'পণ্য বিক্রি',
      amount: 1000,
      quantity: 4,
      unitCost: 600,
      inventoryId: 'inv-sim',
      date: '2026-12-20',
      createdAt: 3,
    },
    // Early month sale (outside last 7 days, inside 2026-12)
    {
      id: 'tx-ear-1',
      kind: 'income',
      title: 'Wired Earphone বিক্রি (5 পিস)',
      category: 'পণ্য বিক্রি',
      amount: 400,
      sellingPrice: 1000,
      quantity: 5,
      unitCost: 600,
      inventoryId: 'inv-earphone',
      date: '2026-12-03',
      createdAt: 1,
    },
  ];

  // Baki sale inside last 7 days for Type-C Cable (3 pcs)
  let bakiRecords: BakiRecord[] = [];
  const bakiSale = recordBakiSaleForCustomer(bakiRecords, {
    customerName: 'রাশেদ',
    phone: '01711000001',
    productName: 'Type-C Cable',
    quantity: 3,
    totalAmount: 450,
    paidNow: 150,
    inventoryId: 'inv-usb',
    date: '2026-12-23',
  });
  assert.equal(bakiSale.ok, true);
  bakiRecords = bakiSale.updatedRecords;

  // 7-day report: Type-C Cable (5 cash + 3 baki = 8 pcs) > GP Sim Card (4 pcs)
  const sevenDayReport = buildTopSellingProductsReport({
    startDate: '2026-12-18',
    endDate: '2026-12-24',
    inventory,
    transactions: txs,
    bakiRecords,
  });
  assert.equal(sevenDayReport.items.length, 2);
  assert.equal(sevenDayReport.items[0].inventoryId, 'inv-usb');
  assert.equal(sevenDayReport.items[0].totalQuantity, 8);
  assert.equal(sevenDayReport.items[0].cashQuantity, 5);
  assert.equal(sevenDayReport.items[0].bakiQuantity, 3);
  assert.equal(sevenDayReport.items[0].totalRevenue, 1200);
  assert.equal(sevenDayReport.items[0].totalProfit, 560);
  assert.equal(sevenDayReport.items[1].inventoryId, 'inv-sim');
  assert.equal(sevenDayReport.items[1].totalQuantity, 4);
  assert.equal(sevenDayReport.items[1].totalRevenue, 1000);
  assert.equal(sevenDayReport.items[1].totalProfit, 400);
  assert.equal(sevenDayReport.totalUnitsSold, 12);

  // Monthly report (2026-12): includes Wired Earphone (5 pcs) as #2
  const monthReport = buildDocumentComputerPeriodReport({
    period: 'monthly',
    anchorDate: '2026-12-24',
    anchorMonth: '2026-12',
    transactions: txs,
    bakiRecords,
    loans: [],
    savings: [],
    inventory,
  });
  assert.equal(monthReport.topSellingProducts.items.length, 3);
  assert.equal(monthReport.topSellingProducts.items[0].inventoryId, 'inv-usb');
  assert.equal(monthReport.topSellingProducts.items[1].inventoryId, 'inv-earphone');
  assert.equal(monthReport.topSellingProducts.items[2].inventoryId, 'inv-sim');

  // Low stock report: out-of-stock (inv-earphone, 0) comes first, then low-stock (inv-usb, 2 <= 5); inv-sim (15 > 5) excluded
  const lowReport = buildLowStockReport(inventory);
  assert.equal(lowReport.totalLowCount, 2);
  assert.equal(lowReport.outOfStockCount, 1);
  assert.equal(lowReport.lowStockOnlyCount, 1);
  assert.equal(lowReport.items[0].id, 'inv-earphone');
  assert.equal(lowReport.items[0].status, 'out_of_stock');
  assert.equal(lowReport.items[1].id, 'inv-usb');
  assert.equal(lowReport.items[1].status, 'low_stock');

  // CSV builders include product & low-stock details
  const topCsv = buildTopSellingProductsCsv(sevenDayReport, 'গত ৭ দিন');
  assert.equal(topCsv.includes('Type-C Cable'), true);
  const lowCsv = buildLowStockCsv(lowReport);
  assert.equal(lowCsv.includes('Wired Earphone'), true);
  assert.equal(lowCsv.includes('স্টক শেষ'), true);
  const fullCsv = buildDocumentComputerReportCsv(monthReport);
  assert.equal(fullCsv.includes('সর্বোচ্চ বিক্রয়কৃত প্রডাক্টের তালিকা'), true);
  assert.equal(fullCsv.includes('লো স্টক তালিকা'), true);
});

test('buildTopSellerStockReminders prioritizes out-of-stock, low-stock, and fast-moving top sellers while ignoring healthy or unsold items', () => {
  const inventory: InventoryItem[] = [
    {
      id: 'inv-fast',
      name: 'Type-C ফাস্ট চার্জার',
      category: 'এক্সেসরিজ',
      purchasePrice: 250,
      sellingPrice: 400,
      stock: 7, // Above lowStockAlert (4), but sold 9 in last 7 days -> fast_moving!
      lowStockAlert: 4,
      soldCount: 9,
      updatedAt: 1,
    },
    {
      id: 'inv-out',
      name: 'অরিজিনাল নেকব্যান্ড',
      category: 'এক্সেসরিজ',
      purchasePrice: 500,
      sellingPrice: 800,
      stock: 0, // out_of_stock + sold in month
      lowStockAlert: 3,
      soldCount: 6,
      updatedAt: 1,
    },
    {
      id: 'inv-low',
      name: 'গ্লাস প্রটেক্টর',
      category: 'সার্ভিস পার্টস',
      purchasePrice: 50,
      sellingPrice: 120,
      stock: 3, // <= lowStockAlert (5) + sold in 7 days
      lowStockAlert: 5,
      soldCount: 4,
      updatedAt: 1,
    },
    {
      id: 'inv-healthy',
      name: 'সিম প্যাক',
      category: 'সিম কার্ড',
      purchasePrice: 150,
      sellingPrice: 250,
      stock: 25, // Healthy (> lowStockAlert 5 and > sold7Days 3)
      lowStockAlert: 5,
      soldCount: 3,
      updatedAt: 1,
    },
    {
      id: 'inv-unsold-low',
      name: 'পুরনো পাওয়ার ব্যাংক',
      category: 'মোবাইল ও গ্যাজেট',
      purchasePrice: 800,
      sellingPrice: 1200,
      stock: 1, // Low stock, but ZERO recent sales -> excluded from top-seller reminders
      lowStockAlert: 5,
      soldCount: 0,
      updatedAt: 1,
    },
  ];

  const txs: DocumentComputerTx[] = [
    {
      id: 'tx-fast',
      kind: 'income',
      title: 'Type-C ফাস্ট চার্জার বিক্রি (6 পিস)',
      category: 'পণ্য বিক্রি',
      amount: 900,
      sellingPrice: 2400,
      quantity: 6,
      unitCost: 1500,
      inventoryId: 'inv-fast',
      date: '2026-12-22',
      createdAt: 4,
    },
    {
      id: 'tx-low',
      kind: 'income',
      title: 'গ্লাস প্রটেক্টর বিক্রি (4 পিস)',
      category: 'পণ্য বিক্রি',
      amount: 280,
      sellingPrice: 480,
      quantity: 4,
      unitCost: 200,
      inventoryId: 'inv-low',
      date: '2026-12-23',
      createdAt: 3,
    },
    {
      id: 'tx-out-month',
      kind: 'income',
      title: 'অরিজিনাল নেকব্যান্ড বিক্রি (6 পিস)',
      category: 'পণ্য বিক্রি',
      amount: 1800,
      sellingPrice: 4800,
      quantity: 6,
      unitCost: 3000,
      inventoryId: 'inv-out',
      date: '2026-12-05', // Earlier this month (outside 7d window)
      createdAt: 2,
    },
    {
      id: 'tx-healthy',
      kind: 'income',
      title: 'সিম প্যাক বিক্রি (3 পিস)',
      category: 'পণ্য বিক্রি',
      amount: 300,
      sellingPrice: 750,
      quantity: 3,
      unitCost: 450,
      inventoryId: 'inv-healthy',
      date: '2026-12-21',
      createdAt: 1,
    },
  ];

  // Add baki sale of 3 pcs for inv-fast so sold7Days = 9 >= stock 7
  const bakiRes = recordBakiSaleForCustomer([], {
    customerName: 'সজীব',
    phone: '01722001100',
    productName: 'Type-C ফাস্ট চার্জার',
    quantity: 3,
    totalAmount: 1200,
    paidNow: 0,
    inventoryId: 'inv-fast',
    date: '2026-12-24',
  });
  assert.equal(bakiRes.ok, true);

  const report = buildTopSellerStockReminders({
    todayStr: '2026-12-24',
    inventory,
    transactions: txs,
    bakiRecords: bakiRes.updatedRecords,
  });

  // 3 reminders total: inv-out (out_of_stock), inv-low (low_stock), inv-fast (fast_moving)
  assert.equal(report.totalCount, 3);
  assert.equal(report.outOfStockCount, 1);
  assert.equal(report.lowStockCount, 1);
  assert.equal(report.fastMovingCount, 1);

  assert.equal(report.items[0].inventoryId, 'inv-out');
  assert.equal(report.items[0].severity, 'out_of_stock');
  assert.equal(report.items[0].soldMonth, 6);

  assert.equal(report.items[1].inventoryId, 'inv-low');
  assert.equal(report.items[1].severity, 'low_stock');
  assert.equal(report.items[1].sold7Days, 4);

  assert.equal(report.items[2].inventoryId, 'inv-fast');
  assert.equal(report.items[2].severity, 'fast_moving');
  assert.equal(report.items[2].salesRank, 1); // Highest 7-day unit volume (9 pcs)
  assert.equal(report.items[2].sold7Days, 9);
  assert.equal(report.items[2].estimatedDaysLeft, 5); // floor((7/9)*7) = 5 days
  assert.equal(report.items[2].suggestedRestockQty, 11); // max(8, 18, 5) - 7 = 11

  // Healthy top seller keeps rank #3 but does NOT trigger reminder; unsold low-stock excluded
  assert.equal(report.topSellerRankById['inv-healthy'], 3);
  assert.equal(report.items.some((r) => r.inventoryId === 'inv-healthy'), false);
  assert.equal(report.items.some((r) => r.inventoryId === 'inv-unsold-low'), false);
});

test('service baki collection adds 100% collected amount to serviceIncome without double-counting cashInHand', () => {
  const created = createBakiCustomer([], {
    customerName: 'আরিফুল ইসলাম',
    phone: '01711000011',
    date: '2026-12-20',
  });
  assert.equal(created.ok, true);
  const cid = created.customer!.id;

  // Record 1000 service baki (mobile service)
  const dueRes = addCustomerBakiEntry(created.updatedRecords, cid, {
    type: 'due',
    amount: 1000,
    date: '2026-12-20',
    description: 'ফোন সফটওয়্যার ও সার্ভিস',
    dueSource: 'service',
    serviceType: 'মোবাইল সার্ভিস',
  });
  assert.equal(dueRes.ok, true);

  // Before collection: serviceIncome = 0, cashInHand = 0
  const beforeSummary = calculateDocumentComputerSummary({
    inventory: [],
    transactions: [],
    bakiRecords: dueRes.updatedRecords,
    loans: [],
    savings: [],
    monthFilter: '2026-12',
  });
  assert.equal(beforeSummary.serviceIncome, 0);
  assert.equal(beforeSummary.cashInHand, 0);
  assert.equal(beforeSummary.totalBakiRemaining, 1000);

  // Partial payment 600
  const payRes = addCustomerBakiEntry(dueRes.updatedRecords, cid, {
    type: 'payment',
    amount: 600,
    date: '2026-12-21',
    description: 'আংশিক জমা',
    syncIncome: true,
  });
  assert.equal(payRes.ok, true);

  const synced = syncCustomerBakiIncomeTransactions({
    transactions: [],
    customer: payRes.updatedRecords[0],
    inventory: [],
  });
  assert.equal(synced.updatedTransactions.length, 1);
  assert.equal(synced.updatedTransactions[0].kind, 'service_income');
  assert.equal(synced.updatedTransactions[0].serviceType, 'মোবাইল সার্ভিস');
  assert.equal(synced.updatedTransactions[0].amount, 600);

  const afterSummary = calculateDocumentComputerSummary({
    inventory: [],
    transactions: synced.updatedTransactions,
    bakiRecords: payRes.updatedRecords,
    loans: [],
    savings: [],
    monthFilter: '2026-12',
  });
  // Service income + totalSalesAndToolsIncome increase by 600; cashInHand & periodNetCash = 600 (NOT 1200!)
  assert.equal(afterSummary.serviceIncome, 600);
  assert.equal(afterSummary.serviceMobileService, 600);
  assert.equal(afterSummary.totalSalesAndToolsIncome, 600);
  assert.equal(afterSummary.operatingProfit, 600);
  assert.equal(afterSummary.cashInHand, 600);
  assert.equal(afterSummary.periodCashInflows, 600);
  assert.equal(afterSummary.periodNetCash, 600);
  assert.equal(afterSummary.totalBakiCollected, 600);
  assert.equal(afterSummary.totalBakiRemaining, 400);

  // Period report counts 600 in serviceIncome & totalIncome
  const report = buildDocumentComputerPeriodReport({
    period: 'monthly',
    anchorDate: '2026-12-21',
    anchorMonth: '2026-12',
    transactions: synced.updatedTransactions,
    bakiRecords: payRes.updatedRecords,
    loans: [],
    savings: [],
  });
  assert.equal(report.serviceIncome, 600);
  assert.equal(report.totalIncome, 600);
});

test('product baki sale & collection adds exact proportional profit to dailyIncome without double-counting cash or unit sales', () => {
  const inventory: InventoryItem[] = [
    {
      id: 'inv-disp',
      name: 'ডিসপ্লে প্রো',
      category: 'সার্ভিস পার্টস',
      purchasePrice: 700,
      sellingPrice: 1200, // Profit = 500
      stock: 5,
      lowStockAlert: 2,
      updatedAt: 1,
    },
  ];

  // Record product baki sale: selling 1200, cost 700, profit 500, upfront paidNow = 300
  const saleRes = recordBakiSaleForCustomer([], {
    customerName: 'করিম মিয়া',
    phone: '01811223344',
    productName: 'ডিসপ্লে প্রো',
    quantity: 1,
    totalAmount: 1200,
    costAmount: 700,
    totalProfit: 500,
    paidNow: 300,
    inventoryId: 'inv-disp',
    date: '2026-12-20',
  });
  assert.equal(saleRes.ok, true);

  let txs = syncCustomerBakiIncomeTransactions({
    transactions: [],
    customer: saleRes.updatedRecords[0],
    inventory,
  }).updatedTransactions;

  // 300 / 1200 * 500 = 125 upfront profit
  const step1Summary = calculateDocumentComputerSummary({
    inventory,
    transactions: txs,
    bakiRecords: saleRes.updatedRecords,
    loans: [],
    savings: [],
    monthFilter: '2026-12',
  });
  assert.equal(step1Summary.dailyIncome, 125);
  assert.equal(step1Summary.totalSalesAndToolsIncome, 125);
  assert.equal(step1Summary.cashInHand, 300); // Only actual cash received, NOT 300+125!
  assert.equal(step1Summary.periodNetCash, 300);
  assert.equal(step1Summary.totalBakiRemaining, 900);

  // Collect remaining 900 in two partial payments: 400 and 500
  const pay2Res = addCustomerBakiEntry(saleRes.updatedRecords, saleRes.customerId, {
    type: 'payment',
    amount: 400,
    date: '2026-12-21',
    description: '২য় কিস্তি',
    syncIncome: true,
  });
  assert.equal(pay2Res.ok, true);

  const pay3Res = addCustomerBakiEntry(pay2Res.updatedRecords, saleRes.customerId, {
    type: 'payment',
    amount: 500,
    date: '2026-12-22',
    description: 'শেষ কিস্তি',
    syncIncome: true,
  });
  assert.equal(pay3Res.ok, true);

  txs = syncCustomerBakiIncomeTransactions({
    transactions: txs,
    customer: pay3Res.updatedRecords[0],
    inventory,
  }).updatedTransactions;

  const finalSummary = calculateDocumentComputerSummary({
    inventory,
    transactions: txs,
    bakiRecords: pay3Res.updatedRecords,
    loans: [],
    savings: [],
    monthFilter: '2026-12',
  });
  // Exact total profit = 500 (125 + 167 + 208), exact cash collected = 1200!
  assert.equal(finalSummary.dailyIncome, 500);
  assert.equal(finalSummary.totalSalesAndToolsIncome, 500);
  assert.equal(finalSummary.cashInHand, 1200);
  assert.equal(finalSummary.periodCashInflows, 1200);
  assert.equal(finalSummary.totalBakiRemaining, 0);

  // Top selling products report still counts 1 unit sold and 1200 revenue (no double counting!)
  const topReport = buildTopSellingProductsReport({
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    inventory,
    transactions: txs,
    bakiRecords: pay3Res.updatedRecords,
  });
  assert.equal(topReport.totalUnitsSold, 1);
  assert.equal(topReport.totalRevenue, 1200);
});

test('mixed service and product dues allocate FIFO and sync cleanly on payment edit or delete', () => {
  const custCreated = createBakiCustomer([], {
    customerName: 'জামাল',
    phone: '01611223344',
    date: '2026-12-10',
    initialDueAmount: 200,
    initialDueDescription: 'ফটোকপি বাকি',
    initialDueSource: 'service',
    initialServiceType: 'ফটোকপি',
  });
  assert.equal(custCreated.ok, true);
  const cid = custCreated.customer!.id;

  const addProd = addCustomerBakiEntry(custCreated.updatedRecords, cid, {
    type: 'due',
    amount: 1000,
    date: '2026-12-11',
    description: 'চার্জার + কেবল',
    dueSource: 'product',
    totalProfit: 300,
  });
  assert.equal(addProd.ok, true);

  // Preview paying 700 -> covers 200 service (200 income) + 500/1000 product (150 profit) = 350 income
  const preview = previewBakiPaymentIncome({
    customer: addProd.updatedRecords[0],
    paymentAmount: 700,
    paymentDate: '2026-12-12',
  });
  assert.equal(preview.serviceIncome, 200);
  assert.equal(preview.productCollected, 500);
  assert.equal(preview.productProfit, 150);
  assert.equal(preview.totalIncomeToAdd, 350);

  const payRes = addCustomerBakiEntry(addProd.updatedRecords, cid, {
    type: 'payment',
    amount: 700,
    date: '2026-12-12',
    description: 'নগদ জমা',
    syncIncome: true,
  });
  assert.equal(payRes.ok, true);
  const payId = payRes.entry!.id;

  let txs = syncCustomerBakiIncomeTransactions({
    transactions: [],
    customer: payRes.updatedRecords[0],
  }).updatedTransactions;
  assert.equal(txs.length, 2); // 1 service_income (200) + 1 income product profit (150)

  // Edit payment down to 400 -> 200 service + 200/1000*300 = 60 product profit -> total 260
  const updRes = updateCustomerBakiEntry(payRes.updatedRecords, cid, payId, {
    type: 'payment',
    amount: 400,
    date: '2026-12-12',
    description: 'সংশোধিত জমা',
    syncIncome: true,
  });
  assert.equal(updRes.ok, true);

  txs = syncCustomerBakiIncomeTransactions({
    transactions: txs,
    customer: updRes.updatedRecords[0],
  }).updatedTransactions;

  const allocAfterEdit = computeCustomerBakiAllocations(updRes.updatedRecords[0]).byEntryId[payId];
  assert.equal(allocAfterEdit.serviceIncome, 200);
  assert.equal(allocAfterEdit.productProfit, 60);
  assert.equal(allocAfterEdit.totalIncomeToAdd, 260);

  // Delete payment -> generated income transactions removed cleanly
  const delRes = deleteCustomerBakiEntry(updRes.updatedRecords, cid, payId);
  assert.equal(delRes.ok, true);
  txs = syncCustomerBakiIncomeTransactions({
    transactions: txs,
    customer: delRes.updatedRecords[0],
  }).updatedTransactions;
  assert.equal(txs.length, 0);

  // Delete customer helper removes all customer income txs
  assert.deepEqual(
    removeCustomerBakiIncomeTransactions(
      [{ id: 'x', kind: 'income', title: 't', category: 'c', amount: 10, date: '2026-12-01', createdAt: 1, bakiCustomerId: cid }],
      cid
    ),
    []
  );
});

test('untagged legacy due supports collectionSourceOverride when collecting payment', () => {
  const legacyCustomer: BakiRecord = {
    id: 'legacy-1',
    customerName: 'পুরনো কাস্টমার',
    phone: '01700000000',
    description: 'পূর্বের হিসাব',
    totalAmount: 500,
    paidAmount: 0,
    date: '2026-11-01',
    payments: [],
    createdAt: 1,
  };

  const previewUntagged = previewBakiPaymentIncome({
    customer: legacyCustomer,
    paymentAmount: 500,
  });
  assert.equal(previewUntagged.hasUntaggedOrAdvance, true);
  assert.equal(previewUntagged.untaggedOrAdvanceAmount, 500);
  assert.equal(previewUntagged.totalIncomeToAdd, 0);

  const previewWithOverride = previewBakiPaymentIncome({
    customer: legacyCustomer,
    paymentAmount: 500,
    collectionSourceOverride: 'product',
    collectionProfitOverride: 180,
  });
  assert.equal(previewWithOverride.productProfit, 180);
  assert.equal(previewWithOverride.totalIncomeToAdd, 180);
});

test('calculateDocumentComputerSummary and buildDocumentComputerPeriodReport calculate current month and period sales volume accurately without double-counting', () => {
  const inventory: InventoryItem[] = [
    {
      id: 'inv-c1',
      name: 'ফাস্ট কেবল',
      category: 'এক্সেসরিজ',
      purchasePrice: 120,
      sellingPrice: 250,
      stock: 10,
      lowStockAlert: 3,
      updatedAt: 1,
    },
  ];

  const txs: DocumentComputerTx[] = [
    // Previous month sale (should be ignored for 2026-12)
    {
      id: 'sale-nov',
      kind: 'income',
      title: 'ফাস্ট কেবল বিক্রি (২ পিস)',
      category: 'পণ্য বিক্রি',
      amount: 260,
      sellingPrice: 500,
      quantity: 2,
      inventoryId: 'inv-c1',
      date: '2026-11-28',
      createdAt: 1,
    },
    // Current month cash sale: sellingPrice 750, profit 390, qty 3
    {
      id: 'sale-dec-cash',
      kind: 'income',
      title: 'ফাস্ট কেবল বিক্রি (৩ পিস)',
      category: 'পণ্য বিক্রি',
      amount: 390,
      sellingPrice: 750,
      quantity: 3,
      inventoryId: 'inv-c1',
      date: '2026-12-18',
      createdAt: 2,
    },
    // Baki profit collection tx synced from baki payment (MUST NOT double-count as new sale)
    {
      id: 'sale-dec-baki-profit-sync',
      kind: 'income',
      title: 'বাকি আদায়ের লভ্যাংশ',
      category: 'পণ্য বাকি আদায় (লভ্যাংশ)',
      amount: 260,
      inventoryId: 'inv-c1',
      bakiCustomerId: 'cust-s1',
      bakiEntryId: 'pay-s1',
      bakiCollectionSource: 'product',
      date: '2026-12-22',
      createdAt: 3,
    },
  ];

  const bakiRecords: BakiRecord[] = [
    {
      id: 'cust-s1',
      customerName: 'সাজিদ হাসান',
      phone: '01722334455',
      description: 'বাকি খাতা',
      totalAmount: 1300,
      paidAmount: 500,
      date: '2026-12-20',
      payments: [{ id: 'pay-s1', amount: 500, date: '2026-12-22', note: 'আংশিক জমা' }],
      entries: [
        // Product baki sale in 2026-12: 500 (2 pcs)
        {
          id: 'due-prod-1',
          type: 'due',
          amount: 500,
          date: '2026-12-20',
          description: 'ফাস্ট কেবল (২ পিস)',
          inventoryId: 'inv-c1',
          quantity: 2,
          dueSource: 'product',
          totalProfit: 260,
          createdAt: 10,
        },
        // Service baki due in 2026-12: 800 (should NOT count as product sale)
        {
          id: 'due-svc-1',
          type: 'due',
          amount: 800,
          date: '2026-12-21',
          description: 'ডিসপ্লে সার্ভিসিং',
          dueSource: 'service',
          serviceType: 'মোবাইল সার্ভিস',
          createdAt: 11,
        },
        {
          id: 'pay-s1',
          type: 'payment',
          amount: 500,
          date: '2026-12-22',
          description: 'আংশিক জমা',
          createdAt: 12,
        },
      ],
      createdAt: 10,
    },
  ];

  const decSummary = calculateDocumentComputerSummary({
    inventory,
    transactions: txs,
    bakiRecords,
    loans: [],
    savings: [],
    monthFilter: '2026-12',
  });

  // Cash sale 750 + Product baki 500 = 1250; total units = 3 + 2 = 5
  assert.equal(decSummary.cashProductSalesAmount, 750);
  assert.equal(decSummary.bakiProductSalesAmount, 500);
  assert.equal(decSummary.productSalesAmount, 1250);
  assert.equal(decSummary.productSalesUnits, 5);

  const decReport = buildDocumentComputerPeriodReport({
    period: 'monthly',
    anchorDate: '2026-12-24',
    anchorMonth: '2026-12',
    transactions: txs,
    bakiRecords,
    loans: [],
    savings: [],
    inventory,
  });

  assert.equal(decReport.cashSalesInPeriod, 750);
  assert.equal(decReport.bakiSalesInPeriod, 500);
  assert.equal(decReport.totalSalesInPeriod, 1250);
  assert.equal(decReport.unitsSoldInPeriod, 5);

  const csv = buildDocumentComputerReportCsv(decReport);
  assert.ok(csv.includes('মোট পণ্য বিক্রয় (নগদ + বাকি)'));
  assert.ok(csv.includes('"1250"'));
});






