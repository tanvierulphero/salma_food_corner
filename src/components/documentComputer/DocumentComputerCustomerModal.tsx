import React, { useEffect, useState } from 'react';
import { AlertCircle, Upload, UserPlus, X } from 'lucide-react';
import {
  CUSTOMER_TAGS,
  type CustomerCategory,
  type CustomerTag,
} from '../../utils/documentComputerCustomers';

export interface CustomerFormPayload {
  id?: string;
  name: string;
  phone: string;
  address?: string;
  customerType: CustomerCategory;
  tags: CustomerTag[];
  note?: string;
  optedOut: boolean;
}

interface Props {
  isOpen: boolean;
  mode: 'single' | 'bulk';
  defaultCustomerType?: CustomerCategory;
  initialCustomer?: {
    manualId?: string;
    name: string;
    phone: string;
    address?: string;
    customerType?: CustomerCategory;
    isBakiCustomer?: boolean;
    isServiceCustomer?: boolean;
    tags: CustomerTag[];
    note?: string;
    optedOut?: boolean;
  } | null;
  onClose: () => void;
  onSaveSingle: (payload: CustomerFormPayload) => { ok: boolean; error?: string };
  onSaveBulk: (
    rawText: string,
    tags: CustomerTag[],
    customerType: CustomerCategory
  ) => { ok: boolean; error?: string };
}

