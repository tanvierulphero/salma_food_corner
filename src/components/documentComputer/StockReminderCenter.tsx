import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellRing,
  CheckCircle2,
  Flame,
  Package,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  TopSellerReminderSeverity,
  TopSellerStockReminderItem,
  TopSellerStockReminderReport,
} from '../../utils/documentComputerLedger';

interface Props {
  open: boolean;
  reminders: TopSellerStockReminderReport;
  soundEnabled: boolean;
  browserNotifStatus: 'unsupported' | 'default' | 'granted' | 'denied';
  onClose: () => void;
  onRestockProduct: (id: string, addedQty: number, recordAsExpense: boolean) => void;
  onNavigateTab: (tab: 'inventory' | 'reports') => void;
  onEnableBrowserNotif: () => void;
  onToggleSound: () => void;
}

const SEVERITY_META: Record<
  TopSellerReminderSeverity,
  {
    label: string;
    cardClass: string;
    badgeClass: string;
    iconColor: string;
  }
> = {
  out_of_stock: {
    label: 'স্টক শেষ',
    cardClass: 'border-rose-200 bg-rose-50/60',
    badgeClass: 'border border-rose-200 bg-rose-50 text-rose-700',
    iconColor: 'text-rose-600',
  },
  low_stock: {
    label: 'লো স্টক',
    cardClass: 'border-amber-200 bg-amber-50/60',
    badgeClass: 'border border-amber-200 bg-amber-50 text-amber-800',
    iconColor: 'text-amber-600',
  },
  fast_moving: {
    label: 'দ্রুত বিক্রি — স্টক নিন',
    cardClass: 'border-indigo-200 bg-indigo-50/50',
    badgeClass: 'border border-indigo-200 bg-indigo-50 text-indigo-700',
    iconColor: 'text-indigo-600',
  },
};

