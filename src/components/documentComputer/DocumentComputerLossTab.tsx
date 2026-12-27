import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateDMY, resolveTxTime } from '../../utils/dateFormatter';
import { calculateLossSummary, type LossRecord } from '../../utils/documentComputerLedger';

interface Props {
  todayStr: string;
  losses: LossRecord[];
  onAddLoss: () => void;
  onEditLoss: (item: LossRecord) => void;
  onDeleteLoss: (id: string) => void;
}

export const DocumentComputerLossTab: React.FC<Props> = ({
  todayStr,
  losses,
  onAddLoss,
  onEditLoss,
  onDeleteLoss,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary = useMemo(
    () => calculateLossSummary(losses, todayStr),
    [losses, todayStr]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...losses]
      .filter((item) => {
        if (monthFilter && !(item.date || '').startsWith(monthFilter)) return false;
        if (!q) return true;
        return (
          item.whatLost.toLowerCase().includes(q) ||
          item.reason.toLowerCase().includes(q) ||
          item.date.includes(q) ||
          formatDateDMY(item.date).includes(q)
        );
      })
      .sort((a, b) =>
        a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)
      );
  }, [losses, searchQuery, monthFilter]);

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, item) => sum + Math.max(0, Number(item.amount) || 0), 0),
    [filtered]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">আর্থিক ক্ষতির খাতা</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            মোট এন্ট্রি: {summary.lossCount}টি · সর্বমোট ক্ষতি: ৳{' '}
            {summary.totalLoss.toLocaleString('en-US')}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddLoss}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-500"
        >
          <Plus className="h-4 w-4" />
          <span className="whitespace-nowrap">ক্ষতি যোগ করুন</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
          <p className="text-xs font-medium text-rose-700">মোট আর্থিক ক্ষতি</p>
          <p className="mt-1.5 text-2xl font-bold text-rose-700 tabular-nums">
            ৳ {summary.totalLoss.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-rose-600 tabular-nums">
            সর্বমোট {summary.lossCount}টি ক্ষতির হিসাব
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">চলতি মাসের ক্ষতি</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            ৳ {summary.thisMonthLoss.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">মাসিক আর্থিক ক্ষতি সারসংক্ষেপ</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">আজকের ক্ষতি</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
            ৳ {summary.todayLoss.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">{formatDateDMY(todayStr)}</p>
        </div>
      </section>

      {/* Search & Month Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="কি ক্ষতি হয়েছে বা কারণ খুঁজুন..."
            aria-label="ক্ষতির তালিকা খুঁজুন"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-rose-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="মাস অনুযায়ী ক্ষতি ফিল্টার"
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-rose-500"
          />
          {monthFilter && (
            <button
              type="button"
              onClick={() => setMonthFilter('')}
              aria-label="মাস ফিল্টার মুছুন"
              className="flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              <span>সব মাস</span>
            </button>
          )}
        </div>
      </div>

      {/* Loss Records List */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
          <h3 className="text-sm font-bold text-slate-900">ক্ষতির বিস্তারিত তালিকা</h3>
          <span className="text-xs font-semibold text-rose-700 tabular-nums">
            তালিকার মোট: ৳ {filteredTotal.toLocaleString('en-US')}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            কোনো আর্থিক ক্ষতির এন্ট্রি পাওয়া যায়নি। প্রয়োজন হলে "ক্ষতি যোগ করুন" বাটনে ক্লিক করুন।
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-700">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-bold text-slate-900">{item.whatLost}</p>
                    <p className="text-xs leading-relaxed text-slate-600">
                      <span className="font-semibold text-slate-700">কারণ:</span> {item.reason}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        তারিখ: {formatDateDMY(item.date)}
                        {resolveTxTime(item.time, item.createdAt)
                          ? ` · সময়: ${resolveTxTime(item.time, item.createdAt)}`
                          : ''}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span className="shrink-0 whitespace-nowrap text-base font-bold text-rose-700 tabular-nums">
                    - ৳ {item.amount.toLocaleString('en-US')}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditLoss(item)}
                      aria-label={`এডিট করুন ${item.whatLost}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteLoss(item.id);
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
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`মুছুন ${item.whatLost}`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
