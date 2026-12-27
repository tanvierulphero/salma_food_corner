import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Landmark,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatDateDMY, resolveTxTime } from '../../utils/dateFormatter';
import { AmountCalcInput } from '../AmountCalcInput';
import { DateInputDMY } from '../DateInputDMY';
import { parseAmountValue } from '../../utils/mathInput';
import {
  SHOP_SERVICE_TYPES,
  computeCustomerBakiAllocations,
  computeCustomerLedgerRows,
  filterBakiCustomers,
  getLoanRepaymentsWithSerial,
  getNextLoanInstallmentNumber,
  previewBakiPaymentIncome,
  type BakiCustomerStatusFilter,
  type BakiDueSource,
  type BakiRecord,
  type BakiTxType,
  type InventoryItem,
  type LoanRecord,
  type ShopServiceType,
} from '../../utils/documentComputerLedger';

export interface CustomerEntryInput {
  type: BakiTxType;
  amount: number;
  date: string;
  description: string;
  note?: string;
  dueSource?: BakiDueSource;
  serviceType?: ShopServiceType;
  totalProfit?: number;
  collectionSourceOverride?: BakiDueSource;
  collectionProfitOverride?: number;
  syncIncome?: boolean;
}

interface Props {
  todayStr: string;
  bakiRecords: BakiRecord[];
  inventory?: InventoryItem[];
  loans: LoanRecord[];
  selectedCustomerId: string | null;
  onSelectCustomer: (id: string | null) => void;
  onOpenCreateCustomer: () => void;
  onUpdateCustomer: (
    customerId: string,
    input: { customerName: string; phone?: string; address?: string; description?: string }
  ) => boolean;
  onDeleteCustomer: (customerId: string) => void;
  onAddCustomerEntry: (customerId: string, input: CustomerEntryInput) => boolean;
  onUpdateCustomerEntry: (
    customerId: string,
    entryId: string,
    input: CustomerEntryInput
  ) => boolean;
  onDeleteCustomerEntry: (customerId: string, entryId: string) => void;
  onAddLoan: () => void;
  onRepayLoan: (loanId: string, amount: number, date: string, note: string) => boolean;
  onUpdateLoanDueDate: (loanId: string, installmentDueDate: string) => void;
  onDeleteLoan: (loanId: string) => void;
}

