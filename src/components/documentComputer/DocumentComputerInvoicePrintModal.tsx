import React, { useEffect, useState } from 'react';
import {
  Printer,
  RotateCcw,
  RotateCw,
  Settings2,
  X,
} from 'lucide-react';
import { formatDateDMY } from '../../utils/dateFormatter';
import {
  rotateInvoiceAngle,
  type InvoicePaperSize,
  type InvoiceRotation,
  type InvoiceShopSettings,
  type SalesInvoiceRecord,
} from '../../utils/documentComputerInvoice';

interface Props {
  invoice: SalesInvoiceRecord | null;
  shopSettings: InvoiceShopSettings;
  onUpdateShopSettings: (next: InvoiceShopSettings) => void;
  onUpdateInvoicePrintPrefs: (
    invoiceId: string,
    prefs: { lastRotation: InvoiceRotation; lastPaperSize: InvoicePaperSize }
  ) => void;
  onClose: () => void;
}

const PAPER_DIMS: Record<InvoicePaperSize, { widthPx: number; label: string; paddingPx: number; sidewaysScale: number }> = {
  a4: { widthPx: 660, label: 'A4', paddingPx: 28, sidewaysScale: 0.78 },
  a5: { widthPx: 490, label: 'A5', paddingPx: 22, sidewaysScale: 0.92 },
  thermal80: { widthPx: 320, label: 'রিসিপ্ট 80mm', paddingPx: 16, sidewaysScale: 1 },
};

const ROTATION_ANGLES: InvoiceRotation[] = [0, 90, 180, 270];

