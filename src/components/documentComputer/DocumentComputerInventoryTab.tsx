import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Edit3,
  Flame,
  Lock,
  Megaphone,
  Package,
  Plus,
  Receipt,
  ReceiptText,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  INVENTORY_CATEGORIES,
  type BakiRecord,
  type InventoryCategory,
  type InventoryItem,
  type TopSellerStockReminderItem,
  type TopSellerStockReminderReport,
} from '../../utils/documentComputerLedger';
import {
  summarizePurchases,
  type PurchaseRecord,
} from '../../utils/documentComputerPurchase';
import {
  generateNextInvoiceNumber,
  summarizeSalesInvoices,
  type InvoicePaperSize,
  type InvoiceRotation,
  type InvoiceShopSettings,
  type SalesInvoiceRecord,
} from '../../utils/documentComputerInvoice';
import { DocumentComputerPurchaseSection } from './DocumentComputerPurchaseSection';
import {
  DocumentComputerPurchaseModal,
  type PurchaseFormSubmitPayload,
} from './DocumentComputerPurchaseModal';
import { DocumentComputerSalesInvoiceSection } from './DocumentComputerSalesInvoiceSection';
import {
  DocumentComputerSalesInvoiceModal,
  type SalesInvoiceSubmitPayload,
} from './DocumentComputerSalesInvoiceModal';
import { DocumentComputerInvoicePrintModal } from './DocumentComputerInvoicePrintModal';

interface Props {
  todayStr: string;
  inventory: InventoryItem[];
  purchases: PurchaseRecord[];
  salesInvoices: SalesInvoiceRecord[];
  bakiRecords: BakiRecord[];
  invoiceShopSettings: InvoiceShopSettings;
  soldProductIds: Set<string>;
  topSellerReminders?: TopSellerStockReminderReport;
  onAddProduct: () => void;
  onEditProduct: (item: InventoryItem) => void;
  onDeleteProduct: (id: string) => void;
  onRestockProduct: (id: string, addedQty: number, recordAsExpense: boolean) => void;
  onSellProduct: (item: InventoryItem) => void;
  onPromoteProduct?: (item: InventoryItem) => void;
  onSavePurchase: (payload: PurchaseFormSubmitPayload) => boolean;
  onPayPurchaseDue: (
    purchaseId: string,
    payload: { amount: number; date: string; note?: string; logCashExpense: boolean }
  ) => boolean;
  onDeletePurchase: (purchaseId: string) => void;
  onSaveSalesInvoice: (payload: SalesInvoiceSubmitPayload) => SalesInvoiceRecord | null;
  onPaySalesInvoiceDue: (
    invoiceId: string,
    payload: { amount: number; date: string; note?: string; logIncome: boolean }
  ) => boolean;
  onDeleteSalesInvoice: (invoiceId: string) => void;
  onUpdateInvoicePrintPrefs: (
    invoiceId: string,
    prefs: { lastRotation: InvoiceRotation; lastPaperSize: InvoicePaperSize }
  ) => void;
  onUpdateInvoiceShopSettings: (next: InvoiceShopSettings) => void;
}

