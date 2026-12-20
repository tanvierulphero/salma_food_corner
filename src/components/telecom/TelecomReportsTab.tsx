import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
} from 'lucide-react';
import { formatDateDMY, resolveTxTime } from '../../utils/dateFormatter';
import { DateInputDMY } from '../DateInputDMY';
import {
  buildTelecomPeriodReport,
  buildTelecomReportCsv,
  shiftYearMonth,
  shiftYmd,
  type BakiRecord,
  type LoanRecord,
  type LossRecord,
  type SavingsRecord,
  type TelecomReportPeriod,
  type TelecomTx,
  type TelecomTxKind,
} from '../../utils/telecomLedger';

interface Props {
  todayStr: string;
  transactions: TelecomTx[];
  bakiRecords: BakiRecord[];
  loans: LoanRecord[];
  savings: SavingsRecord[];
  losses?: LossRecord[];
}

const KIND_LABELS: Record<TelecomTxKind, string> = {
  income: 'দৈনিক আয়',
  expense: 'দৈনিক খরচ',
  tools_income: 'টুলস আয়',
  tools_expense: 'টুলস খরচ',
  recharge_income: 'রিচার্জ কমিশন',
  service_income: 'দোকানের সার্ভিস',
};

const PERIOD_LABELS: Record<TelecomReportPeriod, string> = {
  weekly: 'সাপ্তাহিক রিপোর্ট',
  monthly: 'মাসিক রিপোর্ট',
  yearly: 'বাৎসরিক রিপোর্ট',
};

export const TelecomReportsTab: React.FC<Props> = ({
  todayStr,
  transactions,
  bakiRecords,
  loans,
  savings,
  losses = [],
}) => {
  const [period, setPeriod] = useState<TelecomReportPeriod>('weekly');
  const [anchorDate, setAnchorDate] = useState<string>(todayStr);
  const [anchorMonth, setAnchorMonth] = useState<string>(todayStr.slice(0, 7));
  const [anchorYear, setAnchorYear] = useState<string>(todayStr.slice(0, 4));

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
      buildTelecomPeriodReport({
        period,
        anchorDate,
        anchorMonth,
        anchorYear,
        transactions,
        bakiRecords,
        loans,
        savings,
        losses,
      }),
    [period, anchorDate, anchorMonth, anchorYear, transactions, bakiRecords, loans, savings, losses]
  );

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

  const handleDownloadCsv = () => {
    const csv = buildTelecomReportCsv(report);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tanvir-telecom-${period}-${report.endDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
        <h1 className="text-xl font-bold text-slate-900">তানভীর টেলিকম — {PERIOD_LABELS[period]}</h1>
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

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
          <p className="text-xs font-medium text-slate-500">মোট খরচ</p>
          <p className="mt-1.5 text-xl font-bold text-rose-700 tabular-nums sm:text-2xl">
            ৳ {report.totalExpense.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            দৈনিক: ৳ {report.dailyExpense.toLocaleString('en-US')} · টুলস: ৳{' '}
            {report.toolsExpense.toLocaleString('en-US')}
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
          <p className="mt-1 text-[11px] text-slate-500">আয় ও খরচের পার্থক্য</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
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
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">সময়কাল</th>
                <th className="px-4 py-3 text-right">আয়</th>
                <th className="px-4 py-3 text-right">খরচ</th>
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