export const DocumentComputerInvoicePrintModal: React.FC<Props> = ({
  invoice,
  shopSettings,
  onUpdateShopSettings,
  onUpdateInvoicePrintPrefs,
  onClose,
}) => {
  const [rotation, setRotation] = useState<InvoiceRotation>(0);
  const [paperSize, setPaperSize] = useState<InvoicePaperSize>('a4');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftShop, setDraftShop] = useState<InvoiceShopSettings>(shopSettings);

  useEffect(() => {
    if (invoice) {
      setRotation(invoice.lastRotation ?? 0);
      setPaperSize(invoice.lastPaperSize ?? 'a4');
      setSettingsOpen(false);
      setDraftShop(shopSettings);
    }
  }, [invoice, shopSettings]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-sales-invoice');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      cleanup();
      window.removeEventListener('afterprint', cleanup);
    };
  }, []);

  if (!invoice) return null;

  const isSideways = rotation === 90 || rotation === 270;
  const paper = PAPER_DIMS[paperSize];
  const isThermal = paperSize === 'thermal80';
  const previewScale = isSideways ? paper.sidewaysScale : 1;

  const applyRotation = (nextAngle: InvoiceRotation) => {
    setRotation(nextAngle);
    onUpdateInvoicePrintPrefs(invoice.id, {
      lastRotation: nextAngle,
      lastPaperSize: paperSize,
    });
  };

  const applyPaperSize = (nextSize: InvoicePaperSize) => {
    setPaperSize(nextSize);
    onUpdateInvoicePrintPrefs(invoice.id, {
      lastRotation: rotation,
      lastPaperSize: nextSize,
    });
  };

  const handlePrint = () => {
    document.body.classList.add('printing-sales-invoice');
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleSaveShopSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateShopSettings({
      shopName: draftShop.shopName.trim() || 'ডকুমেন্ট কম্পিউটার',
      tagline: draftShop.tagline.trim(),
      phone: draftShop.phone.trim(),
      address: draftShop.address.trim(),
      footerNote: draftShop.footerNote.trim(),
    });
    setSettingsOpen(false);
  };

  return (
    <div
      className="sales-invoice-print-overlay fixed inset-0 z-50 flex flex-col bg-slate-900/50 backdrop-blur-[2px]"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-print-title"
    >
      {/* Controls Toolbar (hidden during print) */}
      <div className="relative z-20 shrink-0 border-b border-slate-200 bg-white px-4 py-3 shadow-sm print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h3 id="invoice-print-title" className="text-base font-bold text-slate-900">
              ইনভয়েস প্রিন্ট প্রিভিউ — {invoice.invoiceNo}
            </h3>
            <p className="text-xs text-slate-500">
              প্রিন্টের আগে প্রয়োজন মতো ঘুরিয়ে (Rotate) নিন
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Rotate Controls */}
            <div
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1"
              role="group"
              aria-label="ইনভয়েস ঘোরানোর নিয়ন্ত্রণ"
            >
              <button
                type="button"
                onClick={() => applyRotation(rotateInvoiceAngle(rotation, -90))}
                aria-label="বামে 90 ডিগ্রি ঘোরান"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>বামে</span>
              </button>

              <span
                data-testid="invoice-rotation-value"
                className="min-w-[44px] text-center text-xs font-bold text-emerald-700 tabular-nums"
              >
                {rotation}°
              </span>

              <button
                type="button"
                onClick={() => applyRotation(rotateInvoiceAngle(rotation, 90))}
                aria-label="ডানে 90 ডিগ্রি ঘোরান"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-100"
              >
                <span>ডানে</span>
                <RotateCw className="h-3.5 w-3.5" />
              </button>

              <div className="mx-0.5 hidden h-5 w-px bg-slate-200 md:block" />
              <div className="hidden items-center gap-0.5 md:flex">
                {ROTATION_ANGLES.map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => applyRotation(deg)}
                    aria-label={`${deg} ডিগ্রি`}
                    className={`min-h-[34px] rounded-md px-2 text-[11px] font-semibold tabular-nums ${
                      rotation === deg
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>

            {/* Paper Size */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {(Object.keys(PAPER_DIMS) as InvoicePaperSize[]).map((sizeKey) => (
                <button
                  key={sizeKey}
                  type="button"
                  onClick={() => applyPaperSize(sizeKey)}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap ${
                    paperSize === sizeKey
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {PAPER_DIMS[sizeKey].label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-label="দোকানের তথ্য এডিট করুন"
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                settingsOpen
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Settings2 className="h-4 w-4" />
              <span>দোকানের তথ্য</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <Printer className="h-4 w-4" />
              <span>প্রিন্ট / PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="প্রিন্ট প্রিভিউ বন্ধ করুন"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Inline Shop Header Editor */}
        {settingsOpen && (
          <form
            onSubmit={handleSaveShopSettings}
            className="mx-auto mt-3 grid max-w-6xl grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <input
              type="text"
              value={draftShop.shopName}
              onChange={(e) => setDraftShop((p) => ({ ...p, shopName: e.target.value }))}
              placeholder="দোকানের নাম"
              aria-label="দোকানের নাম"
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
            />
            <input
              type="text"
              value={draftShop.tagline}
              onChange={(e) => setDraftShop((p) => ({ ...p, tagline: e.target.value }))}
              placeholder="সার্ভিস বিবরণ"
              aria-label="সার্ভিস বিবরণ"
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            />
            <input
              type="text"
              value={draftShop.phone}
              onChange={(e) => setDraftShop((p) => ({ ...p, phone: e.target.value }))}
              placeholder="দোকানের ফোন"
              aria-label="দোকানের ফোন"
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            />
            <input
              type="text"
              value={draftShop.address}
              onChange={(e) => setDraftShop((p) => ({ ...p, address: e.target.value }))}
              placeholder="ঠিকানা"
              aria-label="দোকানের ঠিকানা"
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={draftShop.footerNote}
                onChange={(e) => setDraftShop((p) => ({ ...p, footerNote: e.target.value }))}
                placeholder="ফুটার নোট"
                aria-label="মেমো ফুটার নোট"
                className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
              />
              <button
                type="submit"
                className="min-h-[38px] shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
              >
                সেভ
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Preview Canvas (strictly clipped under toolbar) */}
      <div className="relative z-0 min-h-0 flex-1 overflow-auto p-4 sm:p-8 print:overflow-visible print:p-0">
        <div
          className="flex min-h-full items-center justify-center"
          style={{
            padding: isSideways ? '56px 24px' : '16px',
          }}
        >
          <div
            data-testid="invoice-print-stage"
            data-rotation={rotation}
            data-paper={paperSize}
            className="flex items-center justify-center transition-all duration-200"
          >
            <div
              className="sales-invoice-print-frame border border-slate-300 bg-white text-slate-900 shadow-xl transition-transform duration-200"
              style={{
                width: `${paper.widthPx}px`,
                padding: `${paper.paddingPx}px`,
                boxSizing: 'border-box',
                transform: `rotate(${rotation}deg) scale(${previewScale})`,
                transformOrigin: 'center center',
              }}
            >
              {/* Header */}
              <div
                className={`border-b-2 border-slate-800 pb-3 ${
                  isThermal ? 'text-center' : 'flex items-start justify-between gap-4'
                }`}
              >
                <div>
                  <h2 className={`${isThermal ? 'text-lg' : 'text-2xl'} font-bold text-slate-900`}>
                    {shopSettings.shopName || 'ডকুমেন্ট কম্পিউটার'}
                  </h2>
                  {shopSettings.tagline && (
                    <p className="mt-0.5 text-xs text-slate-600">{shopSettings.tagline}</p>
                  )}
                  {(shopSettings.address || shopSettings.phone) && (
                    <p className="mt-1 text-[11px] font-medium text-slate-700">
                      {shopSettings.address}
                      {shopSettings.address && shopSettings.phone ? ' · ' : ''}
                      {shopSettings.phone ? `ফোন: ${shopSettings.phone}` : ''}
                    </p>
                  )}
                </div>

                <div className={`${isThermal ? 'mt-2 border-t border-dashed border-slate-300 pt-2' : 'shrink-0 text-right'}`}>
                  <span className="inline-block rounded bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    ক্যাশ মেমো / INVOICE
                  </span>
                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {invoice.invoiceNo}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    তারিখ: {formatDateDMY(invoice.date)}
                    {invoice.time ? ` · ${invoice.time}` : ''}
                  </p>
                </div>
              </div>

              {/* Customer Details */}
              <div className="mt-3 flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
                <div>
                  <span className="text-[10px] font-semibold text-slate-500">কাস্টমার:</span>
                  <p className="font-bold text-slate-900">{invoice.customerName}</p>
                  {invoice.customerPhone && (
                    <p className="text-[11px] text-slate-600">ফোন: {invoice.customerPhone}</p>
                  )}
                  {invoice.customerAddress && (
                    <p className="text-[11px] text-slate-600">{invoice.customerAddress}</p>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-[10px] font-semibold text-slate-500">অবস্থা:</span>
                  <p
                    className={`font-bold ${
                      invoice.dueAmount <= 0
                        ? 'text-emerald-700'
                        : invoice.paidAmount > 0
                          ? 'text-amber-700'
                          : 'text-rose-700'
                    }`}
                  >
                    {invoice.dueAmount <= 0
                      ? 'পরিশোধিত (PAID)'
                      : invoice.paidAmount > 0
                        ? 'আংশিক বাকি'
                        : 'বাকি (DUE)'}
                  </p>
                </div>
              </div>

              {/* Items Table */}
              <table className="mt-3 w-full border-collapse text-xs">
                <thead>
                  <tr className="border-y border-slate-800 bg-slate-100 text-left text-[11px] font-bold text-slate-800">
                    <th className="py-1.5 px-2" style={{ width: '32px' }}>#</th>
                    <th className="py-1.5 px-2">বিবরণ</th>
                    <th className="py-1.5 px-2 text-center" style={{ width: '56px' }}>পরিমাণ</th>
                    <th className="py-1.5 px-2 text-right" style={{ width: '76px' }}>দর</th>
                    <th className="py-1.5 px-2 text-right" style={{ width: '88px' }}>মোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {invoice.items.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="py-2 px-2 text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="py-2 px-2">
                        <span className="font-semibold text-slate-900">{item.name}</span>
                        {!isThermal && item.source === 'custom_service' && (
                          <span className="ml-1.5 text-[10px] text-slate-500">(সার্ভিস)</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center font-medium tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums">
                        ৳{item.unitPrice.toLocaleString('en-US')}
                      </td>
                      <td className="py-2 px-2 text-right font-bold tabular-nums">
                        ৳{item.lineTotal.toLocaleString('en-US')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals Summary */}
              <div
                className="mt-3 border-t border-slate-800 pt-2.5"
                style={isThermal ? undefined : { marginLeft: 'auto', maxWidth: '280px' }}
              >
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-600">সাবটোটাল:</span>
                    <span className="font-semibold tabular-nums">
                      ৳ {invoice.subtotal.toLocaleString('en-US')}
                    </span>
                  </div>
                  {invoice.discount > 0 && (
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-600">ডিসকাউন্ট:</span>
                      <span className="font-semibold text-rose-700 tabular-nums">
                        - ৳ {invoice.discount.toLocaleString('en-US')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-4 border-t border-slate-300 pt-1 text-sm font-bold text-slate-900">
                    <span>সর্বমোট বিল:</span>
                    <span className="tabular-nums">
                      ৳ {invoice.totalAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 text-emerald-700">
                    <span className="font-semibold">নগদ জমা:</span>
                    <span className="font-bold tabular-nums">
                      ৳ {invoice.paidAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div
                    className={`flex justify-between gap-4 font-bold ${
                      invoice.dueAmount > 0 ? 'text-amber-800' : 'text-slate-500'
                    }`}
                  >
                    <span>বাকি:</span>
                    <span className="tabular-nums">
                      ৳ {invoice.dueAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
              </div>

              {invoice.note && (
                <p className="mt-3 rounded border border-dashed border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-600">
                  <strong>নোট:</strong> {invoice.note}
                </p>
              )}

              {/* Footer / Signatures */}
              <div
                className={`mt-6 border-t border-slate-200 pt-3 text-[11px] text-slate-600 ${
                  isThermal ? 'text-center' : 'flex items-end justify-between gap-4'
                }`}
              >
                {!isThermal && (
                  <div className="border-t border-slate-400 pt-1 text-center text-[10px]" style={{ width: '128px' }}>
                    ক্রেতার স্বাক্ষর
                  </div>
                )}
                <p className="text-center font-medium text-slate-700">
                  {shopSettings.footerNote || 'আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!'}
                </p>
                {!isThermal && (
                  <div className="border-t border-slate-400 pt-1 text-center text-[10px]" style={{ width: '128px' }}>
                    বিক্রেতার স্বাক্ষর
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