export const DocumentComputerInventoryTab: React.FC<Props> = ({
  todayStr,
  inventory,
  purchases,
  salesInvoices,
  bakiRecords,
  invoiceShopSettings,
  soldProductIds,
  topSellerReminders,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onRestockProduct,
  onSellProduct,
  onPromoteProduct,
  onSavePurchase,
  onPayPurchaseDue,
  onDeletePurchase,
  onSaveSalesInvoice,
  onPaySalesInvoiceDue,
  onDeleteSalesInvoice,
  onUpdateInvoicePrintPrefs,
  onUpdateInvoiceShopSettings,
}) => {
  const [subView, setSubView] = useState<'products' | 'purchases' | 'invoices'>('products');
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [printPreviewInvoiceId, setPrintPreviewInvoiceId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'reminders' | InventoryCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [restockId, setRestockId] = useState<string | null>(null);
  const [restockQty, setRestockQty] = useState('5');
  const [restockAsExpense, setRestockAsExpense] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const reminderMap = useMemo(() => {
    const map = new Map<string, TopSellerStockReminderItem>();
    if (topSellerReminders) {
      for (const item of topSellerReminders.items) {
        map.set(item.inventoryId, item);
      }
    }
    return map;
  }, [topSellerReminders]);

  const purchaseSummary = useMemo(() => summarizePurchases(purchases), [purchases]);
  const invoiceSummary = useMemo(() => summarizeSalesInvoices(salesInvoices), [salesInvoices]);

  const nextInvoiceNo = useMemo(
    () => generateNextInvoiceNumber(salesInvoices),
    [salesInvoices]
  );

  const supplierSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const p of purchases) {
      const name = p.supplierName.trim();
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        list.push(name);
      }
    }
    return list;
  }, [purchases]);

  const pastInvoiceCustomers = useMemo(
    () =>
      salesInvoices.map((inv) => ({
        name: inv.customerName,
        phone: inv.customerPhone,
        address: inv.customerAddress,
      })),
    [salesInvoices]
  );

  const activePrintInvoice = useMemo(
    () => salesInvoices.find((i) => i.id === printPreviewInvoiceId) || null,
    [salesInvoices, printPreviewInvoiceId]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventory.filter((item) => {
      if (categoryFilter === 'reminders') {
        if (!reminderMap.has(item.id)) return false;
      } else if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
    });
  }, [inventory, categoryFilter, searchQuery, reminderMap]);

  const totals = useMemo(() => {
    let costValue = 0;
    let retailValue = 0;
    let totalUnits = 0;
    for (const item of inventory) {
      costValue += item.stock * item.purchasePrice;
      retailValue += item.stock * item.sellingPrice;
      totalUnits += item.stock;
    }
    return { costValue, retailValue, totalUnits };
  }, [inventory]);

  const handlePurchaseSubmit = (payload: PurchaseFormSubmitPayload) => {
    const ok = onSavePurchase(payload);
    if (ok) {
      setSubView('purchases');
    }
    return ok;
  };

  const handleSalesInvoiceSubmit = (payload: SalesInvoiceSubmitPayload) => {
    const created = onSaveSalesInvoice(payload);
    if (created) {
      setSubView('invoices');
      setPrintPreviewInvoiceId(created.id);
      return true;
    }
    return false;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">ইনভেন্টরি, ক্রয় ও ইনভয়েস</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            মোট পণ্য: {totals.totalUnits} পিস · ক্রয়মূল্য: ৳{' '}
            {totals.costValue.toLocaleString('en-US')} · বিক্রয়মূল্য: ৳{' '}
            {totals.retailValue.toLocaleString('en-US')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setInvoiceModalOpen(true)}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800 sm:flex-none"
          >
            <Receipt className="h-4 w-4" />
            <span className="whitespace-nowrap">ইনভয়েস তৈরি</span>
          </button>

          <button
            type="button"
            onClick={() => setPurchaseModalOpen(true)}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 sm:flex-none"
          >
            <Plus className="h-4 w-4" />
            <span className="whitespace-nowrap">ক্রয় এন্ট্রি</span>
          </button>

          <button
            type="button"
            onClick={onAddProduct}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-500 sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            <span className="whitespace-nowrap">নতুন পণ্য যোগ</span>
          </button>
        </div>
      </div>

      {/* Sub-view Switcher */}
      <div
        className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 sm:inline-flex"
        role="tablist"
        aria-label="ইনভেন্টরি বিভাগ"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'products'}
          onClick={() => setSubView('products')}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            subView === 'products'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="h-3.5 w-3.5" />
          <span>পণ্য তালিকা ({inventory.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'invoices'}
          onClick={() => setSubView('invoices')}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            subView === 'invoices'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Receipt className="h-3.5 w-3.5" />
          <span>সেলস ইনভয়েস ({salesInvoices.length})</span>
          {invoiceSummary.totalDue > 0 && (
            <span className="ml-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 tabular-nums">
              বাকি ৳{invoiceSummary.totalDue.toLocaleString('en-US')}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'purchases'}
          onClick={() => setSubView('purchases')}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            subView === 'purchases'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ReceiptText className="h-3.5 w-3.5" />
          <span>ক্রয় রেকর্ড ({purchases.length})</span>
          {purchaseSummary.totalDue > 0 && (
            <span className="ml-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 tabular-nums">
              বাকি ৳{purchaseSummary.totalDue.toLocaleString('en-US')}
            </span>
          )}
        </button>
      </div>

      {subView === 'purchases' ? (
        <DocumentComputerPurchaseSection
          todayStr={todayStr}
          purchases={purchases}
          onOpenNewPurchase={() => setPurchaseModalOpen(true)}
          onPayDue={onPayPurchaseDue}
          onDeletePurchase={onDeletePurchase}
        />
      ) : subView === 'invoices' ? (
        <DocumentComputerSalesInvoiceSection
          todayStr={todayStr}
          invoices={salesInvoices}
          onOpenNewInvoice={() => setInvoiceModalOpen(true)}
          onOpenPrintPreview={(inv) => setPrintPreviewInvoiceId(inv.id)}
          onPayDue={onPaySalesInvoiceDue}
          onDeleteInvoice={onDeleteSalesInvoice}
        />
      ) : (
        <>
          {/* Category filter + Search */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              categoryFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            সব
          </button>
          {INVENTORY_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
          {topSellerReminders && topSellerReminders.totalCount > 0 && (
            <button
              type="button"
              onClick={() => setCategoryFilter('reminders')}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                categoryFilter === 'reminders'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-amber-800 hover:bg-amber-50'
              }`}
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>স্টক রিমাইন্ডার ({topSellerReminders.totalCount})</span>
            </button>
          )}
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="পণ্যের নাম খুঁজুন..."
            aria-label="ইনভেন্টরি খুঁজুন"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Inventory Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          ইনভেন্টরিতে কোনো পণ্য পাওয়া যায়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((item) => {
            const isLow = item.stock <= item.lowStockAlert;
            const profitPerUnit = item.sellingPrice - item.purchasePrice;
            const isSold = soldProductIds.has(item.id);
            const reminder = reminderMap.get(item.id);
            const salesRank = topSellerReminders?.topSellerRankById[item.id];
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900">{item.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.category} · লাভ/পিস: ৳ {profitPerUnit.toLocaleString('en-US')}
                      </p>
                      {(reminder || (salesRank && salesRank <= 5)) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {reminder ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                reminder.severity === 'out_of_stock'
                                  ? 'border border-rose-200 bg-rose-50 text-rose-700'
                                  : reminder.severity === 'low_stock'
                                    ? 'border border-amber-200 bg-amber-50 text-amber-800'
                                    : 'border border-indigo-200 bg-indigo-50 text-indigo-700'
                              }`}
                            >
                              <BellRing className="h-3 w-3" />
                              <span>
                                সর্বোচ্চ বিক্রি #{reminder.salesRank} ·{' '}
                                {reminder.severity === 'out_of_stock'
                                  ? 'স্টক শেষ'
                                  : reminder.severity === 'low_stock'
                                    ? 'দ্রুত স্টক নিন'
                                    : `৭ দিনে বিক্রি ${reminder.sold7Days}`}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              <Flame className="h-3 w-3" />
                              <span>সর্বোচ্চ বিক্রি #{salesRank}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditProduct(item)}
                        aria-label={`এডিট ${item.name}`}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {isSold ? (
                        <span
                          title="এই পণ্যটি বিক্রি হয়েছে, তাই ডিলিট করা যাবে না"
                          aria-label={`বিক্রয় হওয়ায় ডিলিট লক ${item.name}`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-100 px-2 text-[11px] font-semibold text-slate-600"
                        >
                          <Lock className="h-3 w-3 text-slate-500" />
                          <span>বিক্রয় হয়েছে</span>
                        </span>
                      ) : confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProduct(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[34px] rounded-lg bg-rose-600 px-2 text-xs font-semibold text-white"
                          >
                            মুছুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] rounded-lg bg-slate-100 px-2 text-xs font-semibold text-slate-700"
                          >
                            না
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`মুছুন ${item.name}`}
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                    <div>
                      <p className="text-[11px] text-slate-500">ক্রয়মূল্য</p>
                      <p className="text-sm font-semibold text-slate-800 tabular-nums">
                        ৳ {item.purchasePrice.toLocaleString('en-US')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">বিক্রয়মূল্য</p>
                      <p className="text-sm font-semibold text-emerald-700 tabular-nums">
                        ৳ {item.sellingPrice.toLocaleString('en-US')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">বর্তমান স্টক</p>
                      <p
                        className={`flex items-center justify-center gap-1 text-sm font-bold tabular-nums ${
                          isLow ? 'text-amber-700' : 'text-slate-900'
                        }`}
                      >
                        {isLow && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}
                        <span>{item.stock} পিস</span>
                      </p>
                    </div>
                  </div>
                </div>

                {restockId === item.id ? (
                  <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={restockQty}
                        onChange={(e) => setRestockQty(e.target.value)}
                        aria-label="স্টক পরিমাণ"
                        className="min-h-[40px] w-24 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const qty = Math.floor(Number(restockQty) || 0);
                          if (qty > 0) {
                            onRestockProduct(item.id, qty, restockAsExpense);
                            setRestockId(null);
                          }
                        }}
                        className="min-h-[40px] flex-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
                      >
                        স্টক যোগ করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setRestockId(null)}
                        className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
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
                      <span>ক্রয়মূল্য দৈনিক খরচ হিসেবে লিখুন</span>
                    </label>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={item.stock <= 0}
                      onClick={() => onSellProduct(item)}
                      className="flex min-h-[44px] min-w-[120px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span>বিক্রি করুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRestockId(item.id);
                        setRestockQty('5');
                      }}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Package className="h-4 w-4 text-slate-600" />
                      <span>+ স্টক</span>
                    </button>
                    {onPromoteProduct && (
                      <button
                        type="button"
                        onClick={() => onPromoteProduct(item)}
                        aria-label={`প্রমোট ${item.name}`}
                        title="কাস্টমারদের কাছে প্রমোশন পাঠান"
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <Megaphone className="h-4 w-4" />
                        <span>প্রমোট</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      <DocumentComputerPurchaseModal
        isOpen={purchaseModalOpen}
        todayStr={todayStr}
        inventory={inventory}
        supplierSuggestions={supplierSuggestions}
        onClose={() => setPurchaseModalOpen(false)}
        onSubmit={handlePurchaseSubmit}
      />

      <DocumentComputerSalesInvoiceModal
        isOpen={invoiceModalOpen}
        todayStr={todayStr}
        defaultInvoiceNo={nextInvoiceNo}
        inventory={inventory}
        bakiRecords={bakiRecords}
        pastCustomers={pastInvoiceCustomers}
        onClose={() => setInvoiceModalOpen(false)}
        onSubmit={handleSalesInvoiceSubmit}
      />

      <DocumentComputerInvoicePrintModal
        invoice={activePrintInvoice}
        shopSettings={invoiceShopSettings}
        onUpdateShopSettings={onUpdateInvoiceShopSettings}
        onUpdateInvoicePrintPrefs={onUpdateInvoicePrintPrefs}
        onClose={() => setPrintPreviewInvoiceId(null)}
      />
    </div>
  );
};
