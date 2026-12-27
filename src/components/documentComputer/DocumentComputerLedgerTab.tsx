import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Edit3,
  Plus,
  Printer,
  Search,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { formatDateDMY, resolveTxTime } from '../../utils/dateFormatter';
import { isHouseholdTx, type DocumentComputerTx, type DocumentComputerTxKind } from '../../utils/documentComputerLedger';

interface Props {
  transactions: DocumentComputerTx[];
  onAddNew: (defaultKind?: DocumentComputerTxKind) => void;
  onEdit: (tx: DocumentComputerTx) => void;
  onDelete: (id: string) => void;
}

const KIND_LABELS: Record<DocumentComputerTxKind, string> = {
  income: 'দৈনিক আয়',
  expense: 'দৈনিক খরচ',
  tools_income: 'টুলস আয়',
  tools_expense: 'টুলস খরচ',
  recharge_income: 'রিচার্জ কমিশন',
  service_income: 'দোকানের সার্ভিস',
};

export const DocumentComputerLedgerTab: React.FC<Props> = ({
  transactions,
  onAddNew,
  onEdit,
  onDelete,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'household' | DocumentComputerTxKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterKind === 'household') {
        if (!isHouseholdTx(tx)) return false;
      } else if (filterKind !== 'all' && tx.kind !== filterKind) {
        return false;
      }
      if (!q) return true;
      return (
        tx.title.toLowerCase().includes(q) ||
        (tx.category || '').toLowerCase().includes(q) ||
        (tx.householdCategory || '').toLowerCase().includes(q) ||
        (tx.serviceType || '').toLowerCase().includes(q) ||
        (tx.commissionType || '').toLowerCase().includes(q) ||
        (tx.operatorName || '').toLowerCase().includes(q) ||
        (tx.toolName || '').toLowerCase().includes(q) ||
        (tx.note || '').toLowerCase().includes(q) ||
        formatDateDMY(tx.date).includes(q)
      );
    });
  }, [transactions, filterKind, searchQuery]);

  const totals = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const tx of filtered) {
      if (
        tx.kind === 'income' ||
        tx.kind === 'tools_income' ||
        tx.kind === 'recharge_income' ||
        tx.kind === 'service_income'
      ) {
        inc += tx.amount;
      } else {
        exp += tx.amount;
      }
    }
    return { inc, exp };
  }, [filtered]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">দৈনিক আয়, সার্ভিস, রিচার্জ, টুলস ও খরচ খাতা</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            ফিল্টারকৃত আয়: ৳ {totals.inc.toLocaleString('en-US')} · খরচ: ৳{' '}
            {totals.exp.toLocaleString('en-US')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onAddNew('service_income')}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <Printer className="h-4 w-4" />
            <span className="whitespace-nowrap">সার্ভিস আয়</span>
          </button>
          <button
            type="button"
            onClick={() => onAddNew('recharge_income')}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-500"
          >
            <Smartphone className="h-4 w-4" />
            <span className="whitespace-nowrap">রিচার্জ আয়</span>
          </button>
          <button
            type="button"
            onClick={() => onAddNew('expense')}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-500"
          >
            <Plus className="h-4 w-4" />
            <span className="whitespace-nowrap">খরচ যোগ</span>
          </button>
          <button
            type="button"
            onClick={() => onAddNew('tools_income')}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4 text-emerald-600" />
            <span className="whitespace-nowrap">টুলস আয়</span>
          </button>
        </div>
      </div>

      {/* Filter Segmented Bar + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              ['all', 'সব'],
              ['service_income', 'সার্ভিস আয়'],
              ['income', 'পণ্য / অন্যান্য আয়'],
              ['recharge_income', 'রিচার্জ আয়'],
              ['expense', 'দৈনিক খরচ'],
              ['household', 'সংসার খরচ'],
              ['tools_income', 'টুলস আয়'],
              ['tools_expense', 'টুলস খরচ'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterKind(key)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                filterKind === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="বিবরণ, কমিশন বা টুলস খুঁজুন..."
            aria-label="লেনদেন খুঁজুন"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Transactions List */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            কোনো লেনদেন পাওয়া যায়নি। নতুন আয় বা খরচ যোগ করুন।
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((tx) => {
              const isPositive =
                tx.kind === 'income' ||
                tx.kind === 'tools_income' ||
                tx.kind === 'recharge_income' ||
                tx.kind === 'service_income';
              const txTime = resolveTxTime(tx.time, tx.createdAt);
              return (
                <div
                  key={tx.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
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
                      <p className="text-sm font-semibold text-slate-900">{tx.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {isHouseholdTx(tx) ? 'সংসার খরচ' : KIND_LABELS[tx.kind]}
                        {tx.householdCategory ? ` · ${tx.householdCategory}` : ''}
                        {tx.serviceType ? ` · ${tx.serviceType}` : ''}
                        {tx.commissionType ? ` · ${tx.commissionType}` : ''}
                        {tx.operatorName ? ` (${tx.operatorName})` : ''}
                        {tx.toolName ? ` · ${tx.toolName}` : ''}
                        {tx.quantity ? ` · ${tx.quantity} পিস` : ''} · {formatDateDMY(tx.date)}
                        {txTime ? ` · ${txTime}` : ''}
                      </p>
                      {tx.note && <p className="mt-1 text-xs text-slate-600">{tx.note}</p>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span
                      className={`shrink-0 whitespace-nowrap text-base font-bold tabular-nums ${
                        isPositive ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {isPositive ? '+' : '-'} ৳ {tx.amount.toLocaleString('en-US')}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(tx)}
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
                              onDelete(tx.id);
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
