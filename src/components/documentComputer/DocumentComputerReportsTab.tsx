import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Package,
  Printer,
  Users,
} from 'lucide-react';
import { formatDateDMY, formatMonthMY, resolveTxTime } from '../../utils/dateFormatter';
import { DateInputDMY } from '../DateInputDMY';
import {
  buildLowStockCsv,
  buildLowStockReport,
  buildDocumentComputerPeriodReport,
  buildDocumentComputerReportCsv,
  buildTopSellingProductsCsv,
  buildTopSellingProductsReport,
  calculateDocumentComputerSummary,
  shiftYearMonth,
  shiftYmd,
  type BakiRecord,
  type InventoryItem,
  type LoanRecord,
  type LossRecord,
  type SavingsRecord,
  type DocumentComputerReportPeriod,
  type DocumentComputerTx,
  type DocumentComputerTxKind,
} from '../../utils/documentComputerLedger';

interface Props {
  todayStr: string;
  transactions: DocumentComputerTx[];
  bakiRecords: BakiRecord[];
  loans: LoanRecord[];
  savings: SavingsRecord[];
  losses?: LossRecord[];
  inventory?: InventoryItem[];
  onRestockProduct?: (id: string, addedQty: number, recordAsExpense: boolean) => void;
}

const KIND_LABELS: Record<DocumentComputerTxKind, string> = {
  income: 'দৈনিক আয়',
  expense: 'দৈনিক খরচ',
  tools_income: 'টুলস আয়',
  tools_expense: 'টুলস খরচ',
  recharge_income: 'রিচার্জ কমিশন',
  service_income: 'দোকানের সার্ভিস',
};

const PERIOD_LABELS: Record<DocumentComputerReportPeriod, string> = {
  weekly: 'সাপ্তাহিক রিপোর্ট',
  monthly: 'মাসিক রিপোর্ট',
  yearly: 'বাৎসরিক রিপোর্ট',
};

