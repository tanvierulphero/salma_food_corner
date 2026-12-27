import React, { useMemo, useState } from 'react';
import {
  Wrench,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { formatDateDMY } from '../../utils/dateFormatter';
import {
  calculateToolPerformance,
  type DocumentComputerToolItem,
  type DocumentComputerTx,
} from '../../utils/documentComputerLedger';

interface Props {
  todayStr: string;
  tools: DocumentComputerToolItem[];
  transactions: DocumentComputerTx[];
  onOpenAddTool: () => void;
  onQuickToolIncome: (toolName: string) => void;
  onDeleteTool: (id: string) => void;
}

export const DocumentComputerToolsTab: React.FC<Props> = ({
  tools,
  transactions,
  onOpenAddTool,
  onQuickToolIncome,
  onDeleteTool,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const performance = useMemo(
    () => calculateToolPerformance(tools, transactions),
    [tools, transactions]
  );

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tools.filter((t) => {
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.note || '').toLowerCase().includes(q) ||
        t.purchaseDate.includes(q) ||
        formatDateDMY(t.purchaseDate).includes(q)
      );
    });
  }, [tools, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Header & CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">টুলস ও সফটওয়্যার ম্যানেজমেন্ট</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            মোট টুলস: {tools.length}টি · খরচ উঠেছে: {performance.recoveredCount}টি · লাভে আছে: {performance.profitableCount}টি
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddTool}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500"
        >
          <Plus className="h-4 w-4" />
          <span className="whitespace-nowrap">নতুন টুলস ক্রয় / যোগ করুন</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">মোট সক্রিয় টুলস</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {tools.length} টি
          </p>
          <p className="mt-1 text-[11px] text-emerald-700 font-medium">
            লাভে আছে: {performance.profitableCount} টি
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">মোট টুলস খরচ</p>
          <p className="mt-1.5 text-2xl font-bold text-rose-700 tabular-nums">
            ৳ {performance.totalCost.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            ক্রয়: ৳{performance.totalInvestment.toLocaleString('en-US')}
            {performance.totalExtraExpense > 0
              ? ` + রিনিউ: ৳${performance.totalExtraExpense.toLocaleString('en-US')}`
              : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
          <p className="text-xs font-medium text-emerald-800">টুলস থেকে মোট আয়</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-800 tabular-nums">
            ৳ {performance.totalIncome.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-emerald-700">
            খরচ উঠেছে: {performance.recoveryPercent}%
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 ${
            performance.netProfit > 0
              ? 'border-emerald-300 bg-emerald-50'
              : performance.netProfit === 0 && performance.totalCost > 0
                ? 'border-teal-200 bg-teal-50/60'
                : 'border-amber-200 bg-amber-50/60'
          }`}
        >
          <p
            className={`text-xs font-medium ${
              performance.netProfit > 0
                ? 'text-emerald-800'
                : performance.netProfit === 0 && performance.totalCost > 0
                  ? 'text-teal-800'
                  : 'text-amber-800'
            }`}
          >
            {performance.netProfit >= 0 ? 'টুলস নিট লাভ' : 'খরচ উঠতে বাকি'}
          </p>
          <p
            className={`mt-1.5 text-2xl font-bold tabular-nums ${
              performance.netProfit > 0
                ? 'text-emerald-900'
                : performance.netProfit === 0 && performance.totalCost > 0
                  ? 'text-teal-900'
                  : 'text-amber-900'
            }`}
          >
            {performance.netProfit >= 0
              ? `+ ৳ ${performance.netProfit.toLocaleString('en-US')}`
              : `৳ ${performance.remainingToRecover.toLocaleString('en-US')}`}
          </p>
          <p
            className={`mt-1 text-[11px] font-medium ${
              performance.netProfit > 0
                ? 'text-emerald-700'
                : performance.netProfit === 0 && performance.totalCost > 0
                  ? 'text-teal-700'
                  : 'text-amber-800'
            }`}
          >
            {performance.netProfit > 0
              ? 'খরচ উঠে লাভ হচ্ছে'
              : performance.netProfit === 0 && performance.totalCost > 0
                ? 'মূল খরচ সম্পূর্ণ উঠেছে'
                : 'আরও আয় হলে লাভ শুরু হবে'}
          </p>
        </div>
      </section>

      {/* Search Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="টুলসের নাম, নোট বা তারিখ দিয়ে খুঁজুন..."
            aria-label="টুলস খুঁজুন"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-500"
          />
        </div>
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            সব টুলস দেখুন
          </button>
        )}
      </div>

      {/* Tools Grid */}
      {filteredTools.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Wrench className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-bold text-slate-900">কোনো টুলস পাওয়া যায়নি</h3>
          <p className="mt-1 text-sm text-slate-500">
            নতুন টুলস যুক্ত করতে উপরে "নতুন টুলস ক্রয় / যোগ করুন" বাটনে ক্লিক করুন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTools.map((tool) => {
            const isDeleting = confirmDeleteId === tool.id;
            const stats = performance.perTool[tool.id];

            return (
              <div
                key={tool.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                        <Wrench className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-slate-900">{tool.name}</h3>
                        <p className="text-xs text-slate-500 font-mono">
                          ক্রয়: {formatDateDMY(tool.purchaseDate)}
                        </p>
                      </div>
                    </div>

                    {stats.status === 'profit' && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        <TrendingUp className="h-3 w-3" />
                        <span>লাভে আছে</span>
                      </span>
                    )}
                    {stats.status === 'breakeven' && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>খরচ উঠেছে</span>
                      </span>
                    )}
                    {stats.status === 'recovering' && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        <Clock className="h-3 w-3" />
                        <span>{stats.recoveryPercent}% উঠেছে</span>
                      </span>
                    )}
                  </div>

                  {/* Cost vs Income Breakdown */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <span className="block text-[11px] font-medium text-slate-500">মোট খরচ</span>
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        ৳ {stats.totalCost.toLocaleString('en-US')}
                      </span>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 px-3 py-2">
                      <span className="block text-[11px] font-medium text-emerald-700">
                        মোট আয় ({stats.incomeCount}টি)
                      </span>
                      <span className="text-sm font-bold text-emerald-800 tabular-nums">
                        ৳ {stats.totalIncome.toLocaleString('en-US')}
                      </span>
                    </div>
                  </div>

                  {/* Cost Recovery Progress Bar & Profit Indicator */}
                  <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      {stats.netProfit > 0 ? (
                        <span className="text-emerald-700">
                          খরচ উঠে লাভ হচ্ছে: +৳ {stats.netProfit.toLocaleString('en-US')}
                        </span>
                      ) : stats.status === 'breakeven' ? (
                        <span className="text-teal-700">খরচ সম্পূর্ণ উঠেছে!</span>
                      ) : stats.remainingToRecover > 0 ? (
                        <span className="text-amber-800">
                          খরচ উঠতে বাকি: ৳ {stats.remainingToRecover.toLocaleString('en-US')}
                        </span>
                      ) : (
                        <span className="text-slate-500">কোনো আয়/খরচ এন্ট্রি নেই</span>
                      )}
                      <span className="text-slate-600 tabular-nums">{stats.recoveryPercent}%</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all ${
                          stats.netProfit > 0
                            ? 'bg-emerald-600'
                            : stats.status === 'breakeven'
                              ? 'bg-teal-500'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${stats.recoveryPercent}%` }}
                      />
                    </div>
                  </div>

                  {tool.note && (
                    <p className="mt-2.5 text-xs text-slate-600 bg-amber-50/60 border border-amber-200/60 rounded-xl px-3 py-2">
                      <b>নোট:</b> {tool.note}
                    </p>
                  )}
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => onQuickToolIncome(tool.name)}
                    className="inline-flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>এই টুলস থেকে আয় যোগ করুন</span>
                  </button>

                  {isDeleting ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 p-2 border border-rose-200">
                      <span className="text-xs font-semibold text-rose-700">মুছে ফেলবেন?</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDeleteTool(tool.id)}
                          className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          হ্যাঁ
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          না
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(tool.id)}
                      className="inline-flex w-full min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/40 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>পুরাতন টুলস ডিলেট করুন</span>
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
