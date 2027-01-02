import React, { useEffect, useMemo, useState } from 'react';
import {
  BellOff,
  BellRing,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  KeyRound,
  Megaphone,
  MessageSquare,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type { InventoryItem } from '../../utils/documentComputerLedger';
import type { InvoiceShopSettings } from '../../utils/documentComputerInvoice';
import { formatDateDMY } from '../../utils/dateFormatter';
import {
  CUSTOMER_TAGS,
  buildCustomersCsv,
  buildProductPromotionMessage,
  buildSmsGroupUri,
  buildWhatsAppUrl,
  personalizePromoText,
  type CustomerCategory,
  type CustomerTag,
  type PromotionCampaignLog,
  type UnifiedCustomerRecord,
} from '../../utils/documentComputerCustomers';
import {
  DocumentComputerCustomerModal,
  type CustomerFormPayload,
} from './DocumentComputerCustomerModal';

interface Props {
  todayStr: string;
  customers: UnifiedCustomerRecord[];
  inventory: InventoryItem[];
  shopSettings: InvoiceShopSettings;
  promoLogs: PromotionCampaignLog[];
  initialSubView?: 'list' | 'promote';
  preselectedProductId?: string | null;
  printSyncState?: {
    syncing: boolean;
    needsToken: boolean;
    lastSyncedAt: number | null;
    error: string | null;
  };
  onSyncPrintCustomers?: () => Promise<{ ok: boolean; needsToken: boolean }>;
  onSavePrintSyncToken?: (token: string) => Promise<{ ok: boolean; error?: string }>;
  onDismissPrintCustomer?: (customerKey: string) => void;
  onClearPreselectedProduct?: () => void;
  onSaveCustomer: (payload: CustomerFormPayload) => { ok: boolean; error?: string };
  onBulkAddCustomers: (
    rawText: string,
    tags: CustomerTag[],
    customerType: CustomerCategory
  ) => { ok: boolean; error?: string };
  onDeleteCustomer: (manualId: string) => void;
  onToggleOptOut: (customer: UnifiedCustomerRecord) => void;
  onLogCampaign: (input: {
    productId?: string;
    productName: string;
    channel: 'WhatsApp' | 'Mobile SMS' | 'Copy / CSV';
    recipientCount: number;
    message: string;
  }) => void;
  onDeleteCampaignLog: (logId: string) => void;
  onShowToast: (text: string, type?: 'success' | 'error') => void;
}

export const DocumentComputerCustomersTab: React.FC<Props> = ({
  customers,
  inventory,
  shopSettings,
  promoLogs,
  initialSubView = 'list',
  preselectedProductId,
  printSyncState,
  onSyncPrintCustomers,
  onSavePrintSyncToken,
  onDismissPrintCustomer,
  onClearPreselectedProduct,
  onSaveCustomer,
  onBulkAddCustomers,
  onDeleteCustomer,
  onToggleOptOut,
  onLogCampaign,
  onDeleteCampaignLog,
  onShowToast,
}) => {
  const [subView, setSubView] = useState<'list' | 'promote'>(initialSubView);
  const [listSegment, setListSegment] = useState<'service' | 'baki' | 'all'>('service');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<
    'all' | 'has_phone' | 'print' | 'invoice' | 'manual' | CustomerTag
  >('all');
  const [showPrintTokenBox, setShowPrintTokenBox] = useState(false);
  const [printTokenInput, setPrintTokenInput] = useState('');
  const [printTokenError, setPrintTokenError] = useState('');
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'single' | 'bulk';
    customer?: UnifiedCustomerRecord | null;
  }>({ open: false, mode: 'single', customer: null });
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Promotion composer state
  const [promoSource, setPromoSource] = useState<'product' | 'custom'>(() =>
    preselectedProductId || inventory.length > 0 ? 'product' : 'custom'
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    () => preselectedProductId || inventory[0]?.id || ''
  );
  const [customTitle, setCustomTitle] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [offerNote, setOfferNote] = useState('');
  const [promoMessage, setPromoMessage] = useState(() =>
    buildProductPromotionMessage({
      product: preselectedProductId
        ? inventory.find((i) => i.id === preselectedProductId) || inventory[0]
        : inventory[0],
      shopSettings,
    })
  );
  const [audienceFilter, setAudienceFilter] = useState<'all_valid' | 'service' | 'baki' | 'vip' | 'custom'>('all_valid');
  const [selectedCustomerKeys, setSelectedCustomerKeys] = useState<string[]>([]);
  const [sentKeysInSession, setSentKeysInSession] = useState<Set<string>>(() => new Set());

  // When navigated here from "নতুন পণ্য যোগ" or product "প্রমোট" button
  useEffect(() => {
    if (preselectedProductId) {
      const prod = inventory.find((i) => i.id === preselectedProductId);
      if (prod) {
        setSubView('promote');
        setPromoSource('product');
        setSelectedProductId(prod.id);
        setPromoMessage(
          buildProductPromotionMessage({
            product: prod,
            offerNote,
            shopSettings,
          })
        );
        setSentKeysInSession(new Set());
      }
      onClearPreselectedProduct?.();
    }
  }, [preselectedProductId, inventory, shopSettings, offerNote, onClearPreselectedProduct]);

  const stats = useMemo(() => {
    let validPhoneCount = 0;
    let optedInCount = 0;
    let vipCount = 0;
    let serviceCount = 0;
    let bakiCount = 0;
    for (const c of customers) {
      if (c.isServiceCustomer) serviceCount += 1;
      if (c.isBakiCustomer) bakiCount += 1;
      if (c.hasValidPhone) {
        validPhoneCount += 1;
        if (!c.optedOut) optedInCount += 1;
      }
      if (c.tags.includes('VIP')) vipCount += 1;
    }
    return {
      total: customers.length,
      serviceCount,
      bakiCount,
      validPhoneCount,
      optedInCount,
      vipCount,
    };
  }, [customers]);

  const handleSelectSegment = (next: 'service' | 'baki' | 'all') => {
    setListSegment(next);
    setSourceFilter('all');
  };

  const segmentedCustomers = useMemo(() => {
    if (listSegment === 'service') {
      return customers.filter((c) => c.isServiceCustomer);
    }
    if (listSegment === 'baki') {
      return customers.filter((c) => c.isBakiCustomer);
    }
    return customers;
  }, [customers, listSegment]);

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return segmentedCustomers.filter((c) => {
      if (sourceFilter === 'has_phone' && !c.hasValidPhone) return false;
      if (sourceFilter === 'print' && !c.sources.includes('print')) return false;
      if (sourceFilter === 'invoice' && !c.sources.includes('invoice')) return false;
      if (sourceFilter === 'manual' && !c.sources.includes('manual')) return false;
      if (
        (CUSTOMER_TAGS as string[]).includes(sourceFilter) &&
        !c.tags.includes(sourceFilter as CustomerTag)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.address?.toLowerCase().includes(q) ?? false) ||
        (c.note?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [segmentedCustomers, searchQuery, sourceFilter]);

  const reachableCustomers = useMemo(
    () => customers.filter((c) => c.hasValidPhone && !c.optedOut),
    [customers]
  );

  const targetedRecipients = useMemo(() => {
    if (audienceFilter === 'service') {
      return reachableCustomers.filter((c) => c.isServiceCustomer);
    }
    if (audienceFilter === 'baki') {
      return reachableCustomers.filter((c) => c.isBakiCustomer);
    }
    if (audienceFilter === 'vip') {
      return reachableCustomers.filter((c) => c.tags.includes('VIP'));
    }
    if (audienceFilter === 'custom') {
      return reachableCustomers.filter((c) => selectedCustomerKeys.includes(c.key));
    }
    return reachableCustomers;
  }, [audienceFilter, reachableCustomers, selectedCustomerKeys]);

  const activeProduct = useMemo(
    () =>
      promoSource === 'product'
        ? inventory.find((i) => i.id === selectedProductId) || null
        : null,
    [promoSource, inventory, selectedProductId]
  );

  const regenerateTemplate = (
    nextSource: 'product' | 'custom',
    nextProductId: string,
    nextTitle: string,
    nextPrice: string,
    nextOffer: string
  ) => {
    const prod =
      nextSource === 'product'
        ? inventory.find((i) => i.id === nextProductId) || null
        : null;
    const priceNum = nextPrice.trim() ? Number(nextPrice) : undefined;
    setPromoMessage(
      buildProductPromotionMessage({
        product: prod,
        customTitle: nextTitle,
        customPrice: Number.isFinite(priceNum) ? priceNum : undefined,
        offerNote: nextOffer,
        shopSettings,
      })
    );
    setSentKeysInSession(new Set());
  };

  const handleCopyText = async (text: string, label: string, keyId?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (keyId) {
        setCopiedKey(keyId);
        setTimeout(() => setCopiedKey(null), 1800);
      }
      onShowToast(`${label} কপি করা হয়েছে!`);
    } catch {
      onShowToast('কপি করা যায়নি, অনুগ্রহ করে ম্যানুয়ালি কপি করুন।', 'error');
    }
  };

  const handleDownloadCsv = () => {
    if (customers.length === 0) {
      onShowToast('ডাউনলোড করার মতো কোনো কাস্টমার নেই।', 'error');
      return;
    }
    const csv = buildCustomersCsv(customers);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `document-computer-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast(`${customers.length} জন কাস্টমারের CSV ডাউনলোড হয়েছে।`);
  };

  const promotedItemLabel =
    promoSource === 'product'
      ? activeProduct?.name || 'ইনভেন্টরি পণ্য'
      : customTitle.trim() || 'কাস্টম অফার';

  const handleCopyAllPhonesForPromo = async () => {
    const phones = targetedRecipients.map((c) => c.phone).filter(Boolean);
    if (phones.length === 0) {
      onShowToast('কপি করার মতো কোনো বৈধ মোবাইল নম্বর পাওয়া যায়নি।', 'error');
      return;
    }
    await handleCopyText(phones.join(', '), `${phones.length}টি মোবাইল নম্বর`);
    onLogCampaign({
      productId: activeProduct?.id,
      productName: promotedItemLabel,
      channel: 'Copy / CSV',
      recipientCount: phones.length,
      message: promoMessage,
    });
  };

  const handleOpenSmsApp = () => {
    if (targetedRecipients.length === 0) {
      onShowToast('প্রমোশন পাঠাতে কমপক্ষে একজন নম্বরধারী কাস্টমার নির্বাচন করুন।', 'error');
      return;
    }
    if (!promoMessage.trim()) {
      onShowToast('প্রমোশন মেসেজ খালি হতে পারবে না।', 'error');
      return;
    }
    const sampleName = targetedRecipients.length === 1 ? targetedRecipients[0].name : 'সম্মানিত গ্রাহক';
    const body = personalizePromoText(
      promoMessage,
      { name: sampleName, phone: targetedRecipients[0].phone },
      shopSettings
    );
    const uri = buildSmsGroupUri(
      targetedRecipients.map((c) => c.phone),
      body
    );
    if (!uri) {
      onShowToast('বৈধ মোবাইল নম্বর পাওয়া যায়নি।', 'error');
      return;
    }
    onLogCampaign({
      productId: activeProduct?.id,
      productName: promotedItemLabel,
      channel: 'Mobile SMS',
      recipientCount: targetedRecipients.length,
      message: promoMessage,
    });
    window.location.href = uri;
  };

  const handleSaveWhatsAppCampaign = () => {
    const count = sentKeysInSession.size > 0 ? sentKeysInSession.size : targetedRecipients.length;
    if (count === 0) {
      onShowToast('কোনো প্রাপক নেই।', 'error');
      return;
    }
    onLogCampaign({
      productId: activeProduct?.id,
      productName: promotedItemLabel,
      channel: 'WhatsApp',
      recipientCount: count,
      message: promoMessage,
    });
    onShowToast(`${count} জন কাস্টমারের প্রমোশন হিস্ট্রি সংরক্ষিত হয়েছে।`);
  };

  const previewText = useMemo(() => {
    const sample = targetedRecipients[0] || { name: 'মো. হাসান', phone: '017XXXXXXXX' };
    return personalizePromoText(promoMessage, sample, shopSettings);
  }, [promoMessage, targetedRecipients, shopSettings]);

  const smsPromoUri = useMemo(() => {
    if (targetedRecipients.length === 0 || !promoMessage.trim()) return null;
    const sampleName = targetedRecipients.length === 1 ? targetedRecipients[0].name : 'সম্মানিত গ্রাহক';
    const body = personalizePromoText(
      promoMessage,
      { name: sampleName, phone: targetedRecipients[0].phone },
      shopSettings
    );
    return buildSmsGroupUri(
      targetedRecipients.map((c) => c.phone),
      body
    );
  }, [targetedRecipients, promoMessage, shopSettings]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">কাস্টমার লিস্ট ও প্রডাক্ট প্রমোশন</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            সার্ভিসের কাস্টমার: {stats.serviceCount} জন · বাকির কাস্টমার: {stats.bakiCount} জন · সক্রিয় নম্বর: {stats.optedInCount} জন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSyncPrintCustomers && (
            <button
              type="button"
              onClick={async () => {
                setPrintTokenError('');
                const res = await onSyncPrintCustomers();
                if (!res.ok && res.needsToken) {
                  setShowPrintTokenBox(true);
                }
              }}
              disabled={printSyncState?.syncing}
              className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-60 ${
                printSyncState?.needsToken
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${printSyncState?.syncing ? 'animate-spin' : ''}`}
              />
              <span className="whitespace-nowrap">
                {printSyncState?.syncing ? 'সিঙ্ক হচ্ছে...' : 'প্রিন্ট থেকে সিঙ্ক'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSubView('promote')}
            className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-sm font-semibold text-white hover:bg-slate-800 sm:flex-none"
          >
            <Megaphone className="h-4 w-4" />
            <span className="whitespace-nowrap">নতুন পণ্য প্রমোট</span>
          </button>

          <button
            type="button"
            onClick={() => setModalState({ open: true, mode: 'bulk', customer: null })}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            <span className="whitespace-nowrap">বাল্ক যোগ</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            <span className="whitespace-nowrap">CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setModalState({ open: true, mode: 'single', customer: null })}
            className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-sm font-semibold text-white hover:bg-emerald-500 sm:flex-none"
          >
            <Plus className="h-4 w-4" />
            <span className="whitespace-nowrap">নতুন কাস্টমার</span>
          </button>
        </div>
      </div>

      {/* Print Sync Token Prompt (shown only when needed or opened) */}
      {(showPrintTokenBox || (printSyncState?.needsToken && subView === 'list')) && onSavePrintSyncToken && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-white text-indigo-700">
                <Printer className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900">
                  অনলাইন প্রিন্ট (localmarket247.top/print) কাস্টমার অটো-সিঙ্ক চালু করুন
                </p>
                <p className="text-[11px] text-slate-600">
                  <a
                    href="https://localmarket247.top/print/print.php"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-indigo-700 underline"
                  >
                    print.php
                  </a>{' '}
                  থেকে তৈরি করা API টোকেনটি একবার বসিয়ে “সেভ ও সিঙ্ক” চাপলে সব প্রিন্ট কাস্টমার এখানে স্বয়ংক্রিয়ভাবে চলে আসবে।
                </p>
              </div>
            </div>

            {!showPrintTokenBox && (
              <button
                type="button"
                onClick={() => setShowPrintTokenBox(true)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>টোকেন যুক্ত করুন</span>
              </button>
            )}
          </div>

          {showPrintTokenBox && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPrintTokenError('');
                const res = await onSavePrintSyncToken(printTokenInput);
                if (res.ok) {
                  setPrintTokenInput('');
                  setShowPrintTokenBox(false);
                } else if (res.error) {
                  setPrintTokenError(res.error);
                }
              }}
              className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
            >
              <input
                type="password"
                value={printTokenInput}
                onChange={(e) => setPrintTokenInput(e.target.value)}
                placeholder="pf_sms_... টোকেনটি এখানে বসান"
                aria-label="প্রিন্ট API টোকেন"
                autoComplete="off"
                className="min-h-[40px] flex-1 rounded-xl border border-indigo-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-emerald-500"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={printSyncState?.syncing || !printTokenInput.trim()}
                  className="min-h-[40px] rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {printSyncState?.syncing ? 'যাচাই হচ্ছে...' : 'সেভ ও সিঙ্ক'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPrintTokenBox(false);
                    setPrintTokenError('');
                  }}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  পরে
                </button>
              </div>
            </form>
          )}
          {printTokenError && (
            <p className="mt-2 text-xs font-semibold text-rose-700">{printTokenError}</p>
          )}
        </div>
      )}

      {/* Sub-view Switcher */}
      <div
        className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 sm:inline-flex"
        role="tablist"
        aria-label="কাস্টমার বিভাগ"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'list'}
          onClick={() => setSubView('list')}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            subView === 'list'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>কাস্টমার তালিকা ({stats.total})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subView === 'promote'}
          onClick={() => setSubView('promote')}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            subView === 'promote'
              ? 'bg-white text-emerald-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Megaphone className="h-3.5 w-3.5" />
          <span>নতুন প্রডাক্ট প্রমোশন ({stats.optedInCount})</span>
        </button>
      </div>

      {subView === 'list' ? (
        <div className="space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => handleSelectSegment('service')}
              className={`rounded-2xl border p-3.5 text-left transition-colors ${
                listSegment === 'service'
                  ? 'border-sky-400 bg-sky-50/70'
                  : 'border-slate-200 bg-white hover:border-sky-300'
              }`}
            >
              <p className="text-[11px] font-medium text-sky-700">সার্ভিসের কাস্টমার</p>
              <p className="mt-1 text-lg font-bold text-sky-900 tabular-nums">
                {stats.serviceCount} জন
              </p>
            </button>
            <button
              type="button"
              onClick={() => handleSelectSegment('baki')}
              className={`rounded-2xl border p-3.5 text-left transition-colors ${
                listSegment === 'baki'
                  ? 'border-amber-400 bg-amber-50/70'
                  : 'border-slate-200 bg-white hover:border-amber-300'
              }`}
            >
              <p className="text-[11px] font-medium text-amber-800">বাকির কাস্টমার</p>
              <p className="mt-1 text-lg font-bold text-amber-900 tabular-nums">
                {stats.bakiCount} জন
              </p>
            </button>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <p className="text-[11px] font-medium text-emerald-700">প্রমোশনযোগ্য নম্বর</p>
              <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                {stats.optedInCount} জন
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-medium text-slate-500">পাঠানো প্রমোশন</p>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                {promoLogs.length} বার
              </p>
            </div>
          </div>

          {/* Primary Category Switcher: Service vs Baki */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-2.5">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="কাস্টমারের ধরন">
              <button
                type="button"
                role="tab"
                aria-selected={listSegment === 'service'}
                onClick={() => handleSelectSegment('service')}
                className={`min-h-[40px] rounded-xl px-4 text-xs font-bold whitespace-nowrap transition-colors ${
                  listSegment === 'service'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                সার্ভিসের কাস্টমার ({stats.serviceCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={listSegment === 'baki'}
                onClick={() => handleSelectSegment('baki')}
                className={`min-h-[40px] rounded-xl px-4 text-xs font-bold whitespace-nowrap transition-colors ${
                  listSegment === 'baki'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                বাকির কাস্টমার ({stats.bakiCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={listSegment === 'all'}
                onClick={() => handleSelectSegment('all')}
                className={`min-h-[40px] rounded-xl px-4 text-xs font-bold whitespace-nowrap transition-colors ${
                  listSegment === 'all'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                সব কাস্টমার ({stats.total})
              </button>
            </div>
            <p className="px-1 text-[11px] font-medium text-slate-500">
              {listSegment === 'service'
                ? 'অনলাইন প্রিন্ট, সার্ভিস, ইনভয়েস ও নগদ ক্রেতা তালিকা'
                : listSegment === 'baki'
                  ? 'বাকি খাতা ও বকেয়া কাস্টমার তালিকা'
                  : 'সার্ভিস ও বাকি সকল কাস্টমার'}
            </p>
          </div>

          {/* Filter & Search */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: `সব (${segmentedCustomers.length})` },
                  { id: 'has_phone', label: 'নম্বর আছে' },
                  { id: 'print', label: 'অনলাইন প্রিন্ট' },
                  { id: 'invoice', label: 'ইনভয়েস' },
                  { id: 'VIP', label: 'VIP' },
                  { id: 'manual', label: 'সেভড ডিরেক্টরি' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSourceFilter(f.id)}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                    sourceFilter === f.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="নাম, মোবাইল বা এলাকা খুঁজুন..."
                aria-label="কাস্টমার খুঁজুন"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Directory List */}
          {filteredDirectory.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <Users className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                {segmentedCustomers.length === 0
                  ? listSegment === 'service'
                    ? 'সার্ভিসের কাস্টমার তালিকায় এখনো কেউ নেই।'
                    : listSegment === 'baki'
                      ? 'বাকির কাস্টমার তালিকায় এখনো কেউ নেই।'
                      : 'এখনো কোনো কাস্টমার তালিকায় নেই।'
                  : 'খোঁজা শর্তের সাথে কোনো কাস্টমার মেলেনি।'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {listSegment === 'baki'
                  ? 'বাকি ও লোন ট্যাবে কাস্টমার যুক্ত করলে বা বাকি কাস্টমার হিসেবে সেভ করলে এখানে দেখাবে।'
                  : 'অনলাইন প্রিন্ট, দোকানের সার্ভিস, সেলস ইনভয়েস বা ম্যানুয়ালভাবে সার্ভিসের কাস্টমার যোগ করলে এখানে দেখাবে।'}
              </p>
              {segmentedCustomers.length === 0 && (
                <button
                  type="button"
                  onClick={() => setModalState({ open: true, mode: 'single', customer: null })}
                  className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {listSegment === 'baki' ? 'বাকির কাস্টমার যোগ করুন' : 'সার্ভিসের কাস্টমার যোগ করুন'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredDirectory.map((cust) => {
                const waQuickUrl = cust.hasValidPhone
                  ? buildWhatsAppUrl(
                      cust.phone,
                      personalizePromoText(promoMessage, cust, shopSettings)
                    )
                  : null;
                return (
                  <div
                    key={cust.key}
                    className={`flex flex-col justify-between rounded-2xl border bg-white p-4 space-y-3 ${
                      cust.optedOut ? 'border-slate-200 opacity-75' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-base font-bold text-slate-900">{cust.name}</h3>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                              cust.customerGroup === 'both'
                                ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                                : cust.customerGroup === 'baki'
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-sky-200 bg-sky-50 text-sky-800'
                            }`}
                          >
                            {cust.customerGroup === 'both'
                              ? 'সার্ভিস ও বাকি'
                              : cust.customerGroup === 'baki'
                                ? 'বাকি কাস্টমার'
                                : 'সার্ভিস কাস্টমার'}
                          </span>
                          {cust.tags
                            .filter(
                              (t) =>
                                !(
                                  t === 'বাকি কাস্টমার' &&
                                  (cust.customerGroup === 'baki' || cust.customerGroup === 'both')
                                )
                            )
                            .map((t) => (
                            <span
                              key={t}
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                t === 'VIP'
                                  ? 'border border-amber-200 bg-amber-50 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {t}
                            </span>
                          ))}
                          {cust.optedOut && (
                            <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                              প্রমোশন বন্ধ
                            </span>
                          )}
                        </div>

                        <p className="mt-0.5 text-sm font-semibold text-emerald-700 tabular-nums">
                          {cust.phone || 'মোবাইল নম্বর দেওয়া নেই'}
                        </p>

                        {cust.address && (
                          <p className="mt-0.5 text-xs text-slate-500">{cust.address}</p>
                        )}
                        {cust.note && (
                          <p className="mt-1 text-xs text-slate-600">নোট: {cust.note}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setModalState({ open: true, mode: 'single', customer: cust })
                          }
                          aria-label={`এডিট ${cust.name}`}
                          title="তথ্য ও ট্যাগ এডিট"
                          className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>

                        {(cust.manualId ||
                          (onDismissPrintCustomer &&
                            cust.sources.length === 1 &&
                            cust.sources[0] === 'print')) && (
                          confirmDeleteKey === cust.key ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (cust.manualId) {
                                    onDeleteCustomer(cust.manualId);
                                  } else if (onDismissPrintCustomer) {
                                    onDismissPrintCustomer(cust.key);
                                  }
                                  setConfirmDeleteKey(null);
                                }}
                                className="min-h-[32px] rounded-lg bg-rose-600 px-2 text-xs font-semibold text-white"
                              >
                                মুছুন
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="min-h-[32px] rounded-lg bg-slate-100 px-2 text-xs font-semibold text-slate-700"
                              >
                                না
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(cust.key)}
                              aria-label={`মুছুন ${cust.name}`}
                              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {/* Metrics & Sources */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {cust.sources.includes('manual') && (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                            ডিরেক্টরি
                          </span>
                        )}
                        {cust.sources.includes('print') && (
                          <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700">
                            অনলাইন প্রিন্ট ({cust.printCount})
                          </span>
                        )}
                        {cust.sources.includes('service') && (
                          <span className="rounded bg-teal-50 px-1.5 py-0.5 font-semibold text-teal-700">
                            সার্ভিস ({cust.serviceCount})
                          </span>
                        )}
                        {cust.sources.includes('invoice') && (
                          <span className="rounded bg-sky-50 px-1.5 py-0.5 font-semibold text-sky-700">
                            ইনভয়েস ({cust.invoiceCount})
                          </span>
                        )}
                        {cust.sources.includes('baki') && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800">
                            বাকি খাতা
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 font-semibold tabular-nums">
                        {cust.totalSpent > 0 && (
                          <span className="text-slate-800">
                            ক্রয়: ৳{Number(cust.totalSpent || 0).toLocaleString('en-US')}
                          </span>
                        )}
                        {cust.bakiDue > 0 && (
                          <span className="text-rose-700">
                            বাকি: ৳{Number(cust.bakiDue || 0).toLocaleString('en-US')}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Quick Reach Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      {waQuickUrl ? (
                        <a
                          href={waQuickUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setModalState({ open: true, mode: 'single', customer: cust })
                          }
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>নম্বর যোগ করুন</span>
                        </button>
                      )}

                      {cust.hasValidPhone && (
                        <>
                          <a
                            href={`tel:${cust.phone}`}
                            aria-label={`কল করুন ${cust.name}`}
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            <span>কল</span>
                          </a>

                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(cust.phone, `${cust.name} এর নম্বর`, cust.key)
                            }
                            aria-label={`কপি নম্বর ${cust.phone}`}
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {copiedKey === cust.key ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleOptOut(cust)}
                            title={
                              cust.optedOut
                                ? 'প্রমোশন আবার চালু করুন'
                                : 'প্রমোশনাল মেসেজ বন্ধ করুন'
                            }
                            aria-label={
                              cust.optedOut
                                ? `প্রমোশন চালু করুন ${cust.name}`
                                : `প্রমোশন বন্ধ করুন ${cust.name}`
                            }
                            className={`inline-flex min-h-[38px] items-center justify-center rounded-xl border px-2.5 text-xs font-semibold ${
                              cust.optedOut
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                            }`}
                          >
                            {cust.optedOut ? (
                              <BellOff className="h-3.5 w-3.5" />
                            ) : (
                              <BellRing className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* PROMOTION STUDIO */
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Message & Product Selection */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-7">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    ১. নতুন প্রডাক্ট / অফার মেসেজ তৈরি
                  </h3>
                </div>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
                  {inventory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPromoSource('product');
                        const nextId = selectedProductId || inventory[0]?.id || '';
                        setSelectedProductId(nextId);
                        regenerateTemplate('product', nextId, customTitle, customPrice, offerNote);
                      }}
                      className={`rounded-md px-2.5 py-1 ${
                        promoSource === 'product'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      ইনভেন্টরি পণ্য
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPromoSource('custom');
                      regenerateTemplate('custom', '', customTitle, customPrice, offerNote);
                    }}
                    className={`rounded-md px-2.5 py-1 ${
                      promoSource === 'custom'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    কাস্টম ঘোষণা
                  </button>
                </div>
              </div>

              {promoSource === 'product' && inventory.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="promo-prod-select" className="block text-xs font-semibold text-slate-700">
                      নতুন / প্রমোশনযোগ্য পণ্য বাছাই করুন
                    </label>
                    <select
                      id="promo-prod-select"
                      value={selectedProductId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedProductId(nextId);
                        regenerateTemplate('product', nextId, customTitle, customPrice, offerNote);
                      }}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500"
                    >
                      {inventory.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — ৳{Number(item.sellingPrice ?? 0).toLocaleString('en-US')} (স্টক: {item.stock ?? 0})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="promo-offer-note" className="block text-xs font-semibold text-slate-700">
                      বিশেষ অফার / ছাড় (ঐচ্ছিক)
                    </label>
                    <input
                      id="promo-offer-note"
                      type="text"
                      value={offerNote}
                      onChange={(e) => {
                        const nextOffer = e.target.value;
                        setOfferNote(nextOffer);
                        regenerateTemplate('product', selectedProductId, customTitle, customPrice, nextOffer);
                      }}
                      placeholder="যেমন: প্রথম ১০ জনকে ১০% বিশেষ ছাড়!"
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="promo-custom-title" className="block text-xs font-semibold text-slate-700">
                      নতুন পণ্য বা সার্ভিসের নাম
                    </label>
                    <input
                      id="promo-custom-title"
                      type="text"
                      value={customTitle}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCustomTitle(v);
                        regenerateTemplate('custom', '', v, customPrice, offerNote);
                      }}
                      placeholder="যেমন: হাই-স্পিড A4 প্রিন্টার ও ল্যামিনেটিং পেপার"
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="promo-custom-price" className="block text-xs font-semibold text-slate-700">
                      দাম (৳, ঐচ্ছিক)
                    </label>
                    <input
                      id="promo-custom-price"
                      type="number"
                      min={0}
                      value={customPrice}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCustomPrice(v);
                        regenerateTemplate('custom', '', customTitle, v, offerNote);
                      }}
                      placeholder="450"
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="promo-msg-box" className="text-xs font-semibold text-slate-700">
                    মেসেজ টেক্সট (পছন্দমতো এডিট করুন)
                  </label>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400">ট্যাগ:</span>
                    {['{name}', '{shop}'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setPromoMessage((prev) => `${prev} ${tag}`)}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  id="promo-msg-box"
                  rows={5}
                  value={promoMessage}
                  onChange={(e) => setPromoMessage(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                <p className="text-[11px] font-bold text-emerald-800">লাইভ প্রিভিউ:</p>
                <div className="mt-1 space-y-0.5 text-xs text-slate-800 whitespace-pre-wrap">
                  {previewText.split('\n').map((line, idx) => (
                    <span key={idx} className="block min-h-[1rem]">
                      {line || '\u00A0'}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Audience + Dispatch Channels */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-5">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  ২. কাস্টমার বাছাই ও পাঠানোর মাধ্যম
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  টার্গেট কাস্টমার: <strong className="text-emerald-700">{targetedRecipients.length} জন</strong> (প্রমোশন বন্ধ রাখা কাস্টমার বাদে)
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all_valid', label: `সকল সক্রিয় (${reachableCustomers.length})` },
                    {
                      id: 'service',
                      label: `সার্ভিসের কাস্টমার (${reachableCustomers.filter((c) => c.isServiceCustomer).length})`,
                    },
                    {
                      id: 'baki',
                      label: `বাকির কাস্টমার (${reachableCustomers.filter((c) => c.isBakiCustomer).length})`,
                    },
                    { id: 'vip', label: 'VIP' },
                    { id: 'custom', label: 'নিজে বাছাই' },
                  ] as const
                ).map((aud) => (
                  <button
                    key={aud.id}
                    type="button"
                    onClick={() => setAudienceFilter(aud.id)}
                    className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold ${
                      audienceFilter === aud.id
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {aud.label}
                  </button>
                ))}
              </div>

              {audienceFilter === 'custom' && (
                <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                  {reachableCustomers.length === 0 ? (
                    <p className="p-2 text-center text-xs text-slate-500">সক্রিয় নম্বরধারী কাস্টমার নেই।</p>
                  ) : (
                    reachableCustomers.map((c) => {
                      const checked = selectedCustomerKeys.includes(c.key);
                      return (
                        <label
                          key={c.key}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedCustomerKeys((prev) =>
                                  checked ? prev.filter((k) => k !== c.key) : [...prev, c.key]
                                )
                              }
                              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                            />
                            <span className="truncate font-semibold text-slate-800">{c.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-slate-500">{c.phone}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}

              {/* Dispatch Buttons */}
              <div className="space-y-2">
                {smsPromoUri ? (
                  <a
                    href={smsPromoUri}
                    onClick={() => {
                      onLogCampaign({
                        productId: activeProduct?.id,
                        productName: promotedItemLabel,
                        channel: 'Mobile SMS',
                        recipientCount: targetedRecipients.length,
                        message: promoMessage,
                      });
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>মোবাইল SMS অ্যাপে পাঠান ({targetedRecipients.length} জন)</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenSmsApp}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>মোবাইল SMS অ্যাপে পাঠান ({targetedRecipients.length} জন)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyAllPhonesForPromo}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Copy className="h-4 w-4" />
                  <span>সব নির্বাচিত নম্বর কপি করুন (বাল্ক SMS পোর্টালের জন্য)</span>
                </button>
              </div>

              {/* 1-Click Personalized WhatsApp Queue */}
              <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-900">
                    WhatsApp ১-ক্লিক কিউ ({sentKeysInSession.size}/{targetedRecipients.length})
                  </span>
                  {targetedRecipients.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSaveWhatsAppCampaign}
                      className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600"
                    >
                      হিস্ট্রি সেভ করুন
                    </button>
                  )}
                </div>

                {targetedRecipients.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    কোনো নম্বরধারী কাস্টমার পাওয়া যায়নি। তালিকা ট্যাবে গিয়ে কাস্টমার ও মোবাইল নম্বর যোগ করুন।
                  </p>
                ) : (
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                    {targetedRecipients.map((cust) => {
                      const textForCust = personalizePromoText(promoMessage, cust, shopSettings);
                      const waHref = buildWhatsAppUrl(cust.phone, textForCust);
                      const isSent = sentKeysInSession.has(cust.key);
                      return (
                        <div
                          key={cust.key}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                            isSent
                              ? 'border-emerald-200 bg-emerald-50'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{cust.name}</p>
                            <p className="font-mono text-[11px] text-slate-500">{cust.phone}</p>
                          </div>
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                setSentKeysInSession((prev) => {
                                  const next = new Set(prev);
                                  next.add(cust.key);
                                  return next;
                                });
                              }}
                              className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold ${
                                isSent
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
                              }`}
                            >
                              {isSent ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>পাঠানো</span>
                                </>
                              ) : (
                                <>
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>WhatsApp</span>
                                </>
                              )}
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Promotion History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-bold text-slate-900">
              প্রমোশন / নোটিফিকেশন হিস্ট্রি ({promoLogs.length})
            </h3>
            {promoLogs.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                এখনো কোনো প্রমোশন রেকর্ড সংরক্ষিত হয়নি।
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {promoLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{log.productName}</span>
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          {log.channel}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 tabular-nums">
                          {log.recipientCount} জন
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatDateDMY(log.date)}
                        {log.time ? ` · ${log.time}` : ''} — {log.message.slice(0, 90)}
                        {log.message.length > 90 ? '...' : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteCampaignLog(log.id)}
                      aria-label={`প্রমোশন লগ মুছুন ${log.productName}`}
                      className="flex min-h-[34px] min-w-[34px] shrink-0 items-center justify-center self-start rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <DocumentComputerCustomerModal
        isOpen={modalState.open}
        mode={modalState.mode}
        defaultCustomerType={listSegment === 'baki' ? 'baki' : 'service'}
        initialCustomer={modalState.customer}
        onClose={() => setModalState({ open: false, mode: 'single', customer: null })}
        onSaveSingle={onSaveCustomer}
        onSaveBulk={onBulkAddCustomers}
      />
    </div>
  );
};
