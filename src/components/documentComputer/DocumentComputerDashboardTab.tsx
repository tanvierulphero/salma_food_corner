import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  Package,
  PiggyBank,
  Plus,
  Landmark,
  Smartphone,
  Users,
  Wrench,
  AlertTriangle,
  Printer,
  X,
} from 'lucide-react';
import { formatDateDMY, formatMonthMY, resolveTxTime } from '../../utils/dateFormatter';
import {
  isHouseholdTx,
  type DocumentComputerSummary,
  type DocumentComputerTx,
  type DocumentComputerTxKind,
  type TopSellerStockReminderReport,
} from '../../utils/documentComputerLedger';

interface Props {
  summary: DocumentComputerSummary;
  monthlySummary: DocumentComputerSummary;
  todaySummary: DocumentComputerSummary;
  currentMonthPrefix: string;
  recentTransactions: DocumentComputerTx[];
  topSellerReminders?: TopSellerStockReminderReport;
  reminderBannerDismissed?: boolean;
  onDismissReminderBanner?: () => void;
  onOpenReminderCenter?: () => void;
  onQuickAction: (action: DocumentComputerTxKind | 'savings_deposit' | 'baki_add' | 'household_expense') => void;
  onNavigateTab: (tab: 'dashboard' | 'ledger' | 'inventory' | 'baki_loan' | 'savings' | 'household' | 'loss' | 'reports' | 'tools') => void;
}

const KIND_LABELS: Record<DocumentComputerTxKind, string> = {
  income: 'দৈনিক আয়',
  expense: 'দৈনিক খরচ',
  tools_income: 'টুলস আয়',
  tools_expense: 'টুলস খরচ',
  recharge_income: 'রিচার্জ কমিশন',
  service_income: 'দোকানের সার্ভিস',
};

