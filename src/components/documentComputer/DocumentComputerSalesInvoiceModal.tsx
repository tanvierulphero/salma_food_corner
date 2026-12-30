import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Plus, Receipt, Trash2, X } from 'lucide-react';
import { AmountCalcInput } from '../AmountCalcInput';
import { DateInputDMY } from '../DateInputDMY';
import { parseAmountValue } from '../../utils/mathInput';
import type { BakiRecord, InventoryItem } from '../../utils/documentComputerLedger';
import {
  calculateInvoiceTotals,
  validateSalesInvoiceInput,
  type InvoiceItemSource,
  type SalesInvoiceLineInput,
} from '../../utils/documentComputerInvoice';

interface DraftInvoiceRow {
  key: string;
  source: InvoiceItemSource;
  inventoryId: string;
  name: string;
  quantity: string;
  unitPrice: string;
}

export interface SalesInvoiceSubmitPayload {
  invoiceNo: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  bakiCustomerId?: string;
  date: string;
  items: SalesInvoiceLineInput[];
  discount: number;
  paidAmount: number;
  deductStock: boolean;
  logIncome: boolean;
  syncToBaki: boolean;
  note?: string;
}

interface Props {
  isOpen: boolean;
  todayStr: string;
  defaultInvoiceNo: string;
  inventory: InventoryItem[];
  bakiRecords: BakiRecord[];
  pastCustomers: Array<{ name: string; phone?: string; address?: string }>;
  onClose: () => void;
  onSubmit: (payload: SalesInvoiceSubmitPayload) => boolean;
}

function makeEmptyRow(index: number, hasInventory: boolean): DraftInvoiceRow {
  return {
    key: `invrow-${Date.now()}-${index}`,
    source: hasInventory ? 'inventory' : 'custom_service',
    inventoryId: '',
    name: '',
    quantity: '1',
    unitPrice: '',
  };
}

