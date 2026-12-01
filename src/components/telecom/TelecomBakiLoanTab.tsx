import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Landmark,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { formatDateDMY } from '../../utils/dateFormatter';
import { AmountCalcInput } from '../AmountCalcInput';
import { parseAmountValue } from '../../utils/mathInput';
import type { BakiRecord, LoanRecord } from '../../utils/telecomLedger';

interface Props {
  bakiRecords: BakiRecord[];
  loans: LoanRecord[];
  onAddBaki: () => void;
  onPayBaki: (recordId: string, amount: number, note: string) => boolean;
  onDeleteBaki: (recordId: string) => void;
  onAddLoan: () => void;
  onRepayLoan: (loanId: string, amount: number, note: string) => boolean;
  onDeleteLoan: (loanId: string) => void;
}

export const TelecomBakiLoanTab: React.FC<Props> = ({
  bakiRecords,
  loans,
  onAddBaki,
  onPayBaki,
  onDeleteBaki,
  onAddLoan,
  onRepayLoan,
  onDeleteLoan,
}) => {
  const [subTab, setSubTab] = useState<'baki' | 'loan'>('baki');
  const [searchQuery, setSearchQuery] = useState('');

  const [payingBakiId, setPayingBakiId] = useState<string | null>(null);
  const [payBakiAmount, setPayBakiAmount] = useState('');
  const [payBakiNote, setPayBakiNote] = useState('');
  const [confirmDeleteBakiId, setConfirmDeleteBakiId] = useState<string | null>(null);

  const [repayingLoanId, setRepayingLoanId] = useState<string | null>(null);
  const [repayLoanAmount, setRepayLoanAmount] = useState('');
  const [repayLoanNote, setRepayLoanNote] = useState('');
  const [confirmDeleteLoanId, setConfirmDeleteLoanId] = useState<string | null>(null);

  const filteredBaki = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bakiRecords.filter((r) => {
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    });
  }, [bakiRecords, searchQuery]);

  const bakiTotals = useMemo(() => {
    let billed = 0;
    let collected = 0;
    for (const r of bakiRecords) {
      billed += r.totalAmount;
      collected += r.paidAmount;
    }
    return { billed, collected, remaining: Math.max(0, billed - collected) };
  }, [bakiRecords]);

  const loanTotals = useMemo(() => {
    let payable = 0;
    let repaid = 0;
    for (const l of loans) {
      payable += l.totalPayable;
      repaid += l.paidAmount;
    }
    return { payable, repaid, remaining: Math.max(0, payable - repaid) };
  }, [loans]);

  return (
    <div className="space-y-4">
      {/* Segmented Switch: Baki Khata vs Business Loans */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:w-80">
          <button
            type="button"
            onClick={() => setSubTab('baki')}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${
              subTab === 'baki'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>বাকি খাতা</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('loan')}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${
              subTab === 'loan'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Landmark className="h-4 w-4" />
            <span>ব্যবসা লোন</span>
          </button>
        </div>

        {subTab === 'baki' ? (
          <button
            type="button"
            onClick={onAddBaki}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন বাকি লিখুন</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onAddLoan}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন লোন এন্ট্রি</span>
          </button>
        )}
      </div>

      {subTab === 'baki' ? (
        <div className="space-y-4">
          {/* Baki Summary Strip */}
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <div>
              <p className="text-xs text-slate-500">মোট বাকি বিল</p>
              <p className="mt-1 text-base font-bold text-slate-900 tabular-nums sm:text-lg">
                ৳ {bakiTotals.billed.toLocaleString('en-US')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">মোট আদায়</p>
              <p className="mt-1 text-base font-bold text-emerald-700 tabular-nums sm:text-lg">
                ৳ {bakiTotals.collected.toLocaleString('en-US')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">পাওনা বাকি</p>
              <p className="mt-1 text-base font-bold text-amber-700 tabular-nums sm:text-lg">
                ৳ {bakiTotals.remaining.toLocaleString('en-US')}
              </p>
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="কাস্টমারের নাম বা মোবাইল নম্বর খুঁজুন..."
              aria-label="বাকি খাতা খুঁজুন"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-amber-500"
            />
          </div>

          {filteredBaki.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              বাকি খাতায় কোনো রেকর্ড পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredBaki.map((rec) => {
                const remaining = Math.max(0, rec.totalAmount - rec.paidAmount);
                const isCleared = remaining === 0;
                return (
                  <div
                    key={rec.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-slate-900">{rec.customerName}</h3>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                            {rec.phone && (
                              <>
                                <Phone className="h-3 w-3" />
                                <span className="tabular-nums">{rec.phone}</span>
                                <span>·</span>
                              </>
                            )}
                            <span>{formatDateDMY(rec.date)}</span>
                          </p>
                          <p className="mt-1.5 text-sm text-slate-700">{rec.description}</p>
                        </div>

                        {confirmDeleteBakiId === rec.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteBaki(rec.id);
                                setConfirmDeleteBakiId(null);
                              }}
                              className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white"
                            >
                              মুছুন
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBakiId(null)}
                              className="min-h-[34px] rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700"
                            >
                              না
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBakiId(rec.id)}
                            aria-label={`বাকি মুছুন ${rec.customerName}`}
                            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                        <div>
                          <p className="text-[11px] text-slate-500">মোট বিল</p>
                          <p className="text-sm font-semibold text-slate-900 tabular-nums">
                            ৳ {rec.totalAmount.toLocaleString('en-US')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">জমা</p>
                          <p className="text-sm font-semibold text-emerald-700 tabular-nums">
                            ৳ {rec.paidAmount.toLocaleString('en-US')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">অবশিষ্ট</p>
                          <p
                            className={`text-sm font-bold tabular-nums ${
                              isCleared ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            ৳ {remaining.toLocaleString('en-US')}
                          </p>
                        </div>
                      </div>

                      {rec.payments && rec.payments.length > 0 && (
                        <div className="mt-2.5 space-y-1 text-xs text-slate-500">
                          {rec.payments.slice(0, 2).map((p) => (
                            <p key={p.id} className="tabular-nums">
                              জমা: ৳ {p.amount.toLocaleString('en-US')} · {formatDateDMY(p.date)}
                              {p.note ? ` (${p.note})` : ''}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-3">
                      {isCleared ? (
                        <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-50 text-sm font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>সম্পূর্ণ পরিশোধিত</span>
                        </div>
                      ) : payingBakiId === rec.id ? (
                        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="grid grid-cols-2 gap-2">
                            <AmountCalcInput
                              min={1}
                              value={payBakiAmount}
                              onValueChange={setPayBakiAmount}
                              placeholder="জমার টাকা (যেমন: 500+200)"
                              aria-label="জমার টাকার পরিমাণ"
                              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold tabular-nums"
                            />
                            <input
                              type="text"
                              value={payBakiNote}
                              onChange={(e) => setPayBakiNote(e.target.value)}
                              placeholder="নোট (ঐচ্ছিক)"
                              aria-label="বাকি জমার নোট"
                              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const amt = parseAmountValue(payBakiAmount);
                                if (onPayBaki(rec.id, amt, payBakiNote)) {
                                  setPayingBakiId(null);
                                  setPayBakiAmount('');
                                  setPayBakiNote('');
                                }
                              }}
                              className="min-h-[40px] flex-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white"
                            >
                              জমা নিশ্চিত করুন
                            </button>
                            <button
                              type="button"
                              onClick={() => setPayingBakiId(null)}
                              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
                            >
                              বাতিল
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPayingBakiId(rec.id);
                            setPayBakiAmount(String(remaining));
                            setPayBakiNote('');
                          }}
                          className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-500"
                        >
                          জমা নিন (বাকি আদায়)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Loan Summary Strip */}
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <div>
              <p className="text-xs text-slate-500">মোট পরিশোধযোগ্য</p>
              <p className="mt-1 text-base font-bold text-slate-900 tabular-nums sm:text-lg">
                ৳ {loanTotals.payable.toLocaleString('en-US')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">পরিশোধিত</p>
              <p className="mt-1 text-base font-bold text-emerald-700 tabular-nums sm:text-lg">
                ৳ {loanTotals.repaid.toLocaleString('en-US')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">লোন বাকি</p>
              <p className="mt-1 text-base font-bold text-rose-700 tabular-nums sm:text-lg">
                ৳ {loanTotals.remaining.toLocaleString('en-US')}
              </p>
            </div>
          </div>

          {loans.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              কোনো ব্যবসায়িক লোন যুক্ত করা হয়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {loans.map((loan) => {
                const remaining = Math.max(0, loan.totalPayable - loan.paidAmount);
                const progress =
                  loan.totalPayable > 0
                    ? Math.min(100, Math.round((loan.paidAmount / loan.totalPayable) * 100))
                    : 100;
                const isCleared = remaining === 0;

                return (
                  <div
                    key={loan.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-slate-900">{loan.lenderName}</h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {loan.lenderType} · কিস্তি: {loan.installmentType} ·{' '}
                            {formatDateDMY(loan.startDate)}
                          </p>
                          {loan.note && <p className="mt-1 text-xs text-slate-600">{loan.note}</p>}
                        </div>

                        {confirmDeleteLoanId === loan.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteLoan(loan.id);
                                setConfirmDeleteLoanId(null);
                              }}
                              className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white"
                            >
                              মুছুন
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLoanId(null)}
                              className="min-h-[34px] rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700"
                            >
                              না
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLoanId(loan.id)}
                            aria-label={`লোন মুছুন ${loan.lenderName}`}
                            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                        <div>
                          <p className="text-[11px] text-slate-500">মোট পরিশোধযোগ্য</p>
                          <p className="text-sm font-semibold text-slate-900 tabular-nums">
                            ৳ {loan.totalPayable.toLocaleString('en-US')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">পরিশোধিত</p>
                          <p className="text-sm font-semibold text-emerald-700 tabular-nums">
                            ৳ {loan.paidAmount.toLocaleString('en-US')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">বাকি আছে</p>
                          <p
                            className={`text-sm font-bold tabular-nums ${
                              isCleared ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            ৳ {remaining.toLocaleString('en-US')}
                          </p>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="mt-3">
                        <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                          <span>পরিশোধের অগ্রগতি</span>
                          <span>{progress}%</span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>

                      {loan.repayments && loan.repayments.length > 0 && (
                        <div className="mt-2.5 space-y-1 text-xs text-slate-500">
                          {loan.repayments.slice(0, 2).map((rp) => (
                            <p key={rp.id} className="tabular-nums">
                              কিস্তি: ৳ {rp.amount.toLocaleString('en-US')} · {formatDateDMY(rp.date)}
                              {rp.note ? ` (${rp.note})` : ''}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-3">
                      {isCleared ? (
                        <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-50 text-sm font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>লোন সম্পূর্ণ পরিশোধিত</span>
                        </div>
                      ) : repayingLoanId === loan.id ? (
                        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="grid grid-cols-2 gap-2">
                            <AmountCalcInput
                              min={1}
                              value={repayLoanAmount}
                              onValueChange={setRepayLoanAmount}
                              placeholder="কিস্তির টাকা (যেমন: 500+200)"
                              aria-label="কিস্তির টাকার পরিমাণ"
                              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold tabular-nums"
                            />
                            <input
                              type="text"
                              value={repayLoanNote}
                              onChange={(e) => setRepayLoanNote(e.target.value)}
                              placeholder="নোট (ঐচ্ছিক)"
                              aria-label="লোন কিস্তির নোট"
                              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const amt = parseAmountValue(repayLoanAmount);
                                if (onRepayLoan(loan.id, amt, repayLoanNote)) {
                                  setRepayingLoanId(null);
                                  setRepayLoanAmount('');
                                  setRepayLoanNote('');
                                }
                              }}
                              className="min-h-[40px] flex-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
                            >
                              পরিশোধ নিশ্চিত করুন
                            </button>
                            <button
                              type="button"
                              onClick={() => setRepayingLoanId(null)}
                              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
                            >
                              বাতিল
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRepayingLoanId(loan.id);
                            setRepayLoanAmount(String(remaining));
                            setRepayLoanNote('');
                          }}
                          className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
                        >
                          কিস্তি / লোন পরিশোধ করুন
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