export const DocumentComputerBakiLoanTab: React.FC<Props> = ({
  todayStr,
  bakiRecords,
  inventory = [],
  loans,
  selectedCustomerId,
  onSelectCustomer,
  onOpenCreateCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onAddCustomerEntry,
  onUpdateCustomerEntry,
  onDeleteCustomerEntry,
  onAddLoan,
  onRepayLoan,
  onUpdateLoanDueDate,
  onDeleteLoan,
}) => {
  const [subTab, setSubTab] = useState<'baki' | 'loan'>('baki');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerStatusFilter, setCustomerStatusFilter] =
    useState<BakiCustomerStatusFilter>('all');
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Selected customer entry form (inline inside customer khata)
  const [entryFormOpen, setEntryFormOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryForm, setEntryForm] = useState<{
    type: BakiTxType;
    amount: string;
    date: string;
    description: string;
    note: string;
    dueSource: BakiDueSource;
    serviceType: ShopServiceType;
    totalProfit: string;
    collectionSourceOverride: BakiDueSource;
    collectionProfitOverride: string;
    syncIncome: boolean;
  }>({
    type: 'due',
    amount: '',
    date: todayStr,
    description: '',
    note: '',
    dueSource: 'service',
    serviceType: SHOP_SERVICE_TYPES[4],
    totalProfit: '',
    collectionSourceOverride: 'general',
    collectionProfitOverride: '',
    syncIncome: true,
  });
  const [entryTypeFilter, setEntryTypeFilter] = useState<'all' | 'due' | 'payment'>('all');
  const [confirmDeleteEntryId, setConfirmDeleteEntryId] = useState<string | null>(null);

  // Customer edit & delete confirmation
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [customerEditForm, setCustomerEditForm] = useState({
    customerName: '',
    phone: '',
    address: '',
    description: '',
  });
  const [confirmDeleteCustomerId, setConfirmDeleteCustomerId] = useState<string | null>(null);

  // Loan state
  const [repayingLoanId, setRepayingLoanId] = useState<string | null>(null);
  const [repayLoanAmount, setRepayLoanAmount] = useState('');
  const [repayLoanDate, setRepayLoanDate] = useState(todayStr);
  const [repayLoanNote, setRepayLoanNote] = useState('');
  const [editingDueDateLoanId, setEditingDueDateLoanId] = useState<string | null>(null);
  const [editingDueDateValue, setEditingDueDateValue] = useState('');
  const [expandedLoanHistoryIds, setExpandedLoanHistoryIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteLoanId, setConfirmDeleteLoanId] = useState<string | null>(null);

  const filteredCustomers = useMemo(
    () => filterBakiCustomers(bakiRecords, searchQuery, customerStatusFilter),
    [bakiRecords, searchQuery, customerStatusFilter]
  );

  const activeCustomer = useMemo(() => {
    if (filteredCustomers.length === 0) return null;
    if (selectedCustomerId) {
      const found = filteredCustomers.find((r) => r.id === selectedCustomerId);
      if (found) return found;
    }
    return filteredCustomers[0] || null;
  }, [filteredCustomers, selectedCustomerId]);

  const ledgerRows = useMemo(() => {
    if (!activeCustomer) return [];
    return computeCustomerLedgerRows(activeCustomer);
  }, [activeCustomer]);

  const customerAllocations = useMemo(() => {
    if (!activeCustomer) return null;
    return computeCustomerBakiAllocations(activeCustomer, inventory);
  }, [activeCustomer, inventory]);

  const paymentIncomePreview = useMemo(() => {
    if (!activeCustomer || !entryFormOpen || entryForm.type !== 'payment') return null;
    const amt = parseAmountValue(entryForm.amount);
    const profitOverride = parseAmountValue(entryForm.collectionProfitOverride);
    return previewBakiPaymentIncome({
      customer: activeCustomer,
      inventory,
      paymentAmount: amt,
      paymentDate: entryForm.date,
      editingEntryId,
      collectionSourceOverride:
        entryForm.collectionSourceOverride !== 'general'
          ? entryForm.collectionSourceOverride
          : undefined,
      collectionProfitOverride: profitOverride,
      serviceType: entryForm.serviceType,
      syncIncome: entryForm.syncIncome,
    });
  }, [activeCustomer, entryFormOpen, entryForm, editingEntryId, inventory]);

  const filteredLedgerRows = useMemo(() => {
    if (entryTypeFilter === 'all') return ledgerRows;
    return ledgerRows.filter((row) => row.type === entryTypeFilter);
  }, [ledgerRows, entryTypeFilter]);

  const bakiTotals = useMemo(() => {
    let billed = 0;
    let collected = 0;
    let remaining = 0;
    for (const r of bakiRecords) {
      billed += r.totalAmount;
      collected += r.paidAmount;
      remaining += Math.max(0, r.totalAmount - r.paidAmount);
    }
    return { billed, collected, remaining };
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

  const openEntryForm = (type: BakiTxType, existing?: (typeof ledgerRows)[number]) => {
    if (existing) {
      setEditingEntryId(existing.id);
      const inferredSource: BakiDueSource = existing.dueSource
        ? existing.dueSource
        : existing.inventoryId || existing.totalProfit !== undefined
          ? 'product'
          : 'general';
      setEntryForm({
        type: existing.type,
        amount: String(existing.amount),
        date: existing.date,
        description: existing.description,
        note: existing.note || '',
        dueSource: inferredSource,
        serviceType: existing.serviceType || SHOP_SERVICE_TYPES[4],
        totalProfit:
          existing.totalProfit !== undefined ? String(existing.totalProfit) : '',
        collectionSourceOverride: existing.collectionSourceOverride || 'general',
        collectionProfitOverride:
          existing.collectionProfitOverride !== undefined
            ? String(existing.collectionProfitOverride)
            : '',
        syncIncome: existing.syncIncome !== false,
      });
    } else {
      setEditingEntryId(null);
      setEntryForm({
        type,
        amount: '',
        date: todayStr,
        description: '',
        note: '',
        dueSource: 'service',
        serviceType: SHOP_SERVICE_TYPES[4],
        totalProfit: '',
        collectionSourceOverride: 'general',
        collectionProfitOverride: '',
        syncIncome: true,
      });
    }
    setEntryFormOpen(true);
    setConfirmDeleteEntryId(null);
  };

  const handleEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer) return;
    const amt = parseAmountValue(entryForm.amount);
    const parsedProfit = entryForm.totalProfit.trim()
      ? parseAmountValue(entryForm.totalProfit)
      : undefined;
    const parsedOverrideProfit = entryForm.collectionProfitOverride.trim()
      ? parseAmountValue(entryForm.collectionProfitOverride)
      : undefined;

    const payload: CustomerEntryInput = {
      type: entryForm.type,
      amount: amt,
      date: entryForm.date,
      description: entryForm.description,
      note: entryForm.note,
      ...(entryForm.type === 'due'
        ? {
            dueSource: entryForm.dueSource,
            serviceType:
              entryForm.dueSource === 'service' ? entryForm.serviceType : undefined,
            totalProfit:
              entryForm.dueSource === 'product' ? parsedProfit ?? 0 : undefined,
          }
        : {
            collectionSourceOverride:
              entryForm.collectionSourceOverride !== 'general'
                ? entryForm.collectionSourceOverride
                : undefined,
            serviceType:
              entryForm.collectionSourceOverride === 'service'
                ? entryForm.serviceType
                : undefined,
            collectionProfitOverride:
              entryForm.collectionSourceOverride === 'product'
                ? parsedOverrideProfit ?? 0
                : undefined,
            syncIncome: entryForm.syncIncome,
          }),
    };

    const ok = editingEntryId
      ? onUpdateCustomerEntry(activeCustomer.id, editingEntryId, payload)
      : onAddCustomerEntry(activeCustomer.id, payload);

    if (ok) {
      setEntryFormOpen(false);
      setEditingEntryId(null);
      setEntryForm({
        type: 'due',
        amount: '',
        date: todayStr,
        description: '',
        note: '',
        dueSource: 'service',
        serviceType: SHOP_SERVICE_TYPES[4],
        totalProfit: '',
        collectionSourceOverride: 'general',
        collectionProfitOverride: '',
        syncIncome: true,
      });
    }
  };

  const startEditCustomer = () => {
    if (!activeCustomer) return;
    setCustomerEditForm({
      customerName: activeCustomer.customerName,
      phone: activeCustomer.phone || '',
      address: activeCustomer.address || '',
      description: activeCustomer.description || '',
    });
    setEditingCustomer(true);
  };

  const handleSaveCustomerEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer) return;
    if (onUpdateCustomer(activeCustomer.id, customerEditForm)) {
      setEditingCustomer(false);
    }
  };

  const activeBalance = activeCustomer ? activeCustomer.totalAmount - activeCustomer.paidAmount : 0;

  return (
    <div className="space-y-4">
      {/* Segmented Switch: Baki Khata vs Business Loans */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:w-80">
          <button
            type="button"
            onClick={() => setSubTab('baki')}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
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
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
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
            onClick={() => {
              onOpenCreateCustomer();
            }}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4" />
            <span>নতুন কাস্টমার তৈরি করুন</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onAddLoan}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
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
              <p className="text-xs text-slate-500">মোট বাকি / দিলাম</p>
              <p className="mt-1 text-base font-bold text-slate-900 tabular-nums sm:text-lg">
                ৳ {bakiTotals.billed.toLocaleString('en-US')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">মোট জমা / পেলাম</p>
              <p className="mt-1 text-base font-bold text-emerald-700 tabular-nums sm:text-lg">
                ৳ {bakiTotals.collected.toLocaleString('en-US')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">মোট পাওনা বাকি</p>
              <p className="mt-1 text-base font-bold text-amber-700 tabular-nums sm:text-lg">
                ৳ {bakiTotals.remaining.toLocaleString('en-US')}
              </p>
            </div>
          </div>

          {/* Always-visible Customer Search & Filter Toolbar */}
          <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setMobileShowDetail(false);
                }}
                placeholder="কাস্টমারের নাম, মোবাইল, ঠিকানা বা লেনদেন দিয়ে সার্চ করুন..."
                aria-label="কাস্টমার সার্চ করুন"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-9 text-sm text-slate-900 outline-none focus:border-amber-500 focus:bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="সার্চ মুছুন"
                  className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              {searchQuery.trim() && bakiRecords.length > 0 && (
                <span className="text-xs font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                  মিল: {filteredCustomers.length}জন
                </span>
              )}
              <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setCustomerStatusFilter('all');
                    setMobileShowDetail(false);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                    customerStatusFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  সব ({bakiRecords.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustomerStatusFilter('due');
                    setMobileShowDetail(false);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                    customerStatusFilter === 'due'
                      ? 'bg-white text-amber-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  বাকি আছে
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustomerStatusFilter('settled');
                    setMobileShowDetail(false);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                    customerStatusFilter === 'settled'
                      ? 'bg-white text-emerald-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  পরিশোধিত
                </button>
              </div>
            </div>
          </div>

          {bakiRecords.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                <Users className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-bold text-slate-900">
                {searchQuery.trim()
                  ? `"${searchQuery.trim()}" নামে কোনো কাস্টমার পাওয়া যায়নি`
                  : 'এখনো কোনো কাস্টমার তৈরি করা হয়নি'}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                প্রথমে একজন কাস্টমার তৈরি করুন, তারপর তার আন্ডারে বাকি বা দিলাম এবং আংশিক বা পূর্ণ জমা-পেলাম হিসাব রাখুন।
              </p>
              <button
                type="button"
                onClick={onOpenCreateCustomer}
                className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-600 px-5 text-sm font-semibold text-white hover:bg-amber-500"
              >
                <UserPlus className="h-4 w-4" />
                <span>প্রথম কাস্টমার তৈরি করুন</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
              {/* Left Panel: Customer Directory */}
              <div
                className={`space-y-3 lg:col-span-5 ${
                  mobileShowDetail && activeCustomer ? 'hidden lg:block' : 'block'
                }`}
              >
                <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">
                      সকল কাস্টমার ({filteredCustomers.length}
                      {filteredCustomers.length !== bakiRecords.length ? ` / ${bakiRecords.length}` : ''})
                    </h2>
                    {(searchQuery.trim() || customerStatusFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setCustomerStatusFilter('all');
                        }}
                        className="text-xs font-semibold text-amber-700 hover:underline"
                      >
                        সব দেখুন
                      </button>
                    )}
                  </div>

                  {filteredCustomers.length === 0 ? (
                    <div className="py-8 text-center space-y-2">
                      <p className="text-sm text-slate-500">
                        সার্চের সাথে মিলে এমন কোনো কাস্টমার পাওয়া যায়নি।
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setCustomerStatusFilter('all');
                        }}
                        className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        সার্চ রিসেট করুন
                      </button>
                    </div>
                  ) : (
                    <div className="max-h-[540px] space-y-1.5 overflow-y-auto pr-0.5">
                      {filteredCustomers.map((cust) => {
                        const bal = cust.totalAmount - cust.paidAmount;
                        const isSelected = activeCustomer?.id === cust.id;
                        const txCount = Array.isArray(cust.entries)
                          ? cust.entries.length
                          : (cust.totalAmount > 0 ? 1 : 0) + (cust.payments?.length || 0);

                        return (
                          <button
                            key={cust.id}
                            type="button"
                            onClick={() => {
                              onSelectCustomer(cust.id);
                              setMobileShowDetail(true);
                              setEntryFormOpen(false);
                              setEditingCustomer(false);
                              setConfirmDeleteCustomerId(null);
                            }}
                            className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                              isSelected
                                ? 'border-amber-500 bg-amber-50/70'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-slate-900">
                                {cust.customerName}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {cust.phone ? `${cust.phone} · ` : ''}
                                {txCount}টি লেনদেন
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              {bal > 0 ? (
                                <>
                                  <p className="text-sm font-bold text-amber-700 tabular-nums">
                                    ৳ {bal.toLocaleString('en-US')}
                                  </p>
                                  <p className="text-[11px] font-medium text-amber-700">পাওনা</p>
                                </>
                              ) : bal < 0 ? (
                                <>
                                  <p className="text-sm font-bold text-sky-700 tabular-nums">
                                    ৳ {Math.abs(bal).toLocaleString('en-US')}
                                  </p>
                                  <p className="text-[11px] font-medium text-sky-700">অগ্রিম জমা</p>
                                </>
                              ) : (
                                <p className="text-xs font-semibold text-emerald-700">পরিশোধিত</p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Panel: Selected Customer Account & Transactions */}
              <div
                className={`space-y-4 lg:col-span-7 ${
                  mobileShowDetail && activeCustomer ? 'block' : 'hidden lg:block'
                }`}
              >
                {activeCustomer && (
                  <>
                    <button
                      type="button"
                      onClick={() => setMobileShowDetail(false)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 lg:hidden"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>সকল কাস্টমার</span>
                    </button>

                    {/* Customer Profile & Balance Header */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
                      {editingCustomer ? (
                        <form onSubmit={handleSaveCustomerEdit} className="space-y-3">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900">কাস্টমারের তথ্য এডিট</h3>
                            <button
                              type="button"
                              onClick={() => setEditingCustomer(false)}
                              aria-label="এডিট বাতিল করুন"
                              className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor="edit-cust-name"
                                className="block text-xs font-semibold text-slate-700"
                              >
                                কাস্টমারের নাম
                              </label>
                              <input
                                id="edit-cust-name"
                                type="text"
                                required
                                value={customerEditForm.customerName}
                                onChange={(e) =>
                                  setCustomerEditForm((p) => ({
                                    ...p,
                                    customerName: e.target.value,
                                  }))
                                }
                                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="edit-cust-phone"
                                className="block text-xs font-semibold text-slate-700"
                              >
                                মোবাইল নম্বর
                              </label>
                              <input
                                id="edit-cust-phone"
                                type="tel"
                                value={customerEditForm.phone}
                                onChange={(e) =>
                                  setCustomerEditForm((p) => ({ ...p, phone: e.target.value }))
                                }
                                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor="edit-cust-addr"
                                className="block text-xs font-semibold text-slate-700"
                              >
                                ঠিকানা (ঐচ্ছিক)
                              </label>
                              <input
                                id="edit-cust-addr"
                                type="text"
                                value={customerEditForm.address}
                                onChange={(e) =>
                                  setCustomerEditForm((p) => ({ ...p, address: e.target.value }))
                                }
                                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="edit-cust-note"
                                className="block text-xs font-semibold text-slate-700"
                              >
                                নোট (ঐচ্ছিক)
                              </label>
                              <input
                                id="edit-cust-note"
                                type="text"
                                value={customerEditForm.description}
                                onChange={(e) =>
                                  setCustomerEditForm((p) => ({
                                    ...p,
                                    description: e.target.value,
                                  }))
                                }
                                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                              />
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              className="min-h-[40px] rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white"
                            >
                              আপডেট করুন
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCustomer(false)}
                              className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700"
                            >
                              বাতিল
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h2 className="text-lg font-bold text-slate-900">
                              {activeCustomer.customerName}
                            </h2>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              {activeCustomer.phone && (
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <Phone className="h-3.5 w-3.5" />
                                  {activeCustomer.phone}
                                </span>
                              )}
                              {activeCustomer.address && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5" />
                                  {activeCustomer.address}
                                </span>
                              )}
                              <span>যোগ: {formatDateDMY(activeCustomer.date)}</span>
                            </div>
                            {activeCustomer.description && (
                              <p className="mt-1 text-xs text-slate-600">
                                নোট: {activeCustomer.description}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={startEditCustomer}
                              aria-label={`কাস্টমার এডিট ${activeCustomer.customerName}`}
                              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {confirmDeleteCustomerId === activeCustomer.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteCustomer(activeCustomer.id);
                                    setConfirmDeleteCustomerId(null);
                                    setMobileShowDetail(false);
                                  }}
                                  className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white"
                                >
                                  মুছুন
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCustomerId(null)}
                                  className="min-h-[34px] rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700"
                                >
                                  না
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCustomerId(activeCustomer.id)}
                                aria-label={`কাস্টমার মুছুন ${activeCustomer.customerName}`}
                                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Customer Balance Strip */}
                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                        <div>
                          <p className="text-[11px] text-slate-500">মোট বাকি / দিলাম</p>
                          <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums sm:text-base">
                            ৳ {activeCustomer.totalAmount.toLocaleString('en-US')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">মোট জমা / পেলাম</p>
                          <p className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums sm:text-base">
                            ৳ {activeCustomer.paidAmount.toLocaleString('en-US')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">
                            {activeBalance < 0 ? 'অগ্রিম জমা' : 'বর্তমান পাওনা'}
                          </p>
                          <p
                            className={`mt-0.5 text-sm font-bold tabular-nums sm:text-base ${
                              activeBalance > 0
                                ? 'text-amber-700'
                                : activeBalance < 0
                                  ? 'text-sky-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            ৳ {Math.abs(activeBalance).toLocaleString('en-US')}
                          </p>
                        </div>
                      </div>

                      {/* Primary Customer Ledger Action Buttons: বাকি / দিলাম vs জমা / পেলাম */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => openEntryForm('due')}
                          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 text-sm font-semibold text-white hover:bg-amber-500"
                        >
                          <ArrowUpRight className="h-4 w-4" />
                          <span>বাকি / দিলাম</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEntryForm('payment')}
                          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-500"
                        >
                          <ArrowDownLeft className="h-4 w-4" />
                          <span>জমা / পেলাম</span>
                        </button>
                      </div>

                      {/* Inline Transaction Add / Edit Form under this Customer */}
                      {entryFormOpen && (
                        <form
                          onSubmit={handleEntrySubmit}
                          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                        >
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-bold text-slate-900">
                              {editingEntryId
                                ? 'লেনদেন এডিট করুন'
                                : `${activeCustomer.customerName} — নতুন লেনদেন`}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setEntryFormOpen(false);
                                setEditingEntryId(null);
                              }}
                              aria-label="লেনদেন ফর্ম বন্ধ করুন"
                              className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setEntryForm((p) => ({ ...p, type: 'due' }))}
                              className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
                                entryForm.type === 'due'
                                  ? 'border-amber-600 bg-amber-50 text-amber-800'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              বাকি বা দিলাম (+)
                            </button>
                            <button
                              type="button"
                              onClick={() => setEntryForm((p) => ({ ...p, type: 'payment' }))}
                              className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
                                entryForm.type === 'payment'
                                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              জমা বা পেলাম (-)
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div>
                              <div className="flex items-center justify-between">
                                <label
                                  htmlFor="cust-tx-amount"
                                  className="block text-xs font-semibold text-slate-700"
                                >
                                  টাকার পরিমাণ (৳)
                                </label>
                                {entryForm.type === 'payment' && activeBalance > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEntryForm((p) => ({
                                        ...p,
                                        amount: String(activeBalance),
                                      }))
                                    }
                                    className="text-[11px] font-semibold text-emerald-700 hover:underline"
                                  >
                                    পূর্ণ বাকি (৳ {activeBalance.toLocaleString('en-US')})
                                  </button>
                                )}
                              </div>
                              <AmountCalcInput
                                id="cust-tx-amount"
                                required
                                min={1}
                                value={entryForm.amount}
                                onValueChange={(val) => setEntryForm((p) => ({ ...p, amount: val }))}
                                placeholder={
                                  entryForm.type === 'payment'
                                    ? 'আংশিক বা পূর্ণ টাকা (যেমন: 500)'
                                    : 'টাকা লিখুন (যেমন: 1000+250)'
                                }
                                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold tabular-nums"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="cust-tx-date"
                                className="block text-xs font-semibold text-slate-700"
                              >
                                তারিখ
                              </label>
                              <DateInputDMY
                                id="cust-tx-date"
                                required
                                value={entryForm.date}
                                onValueChange={(val) =>
                                  setEntryForm((p) => ({ ...p, date: val }))
                                }
                                wrapperClassName="mt-1"
                                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor="cust-tx-desc"
                                className="block text-xs font-semibold text-slate-700"
                              >
                                বিবরণ (কি বাবদ)
                              </label>
                              <input
                                id="cust-tx-desc"
                                type="text"
                                value={entryForm.description}
                                onChange={(e) =>
                                  setEntryForm((p) => ({ ...p, description: e.target.value }))
                                }
                                placeholder={
                                  entryForm.type === 'due'
                                    ? 'যেমন: ডিসপ্লে পরিবর্তন, চার্জার, নগদ'
                                    : 'যেমন: আংশিক নগদ জমা, বিকাশ জমা'
                                }
                                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="cust-tx-note"
                                className="block text-xs font-semibold text-slate-700"
                              >
                                নোট (ঐচ্ছিক)
                              </label>
                              <input
                                id="cust-tx-note"
                                type="text"
                                value={entryForm.note}
                                onChange={(e) =>
                                  setEntryForm((p) => ({ ...p, note: e.target.value }))
                                }
                                placeholder="অতিরিক্ত তথ্য..."
                                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                              />
                            </div>
                          </div>

                          {entryForm.type === 'due' ? (
                            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
                              <span className="block text-xs font-semibold text-slate-700">
                                বাকির ধরন (আদায়ের সময় আয় নির্ধারণের জন্য)
                              </span>
                              <div className="grid grid-cols-3 gap-1.5">
                                {(
                                  [
                                    ['service', 'সার্ভিস বাকি'],
                                    ['product', 'পণ্য বাকি'],
                                    ['general', 'সাধারণ / ধার'],
                                  ] as const
                                ).map(([src, lbl]) => (
                                  <button
                                    key={src}
                                    type="button"
                                    onClick={() =>
                                      setEntryForm((p) => ({ ...p, dueSource: src }))
                                    }
                                    className={`min-h-[36px] rounded-lg border px-2 text-xs font-semibold transition-colors ${
                                      entryForm.dueSource === src
                                        ? 'border-amber-600 bg-amber-50 text-amber-800'
                                        : 'border-slate-200 bg-slate-50 text-slate-600'
                                    }`}
                                  >
                                    {lbl}
                                  </button>
                                ))}
                              </div>

                              {entryForm.dueSource === 'service' && (
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:items-center">
                                  <div>
                                    <label
                                      htmlFor="cust-due-service-type"
                                      className="block text-xs font-semibold text-slate-700"
                                    >
                                      সার্ভিসের ধরন
                                    </label>
                                    <select
                                      id="cust-due-service-type"
                                      value={entryForm.serviceType}
                                      onChange={(e) =>
                                        setEntryForm((p) => ({
                                          ...p,
                                          serviceType: e.target.value as ShopServiceType,
                                        }))
                                      }
                                      className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900"
                                    >
                                      {SHOP_SERVICE_TYPES.map((st) => (
                                        <option key={st} value={st}>
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <p className="text-[11px] text-indigo-700 bg-indigo-50 rounded-lg px-2.5 py-2">
                                    সার্ভিসের বাকি টাকা আদায় করলে সম্পূর্ণ আদায়কৃত টাকা আয় হিসেবে যোগ হবে।
                                  </p>
                                </div>
                              )}

                              {entryForm.dueSource === 'product' && (
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:items-end">
                                  <div>
                                    <label
                                      htmlFor="cust-due-profit"
                                      className="block text-xs font-semibold text-slate-700"
                                    >
                                      পণ্যের লভ্যাংশ / লাভ (৳)
                                    </label>
                                    <AmountCalcInput
                                      id="cust-due-profit"
                                      min={0}
                                      value={entryForm.totalProfit}
                                      onValueChange={(val) =>
                                        setEntryForm((p) => ({ ...p, totalProfit: val }))
                                      }
                                      placeholder="যেমন: 300 বা 1200-900"
                                      className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-sm font-bold tabular-nums"
                                    />
                                  </div>
                                  <p className="text-[11px] text-emerald-700 bg-emerald-50 rounded-lg px-2.5 py-2">
                                    পণ্যের বাকি টাকা আদায় করলে আনুপাতিক লভ্যাংশের টাকা আয় হিসেবে যোগ হবে।
                                  </p>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                              {paymentIncomePreview && paymentIncomePreview.hasUntaggedOrAdvance && (
                                <div className="space-y-2 border-b border-slate-100 pb-2.5">
                                  <p className="text-xs font-semibold text-slate-700">
                                    আদায়ের ধরন (আগের / অচিহ্নিত বাকি থেকে আদায়):
                                  </p>
                                  <div className="grid grid-cols-3 gap-1.5">
                                    {(
                                      [
                                        ['service', 'সার্ভিস বাকি'],
                                        ['product', 'পণ্য বাকি'],
                                        ['general', 'সাধারণ বাকি'],
                                      ] as const
                                    ).map(([src, lbl]) => (
                                      <button
                                        key={src}
                                        type="button"
                                        onClick={() =>
                                          setEntryForm((p) => ({
                                            ...p,
                                            collectionSourceOverride: src,
                                          }))
                                        }
                                        className={`min-h-[34px] rounded-lg border px-2 text-xs font-semibold transition-colors ${
                                          entryForm.collectionSourceOverride === src
                                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                            : 'border-slate-200 bg-slate-50 text-slate-600'
                                        }`}
                                      >
                                        {lbl}
                                      </button>
                                    ))}
                                  </div>

                                  {entryForm.collectionSourceOverride === 'service' && (
                                    <div>
                                      <label
                                        htmlFor="cust-pay-service-type"
                                        className="block text-[11px] font-semibold text-slate-700"
                                      >
                                        সার্ভিসের ধরন
                                      </label>
                                      <select
                                        id="cust-pay-service-type"
                                        value={entryForm.serviceType}
                                        onChange={(e) =>
                                          setEntryForm((p) => ({
                                            ...p,
                                            serviceType: e.target.value as ShopServiceType,
                                          }))
                                        }
                                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold"
                                      >
                                        {SHOP_SERVICE_TYPES.map((st) => (
                                          <option key={st} value={st}>
                                            {st}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  )}

                                  {entryForm.collectionSourceOverride === 'product' && (
                                    <div>
                                      <label
                                        htmlFor="cust-pay-profit-override"
                                        className="block text-[11px] font-semibold text-slate-700"
                                      >
                                        এই আদায়ে লভ্যাংশের পরিমাণ (৳)
                                      </label>
                                      <AmountCalcInput
                                        id="cust-pay-profit-override"
                                        min={0}
                                        value={entryForm.collectionProfitOverride}
                                        onValueChange={(val) =>
                                          setEntryForm((p) => ({
                                            ...p,
                                            collectionProfitOverride: val,
                                          }))
                                        }
                                        placeholder="যেমন: 300"
                                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-sm font-bold tabular-nums"
                                      />
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={entryForm.syncIncome}
                                    onChange={(e) =>
                                      setEntryForm((p) => ({
                                        ...p,
                                        syncIncome: e.target.checked,
                                      }))
                                    }
                                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                                  />
                                  <span>সার্ভিস / পণ্যের লভ্যাংশ আয়ের খাতায় যোগ করুন</span>
                                </label>

                                {paymentIncomePreview && (
                                  <span
                                    data-testid="payment-income-preview"
                                    className={`text-xs font-bold tabular-nums ${
                                      paymentIncomePreview.totalIncomeToAdd > 0
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {paymentIncomePreview.totalIncomeToAdd > 0
                                      ? `আয় যুক্ত হবে: ৳ ${paymentIncomePreview.totalIncomeToAdd.toLocaleString('en-US')}`
                                      : 'আয় যুক্ত: ৳ ০'}
                                  </span>
                                )}
                              </div>

                              {paymentIncomePreview && paymentIncomePreview.totalIncomeToAdd > 0 && (
                                <p className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 tabular-nums">
                                  {paymentIncomePreview.serviceIncome > 0 &&
                                    `সার্ভিস আয়: ৳ ${paymentIncomePreview.serviceIncome.toLocaleString('en-US')}`}
                                  {paymentIncomePreview.serviceIncome > 0 &&
                                    paymentIncomePreview.productProfit > 0 &&
                                    ' · '}
                                  {paymentIncomePreview.productProfit > 0 &&
                                    `পণ্যের লভ্যাংশ (৳ ${paymentIncomePreview.productCollected.toLocaleString('en-US')} আদায়ে): ৳ ${paymentIncomePreview.productProfit.toLocaleString('en-US')}`}
                                </p>
                              )}
                            </div>
                          )}

                          <div className="flex gap-2">
                            <button
                              type="submit"
                              className={`min-h-[42px] flex-1 rounded-xl px-4 text-xs font-semibold text-white ${
                                entryForm.type === 'due'
                                  ? 'bg-amber-600 hover:bg-amber-500'
                                  : 'bg-emerald-600 hover:bg-emerald-500'
                              }`}
                            >
                              {editingEntryId
                                ? 'আপডেট সংরক্ষণ করুন'
                                : entryForm.type === 'due'
                                  ? 'বাকি / দিলাম সংরক্ষণ করুন'
                                  : 'জমা / পেলাম সংরক্ষণ করুন'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEntryFormOpen(false);
                                setEditingEntryId(null);
                              }}
                              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700"
                            >
                              বাতিল
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Customer Ledger History */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <h3 className="text-sm font-bold text-slate-900">
                          লেনদেনের খাতা ({ledgerRows.length}টি)
                        </h3>

                        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => setEntryTypeFilter('all')}
                            className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                              entryTypeFilter === 'all'
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            সব
                          </button>
                          <button
                            type="button"
                            onClick={() => setEntryTypeFilter('due')}
                            className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                              entryTypeFilter === 'due'
                                ? 'bg-white text-amber-700 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            বাকি / দিলাম
                          </button>
                          <button
                            type="button"
                            onClick={() => setEntryTypeFilter('payment')}
                            className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                              entryTypeFilter === 'payment'
                                ? 'bg-white text-emerald-700 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            জমা / পেলাম
                          </button>
                        </div>
                      </div>

                      {filteredLedgerRows.length === 0 ? (
                        <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                          এই কাস্টমারের আন্ডারে এখনো কোনো লেনদেন যোগ করা হয়নি। উপরের{' '}
                          <span className="font-semibold text-amber-700">বাকি / দিলাম</span> বা{' '}
                          <span className="font-semibold text-emerald-700">জমা / পেলাম</span> বাটনে ক্লিক করে লেনদেন লিখুন।
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {filteredLedgerRows.map((row) => {
                            const isDue = row.type === 'due';
                            const entryTime = resolveTxTime(row.time, row.createdAt);
                            const rowAlloc =
                              !isDue && customerAllocations
                                ? customerAllocations.byEntryId[row.id]
                                : undefined;
                            return (
                              <div
                                key={row.id}
                                className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span
                                      className={`font-bold ${
                                        isDue ? 'text-amber-700' : 'text-emerald-700'
                                      }`}
                                    >
                                      {isDue ? 'বাকি / দিলাম' : 'জমা / পেলাম'}
                                    </span>
                                    {isDue && row.dueSource === 'service' && (
                                      <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                                        সার্ভিস{row.serviceType ? ` · ${row.serviceType}` : ''}
                                      </span>
                                    )}
                                    {isDue && (row.dueSource === 'product' || row.inventoryId) && (
                                      <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums">
                                        পণ্য
                                        {row.totalProfit !== undefined
                                          ? ` · লভ্যাংশ ৳${row.totalProfit.toLocaleString('en-US')}`
                                          : ''}
                                      </span>
                                    )}
                                    {!isDue && rowAlloc && rowAlloc.totalIncomeToAdd > 0 && (
                                      <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                                        আয় যুক্ত: ৳ {rowAlloc.totalIncomeToAdd.toLocaleString('en-US')}
                                      </span>
                                    )}
                                    <span aria-hidden="true" className="text-slate-300">
                                      ·
                                    </span>
                                    <span className="tabular-nums text-slate-500">
                                      {formatDateDMY(row.date)}
                                      {entryTime ? ` · ${entryTime}` : ''}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                                    {row.description}
                                  </p>
                                  {row.note && (
                                    <p className="text-xs text-slate-500">{row.note}</p>
                                  )}
                                </div>

                                <div className="flex items-center justify-between gap-3 sm:justify-end">
                                  <div className="text-left sm:text-right">
                                    <p
                                      className={`text-sm font-bold tabular-nums ${
                                        isDue ? 'text-amber-700' : 'text-emerald-700'
                                      }`}
                                    >
                                      {isDue ? '+' : '-'} ৳ {row.amount.toLocaleString('en-US')}
                                    </p>
                                    <p className="text-[11px] text-slate-500 tabular-nums">
                                      ব্যালেন্স: ৳ {row.runningBalance.toLocaleString('en-US')}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openEntryForm(row.type, row)}
                                      aria-label={`লেনদেন এডিট ${row.description}`}
                                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    {confirmDeleteEntryId === row.id ? (
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            onDeleteCustomerEntry(activeCustomer.id, row.id);
                                            setConfirmDeleteEntryId(null);
                                          }}
                                          className="min-h-[30px] rounded-lg bg-rose-600 px-2 text-xs font-semibold text-white"
                                        >
                                          মুছুন
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteEntryId(null)}
                                          className="min-h-[30px] rounded-lg bg-slate-100 px-2 text-xs font-semibold text-slate-700"
                                        >
                                          না
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteEntryId(row.id)}
                                        aria-label={`লেনদেন মুছুন ${row.description}`}
                                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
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
                  </>
                )}
              </div>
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
                const repaymentsWithSerial = getLoanRepaymentsWithSerial(loan.repayments);
                const nextSerial = getNextLoanInstallmentNumber(loan.repayments);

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
                            {loan.lenderType} · কিস্তি: {loan.installmentType} · নেওয়া:{' '}
                            {formatDateDMY(loan.startDate)}
                            {resolveTxTime(loan.time, loan.createdAt)
                              ? ` · ${resolveTxTime(loan.time, loan.createdAt)}`
                              : ''}
                          </p>
                          {editingDueDateLoanId === loan.id ? (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <DateInputDMY
                                value={editingDueDateValue}
                                onValueChange={setEditingDueDateValue}
                                placeholder="কিস্তির তারিখ"
                                aria-label="কিস্তি পরিশোধের তারিখ"
                                className="min-h-[34px] w-40 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateLoanDueDate(loan.id, editingDueDateValue);
                                  setEditingDueDateLoanId(null);
                                }}
                                className="min-h-[34px] rounded-lg bg-slate-900 px-2.5 text-xs font-semibold text-white"
                              >
                                সংরক্ষণ
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDueDateLoanId(null)}
                                className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600"
                              >
                                বাতিল
                              </button>
                            </div>
                          ) : (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              {loan.installmentDueDate ? (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">
                                  কিস্তি পরিশোধের তারিখ: {formatDateDMY(loan.installmentDueDate)}
                                </span>
                              ) : !isCleared ? (
                                <span className="text-xs text-slate-400">
                                  কিস্তি পরিশোধের তারিখ উল্লেখ নেই
                                </span>
                              ) : null}
                              {!isCleared && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingDueDateLoanId(loan.id);
                                    setEditingDueDateValue(loan.installmentDueDate || '');
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:underline"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>
                                    {loan.installmentDueDate ? 'তারিখ পরিবর্তন' : 'তারিখ যোগ করুন'}
                                  </span>
                                </button>
                              )}
                            </div>
                          )}
                          {loan.note && <p className="mt-1.5 text-xs text-slate-600">{loan.note}</p>}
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

                      {repaymentsWithSerial.length > 0 && (() => {
                        const isExpanded = Boolean(expandedLoanHistoryIds[loan.id]);
                        const visibleRepayments = isExpanded
                          ? repaymentsWithSerial
                          : repaymentsWithSerial.slice(0, 3);
                        return (
                          <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 space-y-1.5 text-xs text-slate-600">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-700">
                                পরিশোধিত কিস্তির তারিখ ও হিসাব ({repaymentsWithSerial.length}টি)
                              </span>
                              {repaymentsWithSerial.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedLoanHistoryIds((prev) => ({
                                      ...prev,
                                      [loan.id]: !isExpanded,
                                    }))
                                  }
                                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                                >
                                  {isExpanded ? 'সংক্ষেপ করুন' : 'সব দেখুন'}
                                </button>
                              )}
                            </div>
                            {visibleRepayments.map((rp) => {
                              const rpTime = resolveTxTime(rp.time, rp.createdAt);
                              return (
                                <div
                                  key={rp.id}
                                  className="flex items-center justify-between gap-2 tabular-nums"
                                >
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <span className="shrink-0 rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[11px] font-bold text-slate-800">
                                      কিস্তি #{rp.serialNumber}
                                    </span>
                                    <span className="truncate">
                                      তারিখ: <b>{formatDateDMY(rp.date)}</b>
                                      {rpTime ? ` · সময়: ${rpTime}` : ''}
                                      {rp.note ? ` · ${rp.note}` : ''}
                                    </span>
                                  </div>
                                  <span className="shrink-0 font-semibold text-emerald-700">
                                    ৳ {rp.amount.toLocaleString('en-US')}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>

                    <div className="mt-3">
                      {isCleared ? (
                        <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-50 text-sm font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>লোন সম্পূর্ণ পরিশোধিত</span>
                        </div>
                      ) : repayingLoanId === loan.id ? (
                        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                            <span className="text-xs font-bold text-slate-800">
                              নতুন কিস্তি পরিশোধ
                            </span>
                            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                              কিস্তি #{nextSerial}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor={`repay-amt-${loan.id}`}
                                className="block text-[11px] font-semibold text-slate-700"
                              >
                                কিস্তির টাকার পরিমাণ (৳)
                              </label>
                              <AmountCalcInput
                                id={`repay-amt-${loan.id}`}
                                min={1}
                                value={repayLoanAmount}
                                onValueChange={setRepayLoanAmount}
                                placeholder="কিস্তির টাকা (যেমন: 500+200)"
                                aria-label="কিস্তির টাকার পরিমাণ"
                                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold tabular-nums"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`repay-date-${loan.id}`}
                                className="block text-[11px] font-semibold text-slate-700"
                              >
                                কিস্তি পরিশোধের তারিখ
                              </label>
                              <DateInputDMY
                                id={`repay-date-${loan.id}`}
                                required
                                value={repayLoanDate}
                                onValueChange={setRepayLoanDate}
                                aria-label="কিস্তি পরিশোধের তারিখ"
                                wrapperClassName="mt-1"
                                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                              />
                            </div>
                          </div>
                          <div>
                            <label
                              htmlFor={`repay-note-${loan.id}`}
                              className="block text-[11px] font-semibold text-slate-700"
                            >
                              নোট (ঐচ্ছিক)
                            </label>
                            <input
                              id={`repay-note-${loan.id}`}
                              type="text"
                              value={repayLoanNote}
                              onChange={(e) => setRepayLoanNote(e.target.value)}
                              placeholder="নোট (ঐচ্ছিক)"
                              aria-label="লোন কিস্তির নোট"
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const amt = parseAmountValue(repayLoanAmount);
                                if (onRepayLoan(loan.id, amt, repayLoanDate, repayLoanNote)) {
                                  setRepayingLoanId(null);
                                  setRepayLoanAmount('');
                                  setRepayLoanDate(todayStr);
                                  setRepayLoanNote('');
                                }
                              }}
                              className="min-h-[40px] flex-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
                            >
                              পরিশোধ নিশ্চিত করুন
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRepayingLoanId(null);
                                setRepayLoanAmount('');
                                setRepayLoanDate(todayStr);
                                setRepayLoanNote('');
                              }}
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
                            setRepayLoanAmount('');
                            setRepayLoanDate(todayStr);
                            setRepayLoanNote('');
                          }}
                          className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
                        >
                          কিস্তি / লোন পরিশোধ করুন (কিস্তি #{nextSerial})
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