export const DocumentComputerCustomerModal: React.FC<Props> = ({
  isOpen,
  mode,
  defaultCustomerType = 'service',
  initialCustomer,
  onClose,
  onSaveSingle,
  onSaveBulk,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [customerType, setCustomerType] = useState<CustomerCategory>(defaultCustomerType);
  const [tags, setTags] = useState<CustomerTag[]>(['নিয়মিত']);
  const [note, setNote] = useState('');
  const [optedOut, setOptedOut] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (mode === 'single') {
      if (initialCustomer) {
        const inferredType: CustomerCategory =
          initialCustomer.customerType ||
          (initialCustomer.isBakiCustomer && !initialCustomer.isServiceCustomer
            ? 'baki'
            : 'service');
        setName(initialCustomer.name || '');
        setPhone(initialCustomer.phone || '');
        setAddress(initialCustomer.address || '');
        setCustomerType(inferredType);
        setTags(
          initialCustomer.tags.length
            ? initialCustomer.tags
            : inferredType === 'baki'
              ? ['বাকি কাস্টমার']
              : ['সার্ভিস']
        );
        setNote(initialCustomer.note || '');
        setOptedOut(Boolean(initialCustomer.optedOut));
      } else {
        setName('');
        setPhone('');
        setAddress('');
        setCustomerType(defaultCustomerType);
        setTags(defaultCustomerType === 'baki' ? ['বাকি কাস্টমার'] : ['সার্ভিস']);
        setNote('');
        setOptedOut(false);
      }
    } else {
      setBulkText('');
      setCustomerType(defaultCustomerType);
      setTags(defaultCustomerType === 'baki' ? ['বাকি কাস্টমার'] : ['সার্ভিস']);
    }
  }, [isOpen, mode, initialCustomer, defaultCustomerType]);

  if (!isOpen) return null;

  const toggleTag = (tag: CustomerTag) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSelectCustomerType = (nextType: CustomerCategory) => {
    setCustomerType(nextType);
    setTags((prev) => {
      const cleaned = prev.filter((t) =>
        nextType === 'baki' ? t !== 'সার্ভিস' : t !== 'বাকি কাস্টমার'
      );
      const targetTag: CustomerTag = nextType === 'baki' ? 'বাকি কাস্টমার' : 'সার্ভিস';
      return cleaned.includes(targetTag) ? cleaned : [targetTag, ...cleaned];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'single') {
      const res = onSaveSingle({
        id: initialCustomer?.manualId,
        name,
        phone,
        address,
        customerType,
        tags,
        note,
        optedOut,
      });
      if (!res.ok) {
        setError(res.error || 'তথ্য সংরক্ষণ করা যায়নি।');
        return;
      }
      onClose();
    } else {
      if (!bulkText.trim()) {
        setError('কমপক্ষে একটি মোবাইল নম্বর বা কাস্টমারের তথ্য দিন।');
        return;
      }
      const res = onSaveBulk(bulkText, tags, customerType);
      if (!res.ok) {
        setError(res.error || 'বাল্ক কাস্টমার যোগ করা যায়নি।');
        return;
      }
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dc-customer-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              {mode === 'single' ? <UserPlus className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
            </span>
            <div>
              <h3 id="dc-customer-modal-title" className="text-base font-bold text-slate-900">
                {mode === 'bulk'
                  ? 'একসাথে অনেক কাস্টমার যোগ (Bulk)'
                  : initialCustomer?.manualId
                    ? 'কাস্টমার তথ্য এডিট করুন'
                    : 'নতুন কাস্টমার যোগ করুন'}
              </h3>
              <p className="text-xs text-slate-500">
                {mode === 'bulk'
                  ? 'প্রতি লাইনে নাম, নম্বর ও ঠিকানা বা কমা দিয়ে শুধু মোবাইল নম্বর লিখুন'
                  : 'ভবিষ্যতে নতুন প্রডাক্ট প্রমোশন ও ইনভয়েসের জন্য সংরক্ষণ করুন'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="কাস্টমার ফর্ম বন্ধ করুন"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          id="dc-customer-form"
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4"
        >
          <div>
            <span className="block text-xs font-semibold text-slate-700">কাস্টমারের ধরন *</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSelectCustomerType('service')}
                aria-pressed={customerType === 'service'}
                className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                  customerType === 'service'
                    ? 'border-sky-600 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                সার্ভিসের কাস্টমার
              </button>
              <button
                type="button"
                onClick={() => handleSelectCustomerType('baki')}
                aria-pressed={customerType === 'baki'}
                className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                  customerType === 'baki'
                    ? 'border-amber-600 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                বাকির কাস্টমার
              </button>
            </div>
          </div>

          {mode === 'single' ? (
            <>
              <div>
                <label htmlFor="cust-name" className="block text-xs font-semibold text-slate-700">
                  কাস্টমারের নাম *
                </label>
                <input
                  id="cust-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  placeholder="যেমন: মো. রাশেদুল ইসলাম"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label htmlFor="cust-phone" className="block text-xs font-semibold text-slate-700">
                  মোবাইল নম্বর (WhatsApp / SMS) *
                </label>
                <input
                  id="cust-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setError('');
                  }}
                  placeholder="017XXXXXXXX"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label htmlFor="cust-address" className="block text-xs font-semibold text-slate-700">
                  ঠিকানা / এলাকা (ঐচ্ছিক)
                </label>
                <input
                  id="cust-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="যেমন: চান্দনা চৌরাস্তা, গাজীপুর"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">কাস্টমার ট্যাগ</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CUSTOMER_TAGS.map((tag) => {
                    const active = tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        aria-pressed={active}
                        className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="cust-note" className="block text-xs font-semibold text-slate-700">
                  নোট / পছন্দের পণ্য (ঐচ্ছিক)
                </label>
                <input
                  id="cust-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="যেমন: প্রিন্টার কালি ও ক্যাবল নিয়মিত নেয়"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={optedOut}
                  onChange={(e) => setOptedOut(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                <span>প্রমোশনাল মেসেজ পাঠানো বন্ধ রাখুন (Opt-out)</span>
              </label>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="cust-bulk" className="block text-xs font-semibold text-slate-700">
                  কাস্টমার তালিকা বা নম্বর পেস্ট করুন *
                </label>
                <textarea
                  id="cust-bulk"
                  rows={6}
                  value={bulkText}
                  onChange={(e) => {
                    setBulkText(e.target.value);
                    setError('');
                  }}
                  placeholder={'রহমান সাহেব, 01711000000, জয়দেবপুর\nকরিম মিয়া, 01812345678\n01911223344, 01611223344'}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  ডুপ্লিকেট বা আগে থেকে সেভ থাকা নম্বর অটোমেটিক বাদ পড়বে।
                </p>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">সবার জন্য ট্যাগ</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CUSTOMER_TAGS.map((tag) => {
                    const active = tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        aria-pressed={active}
                        className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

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
            form="dc-customer-form"
            className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            {mode === 'bulk' ? 'তালিকায় যোগ করুন' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      </div>
    </div>
  );
};
