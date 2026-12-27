import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  FolderPlus,
  PiggyBank,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatDateDMY, resolveTxTime } from '../../utils/dateFormatter';
import {
  calculateSavingsByFund,
  type SavingsAction,
  type SavingsFundItem,
  type SavingsRecord,
} from '../../utils/documentComputerLedger';

interface Props {
  savings: SavingsRecord[];
  savingsFunds: SavingsFundItem[];
  onAddSavings: (defaultAction: SavingsAction, defaultFundName?: string) => void;
  onCreateFund: (name: string) => boolean;
  onDeleteFund: (fundId: string, fundName: string) => void;
  onDeleteSavings: (id: string) => void;
}

export const DocumentComputerSavingsTab: React.FC<Props> = ({
  savings,
  savingsFunds,
  onAddSavings,
  onCreateFund,
  onDeleteFund,
  onDeleteSavings,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteFundKey, setConfirmDeleteFundKey] = useState<string | null>(null);
  const [newFundOpen, setNewFundOpen] = useState(false);
  const [newFundName, setNewFundName] = useState('');

  const stats = useMemo(() => {
    let deposited = 0;
    let withdrawn = 0;
    let broughtToCash = 0;
    for (const s of savings) {
      if (s.action === 'deposit') {
        deposited += s.amount;
      } else if (s.action === 'to_cash') {
        withdrawn += s.amount;
        broughtToCash += s.amount;
      } else {
        withdrawn += s.amount;
      }
    }
    return {
      deposited,
      withdrawn,
      broughtToCash,
      balance: deposited - withdrawn,
      funds: calculateSavingsByFund(savings, savingsFunds),
    };
  }, [savings, savingsFunds]);

  const handleFundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onCreateFund(newFundName)) {
      setNewFundName('');
      setNewFundOpen(false);
    }
  };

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
              মোট খাত: {stats.funds.length}টি · জমা: ৳ {stats.deposited.toLocaleString('en-US')} ·
              উত্তোলন: ৳ {stats.withdrawn.toLocaleString('en-US')}
              {stats.broughtToCash > 0
                ? ` · ক্যাশে আনা: ৳ ${stats.broughtToCash.toLocaleString('en-US')}`
                : ''}
            </p>
            <p className="mt-1 text-[11px] text-sky-300/90">
              সঞ্চয় জমা করলে হাতে থাকা ক্যাশ কমবে; প্রয়োজনে &ldquo;ক্যাশে আনুন&rdquo; দিয়ে ক্যাশে যোগ করুন।
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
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
              onClick={() => onAddSavings('to_cash')}
              disabled={stats.balance <= 0}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/25 disabled:opacity-40 sm:flex-none"
            >
              <Wallet className="h-4 w-4" />
              <span className="whitespace-nowrap">ক্যাশে আনুন</span>
            </button>
            <button
              type="button"
              onClick={() => onAddSavings('withdraw')}
              disabled={stats.balance <= 0}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-800 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-sky-700 hover:bg-sky-700 disabled:opacity-40 sm:flex-none"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span className="whitespace-nowrap">উত্তোলন</span>
            </button>
          </div>
        </div>
      </section>

      {/* Fund-wise Savings Balance Cards (matching user's reference layout) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">খাতভিত্তিক সঞ্চয় ব্যালেন্স</h2>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {stats.funds.length}টি খাত
          </span>
        </div>

        {stats.funds.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stats.funds.map((fund) => {
              const fundKey = fund.id || fund.fundName;
              const managedFund = savingsFunds.find(
                (f) => f.id === fund.id || f.name.trim() === fund.fundName
              );
              return (
                <div
                  key={fundKey}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/40 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <p className="text-sm font-bold text-slate-900 truncate">{fund.fundName}</p>
                      {managedFund && (
                        confirmDeleteFundKey === fundKey ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteFund(managedFund.id, managedFund.name);
                                setConfirmDeleteFundKey(null);
                              }}
                              className="min-h-[30px] rounded-lg bg-rose-600 px-2 text-xs font-semibold text-white"
                            >
                              মুছুন
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteFundKey(null)}
                              className="min-h-[30px] rounded-lg bg-slate-100 px-2 text-xs font-semibold text-slate-700"
                            >
                              না
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFundKey(fundKey)}
                            aria-label={`সঞ্চয় খাত মুছুন ${fund.fundName}`}
                            className="flex min-h-[34px] min-w-[34px] shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-500">ব্যালেন্স</p>
                        <p className="mt-0.5 text-xl font-bold text-emerald-700 tabular-nums">
                          ৳ {fund.balance.toLocaleString('en-US')}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onAddSavings('to_cash', fund.fundName)}
                        disabled={fund.balance <= 0}
                        className="min-h-[38px] shrink-0 rounded-xl bg-emerald-100/90 px-3.5 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-200/80 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                      >
                        ক্যাশে আনুন
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <p className="text-[11px] text-slate-500 tabular-nums truncate">
                      জমা ৳{fund.deposited.toLocaleString('en-US')} · উত্তোলন ৳
                      {fund.withdrawn.toLocaleString('en-US')}
                    </p>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAddSavings('deposit', fund.fundName)}
                        className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap"
                      >
                        + জমা
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddSavings('withdraw', fund.fundName)}
                        disabled={fund.balance <= 0}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                      >
                        উত্তোলন
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {newFundOpen ? (
          <form
            onSubmit={handleFundSubmit}
            className="flex flex-col gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              required
              value={newFundName}
              onChange={(e) => setNewFundName(e.target.value)}
              placeholder="যেমন: ব্র্যাক এনজিও, সমিতি সঞ্চয়, ব্যাংক ডিপিএস"
              aria-label="নতুন সঞ্চয় খাতের নাম"
              className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-600"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="min-h-[44px] flex-1 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-600 sm:flex-none whitespace-nowrap"
              >
                খাত সংরক্ষণ
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewFundOpen(false);
                  setNewFundName('');
                }}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-600"
              >
                বাতিল
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setNewFundOpen(true)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100/80"
          >
            <FolderPlus className="h-4 w-4 shrink-0" />
            <span>+ নতুন সঞ্চয় খাত/নাম তৈরি করুন</span>
          </button>
        )}
      </section>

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
              const isToCash = item.action === 'to_cash';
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
                          : isToCash
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {isDeposit ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : isToCash ? (
                        <Wallet className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.fundName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {isDeposit
                          ? 'সঞ্চয় জমা (- ক্যাশ)'
                          : isToCash
                            ? 'ক্যাশে আনা হয়েছে (+ ক্যাশ)'
                            : 'সঞ্চয় উত্তোলন (ক্যাশে নয়)'}{' '}
                        · {formatDateDMY(item.date)}
                        {resolveTxTime(item.time, item.createdAt)
                          ? ` · ${resolveTxTime(item.time, item.createdAt)}`
                          : ''}
                        {item.note ? ` · ${item.note}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`whitespace-nowrap text-sm font-bold tabular-nums ${
                        isDeposit
                          ? 'text-sky-700'
                          : isToCash
                            ? 'text-emerald-700'
                            : 'text-amber-700'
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