export const DocumentComputerSalesInvoiceModal: React.FC<Props> = ({
  isOpen,
  todayStr,
  defaultInvoiceNo,
  inventory,
  bakiRecords,
  pastCustomers,
  onClose,
  onSubmit,
}) => {
  const [invoiceNo, setInvoiceNo] = useState(defaultInvoiceNo);
  const [date, setDate] = useState(todayStr);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [selectedBakiId, setSelectedBakiId] = useState('');
  const [rows, setRows] = useState<DraftInvoiceRow[]>(() => [makeEmptyRow(0, inventory.length > 0)]);
  const [discountInput, setDiscountInput] = useState('');
  const [paidInput, setPaidInput] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [deductStock, setDeductStock] = useState(true);
  const [logIncome, setLogIncome] = useState(true);
  const [syncToBaki, setSyncToBaki] = useState(true);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setInvoiceNo(defaultInvoiceNo);
      setDate(todayStr);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      setSelectedBakiId('');
      setRows([makeEmptyRow(0, inventory.length > 0)]);
      setDiscountInput('');
      setPaidInput('');
      setPaidTouched(false);
      setDeductStock(true);
      setLogIncome(true);
      setSyncToBaki(true);
      setNote('');
      setError('');
    }
  }, [isOpen, defaultInvoiceNo, todayStr, inventory.length]);

  const customerLookup = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ name: string; phone?: string; address?: string; bakiId?: string }> = [];
    for (const b of bakiRecords) {
      const name = b.customerName.trim();
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        list.push({ name, phone: b.phone, address: b.address, bakiId: b.id });
      }
    }
    for (const p of pastCustomers) {
      const name = p.name.trim();
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        list.push({ name, phone: p.phone, address: p.address });
      }
    }
    return list;
  }, [bakiRecords, pastCustomers]);

  const parsedItems = useMemo<SalesInvoiceLineInput[]>(() => {
    return rows.map((row) => {
      const matched =
        row.source === 'inventory' && row.inventoryId
          ? inventory.find((p) => p.id === row.inventoryId)
          : undefined;
      return {
        source: row.source,
        inventoryId: matched?.id,
        name: matched ? matched.name : row.name,
        quantity: Math.floor(Number(row.quantity) || 0),
        unitPrice: row.unitPrice.trim() ? parseAmountValue(row.unitPrice) : 0,
        unitCost: matched ? matched.purchasePrice : 0,
      };
    });
  }, [rows, inventory]);

  const discountVal = useMemo(() => {
    if (!discountInput.trim()) return 0;
    const v = parseAmountValue(discountInput);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  }, [discountInput]);

  const totalsPreview = useMemo(() => {
    const base = calculateInvoiceTotals(parsedItems, discountVal, 0);
    const paidVal = paidTouched
      ? paidInput.trim()
        ? parseAmountValue(paidInput)
        : 0
      : base.totalAmount;
    return calculateInvoiceTotals(parsedItems, discountVal, paidVal);
  }, [parsedItems, discountVal, paidInput, paidTouched]);

  const hasInventoryRow = useMemo(
    () => rows.some((r) => r.source === 'inventory' && Boolean(r.inventoryId)),
    [rows]
  );

  if (!isOpen) return null;

  const handleCustomerNameChange = (val: string) => {
    setCustomerName(val);
    setError('');
    const matched = customerLookup.find(
      (c) => c.name.toLowerCase() === val.trim().toLowerCase()
    );
    if (matched) {
      setSelectedBakiId(matched.bakiId || '');
      if (!customerPhone && matched.phone) setCustomerPhone(matched.phone);
      if (!customerAddress && matched.address) setCustomerAddress(matched.address);
    } else {
      setSelectedBakiId('');
    }
  };

  const handleRowSourceChange = (rowKey: string, nextSource: InvoiceItemSource) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.key !== rowKey) return r;
        return {
          ...r,
          source: nextSource,
          inventoryId: nextSource === 'inventory' ? r.inventoryId : '',
          name: nextSource === 'inventory' ? '' : r.name,
          unitPrice: nextSource === 'inventory' && !r.inventoryId ? '' : r.unitPrice,
        };
      })
    );
    setError('');
  };

  const handleSelectInventory = (rowKey: string, invId: string) => {
    const matched = inventory.find((p) => p.id === invId);
    setRows((prev) =>
      prev.map((r) => {
        if (r.key !== rowKey) return r;
        if (!matched) {
          return { ...r, inventoryId: '', name: '', unitPrice: '' };
        }
        return {
          ...r,
          inventoryId: matched.id,
          name: matched.name,
          unitPrice: String(matched.sellingPrice),
        };
      })
    );
    setError('');
  };

  const handleRowField = (rowKey: string, field: 'name' | 'quantity' | 'unitPrice', val: string) => {
    setRows((prev) => prev.map((r) => (r.key === rowKey ? { ...r, [field]: val } : r)));
    setError('');
  };

  const handleAddRow = (source: InvoiceItemSource) => {
    setRows((prev) => [
      ...prev,
      {
        key: `invrow-${Date.now()}-${prev.length}`,
        source,
        inventoryId: '',
        name: '',
        quantity: '1',
        unitPrice: '',
      },
    ]);
  };

  const handleRemoveRow = (rowKey: string) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.key !== rowKey)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawDiscount = discountInput.trim() ? parseAmountValue(discountInput) : 0;
    const rawPaid = paidTouched
      ? paidInput.trim()
        ? parseAmountValue(paidInput)
        : 0
      : totalsPreview.totalAmount;

    if (Number.isNaN(rawDiscount) || Number.isNaN(rawPaid)) {
      setError('ডিসকাউন্ট বা পরিশোধের সংখ্যাটি সঠিক নয়।');
      return;
    }

    const validation = validateSalesInvoiceInput({
      customerName,
      date,
      items: parsedItems,
      discount: rawDiscount,
      paidAmount: rawPaid,
      inventory,
      deductStock: hasInventoryRow && deductStock,
    });

    if (!validation.ok) {
      setError(validation.error || 'ইনভয়েসের তথ্য সঠিকভাবে পূরণ করুন।');
      return;
    }

    const dueAfter = Math.max(0, totalsPreview.totalAmount - rawPaid);
    const saved = onSubmit({
      invoiceNo: invoiceNo.trim() || defaultInvoiceNo,
      customerName,
      customerPhone,
      customerAddress,
      bakiCustomerId: selectedBakiId || undefined,
      date,
      items: parsedItems,
      discount: rawDiscount,
      paidAmount: rawPaid,
      deductStock: hasInventoryRow && deductStock,
      logIncome: logIncome && rawPaid > 0,
      syncToBaki: syncToBaki && dueAfter > 0,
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
      aria-labelledby="sales-invoice-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Receipt className="h-5 w-5" />
            </span>
            <div>
              <h3 id="sales-invoice-modal-title" className="text-base font-bold text-slate-900">
                নতুন সেলস ইনভয়েস / ক্যাশ মেমো
              </h3>
              <p className="text-xs text-slate-500">
                ইনভেন্টরির পণ্য ও কাস্টম সার্ভিস একই বিলে যোগ করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ইনভয়েস ফর্ম বন্ধ করুন"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form
          id="sales-invoice-form"
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="inv-no" className="block text-xs font-semibold text-slate-700">
                ইনভয়েস নম্বর
              </label>
              <input
                id="inv-no"
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="INV-001"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="inv-date" className="block text-xs font-semibold text-slate-700">
                তারিখ *
              </label>
              <div className="mt-1">
                <DateInputDMY
                  id="inv-date"
                  value={date}
                  onValueChange={setDate}
                  required
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="inv-customer" className="block text-xs font-semibold text-slate-700">
                কাস্টমারের নাম *
              </label>
              <input
                id="inv-customer"
                type="text"
                list="inv-customer-list"
                value={customerName}
                onChange={(e) => handleCustomerNameChange(e.target.value)}
                placeholder="যেমন: মো. হাসান বা Walk-in Customer"
                required
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
              {customerLookup.length > 0 && (
                <datalist id="inv-customer-list">
                  {customerLookup.map((c) => (
                    <option key={c.name} value={c.name} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label htmlFor="inv-phone" className="block text-xs font-semibold text-slate-700">
                ফোন নম্বর (ঐচ্ছিক)
              </label>
              <input
                id="inv-phone"
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="inv-address" className="block text-xs font-semibold text-slate-700">
                ঠিকানা (ঐচ্ছিক)
              </label>
              <input
                id="inv-address"
                type="text"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="কাস্টমারের ঠিকানা (মেমোতে দেখাবে)"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Hybrid Line Items */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">পণ্য ও সার্ভিস তালিকা</span>
              <div className="flex flex-wrap gap-1.5">
                {inventory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleAddRow('inventory')}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>স্টক পণ্য</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleAddRow('custom_service')}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>কাস্টম সার্ভিস/পণ্য</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {rows.map((row, idx) => {
                const qtyNum = Math.floor(Number(row.quantity) || 0);
                const priceNum = row.unitPrice.trim() ? parseAmountValue(row.unitPrice) : 0;
                const lineTotal =
                  qtyNum > 0 && Number.isFinite(priceNum) && priceNum >= 0
                    ? Math.round(qtyNum * priceNum * 100) / 100
                    : 0;
                const matchedProd =
                  row.source === 'inventory' && row.inventoryId
                    ? inventory.find((p) => p.id === row.inventoryId)
                    : undefined;

                return (
                  <div
                    key={row.key}
                    className="space-y-2 rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
                        {inventory.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleRowSourceChange(row.key, 'inventory')}
                            className={`rounded-md px-2.5 py-1 transition-colors ${
                              row.source === 'inventory'
                                ? 'bg-white text-emerald-700 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            ইনভেন্টরি
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRowSourceChange(row.key, 'custom_service')}
                          className={`rounded-md px-2.5 py-1 transition-colors ${
                            row.source === 'custom_service'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          সার্ভিস
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRowSourceChange(row.key, 'custom_product')}
                          className={`rounded-md px-2.5 py-1 transition-colors ${
                            row.source === 'custom_product'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          কাস্টম পণ্য
                        </button>
                      </div>

                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.key)}
                          aria-label={`সারি ${idx + 1} বাদ দিন`}
                          className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {row.source === 'inventory' ? (
                      <div>
                        <select
                          value={row.inventoryId}
                          onChange={(e) => handleSelectInventory(row.key, e.target.value)}
                          aria-label={`সারি ${idx + 1} স্টক পণ্য নির্বাচন`}
                          className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                        >
                          <option value="">-- ইনভেন্টরি থেকে পণ্য বাছাই করুন --</option>
                          {inventory.map((prod) => (
                            <option key={prod.id} value={prod.id}>
                              {prod.name} (স্টক: {prod.stock} · ৳{prod.sellingPrice})
                            </option>
                          ))}
                        </select>
                        {matchedProd && matchedProd.stock <= 0 && (
                          <p className="mt-1 text-[11px] font-semibold text-rose-600">
                            এই পণ্যের স্টক বর্তমানে ০।
                          </p>
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) => handleRowField(row.key, 'name', e.target.value)}
                        placeholder={
                          row.source === 'custom_service'
                            ? 'সার্ভিসের নাম (যেমন: রঙিন প্রিন্ট / ফটোকপি / ল্যামিনেটিং)'
                            : 'পণ্যের নাম লিখুন (যেমন: পেন ড্রাইভ 32GB)'
                        }
                        aria-label={`সারি ${idx + 1} নাম`}
                        className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                      />
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500">পরিমাণ</label>
                        <input
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={(e) => handleRowField(row.key, 'quantity', e.target.value)}
                          aria-label={`সারি ${idx + 1} পরিমাণ`}
                          className="mt-0.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500">দর (৳)</label>
                        <div className="mt-0.5">
                          <AmountCalcInput
                            value={row.unitPrice}
                            onValueChange={(val) => handleRowField(row.key, 'unitPrice', val)}
                            aria-label={`সারি ${idx + 1} দর`}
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

          {/* Totals, Discount & Payment */}
          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inv-discount" className="block text-xs font-semibold text-slate-700">
                  ডিসকাউন্ট / ছাড় (৳)
                </label>
                <div className="mt-1">
                  <AmountCalcInput
                    id="inv-discount"
                    value={discountInput}
                    onValueChange={(val) => {
                      setDiscountInput(val);
                      setError('');
                    }}
                    min={0}
                    placeholder="0"
                    className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="flex flex-col justify-center rounded-xl bg-white/80 px-3 py-2 text-right">
                <span className="text-[11px] text-slate-500">
                  সাবটোটাল: ৳ {totalsPreview.subtotal.toLocaleString('en-US')} ({totalsPreview.totalQty} পিস)
                </span>
                <span className="text-lg font-bold text-slate-900 tabular-nums">
                  সর্বমোট: ৳ {totalsPreview.totalAmount.toLocaleString('en-US')}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="inv-paid" className="text-xs font-semibold text-slate-700">
                    নগদ জমা (৳)
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPaidTouched(true);
                        setPaidInput(String(totalsPreview.totalAmount));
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
                    id="inv-paid"
                    value={
                      paidTouched
                        ? paidInput
                        : totalsPreview.totalAmount > 0
                          ? String(totalsPreview.totalAmount)
                          : ''
                    }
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

          {/* Sync Checkboxes */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700">
            <label
              className={`flex items-center gap-2 ${
                hasInventoryRow ? 'cursor-pointer' : 'cursor-not-allowed opacity-55'
              }`}
            >
              <input
                type="checkbox"
                checked={deductStock}
                disabled={!hasInventoryRow}
                onChange={(e) => setDeductStock(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span>ইনভেন্টরি স্টক থেকে অটোমেটিক কমান</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={logIncome}
                onChange={(e) => setLogIncome(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span>নগদ প্রাপ্ত টাকা আয়-খরচে যোগ করুন</span>
            </label>

            <label
              className={`flex items-center gap-2 ${
                totalsPreview.dueAmount > 0 ? 'cursor-pointer' : 'cursor-not-allowed opacity-55'
              }`}
            >
              <input
                type="checkbox"
                checked={syncToBaki}
                disabled={totalsPreview.dueAmount <= 0}
                onChange={(e) => setSyncToBaki(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span>বাকি টাকা &quot;বাকি ও লোন&quot; খাতায় কাস্টমারের নামে যুক্ত করুন</span>
            </label>
          </div>

          <div>
            <label htmlFor="inv-note" className="block text-xs font-semibold text-slate-700">
              নোট / শর্তাবলী (ঐচ্ছিক)
            </label>
            <input
              id="inv-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="যেমন: ডেলিভারি চার্জ ফ্রি / ৭ দিনের ওয়ারেন্টি"
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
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

        {/* Sticky Footer */}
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
            form="sales-invoice-form"
            className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            সেভ ও প্রিন্ট প্রিভিউ
          </button>
        </div>
      </div>
    </div>
  );
};
