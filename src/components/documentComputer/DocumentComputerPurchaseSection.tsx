import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { AmountCalcInput } from '../AmountCalcInput';
import { DateInputDMY } from '../DateInputDMY';
import { formatDateDMY } from '../../utils/dateFormatter';
import { parseAmountValue } from '../../utils/mathInput';
import {
  summarizePurchases,
  type PurchaseRecord,
} from '../../utils/documentComputerPurchase';

interface Props {
  todayStr: string;
  purchases: PurchaseRecord[];
  onOpenNewPurchase: () => void;
  onPayDue: (
    purchaseId: string,
    payload: { amount: number; date: string; note?: string; logCashExpense: boolean }
  ) => boolean;
  onDeletePurchase: (purchaseId: string) => void;
}

export const DocumentComputerPurchaseSection: React.FC<Props> = ({
  todayStr,
  purchases,
  onOpenNewPurchase,
  onPayDue,
  onDeletePurchase,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'due' | 'paid'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayStr);
  const [payNote, setPayNote] = useState('');
  const [payLogExpense, setPayLogExpense] = useState(true);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary = useMemo(() => summarizePurchases(purchases), [purchases]);

  const sortedAndFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...purchases]
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.createdAt - a.createdAt;
      })
      .filter((rec) => {
        if (statusFilter === 'due' && rec.dueAmount <= 0) return false;
        if (statusFilter === 'paid' && rec.dueAmount > 0) return false;
        if (!q) return true;
        const inSupplier = rec.supplierName.toLowerCase().includes(q);
        const inPhone = rec.supplierPhone?.toLowerCase().includes(q) ?? false;
        const inInvoice = rec.invoiceNo?.toLowerCase().includes(q) ?? false;
        const inItems = rec.items.some((item) => item.name.toLowerCase().includes(q));
        return inSupplier || inPhone || inInvoice || inItems;
      });
  }, [purchases, statusFilter, searchQuery]);

  const openPayForm = (rec: PurchaseRecord) => {
    setPayingId(rec.id);
    setPayAmount(String(rec.dueAmount));
    setPayDate(todayStr);
    setPayNote('');
    setPayLogExpense(true);
    setConfirmDeleteId(null);
  };

  const handleConfirmPay = (rec: PurchaseRecord) => {
    const amount = payAmount.trim() ? parseAmountValue(payAmount) : 0;
    const ok = onPayDue(rec.id, {
      amount,
      date: payDate,
      note: payNote,
      logCashExpense: payLogExpense,
    });
    if (ok) {
      setPayingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">মোট ক্রয়</p>
          <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
            ৳ {summary.totalPurchased.toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
          <p className="text-[11px] font-medium text-emerald-700">নগদ পরিশোধ</p>
          <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
            ৳ {summary.totalPaid.toLocaleString('en-US')}
          </p>
        </div>
        <div
          className={`rounded-2xl border p-3.5 ${
            summary.totalDue > 0
              ? 'border-amber-200 bg-amber-50/60'
              : 'border-slate-200 bg-white'
          }`}
        >
          <p
            className={`text-[11px] font-medium ${
              summary.totalDue > 0 ? 'text-amber-800' : 'text-slate-500'
            }`}
          >
            সাপ্লায়ার বাকি
          </p>
          <p
            className={`mt-1 text-lg font-bold tabular-nums ${
              summary.totalDue > 0 ? 'text-amber-800' : 'text-slate-900'
            }`}
          >
            ৳ {summary.totalDue.toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">মোট বিল</p>
          <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
            {summary.totalBills} টি
          </p>
        </div>
      </div>

      {/* Supplier Due Breakdown */}
      {summary.supplierDues.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5">
          <p className="text-xs font-bold text-amber-900">সাপ্লায়ার ভিত্তিক বাকি:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {summary.supplierDues.map((sup) => (
              <button
                key={sup.supplierName}
                type="button"
                onClick={() => {
                  setStatusFilter('due');
                  setSearchQuery(sup.supplierName);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-50"
              >
                <span>{sup.supplierName}</span>
                <span className="font-bold text-rose-700 tabular-nums">
                  ৳ {sup.dueAmount.toLocaleString('en-US')}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filter & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              statusFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            সব ({summary.totalBills})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('due')}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              statusFilter === 'due'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-amber-800 hover:bg-amber-50'
            }`}
          >
            বাকি আছে ({summary.dueBillsCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('paid')}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              statusFilter === 'paid'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            পরিশোধিত ({summary.paidBillsCount})
          </button>
        </div>

        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="সাপ্লায়ার, ইনভয়েস বা পণ্য খুঁজুন..."
            aria-label="ক্রয় রেকর্ড খুঁজুন"
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Purchase List */}
      {sortedAndFiltered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <ReceiptText className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            {purchases.length === 0
              ? 'এখনো কোনো ক্রয় রেকর্ড যোগ করা হয়নি।'
              : 'খোঁজা শর্তের সাথে কোনো ক্রয় বিল মেলেনি।'}
          </p>
          {purchases.length === 0 && (
            <button
              type="button"
              onClick={onOpenNewPurchase}
              className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              <Plus className="h-4 w-4" />
              <span>প্রথম ক্রয় এন্ট্রি করুন</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {sortedAndFiltered.map((rec) => {
            const isPaid = rec.dueAmount <= 0;
            const isPaying = payingId === rec.id;
            const isHistoryOpen = expandedHistoryId === rec.id;

            return (
              <div
                key={rec.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{rec.supplierName}</h3>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          isPaid
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                            : rec.paidAmount > 0
                              ? 'border border-amber-200 bg-amber-50 text-amber-800'
                              : 'border border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        {isPaid
                          ? 'পরিশোধিত'
                          : rec.paidAmount > 0
                            ? 'আংশিক বাকি'
                            : 'বাকি'}
                      </span>
                      {rec.invoiceNo && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          #{rec.invoiceNo}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDateDMY(rec.date)}
                      {rec.time ? ` · ${rec.time}` : ''}
                      {rec.supplierPhone ? ` · ${rec.supplierPhone}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 self-start">
                    {!isPaid && !isPaying && (
                      <button
                        type="button"
                        onClick={() => openPayForm(rec)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-500"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>বাকি পরিশোধ</span>
                      </button>
                    )}

                    {confirmDeleteId === rec.id ? (
                      <div className="flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 p-1">
                        <span className="px-1.5 text-[11px] font-medium text-rose-700">
                          শুধু রেকর্ড মুছবে
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePurchase(rec.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[32px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white"
                        >
                          মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[32px] rounded-lg bg-white px-2 text-xs font-semibold text-slate-700"
                        >
                          না
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(rec.id);
                          setPayingId(null);
                        }}
                        aria-label={`ক্রয় রেকর্ড মুছুন ${rec.supplierName}`}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Items */}
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70 px-3">
                  {rec.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <span className="min-w-0 font-medium text-slate-800">{item.name}</span>
                      <span className="shrink-0 text-slate-600 tabular-nums">
                        {item.quantity} × ৳{item.unitPrice.toLocaleString('en-US')} ={' '}
                        <strong className="text-slate-900">
                          ৳{item.lineTotal.toLocaleString('en-US')}
                        </strong>
                      </span>
                    </div>
                  ))}
                </div>

                {/* Money Grid */}
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center">
                  <div>
                    <p className="text-[11px] text-slate-500">মোট বিল</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      ৳ {rec.totalAmount.toLocaleString('en-US')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-emerald-700">পরিশোধিত</p>
                    <p className="text-sm font-bold text-emerald-700 tabular-nums">
                      ৳ {rec.paidAmount.toLocaleString('en-US')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-amber-800">বাকি</p>
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        rec.dueAmount > 0 ? 'text-amber-800' : 'text-slate-400'
                      }`}
                    >
                      ৳ {rec.dueAmount.toLocaleString('en-US')}
                    </p>
                  </div>
                </div>

                {/* Inline Pay Due Form */}
                {isPaying && (
                  <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-900">
                        বাকি পরিশোধ (বর্তমান বাকি: ৳ {rec.dueAmount.toLocaleString('en-US')})
                      </span>
                      <button
                        type="button"
                        onClick={() => setPayAmount(String(rec.dueAmount))}
                        className="text-[11px] font-semibold text-amber-800 hover:underline"
                      >
                        সব বাকি দিন
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <AmountCalcInput
                        value={payAmount}
                        onValueChange={setPayAmount}
                        min={1}
                        max={rec.dueAmount}
                        placeholder="টাকার পরিমাণ"
                        aria-label="বাকি পরিশোধের পরিমাণ"
                        className="min-h-[40px] w-full rounded-lg border border-amber-200 bg-white px-3 text-sm font-bold tabular-nums outline-none focus:border-amber-500"
                      />
                      <DateInputDMY
                        value={payDate}
                        onValueChange={setPayDate}
                        aria-label="বাকি পরিশোধের তারিখ"
                        className="min-h-[40px] w-full rounded-lg border border-amber-200 bg-white px-3 text-sm outline-none focus:border-amber-500"
                      />
                      <input
                        type="text"
                        value={payNote}
                        onChange={(e) => setPayNote(e.target.value)}
                        placeholder="মন্তব্য (ঐচ্ছিক)"
                        aria-label="বাকি পরিশোধের মন্তব্য"
                        className="min-h-[40px] w-full rounded-lg border border-amber-200 bg-white px-3 text-sm outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={payLogExpense}
                          onChange={(e) => setPayLogExpense(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                        />
                        <span>আয়-খরচে (ক্যাশ খরচ) হিসেবে লিখুন</span>
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setPayingId(null)}
                          className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
                        >
                          বাতিল
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmPay(rec)}
                          className="min-h-[36px] rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          পরিশোধ সংরক্ষণ
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Meta tags & payment history */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rec.stockUpdated && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        স্টক যুক্ত
                      </span>
                    )}
                    {rec.costUpdated && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        ক্রয়মূল্য আপডেট
                      </span>
                    )}
                    {rec.expenseLogged && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        ক্যাশ খরচ
                      </span>
                    )}
                    {rec.note && <span className="text-slate-500">নোট: {rec.note}</span>}
                  </div>

                  {rec.payments.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistoryId(isHistoryOpen ? null : rec.id)
                      }
                      className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <span>পেমেন্ট হিসাব ({rec.payments.length})</span>
                      {isHistoryOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {isHistoryOpen && (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50 px-3 py-1">
                    {rec.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 py-1.5 text-xs"
                      >
                        <span className="text-slate-600">
                          {formatDateDMY(p.date)}
                          {p.time ? ` · ${p.time}` : ''} — {p.note || 'পরিশোধ'}
                        </span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          ৳ {p.amount.toLocaleString('en-US')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
