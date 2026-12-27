import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePeriodExpenseSplit } from './adminHousehold';
import {
  buildAdminPeriodReport,
  calculateSalmaHouseholdSummary,
  filterAdminHouseholdEntries,
  getAvailableReportYears,
  getBengaliMonthName,
  isAdminHouseholdEntry,
  shiftYearMonth,
  shiftYMD,
  type AdminLedgerLike,
} from './adminReports';

const SAMPLE_ENTRIES: AdminLedgerLike[] = [
  {
    id: '1',
    voucherNo: 'VCH-101',
    type: 'income',
    category: 'খাবার বিক্রয়',
    amount: 5000,
    date: '2026-12-05',
    paymentMethod: 'Cash',
    note: 'Dec income',
  },
  {
    id: '2',
    voucherNo: 'VCH-102',
    type: 'expense',
    category: 'বাজার',
    amount: 1800,
    date: '2026-12-05',
    paymentMethod: 'Cash',
    note: 'Dec expense',
  },
  {
    id: '3',
    voucherNo: 'VCH-103',
    type: 'income',
    category: 'ক্যাটারিং',
    amount: 2500,
    date: '15-11-2026', // Legacy DD-MM-YYYY format
    paymentMethod: 'bKash',
    note: 'Nov income',
  },
  {
    id: '4',
    voucherNo: 'VCH-104',
    type: 'income',
    category: 'খাবার বিক্রয়',
    amount: 12000,
    date: '2025-03-10',
    paymentMethod: 'Cash',
    note: '2025 March income',
  },
  {
    id: '5',
    voucherNo: 'VCH-105',
    type: 'expense',
    category: 'ভাড়া',
    amount: 4500,
    date: '2025-03-12',
    paymentMethod: 'Bank',
    note: '2025 March rent',
  },
];

test('shiftYearMonth steps cleanly across year boundaries', () => {
  assert.equal(shiftYearMonth('2026-01', -1), '2025-12');
  assert.equal(shiftYearMonth('2026-12', 1), '2027-01');
  assert.equal(shiftYearMonth('2026-11', -1), '2026-10');
});

test('shiftYMD steps days cleanly across month boundaries', () => {
  assert.equal(shiftYMD('2026-12-01', -1), '2026-11-30');
  assert.equal(shiftYMD('2026-12-31', 1), '2027-01-01');
});

test('getBengaliMonthName resolves month names accurately', () => {
  assert.equal(getBengaliMonthName('2026-11'), 'নভেম্বর');
  assert.equal(getBengaliMonthName('01'), 'জানুয়ারি');
});

test('buildAdminPeriodReport filters any selected month accurately including legacy DD-MM-YYYY dates', () => {
  const novReport = buildAdminPeriodReport({
    entries: SAMPLE_ENTRIES,
    period: 'monthly',
    selectedDate: '2026-12-05',
    selectedMonth: '2026-11',
    selectedYear: '2026',
  });
  assert.equal(novReport.totalIncome, 2500);
  assert.equal(novReport.totalExpense, 0);
  assert.equal(novReport.netProfit, 2500);
  assert.equal(novReport.filteredEntries.length, 1);
  assert.match(novReport.periodTitle, /নভেম্বর \(11-2026\)/);

  const mar2025Report = buildAdminPeriodReport({
    entries: SAMPLE_ENTRIES,
    period: 'monthly',
    selectedDate: '2026-12-05',
    selectedMonth: '2025-03',
    selectedYear: '2025',
  });
  assert.equal(mar2025Report.totalIncome, 12000);
  assert.equal(mar2025Report.totalExpense, 4500);
  assert.equal(mar2025Report.businessExpense, 4500);
  assert.equal(mar2025Report.householdExpense, 0);
  assert.equal(mar2025Report.netProfit, 7500);
});

test('buildAdminPeriodReport generates yearly totals and 12-month breakdown for any year', () => {
  const report2026 = buildAdminPeriodReport({
    entries: SAMPLE_ENTRIES,
    period: 'yearly',
    selectedDate: '2026-12-05',
    selectedMonth: '2026-12',
    selectedYear: '2026',
  });
  assert.equal(report2026.totalIncome, 7500);
  assert.equal(report2026.totalExpense, 1800);
  assert.equal(report2026.netProfit, 5700);
  assert.equal(report2026.monthlyBreakdown.length, 12);
  assert.equal(report2026.monthlyBreakdown[10].income, 2500); // November
  assert.equal(report2026.monthlyBreakdown[11].income, 5000); // December
  assert.equal(report2026.monthlyBreakdown[11].expense, 1800);

  const report2025 = buildAdminPeriodReport({
    entries: SAMPLE_ENTRIES,
    period: 'yearly',
    selectedDate: '2026-12-05',
    selectedMonth: '2026-12',
    selectedYear: '2025',
  });
  assert.equal(report2025.totalIncome, 12000);
  assert.equal(report2025.totalExpense, 4500);
  assert.equal(report2025.netProfit, 7500);
  assert.equal(report2025.monthlyBreakdown[2].income, 12000); // March
  assert.equal(report2025.monthlyBreakdown[2].expense, 4500);
});

