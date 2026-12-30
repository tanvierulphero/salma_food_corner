import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Plus, ReceiptText, Trash2, X } from 'lucide-react';
import { AmountCalcInput } from '../AmountCalcInput';
import { DateInputDMY } from '../DateInputDMY';
import { parseAmountValue } from '../../utils/mathInput';
import type { InventoryItem } from '../../utils/documentComputerLedger';
import {
  calculatePurchaseTotals,
  validatePurchaseInput,
  type PurchaseLineInput,
} from '../../utils/documentComputerPurchase';

interface DraftLine {
  key: string;
  inventoryId: string;
  name: string;
  quantity: string;
  unitPrice: string;
}

export interface PurchaseFormSubmitPayload {
  supplierName: string;
  supplierPhone?: string;
  invoiceNo?: string;
  date: string;
  items: PurchaseLineInput[];
  paidAmount: number;
  updateStock: boolean;
  updateUnitCost: boolean;
  logCashExpense: boolean;
  note?: string;
}

interface Props {
  isOpen: boolean;
  todayStr: string;
  inventory: InventoryItem[];
  supplierSuggestions: string[];
  onClose: () => void;
  onSubmit: (payload: PurchaseFormSubmitPayload) => boolean;
}

function makeEmptyRow(index: number): DraftLine {
  return {
    key: `row-${Date.now()}-${index}`,
    inventoryId: '',
    name: '',
    quantity: '1',
    unitPrice: '',
  };
}

