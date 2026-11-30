import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { formatDateDMY } from '../../utils/dateFormatter';
import {
  calculateSavingsByFund,
  type SavingsAction,
  type SavingsRecord,
} from '../../utils/telecomLedger';

interface Props {
  savings: SavingsRecord[];
  onAddSavings: (defaultAction: SavingsAction) => void;
  onDeleteSavings: (id: string) => void;
}

export const TelecomSavingsTab: React.FC<Props> = ({
  savings,
  onAddSavings,
  onDeleteSavings,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stats = useMemo(() => {
    let deposited = 0;
    let withdrawn = 0;
    for (const s of savings) {
      if (s.action === 'deposit') deposited += s.amount;
      else withdrawn += s.amount;
    }
    return {
      deposited,
      withdrawn,
      balance: deposited - withdrawn,
      funds: calculateSavingsByFund(savings),
    };
  }, [savings]);

  return (
    <div className="space-y-5">
      {/* Savings Hero Card */}
      <section className="rounded-2xl bg-sky-900 p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-medium text-sky-200">
              <PiggyBank className="h-4 w-4" />
              <span>মোট সঞ্চয় জমা ব্যালেন্স (Savings Balance)</span>
            </p>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">
              ৳ {stats.balance.toLocaleString('en-US')}
            </p>
            <p className="mt-2 text-xs text-sky-200 tabular-nums">
              মোট জমা: ৳ {stats.deposited.toLocaleString('en-US')} · মোট উত্তোলন: ৳{' '}
              {stats.withdrawn.toLocaleString('en-US')}
            </p>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => onAddSavings('deposit')}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400 sm:flex-none"
            >
              <Plus className="h-4 w-4" />
              <span className="whitespace-nowrap">সঞ্চয় জমা করুন</span>
            </button>
            <button
              type="button"
              onClick={() => onAddSavings('withdraw')}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-800 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-sky-700 hover:bg-sky-700 sm:flex-none"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span className="whitespace-nowrap">উত্তোলন</span>
            </button>
          </div>
        </div>
      </section>

      {/* Fund-wise Summary */}
      {stats.funds.length > 0 && (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {stats.funds.map((fund) => (
            <div
              key={fund.fundName}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <p className="text-xs font-medium text-slate-500">{fund.fundName}</p>
              <p className="mt-1.5 text-xl font-bold text-sky-700 tabular-nums">
                ৳ {fund.balance.toLocaleString('en-US')}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                জমা ৳{fund.deposited.toLocaleString('en-US')} · উত্তোলন ৳
                {fund.withdrawn.toLocaleString('en-US')}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* Savings History */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3.5">
          <h3 className="text-base font-bold text-slate-900">সঞ্চয় জমা ও উত্তোলনের তালিকা</h3>
        </div>

        {savings.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            এখনো কোনো সঞ্চয় জমা করা হয়নি।
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {savings.map((item) => {
              const isDeposit = item.action === 'deposit';
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isDeposit
                          ? 'bg-sky-50 text-sky-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {isDeposit ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.fundName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {isDeposit ? 'সঞ্চয় জমা' : 'সঞ্চয় উত্তোলন'} · {formatDateDMY(item.date)}
                        {item.note ? ` · ${item.note}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`whitespace-nowrap text-sm font-bold tabular-nums ${
                        isDeposit ? 'text-sky-700' : 'text-amber-700'
                      }`}
                    >
                      {isDeposit ? '+' : '-'} ৳ {item.amount.toLocaleString('en-US')}
                    </span>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSavings(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white"
                        >
                          মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700"
                        >
                          না
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`সঞ্চয় মুছুন ${item.fundName}`}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
