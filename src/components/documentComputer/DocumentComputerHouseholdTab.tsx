import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Edit3,
  Plus,
  Search,
  Trash2,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { formatDateDMY, formatMonthMY, resolveTxTime } from '../../utils/dateFormatter';
import {
  HOUSEHOLD_CATEGORIES,
  calculateHouseholdSummary,
  filterHouseholdTransactions,
  type DocumentComputerTx,
} from '../../utils/documentComputerLedger';

interface Props {
  todayStr: string;
  transactions: DocumentComputerTx[];
  onAddHousehold: () => void;
  onEditHousehold: (tx: DocumentComputerTx) => void;
  onDeleteHousehold: (id: string) => void;
}

export const DocumentComputerHouseholdTab: React.FC<Props> = ({
  todayStr,
  transactions,
  onAddHousehold,
  onEditHousehold,
  onDeleteHousehold,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary = useMemo(
    () => calculateHouseholdSummary(transactions, todayStr),
    [transactions, todayStr]
  );

  const filtered = useMemo(
    () => filterHouseholdTransactions(transactions, searchQuery, categoryFilter),
    [transactions, searchQuery, categoryFilter]
  );

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0),
    [filtered]
  );

  const currentMonthLabel = formatMonthMY(todayStr.slice(0, 7));
  const currentYear = todayStr.slice(0, 4);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Users className="h-5 w-5 text-sky-600" />
              <span>তানভীরের সংসার খরচ (পারিবারিক হিসাব)</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              সংসার খরচ এন্ট্রি করলে হাতে থাকা নিট ক্যাশ থেকে স্বয়ংক্রিয়ভাবে খরচ হিসেবে সমন্বয় হবে।
            </p>
          </div>
          <button
            type="button"
            onClick={onAddHousehold}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500 shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span className="whitespace-nowrap">নতুন সংসার খরচ যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* 2x2 Period KPI Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>আজকের সংসার খরচ</span>
            <Wallet className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-xl font-bold text-slate-900 tabular-nums">
            ৳ {summary.todayExpense.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">আজকের এন্ট্রি: {summary.todayCount} টি</p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-sky-800">
            <span>চলতি মাস ({currentMonthLabel})</span>
            <User className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-xl font-bold text-rose-700 tabular-nums">
            ৳ {summary.monthExpense.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-sky-800">
            চলতি মাসে {summary.monthCount} টি খরচ
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>সাপ্তাহিক (গত ৭ দিন)</span>
            <Calendar className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-xl font-bold text-slate-900 tabular-nums">
            ৳ {summary.weeklyExpense.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">মোট {summary.weeklyCount} টি এন্ট্রি</p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-rose-800">
            <span>চলতি বছর ({currentYear}) / মোট</span>
            <Calendar className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-xl font-bold text-rose-700 tabular-nums">
            ৳ {summary.yearExpense.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-rose-800">
            সর্বমোট: ৳ {summary.totalExpense.toLocaleString('en-US')} ({summary.totalCount} টি)
          </p>
        </div>
      </div>

      {/* Category Filter + Search */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              categoryFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            সব
          </button>
          {HOUSEHOLD_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="খাত, বিবরণ বা তারিখ খুঁজুন..."
            aria-label="সংসার খরচ খুঁজুন"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* List */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-800">সংসার খরচের তালিকা</h3>
          <span className="text-xs font-bold text-rose-700 tabular-nums">
            মোট ({filtered.length} টি): ৳ {filteredTotal.toLocaleString('en-US')}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            কোনো সংসার খরচের হিসাব পাওয়া যায়নি। &quot;নতুন সংসার খরচ যোগ করুন&quot; বাটনে ক্লিক করে এন্ট্রি দিন।
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((tx) => {
              const subCategory = tx.householdCategory || 'সংসার খরচ';
              const personLabel = tx.person === 'Salma' ? 'সালমা' : 'তানভীর';
              const txTime = resolveTxTime(tx.time, tx.createdAt);
              return (
                <div
                  key={tx.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                        {subCategory}
                      </span>
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
                        {personLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {tx.note || subCategory}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDateDMY(tx.date)}
                      {txTime ? ` · ${txTime}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="shrink-0 whitespace-nowrap text-base font-bold text-rose-700 tabular-nums">
                      - ৳ {Number(tx.amount).toLocaleString('en-US')}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditHousehold(tx)}
                        aria-label={`এডিট করুন ${tx.title}`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>

                      {confirmDeleteId === tx.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteHousehold(tx.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[36px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white"
                          >
                            মুছুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700"
                          >
                            না
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tx.id)}
                          aria-label={`মুছুন ${tx.title}`}
                          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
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
