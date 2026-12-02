import React, { useMemo, useState } from 'react';
import {
  Wrench,
  Plus,
  Search,
  Trash2,
  Calendar,
  DollarSign,
  AlertTriangle,
  X,
  CheckCircle2,
} from 'lucide-react';
import { formatDateDMY } from '../../utils/dateFormatter';
import type { TelecomToolItem } from '../../utils/telecomLedger';

interface Props {
  todayStr: string;
  tools: TelecomToolItem[];
  onOpenAddTool: () => void;
  onDeleteTool: (id: string) => void;
}

export const TelecomToolsTab: React.FC<Props> = ({
  todayStr,
  tools,
  onOpenAddTool,
  onDeleteTool,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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

  const totalInvestment = useMemo(
    () => tools.reduce((sum, t) => sum + Math.max(0, Number(t.purchaseCost) || 0), 0),
    [tools]
  );

  return (
    <div className="space-y-5">
      {/* Header & CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">টুলস ও সফটওয়্যার ম্যানেজমেন্ট</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            মোট টুলস: {tools.length}টি · সর্বমোট ক্রয় বিনিয়োগ: ৳ {totalInvestment.toLocaleString('en-US')}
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
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-xs font-medium text-emerald-800">মোট সক্রিয় টুলস ও সফটওয়্যার</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-900 tabular-nums">
            {tools.length} টি
          </p>
          <p className="mt-1 text-[11px] text-emerald-700">আনলকিং বক্স, ডঙ্গল ও সফটওয়্যার লাইসেন্স</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">ক্রয় বিনিয়োগের পরিমাণ</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            ৳ {totalInvestment.toLocaleString('en-US')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">টুলস ক্রয় বাবদ মোট খরচ</p>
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

            return (
              <div
                key={tool.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                        <Wrench className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">{tool.name}</h3>
                        <p className="text-xs text-slate-500 font-mono">
                          ক্রয় তারিখ: {formatDateDMY(tool.purchaseDate)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                    <span className="text-xs font-medium text-slate-600">ক্রয় মূল্য / খরচ</span>
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      ৳ {tool.purchaseCost.toLocaleString('en-US')}
                    </span>
                  </div>

                  {tool.note && (
                    <p className="mt-2.5 text-xs text-slate-600 bg-amber-50/60 border border-amber-200/60 rounded-xl px-3 py-2">
                      <b>নোট:</b> {tool.note}
                    </p>
                  )}
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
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
                      className="inline-flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/40 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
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