export const DocumentComputerDashboardTab: React.FC<Props> = ({
  summary,
  monthlySummary,
  todaySummary,
  currentMonthPrefix,
  recentTransactions,
  topSellerReminders,
  reminderBannerDismissed,
  onDismissReminderBanner,
  onOpenReminderCenter,
  onQuickAction,
  onNavigateTab,
}) => {
  const monthDisplay = formatMonthMY(currentMonthPrefix);
  const monthlyNetCash = monthlySummary.periodNetCash;
  const formattedMonthlyNetCash =
    monthlyNetCash < 0
      ? `- ৳ ${Math.abs(monthlyNetCash).toLocaleString('en-US')}`
      : `৳ ${monthlyNetCash.toLocaleString('en-US')}`;
  const formattedCashInHand =
    summary.cashInHand < 0
      ? `- ৳ ${Math.abs(summary.cashInHand).toLocaleString('en-US')}`
      : `৳ ${summary.cashInHand.toLocaleString('en-US')}`;

  return (
    <div className="space-y-6">
      {/* Primary Hero Anchor: Overall Cash in Hand + Current Month Sales & Net Cash */}
      <section className="rounded-2xl bg-slate-900 p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-medium text-slate-300">হাতে থাকা নিট ক্যাশ (Cash in Hand)</p>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
              {formattedCashInHand}
            </p>
            <p className="mt-2 text-xs text-slate-300 tabular-nums sm:text-sm">
              আজকের আয়{' '}
              <span className="font-semibold text-emerald-400">
                ৳ {todaySummary.totalSalesAndToolsIncome.toLocaleString('en-US')}
              </span>{' '}
              · আজকের খরচ{' '}
              <span className="font-semibold text-rose-400">
                ৳ {todaySummary.totalBusinessExpense.toLocaleString('en-US')}
              </span>
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:shrink-0">
            <button
              type="button"
              data-testid="monthly-sales-card"
              onClick={() => onNavigateTab('reports')}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-left transition-colors hover:border-sky-400 sm:min-w-[235px]"
            >
              <p className="text-xs font-medium text-slate-300">
                চলতি মাসের বিক্রয়ের পরিমাণ ({monthDisplay})
              </p>
              <p className="mt-1 text-2xl font-bold tracking-tight text-sky-300 tabular-nums sm:text-3xl">
                ৳ {monthlySummary.productSalesAmount.toLocaleString('en-US')}
              </p>
              <p className="mt-1 text-[11px] text-slate-300 tabular-nums">
                নগদ: ৳ {monthlySummary.cashProductSalesAmount.toLocaleString('en-US')} · বাকি: ৳{' '}
                {monthlySummary.bakiProductSalesAmount.toLocaleString('en-US')}
                {monthlySummary.productSalesUnits > 0 ? ` · ${monthlySummary.productSalesUnits} পিস` : ''}
              </p>
            </button>

            <div
              data-testid="monthly-net-cash-card"
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 sm:min-w-[235px]"
            >
              <p className="text-xs font-medium text-slate-300">
                চলতি মাসের নিট ক্যাশ ({monthDisplay})
              </p>
              <p
                className={`mt-1 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${
                  monthlyNetCash >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formattedMonthlyNetCash}
              </p>
              <p className="mt-1 text-[11px] text-slate-300 tabular-nums">
                মাসিক আগমন: ৳ {monthlySummary.periodCashInflows.toLocaleString('en-US')} · ব্যয়/সমন্বয়: ৳{' '}
                {monthlySummary.periodCashOutflows.toLocaleString('en-US')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Core Business Metrics Grid */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => onNavigateTab('ledger')}
          className="flex min-h-[44px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-emerald-300"
        >
          <span className="text-xs font-medium text-slate-500">চলতি মাসের আয়</span>
          <span className="mt-2 text-lg font-bold text-emerald-700 tabular-nums sm:text-xl">
            ৳ {monthlySummary.totalSalesAndToolsIncome.toLocaleString('en-US')}
          </span>
          <span className="mt-1 text-[11px] text-slate-500 tabular-nums">
            সার্ভিস: ৳ {monthlySummary.serviceIncome.toLocaleString('en-US')} · রিচার্জ: ৳{' '}
            {monthlySummary.rechargeIncome.toLocaleString('en-US')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('ledger')}
          className="flex min-h-[44px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-rose-300"
        >
          <span className="text-xs font-medium text-slate-500">চলতি মাসের ব্যবসা খরচ</span>
          <span className="mt-2 text-lg font-bold text-rose-700 tabular-nums sm:text-xl">
            ৳ {monthlySummary.totalBusinessExpense.toLocaleString('en-US')}
          </span>
          <span className="mt-1 text-[11px] text-slate-500 tabular-nums">
            ব্যবসা লাভ: ৳ {monthlySummary.operatingProfit.toLocaleString('en-US')} · সংসার: ৳{' '}
            {monthlySummary.householdExpense.toLocaleString('en-US')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('baki_loan')}
          className="flex min-h-[44px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-amber-300"
        >
          <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
            <Users className="h-3.5 w-3.5 text-amber-600" />
            <span>কাস্টমার বাকি</span>
          </span>
          <span className="mt-2 text-lg font-bold text-amber-700 tabular-nums sm:text-xl">
            ৳ {summary.totalBakiRemaining.toLocaleString('en-US')}
          </span>
          <span className="mt-1 text-[11px] text-slate-500 tabular-nums">
            আদায়: ৳ {summary.totalBakiCollected.toLocaleString('en-US')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('baki_loan')}
          className="flex min-h-[44px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300"
        >
          <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
            <Landmark className="h-3.5 w-3.5 text-slate-600" />
            <span>লোন বাকি</span>
          </span>
          <span className="mt-2 text-lg font-bold text-slate-900 tabular-nums sm:text-xl">
            ৳ {summary.totalLoanRemaining.toLocaleString('en-US')}
          </span>
          <span className="mt-1 text-[11px] text-slate-500 tabular-nums">
            পরিশোধ: ৳ {summary.totalLoanRepaid.toLocaleString('en-US')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('savings')}
          className="flex min-h-[44px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-sky-300"
        >
          <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
            <PiggyBank className="h-3.5 w-3.5 text-sky-600" />
            <span>মোট সঞ্চয় জমা</span>
          </span>
          <span className="mt-2 text-lg font-bold text-sky-700 tabular-nums sm:text-xl">
            ৳ {summary.netSavingsBalance.toLocaleString('en-US')}
          </span>
          <span className="mt-1 text-[11px] text-slate-500 tabular-nums">
            জমা: ৳ {summary.totalSavingsDeposited.toLocaleString('en-US')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('inventory')}
          className="flex min-h-[44px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-emerald-300"
        >
          <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
            <Package className="h-3.5 w-3.5 text-emerald-600" />
            <span>ইনভেন্টরি স্টক</span>
          </span>
          <span className="mt-2 text-lg font-bold text-slate-900 tabular-nums sm:text-xl">
            ৳ {summary.inventoryCostValue.toLocaleString('en-US')}
          </span>
          <span className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
            {summary.lowStockCount > 0 ? (
              <>
                <AlertTriangle className="h-3 w-3 text-amber-600" />
                <span className="font-medium text-amber-700">{summary.lowStockCount}টি লো-স্টক</span>
              </>
            ) : (
              <span>{summary.inventoryItemCount}টি আইটেম</span>
            )}
          </span>
        </button>
      </section>

      {topSellerReminders && topSellerReminders.totalCount > 0 && !reminderBannerDismissed && (
        <section
          aria-label="সর্বোচ্চ বিক্রয়কৃত প্রডাক্টের স্টক রিমাইন্ডার"
          className={`rounded-2xl border p-4 ${
            topSellerReminders.outOfStockCount > 0
              ? 'border-rose-200 bg-rose-50/70'
              : 'border-amber-200 bg-amber-50/70'
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <BellRing
                  className={`h-4 w-4 shrink-0 ${
                    topSellerReminders.outOfStockCount > 0 ? 'text-rose-600' : 'text-amber-700'
                  }`}
                />
                <h2 className="text-sm font-bold text-slate-900">
                  সর্বোচ্চ বিক্রয়কৃত প্রডাক্টের স্টক রিমাইন্ডার ({topSellerReminders.totalCount}টি)
                </h2>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {topSellerReminders.items.slice(0, 3).map((item) => (
                  <span
                    key={item.inventoryId}
                    className={`inline-flex items-center gap-1.5 rounded-lg border bg-white px-2.5 py-1 text-xs font-semibold tabular-nums ${
                      item.severity === 'out_of_stock'
                        ? 'border-rose-200 text-rose-700'
                        : item.severity === 'low_stock'
                          ? 'border-amber-200 text-amber-800'
                          : 'border-indigo-200 text-indigo-700'
                    }`}
                  >
                    <span className="font-bold text-slate-900">#{item.salesRank}</span>
                    <span>{item.name}</span>
                    <span className="text-slate-400">·</span>
                    <span>৭ দিনে বিক্রি {item.sold7Days}</span>
                    <span className="text-slate-400">·</span>
                    <span>
                      {item.stock <= 0 ? 'স্টক শেষ' : `স্টক ${item.stock}`}
                    </span>
                  </span>
                ))}
                {topSellerReminders.totalCount > 3 && (
                  <span className="inline-flex items-center rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">
                    +{topSellerReminders.totalCount - 3}টি আরও
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {onOpenReminderCenter && (
                <button
                  type="button"
                  onClick={onOpenReminderCenter}
                  className="min-h-[38px] rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  রিমাইন্ডার ও স্টক নিন
                </button>
              )}
              {onDismissReminderBanner && (
                <button
                  type="button"
                  onClick={onDismissReminderBanner}
                  aria-label="ড্যাশবোর্ড রিমাইন্ডার ব্যানার লুকান"
                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {monthlySummary.totalLoss > 0 && (
        <button
          type="button"
          onClick={() => onNavigateTab('loss')}
          className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-3 text-left transition-colors hover:bg-rose-50"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-rose-800 sm:text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>চলতি মাসের নথিভুক্ত আর্থিক ক্ষতি ({monthlySummary.lossCount}টি এন্ট্রি)</span>
          </span>
          <span className="shrink-0 whitespace-nowrap text-sm font-bold text-rose-700 tabular-nums sm:text-base">
            ৳ {monthlySummary.totalLoss.toLocaleString('en-US')} →
          </span>
        </button>
      )}

      {/* Household Expense Quick Strip */}
      <button
        type="button"
        onClick={() => onNavigateTab('household')}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-left transition-colors hover:bg-sky-50"
      >
        <span className="flex items-center gap-2 text-xs font-semibold text-sky-900 sm:text-sm">
          <Users className="h-4 w-4 shrink-0 text-sky-600" />
          <span>তানভীরের সংসার খরচ (চলতি মাস: {monthDisplay})</span>
        </span>
        <span className="shrink-0 whitespace-nowrap text-sm font-bold text-rose-700 tabular-nums sm:text-base">
          ৳ {monthlySummary.householdExpense.toLocaleString('en-US')} →
        </span>
      </button>

      {/* Two-column summary on Desktop: Service, Recharge & Tools Breakdown + Recent Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4">
          {/* Shop Service Income Highlight */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">দোকানের সার্ভিস হতে আয়</h2>
                <p className="text-[11px] font-medium text-slate-400">চলতি মাস ({monthDisplay})</p>
              </div>
              <Printer className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-3 divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">ফটোকপি</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                  + ৳ {monthlySummary.servicePhotocopy.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">ডকুমেন্ট প্রিন্ট</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                  + ৳ {monthlySummary.servicePrint.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">ছবি</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                  + ৳ {monthlySummary.servicePhoto.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">অনলাইন আবেদন</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                  + ৳ {monthlySummary.serviceOnlineApp.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">মোবাইল সার্ভিস</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                  + ৳ {monthlySummary.serviceMobileService.toLocaleString('en-US')}
                </span>
              </div>
              {monthlySummary.serviceOther > 0 && (
                <div className="flex items-center justify-between gap-2 py-2">
                  <span className="text-slate-600">অন্যান্য সার্ভিস</span>
                  <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                    + ৳ {monthlySummary.serviceOther.toLocaleString('en-US')}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="font-semibold text-slate-900">চলতি মাসের সার্ভিস আয়</span>
                <span className="shrink-0 whitespace-nowrap text-base font-bold text-indigo-700 tabular-nums">
                  ৳ {monthlySummary.serviceIncome.toLocaleString('en-US')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onQuickAction('service_income')}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-800 transition-colors hover:bg-indigo-100"
            >
              <Plus className="h-4 w-4" />
              <span>সার্ভিস আয় যোগ করুন</span>
            </button>
          </section>

          {/* Recharge Commission Highlight */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">রিচার্জ ও কমিশন আয়</h2>
                <p className="text-[11px] font-medium text-slate-400">চলতি মাস ({monthDisplay})</p>
              </div>
              <Smartphone className="h-4 w-4 text-teal-600" />
            </div>
            <div className="mt-3 divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">অফার বিক্রয়ের কমিশন</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                  + ৳ {monthlySummary.rechargeOfferCommission.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">কোম্পানি থেকে প্রাপ্ত কমিশন</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                  + ৳ {monthlySummary.rechargeCompanyCommission.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">সিম বিক্রয়ের কমিশন</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                  + ৳ {monthlySummary.rechargeSimCommission.toLocaleString('en-US')}
                </span>
              </div>
              {monthlySummary.rechargeRegularCommission > 0 && (
                <div className="flex items-center justify-between gap-2 py-2">
                  <span className="text-slate-600">সাধারণ রিচার্জ কমিশন</span>
                  <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                    + ৳ {monthlySummary.rechargeRegularCommission.toLocaleString('en-US')}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="font-semibold text-slate-900">চলতি মাসের রিচার্জ কমিশন</span>
                <span className="shrink-0 whitespace-nowrap text-base font-bold text-teal-700 tabular-nums">
                  ৳ {monthlySummary.rechargeIncome.toLocaleString('en-US')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onQuickAction('recharge_income')}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-100"
            >
              <Plus className="h-4 w-4" />
              <span>রিচার্জ কমিশন যোগ করুন</span>
            </button>
          </section>

          {/* Tools Income Highlight */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">টুলস ও সফটওয়্যার আয়</h2>
                <p className="text-[11px] font-medium text-slate-400">চলতি মাস ({monthDisplay})</p>
              </div>
              <Wrench className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-3 divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">টুলস আয়</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-700 tabular-nums">
                  + ৳ {monthlySummary.toolsIncome.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-600">টুলস ক্রেডিট / খরচ</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-rose-700 tabular-nums">
                  - ৳ {monthlySummary.toolsExpense.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="font-semibold text-slate-900">চলতি মাসের টুলস নিট লাভ</span>
                <span className="shrink-0 whitespace-nowrap text-base font-bold text-slate-900 tabular-nums">
                  ৳ {monthlySummary.toolsNetProfit.toLocaleString('en-US')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onQuickAction('tools_income')}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100"
            >
              <Plus className="h-4 w-4" />
              <span>টুলস আয় এন্ট্রি করুন</span>
            </button>
          </section>
        </div>

        {/* Recent Activity */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">চলতি মাসের আয় ও খরচ</h2>
              <p className="text-[11px] font-medium text-slate-400">মাস: {monthDisplay}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('ledger')}
              className="min-h-[40px] px-2 text-sm font-semibold text-emerald-700 hover:underline"
            >
              সব দেখুন →
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              চলতি মাসে এখনো কোনো লেনদেন এন্ট্রি করা হয়নি।
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {recentTransactions.slice(0, 10).map((tx) => {
                const isPositive =
                  tx.kind === 'income' ||
                  tx.kind === 'tools_income' ||
                  tx.kind === 'recharge_income' ||
                  tx.kind === 'service_income';
                const txTime = resolveTxTime(tx.time, tx.createdAt);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                          isPositive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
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
                          {isHouseholdTx(tx) ? 'সংসার খরচ' : KIND_LABELS[tx.kind]}
                          {tx.householdCategory ? ` · ${tx.householdCategory}` : ''}
                          {tx.serviceType ? ` · ${tx.serviceType}` : ''}
                          {tx.commissionType ? ` · ${tx.commissionType}` : ''}
                          {tx.operatorName ? ` (${tx.operatorName})` : ''}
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
    </div>
  );
};