export const DocumentComputerPurchaseModal: React.FC<Props> = ({
  isOpen,
  todayStr,
  inventory,
  supplierSuggestions,
  onClose,
  onSubmit,
}) => {
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [date, setDate] = useState(todayStr);
  const [rows, setRows] = useState<DraftLine[]>(() => [makeEmptyRow(0)]);
  const [paidInput, setPaidInput] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [updateStock, setUpdateStock] = useState(true);
  const [updateUnitCost, setUpdateUnitCost] = useState(true);
  const [logCashExpense, setLogCashExpense] = useState(true);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSupplierName('');
      setSupplierPhone('');
      setInvoiceNo('');
      setDate(todayStr);
      setRows([makeEmptyRow(0)]);
      setPaidInput('');
      setPaidTouched(false);
      setUpdateStock(true);
      setUpdateUnitCost(true);
      setLogCashExpense(true);
      setNote('');
      setError('');
    }
  }, [isOpen, todayStr]);

  const parsedItems = useMemo<PurchaseLineInput[]>(() => {
    return rows.map((row) => {
      const matched = row.inventoryId
        ? inventory.find((p) => p.id === row.inventoryId)
        : undefined;
      return {
        inventoryId: row.inventoryId || undefined,
        name: row.inventoryId && matched ? matched.name : row.name,
        category: matched?.category,
        quantity: Math.floor(Number(row.quantity) || 0),
        unitPrice: row.unitPrice.trim() ? parseAmountValue(row.unitPrice) : 0,
      };
    });
  }, [rows, inventory]);

  const totalsPreview = useMemo(() => {
    const subtotal = calculatePurchaseTotals(parsedItems, 0).totalAmount;
    const paidValue = paidTouched
      ? paidInput.trim()
        ? parseAmountValue(paidInput)
        : 0
      : subtotal;
    return {
      subtotal,
      ...calculatePurchaseTotals(parsedItems, paidValue),
      rawPaid: paidValue,
    };
  }, [parsedItems, paidInput, paidTouched]);

  const hasLinkedInventoryItem = useMemo(
    () => rows.some((row) => Boolean(row.inventoryId)),
    [rows]
  );

  if (!isOpen) return null;

  const handleSelectInventory = (rowKey: string, invId: string) => {
    const matched = inventory.find((p) => p.id === invId);
    setRows((prev) =>
      prev.map((r) => {
        if (r.key !== rowKey) return r;
        if (!invId || !matched) {
          return { ...r, inventoryId: '', name: '' };
        }
        return {
          ...r,
          inventoryId: matched.id,
          name: matched.name,
          unitPrice: matched.purchasePrice > 0 ? String(matched.purchasePrice) : r.unitPrice,
        };
      })
    );
    setError('');
  };

  const handleRowChange = (rowKey: string, field: 'name' | 'quantity' | 'unitPrice', val: string) => {
    setRows((prev) =>
      prev.map((r) => (r.key === rowKey ? { ...r, [field]: val } : r))
    );
    setError('');
  };

  const handleAddRow = () => {
    setRows((prev) => [...prev, makeEmptyRow(prev.length)]);
  };

  const handleRemoveRow = (rowKey: string) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.key !== rowKey)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawPaid = paidTouched
      ? paidInput.trim()
        ? parseAmountValue(paidInput)
        : 0
      : totalsPreview.subtotal;

    if (Number.isNaN(rawPaid)) {
      setError('পরিশোধিত টাকার পরিমাণ সঠিক নয়।');
      return;
    }

    const validation = validatePurchaseInput({
      supplierName,
      date,
      items: parsedItems,
      paidAmount: rawPaid,
    });

    if (!validation.ok) {
      setError(validation.error || 'তথ্য সঠিকভাবে পূরণ করুন।');
      return;
    }

    const saved = onSubmit({
      supplierName,
      supplierPhone,
      invoiceNo,
      date,
      items: parsedItems,
      paidAmount: rawPaid,
      updateStock: hasLinkedInventoryItem && updateStock,
      updateUnitCost: hasLinkedInventoryItem && updateUnitCost,
      logCashExpense: rawPaid > 0 && logCashExpense,
      note,
    });

    if (saved) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="purchase-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ReceiptText className="h-5 w-5" />
            </span>
            <div>
              <h3 id="purchase-modal-title" className="text-base font-bold text-slate-900">
                নতুন ক্রয় এন্ট্রি (Purchase Bill)
              </h3>
              <p className="text-xs text-slate-500">
                সাপ্লায়ারের বিল, নগদ ও বাকি একসাথে হিসাব রাখুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ক্রয় ফর্ম বন্ধ করুন"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          id="purchase-entry-form"
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="purchase-supplier" className="block text-xs font-semibold text-slate-700">
                সাপ্লায়ার / দোকানের নাম *
              </label>
              <input
                id="purchase-supplier"
                type="text"
                list="purchase-supplier-list"
                value={supplierName}
                onChange={(e) => {
                  setSupplierName(e.target.value);
                  setError('');
                }}
                placeholder="যেমন: রহমান ট্রেডার্স"
                required
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
              {supplierSuggestions.length > 0 && (
                <datalist id="purchase-supplier-list">
                  {supplierSuggestions.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label htmlFor="purchase-phone" className="block text-xs font-semibold text-slate-700">
                ফোন নম্বর (ঐচ্ছিক)
              </label>
              <input
                id="purchase-phone"
                type="tel"
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="purchase-invoice" className="block text-xs font-semibold text-slate-700">
                ইনভয়েস / মেমো নম্বর (ঐচ্ছিক)
              </label>
              <input
                id="purchase-invoice"
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="যেমন: INV-204"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="purchase-date" className="block text-xs font-semibold text-slate-700">
                ক্রয়ের তারিখ *
              </label>
              <div className="mt-1">
                <DateInputDMY
                  id="purchase-date"
                  value={date}
                  onValueChange={setDate}
                  required
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">কেনা পণ্যের তালিকা</span>
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-emerald-700 border border-emerald-200 hover:bg-emerald-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>আরো পণ্য যোগ</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {rows.map((row, idx) => {
                const qtyNum = Math.floor(Number(row.quantity) || 0);
                const priceNum = row.unitPrice.trim() ? parseAmountValue(row.unitPrice) : 0;
                const lineTotal =
                  qtyNum > 0 && Number.isFinite(priceNum) && priceNum >= 0
                    ? Math.round(qtyNum * priceNum * 100) / 100
                    : 0;

                return (
                  <div
                    key={row.key}
                    className="space-y-2 rounded-xl border border-slate-200 bg-white p-3"
                  >
                    {inventory.length > 0 ? (
                      <>
                        <div className="flex items-center gap-2">
                          <select
                            value={row.inventoryId}
                            onChange={(e) => handleSelectInventory(row.key, e.target.value)}
                            aria-label={`সারি ${idx + 1} পণ্য নির্বাচন`}
                            className="min-h-[40px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                          >
                            <option value="">-- কাস্টম / তালিকা বহির্ভূত পণ্য --</option>
                            {inventory.map((prod) => (
                              <option key={prod.id} value={prod.id}>
                                {prod.name} (স্টক: {prod.stock})
                              </option>
                            ))}
                          </select>

                          {rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.key)}
                              aria-label={`সারি ${idx + 1} বাদ দিন`}
                              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        {!row.inventoryId && (
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) => handleRowChange(row.key, 'name', e.target.value)}
                            placeholder="পণ্যের নাম লিখুন (যেমন: A4 পেপার রিম)"
                            aria-label={`সারি ${idx + 1} পণ্যের নাম`}
                            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                          />
                        )}
                      </>
                    ) : (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => handleRowChange(row.key, 'name', e.target.value)}
                          placeholder="পণ্যের নাম লিখুন (যেমন: A4 পেপার রিম)"
                          aria-label={`সারি ${idx + 1} পণ্যের নাম`}
                          className="min-h-[40px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                        />
                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.key)}
                            aria-label={`সারি ${idx + 1} বাদ দিন`}
                            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500">পরিমাণ</label>
                        <input
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={(e) => handleRowChange(row.key, 'quantity', e.target.value)}
                          aria-label={`সারি ${idx + 1} পরিমাণ`}
                          className="mt-0.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500">
                          দর (৳/পিস)
                        </label>
                        <div className="mt-0.5">
                          <AmountCalcInput
                            value={row.unitPrice}
                            onValueChange={(val) => handleRowChange(row.key, 'unitPrice', val)}
                            aria-label={`সারি ${idx + 1} ক্রয়মূল্য`}
                            placeholder="0"
                            min={0}
                            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500">মোট (৳)</label>
                        <div className="mt-0.5 flex min-h-[40px] items-center justify-end rounded-lg bg-slate-50 px-2.5 text-sm font-bold text-slate-900 tabular-nums">
                          ৳ {lineTotal.toLocaleString('en-US')}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Totals & Payment */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-700">
                মোট বিল ({totalsPreview.totalQty} পিস)
              </span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                ৳ {totalsPreview.subtotal.toLocaleString('en-US')}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="purchase-paid" className="text-xs font-semibold text-slate-700">
                    নগদ পরিশোধ (৳)
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPaidTouched(true);
                        setPaidInput(String(totalsPreview.subtotal));
                        setError('');
                      }}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      সম্পূর্ণ নগদ
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPaidTouched(true);
                        setPaidInput('0');
                        setError('');
                      }}
                      className="text-[11px] font-semibold text-amber-700 hover:underline"
                    >
                      সম্পূর্ণ বাকি
                    </button>
                  </div>
                </div>
                <div className="mt-1">
                  <AmountCalcInput
                    id="purchase-paid"
                    value={paidTouched ? paidInput : totalsPreview.subtotal > 0 ? String(totalsPreview.subtotal) : ''}
                    onValueChange={(val) => {
                      setPaidTouched(true);
                      setPaidInput(val);
                      setError('');
                    }}
                    min={0}
                    placeholder="0"
                    className="min-h-[42px] w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">বাকি থাকবে (৳)</span>
                <div
                  className={`mt-1 flex min-h-[42px] items-center justify-between rounded-xl border px-3 text-sm font-bold tabular-nums ${
                    totalsPreview.dueAmount > 0
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-white text-emerald-700'
                  }`}
                >
                  <span>৳ {totalsPreview.dueAmount.toLocaleString('en-US')}</span>
                  <span className="text-[11px] font-semibold">
                    {totalsPreview.dueAmount > 0
                      ? totalsPreview.paidAmount > 0
                        ? 'আংশিক বাকি'
                        : 'সম্পূর্ণ বাকি'
                      : 'পরিশোধিত'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Sync Options */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700">
            <label
              className={`flex items-center gap-2 ${
                hasLinkedInventoryItem ? 'cursor-pointer' : 'cursor-not-allowed opacity-55'
              }`}
            >
              <input
                type="checkbox"
                checked={updateStock}
                disabled={!hasLinkedInventoryItem}
                onChange={(e) => setUpdateStock(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span>ইনভেন্টরি স্টক অটোমেটিক বাড়ান</span>
            </label>

            <label
              className={`flex items-center gap-2 ${
                hasLinkedInventoryItem ? 'cursor-pointer' : 'cursor-not-allowed opacity-55'
              }`}
            >
              <input
                type="checkbox"
                checked={updateUnitCost}
                disabled={!hasLinkedInventoryItem}
                onChange={(e) => setUpdateUnitCost(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span>পণ্যের নতুন ক্রয়মূল্য আপডেট করুন</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={logCashExpense}
                onChange={(e) => setLogCashExpense(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span>নগদ পরিশোধিত টাকা আয়-খরচে (ক্যাশ খরচ) লিখুন</span>
            </label>
          </div>

          <div>
            <label htmlFor="purchase-note" className="block text-xs font-semibold text-slate-700">
              নোট / মন্তব্য (ঐচ্ছিক)
            </label>
            <input
              id="purchase-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="যেমন: পরিবহন খরচসহ, পরের সপ্তাহে বাকি পরিশোধ"
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

        </form>

        {/* Sticky Modal Footer */}
        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            বাতিল
          </button>
          <button
            type="submit"
            form="purchase-entry-form"
            className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            ক্রয় সংরক্ষণ করুন
          </button>
        </div>
      </div>
    </div>
  );
};