export const DocumentComputerReportsTab: React.FC<Props> = ({
  todayStr,
  transactions,
  bakiRecords,
  loans,
  savings,
  losses = [],
  inventory = [],
  onRestockProduct,
}) => {
  const [period, setPeriod] = useState<DocumentComputerReportPeriod>('weekly');
  const [anchorDate, setAnchorDate] = useState<string>(todayStr);
  const [anchorMonth, setAnchorMonth] = useState<string>(todayStr.slice(0, 7));
  const [anchorYear, setAnchorYear] = useState<string>(todayStr.slice(0, 4));
  const [topSellerScope, setTopSellerScope] = useState<'7days' | 'current_month' | 'report'>('7days');
  const [lowStockFilter, setLowStockFilter] = useState<'all' | 'out_of_stock' | 'low_stock'>('all');
  const [restockId, setRestockId] = useState<string | null>(null);
  const [restockQty, setRestockQty] = useState('5');
  const [restockAsExpense, setRestockAsExpense] = useState(true);

  const availableYears = useMemo(() => {
    const currentYear = Number(todayStr.slice(0, 4)) || 2026;
    const set = new Set<string>();
    for (let y = currentYear - 3; y <= currentYear + 1; y++) {
      set.add(String(y));
    }
    for (const tx of transactions) {
      if (/^\d{4}/.test(tx.date)) set.add(tx.date.slice(0, 4));
    }
    for (const l of losses) {
      if (/^\d{4}/.test(l.date)) set.add(l.date.slice(0, 4));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [todayStr, transactions, losses]);

  const report = useMemo(
    () =>
      buildDocumentComputerPeriodReport({
        period,
        anchorDate,
        anchorMonth,
        anchorYear,
        transactions,
        bakiRecords,
        loans,
        savings,
        losses,
        inventory,
      }),
    [period, anchorDate, anchorMonth, anchorYear, transactions, bakiRecords, loans, savings, losses, inventory]
  );

  const currentMonthYm = todayStr.slice(0, 7);
  const currentMonthLabel = formatMonthMY(currentMonthYm);

  const currentMonthSummary = useMemo(
    () =>
      calculateDocumentComputerSummary({
        inventory,
        transactions,
        bakiRecords,
        loans,
        savings,
        losses,
        monthFilter: currentMonthYm,
      }),
    [inventory, transactions, bakiRecords, loans, savings, losses, currentMonthYm]
  );

  const topSellerWindow = useMemo(() => {
    if (topSellerScope === '7days') {
      const startDate = shiftYmd(todayStr, -6);
      return {
        startDate,
        endDate: todayStr,
        label: `গত ৭ দিন (${formatDateDMY(startDate)} হতে ${formatDateDMY(todayStr)})`,
      };
    }
    if (topSellerScope === 'current_month') {
      const [y, m] = currentMonthYm.split('-').map(Number);
      const lastDay = new Date(Date.UTC(y || 2026, m || 1, 0)).getUTCDate();
      const startDate = `${currentMonthYm}-01`;
      const endDate = `${currentMonthYm}-${String(lastDay).padStart(2, '0')}`;
      return {
        startDate,
        endDate,
        label: `চলতি মাস (${currentMonthLabel})`,
      };
    }
    return {
      startDate: report.startDate,
      endDate: report.endDate,
      label: report.rangeLabel,
    };
  }, [topSellerScope, todayStr, currentMonthYm, currentMonthLabel, report.startDate, report.endDate, report.rangeLabel]);

  const topSellingReport = useMemo(
    () =>
      buildTopSellingProductsReport({
        startDate: topSellerWindow.startDate,
        endDate: topSellerWindow.endDate,
        inventory,
        transactions,
        bakiRecords,
      }),
    [topSellerWindow.startDate, topSellerWindow.endDate, inventory, transactions, bakiRecords]
  );

  const maxTopSoldQty = useMemo(() => {
    let maxQty = 0;
    for (const item of topSellingReport.items) {
      if (item.totalQuantity > maxQty) maxQty = item.totalQuantity;
    }
    return maxQty || 1;
  }, [topSellingReport.items]);

  const lowStockReport = useMemo(() => buildLowStockReport(inventory), [inventory]);

  const filteredLowStockItems = useMemo(() => {
    if (lowStockFilter === 'all') return lowStockReport.items;
    return lowStockReport.items.filter((item) => item.status === lowStockFilter);
  }, [lowStockReport.items, lowStockFilter]);

  const handleStep = (dir: -1 | 1) => {
    if (period === 'weekly') {
      setAnchorDate((prev) => shiftYmd(prev, dir * 7));
    } else if (period === 'monthly') {
      setAnchorMonth((prev) => shiftYearMonth(prev, dir));
    } else {
      setAnchorYear((prev) => String((Number(prev) || 2026) + dir));
    }
  };

  const handleResetCurrent = () => {
    setAnchorDate(todayStr);
    setAnchorMonth(todayStr.slice(0, 7));
    setAnchorYear(todayStr.slice(0, 4));
  };

  const triggerCsvDownload = (csvContent: string, filename: string) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const csv = buildDocumentComputerReportCsv(report);
    triggerCsvDownload(csv, `document-computer-${period}-${report.endDate}.csv`);
  };

  const handleDownloadTopSellingCsv = () => {
    const csv = buildTopSellingProductsCsv(topSellingReport, topSellerWindow.label);
    triggerCsvDownload(csv, `document-computer-top-products-${topSellerWindow.endDate}.csv`);
  };

  const handleDownloadLowStockCsv = () => {
    const csv = buildLowStockCsv(lowStockReport);
    triggerCsvDownload(csv, `document-computer-low-stock-${todayStr}.csv`);
  };

  const handleDownloadHouseholdCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines: string[] = [
      ['ডকুমেন্ট কম্পিউটার - সংসার খরচের হিসাব (তানভীর)', report.rangeLabel].map(esc).join(','),
      ['মোট সংসার খরচ (BDT)', report.householdExpense].map(esc).join(','),
      ['মোট এন্ট্রি', report.householdCountInPeriod].map(esc).join(','),
      '',
      ['খাত', 'এন্ট্রি সংখ্যা', 'মোট খরচ (BDT)'].map(esc).join(','),
      ...report.householdCategoryBreakdown.map((item) =>
        [item.category, item.count, item.amount].map(esc).join(',')
      ),
      '',
      ['তারিখ', 'সময়', 'খাত', 'বিবরণ', 'নোট', 'পরিমাণ (BDT)'].map(esc).join(','),
      ...report.householdTransactionsInPeriod.map((tx) =>
        [
          formatDateDMY(tx.date),
          resolveTxTime(tx.time, tx.createdAt),
          tx.householdCategory || 'সংসারের অন্যান্য',
          tx.title,
          tx.note || '',
          tx.amount,
        ]
          .map(esc)
          .join(',')
      ),
    ];
    triggerCsvDownload('\uFEFF' + lines.join('\n'), `document-computer-household-${period}-${report.endDate}.csv`);
  };

  const maxTimelineBar = useMemo(() => {
    let maxVal = 0;
    for (const row of report.timelineRows) {
      if (row.income > maxVal) maxVal = row.income;
      if (row.expense > maxVal) maxVal = row.expense;
    }
    return maxVal || 1;
  }, [report.timelineRows]);

  return (
    <div className="space-y-5">
      {/* Print Only Header */}
      <div className="hidden border-b border-slate-300 pb-3 print:block">
        <h1 className="text-xl font-bold text-slate-900">ডকুমেন্ট কম্পিউটার — {PERIOD_LABELS[period]}</h1>
        <p className="text-sm text-slate-600">সময়কাল: {report.rangeLabel}</p>
      </div>

      {/* Top Controls Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 print:hidden">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-emerald-700" />
              <h2 className="text-lg font-bold text-slate-900">সাপ্তাহিক, মাসিক ও বাৎসরিক রিপোর্ট</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              সক্রিয় সময়কাল: <span className="font-semibold text-slate-700">{report.rangeLabel}</span>
            </p>
          </div>

          {/* Period Switcher + Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl bg-slate-100 p-1">
              {(
                [
                  ['weekly', 'সাপ্তাহিক'],
                  ['monthly', 'মাসিক'],
                  ['yearly', 'বাৎসরিক'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPeriod(key)}
                  className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    period === key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-emerald-600" />
              <span className="whitespace-nowrap">CSV ডাউনলোড</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              <span className="whitespace-nowrap">প্রিন্ট</span>
            </button>
          </div>
        </div>

        {/* Date / Month / Year Navigation Row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleStep(-1)}
              aria-label="পূর্ববর্তী সময়কাল"
              className="flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>আগের</span>
            </button>

            {period === 'weekly' && (
              <DateInputDMY
                aria-label="সপ্তাহের শেষ তারিখ"
                value={anchorDate}
                onValueChange={(val) => val && setAnchorDate(val)}
                wrapperClassName="w-[155px] sm:w-[165px]"
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900"
              />
            )}

            {period === 'monthly' && (
              <input
                type="month"
                aria-label="মাস নির্বাচন"
                value={anchorMonth}
                onChange={(e) => e.target.value && setAnchorMonth(e.target.value)}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900"
              />
            )}

            {period === 'yearly' && (
              <select
                aria-label="বছর নির্বাচন"
                value={anchorYear}
                onChange={(e) => setAnchorYear(e.target.value)}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} সাল
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => handleStep(1)}
              aria-label="পরবর্তী সময়কাল"
              className="flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <span>পরের</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetCurrent}
            className="min-h-[38px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            চলতি সময়কালে ফিরে যান
          </button>
        </div>
      </section>

      {/* Current Month & Selected Period Sales Volume Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div
          data-testid="reports-current-month-sales-card"
          className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4"
        >
          <p className="text-xs font-semibold text-indigo-800">
            চলতি মাসের বিক্রয়ের পরিমাণ ({currentMonthLabel})
          </p>
          <p className="mt-1.5 text-xl font-bold text-indigo-950 tabular-nums sm:text-2xl">
            ৳ {currentMonthSummary.productSalesAmount.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-xs font-medium text-indigo-700 tabular-nums">
            নগদ বিক্রি: ৳ {currentMonthSummary.cashProductSalesAmount.toLocaleString('en-US')} · বাকি বিক্রি: ৳{' '}
            {currentMonthSummary.bakiProductSalesAmount.toLocaleString('en-US')}
            {currentMonthSummary.productSalesUnits > 0 ? ` · ${currentMonthSummary.productSalesUnits} পিস` : ''}
          </p>
        </div>

        <div
          data-testid="reports-period-sales-card"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4"
        >
          <p className="text-xs font-semibold text-emerald-800">
            নির্বাচিত সময়কালের মোট বিক্রয় ({PERIOD_LABELS[period]})
          </p>
          <p className="mt-1.5 text-xl font-bold text-emerald-950 tabular-nums sm:text-2xl">
            ৳ {report.totalSalesInPeriod.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums">
            নগদ বিক্রি: ৳ {report.cashSalesInPeriod.toLocaleString('en-US')} · বাকি বিক্রি: ৳{' '}
            {report.bakiSalesInPeriod.toLocaleString('en-US')}
            {report.unitsSoldInPeriod > 0 ? ` · ${report.unitsSoldInPeriod} পিস` : ''}
          </p>
        </div>
      </section>

      {/* 5 KPI Summary Cards */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">মোট আয় ({PERIOD_LABELS[period]})</p>
          <p className="mt-1.5 text-xl font-bold text-emerald-700 tabular-nums sm:text-2xl">
            ৳ {report.totalIncome.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            মোট {report.transactionCount}টি লেনদেন
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">মোট ব্যবসা খরচ</p>
          <p className="mt-1.5 text-xl font-bold text-rose-700 tabular-nums sm:text-2xl">
            ৳ {report.totalExpense.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            দৈনিক: ৳ {report.dailyExpense.toLocaleString('en-US')} · টুলস: ৳{' '}
            {report.toolsExpense.toLocaleString('en-US')}
          </p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4">
          <p className="text-xs font-semibold text-sky-800">সংসার খরচ (তানভীর)</p>
          <p className="mt-1.5 text-xl font-bold text-rose-700 tabular-nums sm:text-2xl">
            ৳ {report.householdExpense.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-sky-700 tabular-nums">
            মোট {report.householdCountInPeriod}টি এন্ট্রি · চলতি মাস: ৳{' '}
            {currentMonthSummary.householdExpense.toLocaleString('en-US')}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">নিট পরিচালন লাভ</p>
          <p
            className={`mt-1.5 text-xl font-bold tabular-nums sm:text-2xl ${
              report.netOperatingProfit >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            ৳ {report.netOperatingProfit.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">আয় ও ব্যবসা খরচের পার্থক্য</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 col-span-2 md:col-span-1">
          <p className="text-xs font-medium text-slate-500">সঞ্চয় জমা (নিট)</p>
          <p className="mt-1.5 text-xl font-bold text-sky-700 tabular-nums sm:text-2xl">
            ৳ {report.netSavingsInPeriod.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            জমা: ৳ {report.savingsDepositedInPeriod.toLocaleString('en-US')} · উত্তোলন: ৳{' '}
            {report.savingsWithdrawnInPeriod.toLocaleString('en-US')}
          </p>
        </div>
      </section>

      {/* 2-Column Detailed Category Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Income Breakdown */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-bold text-slate-900">খাতভিত্তিক আয়ের হিসাব</h3>
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            <div className="py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">দোকানের সার্ভিস হতে আয়</span>
                <span className="shrink-0 whitespace-nowrap font-bold text-indigo-700 tabular-nums">
                  ৳ {report.serviceIncome.toLocaleString('en-US')}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                ফটোকপি ৳{report.servicePhotocopy.toLocaleString('en-US')} · প্রিন্ট ৳
                {report.servicePrint.toLocaleString('en-US')} · ছবি ৳
                {report.servicePhoto.toLocaleString('en-US')} · আবেদন ৳
                {report.serviceOnlineApp.toLocaleString('en-US')} · মোবাইল ৳
                {report.serviceMobileService.toLocaleString('en-US')} · অন্যান্য ৳
                {report.serviceOther.toLocaleString('en-US')}
              </p>
            </div>

            <div className="py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">রিচার্জ ও কমিশন আয়</span>
                <span className="shrink-0 whitespace-nowrap font-bold text-teal-700 tabular-nums">
                  ৳ {report.rechargeIncome.toLocaleString('en-US')}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                অফার ৳{report.rechargeOfferCommission.toLocaleString('en-US')} · কোম্পানি ৳
                {report.rechargeCompanyCommission.toLocaleString('en-US')} · সিম ৳
                {report.rechargeSimCommission.toLocaleString('en-US')} · সাধারণ ৳
                {report.rechargeRegularCommission.toLocaleString('en-US')}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="font-semibold text-slate-800">টুলস ও সফটওয়্যার আয়</span>
              <span className="shrink-0 whitespace-nowrap font-bold text-emerald-700 tabular-nums">
                ৳ {report.toolsIncome.toLocaleString('en-US')}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="font-semibold text-slate-800">পণ্য বিক্রি ও দৈনিক আয়</span>
              <span className="shrink-0 whitespace-nowrap font-bold text-emerald-700 tabular-nums">
                ৳ {report.dailyIncome.toLocaleString('en-US')}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3">
              <span className="font-bold text-slate-900">সর্বমোট আয়</span>
              <span className="shrink-0 whitespace-nowrap text-base font-bold text-emerald-700 tabular-nums">
                ৳ {report.totalIncome.toLocaleString('en-US')}
              </span>
            </div>
          </div>
        </section>

        {/* Expense, Baki, Loan & Savings Flow */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-bold text-slate-900">খরচ, বাকি, লোন ও সঞ্চয় প্রবাহ</h3>
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="text-slate-600">দৈনিক ব্যবসা খরচ</span>
              <span className="shrink-0 whitespace-nowrap font-semibold text-rose-700 tabular-nums">
                - ৳ {report.dailyExpense.toLocaleString('en-US')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="text-slate-600">সংসার খরচ (তানভীর)</span>
              <span className="shrink-0 whitespace-nowrap font-semibold text-rose-700 tabular-nums">
                - ৳ {report.householdExpense.toLocaleString('en-US')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="text-slate-600">টুলস ক্রেডিট / খরচ</span>
              <span className="shrink-0 whitespace-nowrap font-semibold text-rose-700 tabular-nums">
                - ৳ {report.toolsExpense.toLocaleString('en-US')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="text-slate-600">এই সময়ে নতুন বাকি / বাকি আদায়</span>
              <span className="shrink-0 whitespace-nowrap font-semibold text-amber-700 tabular-nums">
                বাকি ৳ {report.bakiBilledInPeriod.toLocaleString('en-US')} · আদায় ৳{' '}
                {report.bakiCollectedInPeriod.toLocaleString('en-US')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="text-slate-600">এই সময়ে লোন গ্রহণ / পরিশোধ</span>
              <span className="shrink-0 whitespace-nowrap font-semibold text-slate-800 tabular-nums">
                গ্রহণ ৳ {report.loanTakenInPeriod.toLocaleString('en-US')} · পরিশোধ ৳{' '}
                {report.loanRepaidInPeriod.toLocaleString('en-US')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="text-slate-600">এই সময়ে সঞ্চয় জমা / উত্তোলন</span>
              <span className="shrink-0 whitespace-nowrap font-semibold text-sky-700 tabular-nums">
                জমা ৳ {report.savingsDepositedInPeriod.toLocaleString('en-US')} · উত্তোলন ৳{' '}
                {report.savingsWithdrawnInPeriod.toLocaleString('en-US')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5">
              <span className="text-slate-600">এই সময়ে আর্থিক ক্ষতি ({report.lossCountInPeriod}টি)</span>
              <span className="shrink-0 whitespace-nowrap font-semibold text-rose-700 tabular-nums">
                - ৳ {report.totalLossInPeriod.toLocaleString('en-US')}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Dedicated Household Expense Report Section (তানভীরের সংসার খরচ) */}
      <section
        data-testid="reports-household-section"
        className="rounded-2xl border border-sky-200 bg-white p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-sky-700" />
              <h3 className="text-base font-bold text-slate-900">সংসার খরচের হিসাব (তানভীর)</h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              সময়কাল: <span className="font-semibold text-slate-700">{report.rangeLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-1.5 text-right tabular-nums">
              <p className="text-[11px] font-medium text-sky-800">মোট সংসার খরচ ({PERIOD_LABELS[period]})</p>
              <p className="text-lg font-bold text-rose-700">
                ৳ {report.householdExpense.toLocaleString('en-US')}
              </p>
            </div>
            {report.householdCountInPeriod > 0 && (
              <button
                type="button"
                onClick={handleDownloadHouseholdCsv}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 print:hidden"
              >
                <Download className="h-3.5 w-3.5 text-sky-700" />
                <span>CSV</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">নির্বাচিত সময়কালে এন্ট্রি</p>
            <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {report.householdCountInPeriod}টি
            </p>
          </div>
          <div className="rounded-xl bg-sky-50/70 p-3">
            <p className="text-[11px] text-sky-800">চলতি মাসের সংসার খরচ ({currentMonthLabel})</p>
            <p className="mt-0.5 text-base font-bold text-rose-700 tabular-nums">
              ৳ {currentMonthSummary.householdExpense.toLocaleString('en-US')}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 col-span-2 sm:col-span-1">
            <p className="text-[11px] text-slate-500">মোট খাত ব্যবহৃত</p>
            <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {report.householdCategoryBreakdown.length}টি খাত
            </p>
          </div>
        </div>

        {report.householdTransactionsInPeriod.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
            নির্বাচিত সময়কালে কোনো সংসার খরচের এন্ট্রি পাওয়া যায়নি।
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Category Breakdown */}
            <div>
              <h4 className="text-xs font-bold text-slate-700">খাতভিত্তিক সংসার খরচ</h4>
              <div className="mt-2.5 space-y-2.5">
                {report.householdCategoryBreakdown.map((item) => {
                  const pct =
                    report.householdExpense > 0
                      ? Math.round((item.amount / report.householdExpense) * 100)
                      : 0;
                  return (
                    <div key={item.category} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800">
                          {item.category}{' '}
                          <span className="font-normal text-slate-500">({item.count}টি)</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap font-bold text-rose-700 tabular-nums">
                          ৳ {item.amount.toLocaleString('en-US')} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-sky-600"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Individual Household Expense Entries */}
            <div>
              <h4 className="text-xs font-bold text-slate-700">
                বিস্তারিত তালিকা ({report.householdCountInPeriod}টি এন্ট্রি)
              </h4>
              <div className="mt-2 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/40 print:max-h-none print:overflow-visible">
                {report.householdTransactionsInPeriod.map((tx) => {
                  const txTime = resolveTxTime(tx.time, tx.createdAt);
                  return (
                    <div key={tx.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">{tx.title}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {tx.householdCategory || 'সংসারের অন্যান্য'} · {formatDateDMY(tx.date)}
                          {txTime ? ` · ${txTime}` : ''}
                        </p>
                        {tx.note && (
                          <p className="mt-0.5 truncate text-[11px] text-slate-400">{tx.note}</p>
                        )}
                      </div>
                      <span className="shrink-0 whitespace-nowrap text-xs font-bold text-rose-700 tabular-nums">
                        - ৳ {tx.amount.toLocaleString('en-US')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Product Sales & Low Stock Reports */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Top-Selling Products Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">সর্বোচ্চ বিক্রয়কৃত প্রডাক্টের তালিকা</h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">{topSellerWindow.label}</p>
            </div>
            {topSellingReport.items.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadTopSellingCsv}
                className="flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 print:hidden"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                <span>CSV</span>
              </button>
            )}
          </div>

          {/* 7 Days / Current Month / Report Period Toggle */}
          <div className="mt-3 flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 print:hidden">
            {(
              [
                ['7days', '৭ দিন'],
                ['current_month', `চলতি মাস (${currentMonthLabel})`],
                ['report', 'নির্বাচিত সময়কাল'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTopSellerScope(key)}
                className={`min-h-[34px] flex-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  topSellerScope === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Mini Summary Strip */}
          <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
            <div>
              <p className="text-[11px] text-slate-500">মোট বিক্রি</p>
              <p className="text-sm font-bold text-slate-900 tabular-nums">
                {topSellingReport.totalUnitsSold} পিস
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">বিক্রয়মূল্য</p>
              <p className="text-sm font-bold text-emerald-700 tabular-nums">
                ৳ {topSellingReport.totalRevenue.toLocaleString('en-US')}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">মোট লাভ</p>
              <p className="text-sm font-bold text-indigo-700 tabular-nums">
                ৳ {topSellingReport.totalProfit.toLocaleString('en-US')}
              </p>
            </div>
          </div>

          {topSellingReport.items.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              নির্বাচিত সময়কালে ইনভেন্টরি থেকে কোনো পণ্য বিক্রি পাওয়া যায়নি।
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {topSellingReport.items.map((item, idx) => {
                const barPct = Math.round((item.totalQuantity / maxTopSoldQty) * 100);
                const rankBadgeClass =
                  idx === 0
                    ? 'bg-emerald-600 text-white'
                    : idx === 1
                      ? 'bg-amber-500 text-white'
                      : idx === 2
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700';
                const isLowNow = item.currentStock <= item.lowStockAlert;
                return (
                  <div key={item.inventoryId} className="py-3 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${rankBadgeClass}`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-slate-900">{item.name}</p>
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {item.category}
                            </span>
                            {isLowNow && (
                              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                স্টক: {item.currentStock}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {item.saleCount} বার বিক্রি
                            {item.cashQuantity > 0 && ` · নগদ ${item.cashQuantity} পিস`}
                            {item.bakiQuantity > 0 && ` · বাকি ${item.bakiQuantity} পিস`}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-sm font-bold text-emerald-700 whitespace-nowrap">
                          {item.totalQuantity} পিস
                        </p>
                        <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                          ৳ {item.totalRevenue.toLocaleString('en-US')}
                        </p>
                        <p className="text-[11px] text-indigo-700 whitespace-nowrap">
                          লাভ: ৳ {item.totalProfit.toLocaleString('en-US')}
                        </p>
                      </div>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${Math.max(8, barPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Low Stock List Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <h3 className="text-base font-bold text-slate-900">লো স্টক তালিকা</h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                স্টক শেষ: {lowStockReport.outOfStockCount}টি · সতর্কতা স্তরে: {lowStockReport.lowStockOnlyCount}টি · মোট:{' '}
                {lowStockReport.totalLowCount}টি
              </p>
            </div>
            {lowStockReport.items.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadLowStockCsv}
                className="flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 print:hidden"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                <span>CSV</span>
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="mt-3 flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 print:hidden">
            {(
              [
                ['all', `সব (${lowStockReport.totalLowCount})`],
                ['out_of_stock', `স্টক শেষ (${lowStockReport.outOfStockCount})`],
                ['low_stock', `লো স্টক (${lowStockReport.lowStockOnlyCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLowStockFilter(key)}
                className={`min-h-[34px] flex-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  lowStockFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredLowStockItems.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 p-6 text-center text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <span>
                {lowStockReport.totalLowCount === 0
                  ? 'সব পণ্যের স্টক পর্যাপ্ত আছে! কোনো লো-স্টক আইটেম নেই।'
                  : 'এই ফিল্টারে কোনো লো-স্টক পণ্য নেই।'}
              </span>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {filteredLowStockItems.map((item) => {
                const isOut = item.status === 'out_of_stock';
                return (
                  <div key={item.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-slate-900">{item.name}</p>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              isOut
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isOut ? 'স্টক শেষ' : 'লো স্টক'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {item.category} · ক্রয়: ৳{item.purchasePrice.toLocaleString('en-US')} · বিক্রি: ৳
                          {item.sellingPrice.toLocaleString('en-US')}
                          {item.soldCount > 0 ? ` · মোট বিক্রি: ${item.soldCount} পিস` : ''}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right tabular-nums">
                          <p
                            className={`text-sm font-bold whitespace-nowrap ${
                              isOut ? 'text-rose-700' : 'text-amber-700'
                            }`}
                          >
                            {item.stock} পিস
                          </p>
                          <p className="text-[11px] text-slate-500 whitespace-nowrap">
                            সতর্কতা: {item.lowStockAlert} পিস
                          </p>
                        </div>

                        {onRestockProduct && restockId !== item.id && (
                          <button
                            type="button"
                            onClick={() => {
                              setRestockId(item.id);
                              setRestockQty(String(Math.max(5, item.lowStockAlert - item.stock + 5)));
                            }}
                            className="flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 print:hidden"
                          >
                            <Package className="h-3.5 w-3.5 text-emerald-600" />
                            <span>+ স্টক</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {onRestockProduct && restockId === item.id && (
                      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 print:hidden">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            value={restockQty}
                            onChange={(e) => setRestockQty(e.target.value)}
                            aria-label={`স্টক পরিমাণ ${item.name}`}
                            className="min-h-[36px] w-20 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const qty = Math.floor(Number(restockQty) || 0);
                              if (qty > 0) {
                                onRestockProduct(item.id, qty, restockAsExpense);
                                setRestockId(null);
                              }
                            }}
                            className="min-h-[36px] flex-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
                          >
                            স্টক যোগ করুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setRestockId(null)}
                            className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
                          >
                            বাতিল
                          </button>
                        </div>
                        <label className="flex items-center gap-2 text-[11px] text-slate-600">
                          <input
                            type="checkbox"
                            checked={restockAsExpense}
                            onChange={(e) => setRestockAsExpense(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
                          />
                          <span>ক্রয়মূল্য দৈনিক খরচ হিসেবে লিখুন</span>
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Timeline Breakdown Table */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-base font-bold text-slate-900">
            {period === 'weekly'
              ? 'সাপ্তাহিক (৭ দিন) বিস্তারিত হিসাব'
              : period === 'monthly'
                ? 'মাসিক (সপ্তাহভিত্তিক) বিস্তারিত হিসাব'
                : 'বাৎসরিক (১২ মাস) বিস্তারিত হিসাব'}
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">সময়কাল</th>
                <th className="px-4 py-3 text-right">আয়</th>
                <th className="px-4 py-3 text-right">ব্যবসা খরচ</th>
                <th className="px-4 py-3 text-right">সংসার খরচ</th>
                <th className="px-4 py-3 text-right">নিট লাভ</th>
                <th className="px-4 py-3 text-right">সঞ্চয় জমা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.timelineRows.map((row) => {
                const incPct = Math.round((row.income / maxTimelineBar) * 100);
                return (
                  <tr key={row.dateKey} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-800">
                      <div>{row.label}</div>
                      {row.income > 0 && (
                        <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${Math.max(6, incPct)}%` }}
                          />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      ৳ {row.income.toLocaleString('en-US')}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-rose-700 tabular-nums whitespace-nowrap">
                      ৳ {row.expense.toLocaleString('en-US')}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-sky-800 tabular-nums whitespace-nowrap">
                      ৳ {row.householdExpense.toLocaleString('en-US')}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${
                        row.netProfit >= 0 ? 'text-slate-900' : 'text-rose-700'
                      }`}
                    >
                      ৳ {row.netProfit.toLocaleString('en-US')}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-sky-700 tabular-nums whitespace-nowrap">
                      ৳ {row.savingsDeposit.toLocaleString('en-US')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
              <tr>
                <td className="px-4 py-3">সর্বমোট</td>
                <td className="px-4 py-3 text-right text-emerald-700 tabular-nums whitespace-nowrap">
                  ৳ {report.totalIncome.toLocaleString('en-US')}
                </td>
                <td className="px-4 py-3 text-right text-rose-700 tabular-nums whitespace-nowrap">
                  ৳ {report.totalExpense.toLocaleString('en-US')}
                </td>
                <td className="px-4 py-3 text-right text-sky-800 tabular-nums whitespace-nowrap">
                  ৳ {report.householdExpense.toLocaleString('en-US')}
                </td>
                <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                  ৳ {report.netOperatingProfit.toLocaleString('en-US')}
                </td>
                <td className="px-4 py-3 text-right text-sky-700 tabular-nums whitespace-nowrap">
                  ৳ {report.savingsDepositedInPeriod.toLocaleString('en-US')}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Transactions Inside Selected Period */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-base font-bold text-slate-900">এই সময়কালের লেনদেনের তালিকা</h3>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            মোট {report.periodTransactions.length}টি
          </span>
        </div>

        {report.periodTransactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            নির্বাচিত সময়কালে কোনো আয় বা খরচের লেনদেন পাওয়া যায়নি।
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {report.periodTransactions.map((tx) => {
              const isPositive =
                tx.kind === 'income' ||
                tx.kind === 'tools_income' ||
                tx.kind === 'recharge_income' ||
                tx.kind === 'service_income';
              const txTime = resolveTxTime(tx.time, tx.createdAt);
              return (
                <div key={tx.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        isPositive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {isPositive ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{tx.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {KIND_LABELS[tx.kind]}
                        {tx.serviceType ? ` · ${tx.serviceType}` : ''}
                        {tx.commissionType ? ` · ${tx.commissionType}` : ''}
                        {tx.toolName ? ` · ${tx.toolName}` : ''} · {formatDateDMY(tx.date)}
                        {txTime ? ` · ${txTime}` : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap text-sm font-bold tabular-nums ${
                      isPositive ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {isPositive ? '+' : '-'} ৳ {tx.amount.toLocaleString('en-US')}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
