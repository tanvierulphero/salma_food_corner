import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  Calendar,
  Edit3,
  Plus,
  Search,
  Trash2,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import type { LedgerEntry } from '../types';
import { formatDateDMY, formatMonthMY } from '../utils/dateFormatter';
import {
  ADMIN_HOUSEHOLD_CATEGORIES,
  calculateSalmaHouseholdSummary,
  filterAdminHouseholdEntries,
} from '../utils/adminHousehold';
import { normalizeEntryYMD } from '../utils/adminReports';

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
  const currentYearLabel = todayStr.slice(0, 4);

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-gray-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-rose-600" />
              <span>সালমার খরচ ও পারিবারিক হিসাব</span>
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">
              ব্যক্তিগত ও সংসার খরচ এন্ট্রি করলে মূল নিট ক্যাশ থেকে স্বয়ংক্রিয়ভাবে সমন্বয় হবে।
            </p>
          </div>
          <button
            type="button"
            onClick={onAddHousehold}
            className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1 shadow-xs transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>নতুন খরচ</span>
          </button>
        </div>
      </div>

      {/* 2x2 Summary Cards (Personal.html Salma Style) */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-gray-200">
          <div className="flex items-center justify-between text-gray-500 text-[11px] mb-1">
            <span>আজকের খরচ</span>
            <Wallet className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <p className="text-lg font-black text-gray-900 tabular-nums">
            ৳ {summary.todayExpense.toLocaleString('en-US')}
          </p>
          <p className="text-[10px] text-gray-500 font-semibold mt-0.5">
            আজকের এন্ট্রি: {summary.todayCount} টি
          </p>
        </div>

        <div className="bg-gradient-to-br from-rose-50 to-pink-50/70 p-3.5 rounded-2xl shadow-xs border border-rose-200">
          <div className="flex items-center justify-between text-rose-800 text-[11px] font-bold mb-1">
            <span className="truncate">চলতি মাস ({currentMonthLabel})</span>
            <User className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          </div>
          <p className="text-lg font-black text-rose-700 tabular-nums">
            ৳ {summary.monthExpense.toLocaleString('en-US')}
          </p>
          <p className="text-[10px] text-rose-800/80 font-semibold mt-0.5">
            সালমা: ৳{summary.salmaMonthExpense.toLocaleString('en-US')} ({summary.monthCount} টি)
          </p>
        </div>

        <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-gray-200">
          <div className="flex items-center justify-between text-gray-500 text-[11px] mb-1">
            <span>সাপ্তাহিক (গত ৭ দিন)</span>
            <Calendar className="w-3.5 h-3.5 text-teal-600" />
          </div>
          <p className="text-lg font-black text-gray-900 tabular-nums">
            ৳ {summary.weeklyExpense.toLocaleString('en-US')}
          </p>
          <p className="text-[10px] text-gray-500 font-semibold mt-0.5">
            মোট {summary.weeklyCount} টি এন্ট্রি
          </p>
        </div>

        <div className="bg-gradient-to-br from-amber-50 to-orange-50/70 p-3.5 rounded-2xl shadow-xs border border-amber-200">
          <div className="flex items-center justify-between text-amber-900 text-[11px] font-bold mb-1">
            <span>বছর ({currentYearLabel}) / মোট</span>
            <Calendar className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          </div>
          <p className="text-lg font-black text-red-700 tabular-nums">
            ৳ {summary.yearExpense.toLocaleString('en-US')}
          </p>
          <p className="text-[10px] text-amber-900/80 font-semibold mt-0.5 tabular-nums">
            সর্বমোট: ৳{summary.totalExpense.toLocaleString('en-US')} ({summary.totalCount} টি)
          </p>
        </div>
      </div>

      {/* Person Filter & Search */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex bg-gray-100 p-1 rounded-xl text-[11px] font-bold">
            {([
              { id: 'All', label: 'সকল' },
              { id: 'Salma', label: 'সালমা' },
              { id: 'Tanvir', label: 'তানভীর' },
            ] as const).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPersonFilter(p.id)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  personFilter === p.id
                    ? 'bg-white text-rose-700 shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <span className="text-[11px] font-bold text-rose-700 tabular-nums">
            মোট ({filtered.length} টি): ৳{filteredTotal.toLocaleString('en-US')}
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="খাত, বিবরণ বা তারিখ দিয়ে খুঁজুন..."
            aria-label="সালমার খরচ খুঁজুন"
            className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-rose-500 shadow-2xs"
          />
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`text-[11px] px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-rose-600 text-white'
                : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'
            }`}
          >
            সব খাত
          </button>
          {ADMIN_HOUSEHOLD_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`text-[11px] px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-rose-600 text-white'
                  : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Expense List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-gray-300 p-8 text-center space-y-2.5">
          <Wallet className="w-10 h-10 mx-auto text-rose-200" />
          <p className="text-sm font-bold text-gray-700">কোনো খরচের হিসাব পাওয়া যায়নি</p>
          <p className="text-xs text-gray-400">
            &quot;+ নতুন খরচ&quot; বাটনে চাপ দিয়ে সালমার ব্যক্তিগত বা সংসার খরচ এন্ট্রি করুন।
          </p>
          <button
            type="button"
            onClick={onAddHousehold}
            className="inline-flex items-center gap-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ নতুন খরচ যোগ করুন</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs divide-y divide-gray-100 overflow-hidden">
          {filtered.map((entry) => {
            const subCat = entry.householdCategory || 'অন্যান্য সংসার খরচ';
            const personLabel = entry.person === 'Tanvir' ? 'তানভীর' : 'সালমা';
            const normalizedDate = normalizeEntryYMD(entry.date);
            return (
              <div
                key={entry.id}
                className="p-3.5 flex items-center justify-between gap-2 hover:bg-gray-50 transition"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-bold">
                      <ArrowDownRight className="w-3 h-3" />
                      <span>{subCat}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-pink-100 text-pink-800 text-[10px] font-bold">
                      {personLabel}
                    </span>
                    <span className="bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded font-mono text-[10px]">
                      {entry.paymentMethod}
                    </span>
                  </div>

                  <p className="text-xs font-bold text-gray-900 truncate">
                    {entry.note || subCat}
                  </p>
                  <p className="text-[10px] text-gray-400 font-mono">
                    {formatDateDMY(normalizedDate)}
                    {entry.time ? ` • ${entry.time}` : ''} • {entry.voucherNo}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-black text-sm text-rose-700 tabular-nums whitespace-nowrap">
                    -৳{entry.amount.toLocaleString('en-US')}
                  </span>

                  <button
                    type="button"
                    onClick={() => onEditHousehold(entry)}
                    aria-label={`এডিট ${entry.note || subCat}`}
                    className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 p-1.5 rounded-lg transition cursor-pointer"
                    title="এডিট করুন"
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
                        className="bg-red-600 text-white px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer"
                      >
                        মুছুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="bg-gray-100 text-gray-700 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer"
                      >
                        না
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(entry.id)}
                      aria-label={`মুছুন ${entry.note || subCat}`}
                      className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 p-1.5 rounded-lg transition cursor-pointer"
                      title="মুছে ফেলুন"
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
  );
};