export const StockReminderCenter: React.FC<Props> = ({
  open,
  reminders,
  soundEnabled,
  browserNotifStatus,
  onClose,
  onRestockProduct,
  onNavigateTab,
  onEnableBrowserNotif,
  onToggleSound,
}) => {
  const [restockId, setRestockId] = useState<string | null>(null);
  const [restockQty, setRestockQty] = useState('10');
  const [restockAsExpense, setRestockAsExpense] = useState(true);

  if (!open) return null;

  const openInlineRestock = (item: TopSellerStockReminderItem) => {
    setRestockId(item.inventoryId);
    setRestockQty(String(item.suggestedRestockQty));
    setRestockAsExpense(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-reminder-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="stock-reminder-modal-title"
                className="text-base font-bold text-slate-900 sm:text-lg"
              >
                সর্বোচ্চ বিক্রয়কৃত প্রডাক্টের স্টক রিমাইন্ডার
              </h2>
              <p className="text-xs text-slate-500">
                গত ৭ দিন ও চলতি মাসের বিক্রির ভিত্তিতে জরুরি স্টক সতর্কতা
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="রিমাইন্ডার বন্ধ করুন"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary & Controls Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-semibold tabular-nums">
            <span className="text-slate-700">মোট রিমাইন্ডার: {reminders.totalCount}টি</span>
            {reminders.outOfStockCount > 0 && (
              <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-rose-700">
                স্টক শেষ: {reminders.outOfStockCount}টি
              </span>
            )}
            {reminders.lowStockCount > 0 && (
              <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800">
                লো স্টক: {reminders.lowStockCount}টি
              </span>
            )}
            {reminders.fastMovingCount > 0 && (
              <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-indigo-700">
                দ্রুত বিক্রি: {reminders.fastMovingCount}টি
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'অ্যালার্ট শব্দ বন্ধ করুন' : 'অ্যালার্ট শব্দ চালু করুন'}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 hover:bg-slate-100"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>শব্দ চালু</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                  <span>শব্দ বন্ধ</span>
                </>
              )}
            </button>

            {browserNotifStatus === 'default' && (
              <button
                type="button"
                onClick={onEnableBrowserNotif}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>ব্রাউজার নোটিফিকেশন চালু</span>
              </button>
            )}
            {browserNotifStatus === 'granted' && (
              <span className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>ব্রাউজার অ্যালার্ট সক্রিয়</span>
              </span>
            )}
            {browserNotifStatus === 'denied' && (
              <span className="text-[11px] font-medium text-slate-500">
                ব্রাউজার নোটিফিকেশন ব্লক করা আছে
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {reminders.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50/50 px-6 py-10 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-600" />
              <p className="mt-3 text-sm font-bold text-slate-900">
                সব জনপ্রিয় পণ্যের পর্যাপ্ত স্টক রয়েছে
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-600">
                গত ৭ দিন ও চলতি মাসে বিক্রি হওয়া কোনো প্রডাক্টই এখন স্টক-আউট বা দ্রুত ফুরিয়ে যাওয়ার ঝুঁকিতে নেই।
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reminders.items.map((item) => {
                const meta = SEVERITY_META[item.severity];
                const isRestocking = restockId === item.inventoryId;
                return (
                  <div
                    key={item.inventoryId}
                    className={`rounded-2xl border p-4 transition-colors ${meta.cardClass}`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                            <Flame className="h-3 w-3 text-amber-400" />
                            <span>বিক্রি #{item.salesRank}</span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            {item.severity === 'fast_moving' ? (
                              <TrendingUp className="h-3 w-3" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            <span>{meta.label}</span>
                          </span>
                          <span className="text-xs font-medium text-slate-500">{item.category}</span>
                        </div>

                        <h3 className="mt-2 text-sm font-bold text-slate-900 sm:text-base">
                          {item.name}
                        </h3>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-700 tabular-nums">
                          <span>
                            বর্তমান স্টক:{' '}
                            <strong
                              className={
                                item.stock <= 0
                                  ? 'text-rose-700'
                                  : item.stock <= item.lowStockAlert
                                    ? 'text-amber-800'
                                    : 'text-indigo-700'
                              }
                            >
                              {item.stock} পিস
                            </strong>{' '}
                            (সীমা: {item.lowStockAlert})
                          </span>
                          <span className="text-slate-400">·</span>
                          <span>গত ৭ দিনে বিক্রি: {item.sold7Days} পিস</span>
                          <span className="text-slate-400">·</span>
                          <span>চলতি মাস: {item.soldMonth} পিস</span>
                          {item.estimatedDaysLeft !== null && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span className="font-semibold text-slate-900">
                                {item.stock <= 0
                                  ? 'এখনই রিস্টক জরুরি'
                                  : `আনুমানিক চলবে: ~${item.estimatedDaysLeft} দিন`}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {!isRestocking && (
                        <button
                          type="button"
                          onClick={() => openInlineRestock(item)}
                          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <Package className="h-3.5 w-3.5" />
                          <span>+ স্টক নিন (প্রস্তাব: {item.suggestedRestockQty})</span>
                        </button>
                      )}
                    </div>

                    {isRestocking && (
                      <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            value={restockQty}
                            onChange={(e) => setRestockQty(e.target.value)}
                            aria-label={`${item.name} রিস্টক পরিমাণ`}
                            className="min-h-[40px] w-24 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-sm font-semibold tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const qty = Math.floor(Number(restockQty) || 0);
                              if (qty > 0) {
                                onRestockProduct(item.inventoryId, qty, restockAsExpense);
                                setRestockId(null);
                              }
                            }}
                            className="min-h-[40px] flex-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500"
                          >
                            স্টক যোগ করুন (+{Math.max(1, Math.floor(Number(restockQty) || 0))} পিস)
                          </button>
                          <button
                            type="button"
                            onClick={() => setRestockId(null)}
                            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            বাতিল
                          </button>
                        </div>
                        <label className="flex items-center gap-2 text-xs text-slate-600">
                          <input
                            type="checkbox"
                            checked={restockAsExpense}
                            onChange={(e) => setRestockAsExpense(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                          />
                          <span>
                            ক্রয়মূল্য দৈনিক খরচ হিসেবে লিখুন (প্রতি পিস ৳{' '}
                            {item.purchasePrice.toLocaleString('en-US')})
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateTab('reports');
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <BarChart3 className="h-4 w-4 text-emerald-600" />
            <span>সব রিপোর্ট দেখুন</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateTab('inventory');
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Package className="h-4 w-4" />
              <span>ইনভেন্টরি পেজে যান</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
