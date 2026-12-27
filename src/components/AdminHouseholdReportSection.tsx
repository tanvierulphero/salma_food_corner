import React from 'react';
import { Calendar, Edit3, Plus, Trash2, Users, Wallet } from 'lucide-react';
import type { LedgerEntry } from '../types';
import {
  isAdminHouseholdEntry,
  type AdminPeriodReport,
  type HouseholdCategoryBreakdownItem,
} from '../utils/adminReports';
import { formatDateDMY } from '../utils/dateFormatter';

interface Props {
  report: AdminPeriodReport<LedgerEntry>;
  onAddHousehold: () => void;
  onEditEntry: (entry: LedgerEntry) => void;
  onDeleteEntry: (id: string) => void;
}

export const AdminHouseholdReportSection: React.FC<Props> = ({
  report,
  onAddHousehold,
  onEditEntry,
  onDeleteEntry,
}) => {
  const periodTitle = report.periodTitle || '';
  const fallbackHouseholdEntries = Array.isArray(report.filteredEntries)
    ? report.filteredEntries.filter((e) => e.type === 'expense' && isAdminHouseholdEntry(e))
    : [];
  const householdEntries = Array.isArray(report.householdEntries)
    ? report.householdEntries
    : fallbackHouseholdEntries;

  let fallbackTotal = 0;
  let fallbackSalma = 0;
  let fallbackSalmaCount = 0;
  let fallbackTanvir = 0;
  let fallbackTanvirCount = 0;
  const fallbackCatMap = new Map<string, { amount: number; count: number }>();

  for (const entry of householdEntries) {
    const amt = Number(entry.amount) || 0;
    fallbackTotal += amt;
    if (entry.person === 'Tanvir') {
      fallbackTanvir += amt;
      fallbackTanvirCount += 1;
    } else {
      fallbackSalma += amt;
      fallbackSalmaCount += 1;
    }
    const catName = entry.householdCategory || 'অন্যান্য সংসার খরচ';
    const prev = fallbackCatMap.get(catName) || { amount: 0, count: 0 };
    fallbackCatMap.set(catName, { amount: prev.amount + amt, count: prev.count + 1 });
  }

  const householdExpense = Number(report.householdExpense ?? fallbackTotal) || 0;
  const householdCount = Number(report.householdCount ?? householdEntries.length) || 0;
  const householdSalmaExpense = Number(report.householdSalmaExpense ?? fallbackSalma) || 0;
  const householdSalmaCount = Number(report.householdSalmaCount ?? fallbackSalmaCount) || 0;
  const householdTanvirExpense = Number(report.householdTanvirExpense ?? fallbackTanvir) || 0;
  const householdTanvirCount = Number(report.householdTanvirCount ?? fallbackTanvirCount) || 0;
  const householdCategoryBreakdown: HouseholdCategoryBreakdownItem[] = Array.isArray(
    report.householdCategoryBreakdown
  )
    ? report.householdCategoryBreakdown
    : Array.from(fallbackCatMap.entries())
        .map(([category, stats]) => ({ category, amount: stats.amount, count: stats.count }))
        .sort((a, b) => b.amount - a.amount || b.count - a.count);

  return (
    <section
      data-testid="admin-reports-household-section"
      aria-labelledby="admin-household-report-heading"
      className="bg-white p-4 sm:p-5 rounded-3xl border border-rose-200 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rose-100 pb-3">
        <div>
          <h3
            id="admin-household-report-heading"
            className="font-black text-gray-900 text-sm flex items-center gap-2"
          >
            <Wallet className="w-4 h-4 text-rose-600" />
            <span>সংসার খরচের রিপোর্ট (সালমা ও তানভীর)</span>
          </h3>
          <p className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-rose-500" />
            <span>{periodTitle}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-right tabular-nums">
            <span className="text-[10px] font-bold text-rose-800 block">মোট সংসার খরচ</span>
            <span className="text-base font-black text-rose-700">
              ৳ {householdExpense.toLocaleString('en-US')}
            </span>
          </div>
          <button
            type="button"
            onClick={onAddHousehold}
            className="bg-rose-600 hover:bg-rose-700 text-white px-3 py-2 rounded-xl text-[11px] font-bold flex items-center gap-1 shadow-xs transition active:scale-95 cursor-pointer print:hidden whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>নতুন সংসার খরচ</span>
          </button>
        </div>
      </div>

      {/* Person & Entry Summary Cards */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-rose-50/70 border border-rose-100 p-3">
          <p className="text-[10px] font-bold text-rose-800">মোট এন্ট্রি</p>
          <p className="text-sm font-black text-gray-900 mt-0.5 tabular-nums">{householdCount} টি</p>
        </div>
        <div className="rounded-2xl bg-pink-50/70 border border-pink-100 p-3">
          <p className="text-[10px] font-bold text-pink-800 flex items-center gap-1">
            <Users className="w-3 h-3" />
            <span>সালমা ({householdSalmaCount})</span>
          </p>
          <p className="text-sm font-black text-rose-700 mt-0.5 tabular-nums">
            ৳ {householdSalmaExpense.toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-2xl bg-sky-50/70 border border-sky-100 p-3">
          <p className="text-[10px] font-bold text-sky-800 flex items-center gap-1">
            <Users className="w-3 h-3" />
            <span>তানভীর ({householdTanvirCount})</span>
          </p>
          <p className="text-sm font-black text-sky-800 mt-0.5 tabular-nums">
            ৳ {householdTanvirExpense.toLocaleString('en-US')}
          </p>
        </div>
      </div>

      {householdEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-rose-200 bg-rose-50/30 p-6 text-center text-xs text-gray-500">
          নির্বাচিত সময়ে কোনো সংসার খরচের এন্ট্রি নেই।
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Category Breakdown */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-black text-gray-800">খাতভিত্তিক সংসার খরচ</h4>
            <div className="space-y-2">
              {householdCategoryBreakdown.map((item) => {
                const pct =
                  householdExpense > 0 ? Math.round((item.amount / householdExpense) * 100) : 0;
                return (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-gray-800">
                        {item.category}{' '}
                        <span className="font-normal text-gray-500">({item.count}টি)</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap font-black text-rose-700 tabular-nums">
                        ৳ {Number(item.amount || 0).toLocaleString('en-US')} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Entry List */}
          <div className="space-y-2">
            <h4 className="text-xs font-black text-gray-800">
              বিস্তারিত তালিকা ({householdCount}টি)
            </h4>
            <div className="divide-y divide-gray-100 rounded-2xl border border-gray-100 bg-gray-50/50">
              {householdEntries.map((entry) => {
                const subCat = entry.householdCategory || 'অন্যান্য সংসার খরচ';
                const personLabel = entry.person === 'Tanvir' ? 'তানভীর' : 'সালমা';
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-100 text-rose-800">
                          {subCat}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">
                          {personLabel}
                        </span>
                        <span className="font-mono text-[10px] text-gray-400">
                          {entry.voucherNo}
                        </span>
                      </div>
                      {entry.note && (
                        <p className="font-semibold text-gray-900 truncate">{entry.note}</p>
                      )}
                      <p className="text-[10px] text-gray-400 font-mono">
                        {formatDateDMY(entry.date)}
                        {entry.time ? ` • ${entry.time}` : ''} • {entry.paymentMethod}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-black text-rose-700 tabular-nums whitespace-nowrap">
                        - ৳ {Number(entry.amount || 0).toLocaleString('en-US')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onEditEntry(entry)}
                        aria-label={`সংসার খরচ এডিট ${entry.note || subCat}`}
                        className="p-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer print:hidden"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label={`সংসার খরচ ডিলেট ${entry.note || subCat}`}
                        className="p-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer print:hidden"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
