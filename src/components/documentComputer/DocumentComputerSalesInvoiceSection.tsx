import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { AmountCalcInput } from '../AmountCalcInput';
import { DateInputDMY } from '../DateInputDMY';
import { formatDateDMY } from '../../utils/dateFormatter';
import { parseAmountValue } from '../../utils/mathInput';
import {
  summarizeSalesInvoices,
  type SalesInvoiceRecord,
} from '../../utils/documentComputerInvoice';

interface Props {
  todayStr: string;
  invoices: SalesInvoiceRecord[];
  onOpenNewInvoice: () => void;
  onOpenPrintPreview: (invoice: SalesInvoiceRecord) => void;
  onPayDue: (
    invoiceId: string,
    payload: { amount: number; date: string; note?: string; logIncome: boolean }
  ) => boolean;
  onDeleteInvoice: (invoiceId: string) => void;
}

export const DocumentComputerSalesInvoiceSection: React.FC<Props> = ({
  todayStr,
  invoices,
  onOpenNewInvoice,
  onOpenPrintPreview,
  onPayDue,
  onDeleteInvoice,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'due' | 'paid'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayStr);
  const [payNote, setPayNote] = useState('');
  const [payLogIncome, setPayLogIncome] = useState(true);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary = useMemo(() => summarizeSalesInvoices(invoices), [invoices]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...invoices]
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.createdAt - a.createdAt;
      })
      .filter((inv) => {
        if (statusFilter === 'due' && inv.dueAmount <= 0) return false;
        if (statusFilter === 'paid' && inv.dueAmount > 0) return false;
        if (!q) return true;
        const inNo = inv.invoiceNo.toLowerCase().includes(q);
        const inName = inv.customerName.toLowerCase().includes(q);
        const inPhone = inv.customerPhone?.toLowerCase().includes(q) ?? false;
        const inItems = inv.items.some((item) => item.name.toLowerCase().includes(q));
        return inNo || inName || inPhone || inItems;
      });
  }, [invoices, statusFilter, searchQuery]);

  const openPayForm = (inv: SalesInvoiceRecord) => {
    setPayingId(inv.id);
    setPayAmount(String(inv.dueAmount));
    setPayDate(todayStr);
    setPayNote('');
    setPayLogIncome(true);
    setConfirmDeleteId(null);
  };

  const handleConfirmPay = (inv: SalesInvoiceRecord) => {
    const amount = payAmount.trim() ? parseAmountValue(payAmount) : 0;
    const ok = onPayDue(inv.id, {
      amount,
      date: payDate,
      note: payNote,
      logIncome: payLogIncome,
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
          <p className="text-[11px] font-medium text-slate-500">মোট বিক্রি (ইনভয়েস)</p>
          <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
            ৳ {summary.totalBilled.toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
          <p className="text-[11px] font-medium text-emerald-700">নগদ প্রাপ্তি</p>
          <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
            ৳ {summary.totalCollected.toLocaleString('en-US')}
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
            কাস্টমার বাকি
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
          <p className="text-[11px] font-medium text-slate-500">মোট ইনভয়েস</p>
          <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
            {summary.totalInvoices} টি
          </p>
        </div>
      </div>

      {/* Filters & Search */}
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
            সব ({summary.totalInvoices})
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
            বাকি আছে ({summary.dueInvoicesCount})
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
            পরিশোধিত ({summary.paidInvoicesCount})
          </button>
        </div>

        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ইনভয়েস নম্বর, কাস্টমার বা পণ্য..."
            aria-label="সেলস ইনভয়েস খুঁজুন"
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Receipt className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            {invoices.length === 0
              ? 'এখনো কোনো সেলস ইনভয়েস তৈরি করা হয়নি।'
              : 'খোঁজা শর্তের সাথে কোনো ইনভয়েস মেলেনি।'}
          </p>
          {invoices.length === 0 && (
            <button
              type="button"
              onClick={onOpenNewInvoice}
              className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              <Plus className="h-4 w-4" />
              <span>প্রথম সেলস ইনভয়েস তৈরি করুন</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inv) => {
            const isPaid = inv.dueAmount <= 0;
            const isPaying = payingId === inv.id;
            const isHistoryOpen = expandedHistoryId === inv.id;

            return (
              <div
                key={inv.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                        {inv.invoiceNo}
                      </span>
                      <h3 className="text-base font-bold text-slate-900">{inv.customerName}</h3>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          isPaid
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                            : inv.paidAmount > 0
                              ? 'border border-amber-200 bg-amber-50 text-amber-800'
                              : 'border border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        {isPaid
                          ? 'পরিশোধিত'
                          : inv.paidAmount > 0
                            ? 'আংশিক বাকি'
                            : 'বাকি'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDateDMY(inv.date)}
                      {inv.time ? ` · ${inv.time}` : ''}
                      {inv.customerPhone ? ` · ${inv.customerPhone}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 self-start">
                    <button
                      type="button"
                      onClick={() => onOpenPrintPreview(inv)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>প্রিন্ট / রোটেট</span>
                    </button>

                    {!isPaid && !isPaying && (
                      <button
                        type="button"
                        onClick={() => openPayForm(inv)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-500"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>বাকি আদায়</span>
                      </button>
                    )}

                    {confirmDeleteId === inv.id ? (
                      <div className="flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 p-1">
                        <span className="px-1.5 text-[11px] font-medium text-rose-700">
                          শুধু ইনভয়েস মুছবে
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteInvoice(inv.id);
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
                          setConfirmDeleteId(inv.id);
                          setPayingId(null);
                        }}
                        aria-label={`ইনভয়েস মুছুন ${inv.invoiceNo}`}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Items */}
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70 px-3">
                  {inv.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <span className="flex min-w-0 flex-wrap items-center gap-1.5 font-medium text-slate-800">
                        <span>{item.name}</span>
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-500 border border-slate-200">
                          {item.source === 'inventory'
                            ? 'স্টক'
                            : item.source === 'custom_service'
                              ? 'সার্ভিস'
                              : 'কাস্টম'}
                        </span>
                      </span>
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
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center sm:grid-cols-4">
                  {inv.discount > 0 && (
                    <div>
                      <p className="text-[11px] text-slate-500">ডিসকাউন্ট</p>
                      <p className="text-sm font-semibold text-rose-700 tabular-nums">
                        - ৳ {inv.discount.toLocaleString('en-US')}
                      </p>
                    </div>
                  )}
                  <div>
                    <p className="text-[11px] text-slate-500">সর্বমোট বিল</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      ৳ {inv.totalAmount.toLocaleString('en-US')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-emerald-700">নগদ জমা</p>
                    <p className="text-sm font-bold text-emerald-700 tabular-nums">
                      ৳ {inv.paidAmount.toLocaleString('en-US')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-amber-800">বাকি</p>
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        inv.dueAmount > 0 ? 'text-amber-800' : 'text-slate-400'
                      }`}
                    >
                      ৳ {inv.dueAmount.toLocaleString('en-US')}
                    </p>
                  </div>
                </div>

                {/* Inline Pay Due */}
                {isPaying && (
                  <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-900">
                        বাকি আদায় (বর্তমান বাকি: ৳ {inv.dueAmount.toLocaleString('en-US')})
                      </span>
                      <button
                        type="button"
                        onClick={() => setPayAmount(String(inv.dueAmount))}
                        className="text-[11px] font-semibold text-amber-800 hover:underline"
                      >
                        সব বাকি নিন
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <AmountCalcInput
                        value={payAmount}
                        onValueChange={setPayAmount}
                        min={1}
                        max={inv.dueAmount}
                        placeholder="টাকার পরিমাণ"
                        aria-label="বাকি আদায়ের পরিমাণ"
                        className="min-h-[40px] w-full rounded-lg border border-amber-200 bg-white px-3 text-sm font-bold tabular-nums outline-none focus:border-amber-500"
                      />
                      <DateInputDMY
                        value={payDate}
                        onValueChange={setPayDate}
                        aria-label="বাকি আদায়ের তারিখ"
                        className="min-h-[40px] w-full rounded-lg border border-amber-200 bg-white px-3 text-sm outline-none focus:border-amber-500"
                      />
                      <input
                        type="text"
                        value={payNote}
                        onChange={(e) => setPayNote(e.target.value)}
                        placeholder="মন্তব্য (ঐচ্ছিক)"
                        aria-label="বাকি আদায়ের মন্তব্য"
                        className="min-h-[40px] w-full rounded-lg border border-amber-200 bg-white px-3 text-sm outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={payLogIncome}
                          onChange={(e) => setPayLogIncome(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                        />
                        <span>আয়-খরচে (নগদ জমা) হিসেবে লিখুন</span>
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
                          onClick={() => handleConfirmPay(inv)}
                          className="min-h-[36px] rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          জমা সংরক্ষণ
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Meta tags & payment history */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {inv.stockDeducted && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        স্টক কর্তন
                      </span>
                    )}
                    {inv.incomeLogged && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        আয়-খরচে যুক্ত
                      </span>
                    )}
                    {inv.bakiSynced && (
                      <span className="rounded bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                        বাকি খাতায় যুক্ত
                      </span>
                    )}
                    {inv.note && <span className="text-slate-500">নোট: {inv.note}</span>}
                  </div>

                  {inv.payments.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistoryId(isHistoryOpen ? null : inv.id)
                      }
                      className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <span>পেমেন্ট হিসাব ({inv.payments.length})</span>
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
                    {inv.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 py-1.5 text-xs"
                      >
                        <span className="text-slate-600">
                          {formatDateDMY(p.date)}
                          {p.time ? ` · ${p.time}` : ''} — {p.note || 'জমা'}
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
