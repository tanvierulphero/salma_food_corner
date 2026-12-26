import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode, X, Printer } from 'lucide-react';

interface ShopQrModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShopQrModal: React.FC<ShopQrModalProps> = ({ isOpen, onClose }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const shopUrl = 'https://localmarket247.top/print';

  useEffect(() => {
    if (!isOpen) return;
    QRCode.toDataURL(shopUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 280,
      color: {
        dark: '#065f46',
        light: '#ffffff',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <QrCode className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-xl font-bold text-slate-900">ডকুমেন্ট কম্পিউটার</h2>
          <p className="mt-0.5 text-xs font-semibold text-emerald-700">অনলাইন প্রিন্ট অর্ডার ও পেমেন্ট কিউআর কোড</p>
          <p className="mt-1 text-xs text-slate-500">গ্রাহক স্ক্যান করে সরাসরি প্রিন্ট অর্ডার ও পেমেন্ট করতে পারবেন</p>
        </div>

        <div className="mt-5 flex justify-center">
          {qrDataUrl ? (
            <div className="rounded-2xl border-2 border-emerald-600 bg-white p-3 shadow-sm">
              <img
                src={qrDataUrl}
                alt="ডকুমেন্ট কম্পিউটার QR Code"
                className="h-[240px] w-[240px] object-contain"
              />
            </div>
          ) : (
            <div className="flex h-[240px] w-[240px] flex-col items-center justify-center rounded-2xl border-2 border-emerald-600 bg-emerald-50 text-emerald-800">
              <QrCode className="mb-2 h-10 w-10 animate-pulse" />
              <span className="text-xs font-semibold">কিউআর কোড তৈরি হচ্ছে...</span>
            </div>
          )}
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-2.5 text-center">
          <p className="text-[11px] font-semibold text-slate-600">ওয়েবসাইট লিংক:</p>
          <p className="text-xs font-bold text-emerald-700 select-all">{shopUrl}</p>
        </div>

        <div className="mt-5 flex gap-3">
          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download="document-computer-qr.png"
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Download className="h-4 w-4" />
              <span>ডাউনলোড করুন</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            <span>প্রিন্ট কার্ড</span>
          </button>
        </div>
      </div>
    </div>
  );
};