test('getAvailableReportYears includes entry years plus range sorted descending', () => {
  const years = getAvailableReportYears(
    [...SAMPLE_ENTRIES, { date: '2021-06-15' }],
    '2026',
    2,
    1
  );
  assert.ok(years.includes('2021'));
  assert.ok(years.includes('2025'));
  assert.ok(years.includes('2026'));
  assert.ok(years.includes('2027'));
  assert.equal(years[0], '2027');
});

test('Salma household expense helpers calculate summaries, filter entries, and separate business vs household expenses in reports', () => {
  const mixedEntries: AdminLedgerLike[] = [
    ...SAMPLE_ENTRIES,
    {
      id: 'hh-1',
      voucherNo: 'SAL-101',
      type: 'expense',
      category: 'সালমার খরচ',
      householdCategory: 'বাজার খরচ',
      person: 'Salma',
      isHousehold: true,
      amount: 1200,
      date: '2026-12-15',
      paymentMethod: 'Cash',
      note: 'কাঁচা বাজার ও মাছ',
    },
    {
      id: 'hh-2',
      voucherNo: 'SAL-102',
      type: 'expense',
      category: 'সালমার খরচ',
      householdCategory: 'ইউটিলিটি বিল',
      person: 'Salma',
      isHousehold: true,
      amount: 800,
      date: '2026-12-10',
      paymentMethod: 'bKash',
      note: 'বিদ্যুৎ বিল',
    },
    {
      id: 'hh-3',
      voucherNo: 'SAL-103',
      type: 'expense',
      category: 'সংসার খরচ',
      householdCategory: 'চিকিৎসা',
      person: 'Tanvir',
      isHousehold: true,
      amount: 500,
      date: '2026-11-20',
      paymentMethod: 'Cash',
      note: 'ওষুধ কেনা',
    },
  ];

  assert.equal(isAdminHouseholdEntry(mixedEntries[0]), false);
  assert.equal(isAdminHouseholdEntry(mixedEntries[5]), true);

  const summary = calculateSalmaHouseholdSummary(mixedEntries, '2026-12-15');
  assert.equal(summary.todayExpense, 1200);
  assert.equal(summary.todayCount, 1);
  assert.equal(summary.weeklyExpense, 2000);
  assert.equal(summary.weeklyCount, 2);
  assert.equal(summary.monthExpense, 2000);
  assert.equal(summary.monthCount, 2);
  assert.equal(summary.salmaMonthExpense, 2000);
  assert.equal(summary.yearExpense, 2500);
  assert.equal(summary.totalExpense, 2500);
  assert.equal(summary.salmaTotalExpense, 2000);
  assert.equal(summary.tanvirTotalExpense, 500);

  const byCat = filterAdminHouseholdEntries(mixedEntries, '', 'ইউটিলিটি বিল');
  assert.equal(byCat.length, 1);
  assert.equal(byCat[0].id, 'hh-2');

  const byQuery = filterAdminHouseholdEntries(mixedEntries, 'মাছ', 'all', 'Salma');
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].id, 'hh-1');

  const byDateQuery = filterAdminHouseholdEntries(mixedEntries, '15-12-2026');
  assert.equal(byDateQuery.length, 1);
  assert.equal(byDateQuery[0].id, 'hh-1');

  const decReport = buildAdminPeriodReport({
    entries: mixedEntries,
    period: 'monthly',
    selectedDate: '2026-12-15',
    selectedMonth: '2026-12',
    selectedYear: '2026',
  });
  assert.equal(decReport.businessExpense, 1800);
  assert.equal(decReport.householdExpense, 2000);
  assert.equal(decReport.totalExpense, 3800);
  assert.equal(decReport.businessNetProfit, 5000 - 1800);
  assert.equal(decReport.netProfit, 5000 - 3800);
  assert.equal(decReport.householdCount, 2);
  assert.equal(decReport.householdSalmaExpense, 2000);
  assert.equal(decReport.householdSalmaCount, 2);
  assert.equal(decReport.householdTanvirExpense, 0);
  assert.equal(decReport.householdEntries.length, 2);
  assert.equal(decReport.householdCategoryBreakdown.length, 2);
  assert.equal(decReport.householdCategoryBreakdown[0].category, 'বাজার খরচ');
  assert.equal(decReport.householdCategoryBreakdown[0].amount, 1200);
  assert.equal(decReport.monthlyBreakdown[11].businessExpense, 1800);
  assert.equal(decReport.monthlyBreakdown[11].householdExpense, 2000);
  assert.deepEqual(calculatePeriodExpenseSplit(decReport.filteredEntries), {
    businessExpense: 1800,
    householdExpense: 2000,
  });

  const yearReport = buildAdminPeriodReport({
    entries: mixedEntries,
    period: 'yearly',
    selectedDate: '2026-12-15',
    selectedMonth: '2026-12',
    selectedYear: '2026',
  });
  assert.equal(yearReport.householdExpense, 2500);
  assert.equal(yearReport.householdCount, 3);
  assert.equal(yearReport.householdSalmaExpense, 2000);
  assert.equal(yearReport.householdTanvirExpense, 500);
  assert.equal(yearReport.householdTanvirCount, 1);
});
