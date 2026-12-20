import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Edit3,
  Plus,
  Search,
  Trash2,
  User,
  Wallet,
} from 'lucide-react';
import type { LedgerEntry } from '../types';
import { formatDateDMY, formatMonthMY } from '../utils/dateFormatter';
import {
  ADMIN_HOUSEHOLD_CATEGORIES,
  calculateSalmaHouseholdSummary,
  filterAdminHouseholdEntries,
} from '../utils/adminHousehold';

interface Props {
  todayStr: string;
  ledger: LedgerEntry[];
  onAddHousehold: () => void;
  onEditHousehold: (entry: LedgerEntry) => void;
  onDeleteHousehold: (id: string) => void;
}

export const AdminHouseholdExpenseManager: React.FC<Props> = ({
  todayStr,
  ledger,
  onAddHousehold,
  onEditHousehold,
  onDeleteHousehold,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [personFilter, setPersonFilter] = useState<'All' | 'Salma' | 'Tanvir'>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary = useMemo(
    () => calculateSalmaHouseholdSummary(ledger, todayStr),
    [ledger, todayStr]
  );

  const filtered = useMemo(
    () => filterAdminHouseholdEntries(ledger, searchQuery, categoryFilter, personFilter),
    [ledger, searchQuery, categoryFilter, personFilter]
  );

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0),
    [filtered]
  );

  const currentMonthLabel = formatMonthMY(todayStr.slice(0, 7));
  const currentYear = todayStr.slice(0, 4);

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-pink-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-rose-600" />
              <span>সালমার খরচ (সংসার ও ব্যক্তিগত হিসাব)</span>
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5">
              সালমার খরচ এন্ট্রি করলে POS লেজারে আলাদাভাবে সংরক্ষিত হবে এবং নিট ক্যাশ থেকে সমন্বয় হবে।
            </p>
          </div>
          <button
            type="button"
            onClick={onAddHousehold}
            className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন সালমার খরচ যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* 2x2 Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] text-gray-500 font-semibold">
            <span>আজকের খরচ</span>
            <Wallet className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <p className="text-lg font-black text-gray-900 mt-1 tabular-nums">
            ৳ {summary.todayExpense.toLocaleString('en-US')}
          </p>
          <p className="text-[10px] text-gray-500 mt-0.5">আজকের এন্ট্রি: {summary.todayCount} টি</p>
        </div>

        <div className="bg-pink-50 rounded-2xl border border-pink-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] text-rose-800 font-semibold">
            <span>চলতি মাস ({currentMonthLabel})</span>
            <User className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <p className="text-lg font-black text-rose-700 mt-1 tabular-nums">
            ৳ {summary.monthExpense.toLocaleString('en-US')}
          </p>
          <p className="text-[10px] text-rose-700 mt-0.5">
            চলতি মাসে {summary.monthCount} টি খরচ
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] text-gray-500 font-semibold">
            <span>সাপ্তাহিক (গত ৭ দিন)</span>
            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <p className="text-lg font-black text-gray-900 mt-1 tabular-nums">
            ৳ {summary.weeklyExpense.toLocaleString('en-US')}
          </p>
          <p className="text-[10px] text-gray-500 mt-0.5">মোট {summary.weeklyCount} টি এন্ট্রি</p>
        </div>

        <div className="bg-rose-50 rounded-2xl border border-rose-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] text-rose-800 font-semibold">
            <span>চলতি বছর ({currentYear}) / মোট</span>
            <Calendar className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <p className="text-lg font-black text-rose-700 mt-1 tabular-nums">
            ৳ {summary.yearExpense.toLocaleString('en-US')}
          </p>
          <p className="text-[10px] text-rose-700 mt-0.5">
            সর্বমোট: ৳{summary.totalExpense.toLocaleString('en-US')} ({summary.totalCount} টি)
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-xs space-y-2.5">
        <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-[11px] font-bold">
          {(
            [
              ['All', 'সব'],
              ['Salma', 'সালমা'],
              ['Tanvir', 'তানভীর'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setPersonFilter(val)}
              className={`flex-1 py-1.5 rounded-lg transition cursor-pointer ${
                personFilter === val ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1 bg-gray-100 p-1 rounded-xl text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
              categoryFilter === 'all' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600'
            }`}
          >
            সব খাত
          </button>
          {ADMIN_HOUSEHOLD_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                categoryFilter === cat ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="খাত, বিবরণ, ভাউচার বা তারিখ খুঁজুন..."
            aria-label="সালমার খরচ খুঁজুন"
            className="w-full border border-gray-200 rounded-xl py-2 pl-9 pr-3 text-xs outline-none focus:border-rose-400"
          />
        </div>
      </div>

      {/* Expense List */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <h3 className="text-xs font-black text-gray-800">খরচের তালিকা</h3>
          <span className="text-xs font-black text-rose-700 tabular-nums">
            মোট ({filtered.length} টি): ৳ {filteredTotal.toLocaleString('en-US')}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-500">
            কোনো খরচের হিসাব পাওয়া যায়নি। &quot;নতুন সালমার খরচ যোগ করুন&quot; বাটনে ক্লিক করে এন্ট্রি দিন।
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filtered.map((entry) => {
              const subCategory = entry.householdCategory || 'অন্যান্য সংসার খরচ';
              const personLabel = entry.person === 'Tanvir' ? 'তানভীর' : 'সালমা';
              return (
                <div
                  key={entry.id}
                  className="p-3.5 flex items-center justify-between gap-2 hover:bg-gray-50 transition"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-100 text-rose-800">
                        {subCategory}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">
                        {personLabel}
                      </span>
                      <span className="font-mono text-[10px] text-gray-500">{entry.voucherNo}</span>
                      <span className="bg-gray-100 text-gray-700 px-1.5 py-0.2 rounded font-mono text-[10px]">
                        {entry.paymentMethod}
                      </span>
                    </div>
                    {entry.note && <p className="text-xs font-bold text-gray-900 truncate">{entry.note}</p>}
                    <p className="text-[10px] text-gray-400 font-mono">
                      {formatDateDMY(entry.date)}
                      {entry.time ? ` • ${entry.time}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-sm font-black text-rose-700 tabular-nums whitespace-nowrap">
                      - ৳ {Number(entry.amount).toLocaleString('en-US')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditHousehold(entry)}
                      aria-label={`এডিট করুন ${entry.note || subCategory}`}
                      className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === entry.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteHousehold(entry.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                        >
                          মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg bg-gray-100 text-gray-700 text-[10px] font-bold cursor-pointer"
                        >
                          না
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        aria-label={`মুছুন ${entry.note || subCategory}`}
                        className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
