import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  ExternalLink,
  MessageSquareText,
  RefreshCw,
  X,
} from 'lucide-react';
import { parseMfsSmsMessage } from '../../utils/smsPaymentParser';

interface SmsVerifyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SmsLogItem {
  id: number;
  method: string;
  trx_id: string;
  amount: string | number;
  sender_phone: string | null;
  status: string;
  received_at: string;
  order_number?: string | null;
}

interface PendingPaymentItem {
  id: number;
  method: string;
  provider_reference: string;
  amount: string | number;
  order_number: string;
  customer_name: string | null;
}

const WEBHOOK_URL = 'https://localmarket247.top/print/sms_verify.php';

export const SmsVerifyModal: React.FC<SmsVerifyModalProps> = ({ isOpen, onClose }) => {
  const [smsToken, setSmsToken] = useState('');
  const [smsSender, setSmsSender] = useState('');
  const [smsText, setSmsText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [resultMsg, setResultMsg] = useState<{
    type: 'success' | 'warn' | 'error';
    text: string;
  } | null>(null);
  const [logs, setLogs] = useState<SmsLogItem[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PendingPaymentItem[]>([]);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showSetup, setShowSetup] = useState(false);

  const parsed = useMemo(() => {
    if (!smsText.trim()) return null;
    return parseMfsSmsMessage(smsText, smsSender);
  }, [smsText, smsSender]);

  if (!isOpen) return null;

  const handlePasteFromClipboard = async () => {
    setResultMsg(null);
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      setResultMsg({
        type: 'error',
        text: 'এই ব্রাউজারে অটো-পেস্ট চালু নেই—নিচের বক্সে চাপ দিয়ে Paste করুন।',
      });
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setSmsText(text.trim());
      } else {
        setResultMsg({
          type: 'warn',
          text: 'ক্লিপবোর্ড খালি। আগে বিকাশ/নগদ/রকেটের SMS কপি করুন।',
        });
      }
    } catch {
      setResultMsg({
        type: 'error',
        text: 'ক্লিপবোর্ড পড়ার অনুমতি মেলেনি—নিচের বক্সে নিজে Paste করুন।',
      });
    }
  };

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(WEBHOOK_URL);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // ignore
    }
  };

  const fetchStatusLogs = async () => {
    const cleanToken = smsToken.trim();
    if (!cleanToken) {
      setResultMsg({
        type: 'error',
        text: 'আগে print.php থেকে তৈরি করা SMS টোকেন বসান।',
      });
      return;
    }
    setLoadingLogs(true);
    setResultMsg(null);
    try {
      const res = await fetch(WEBHOOK_URL, {
        method: 'GET',
        headers: { Authorization: `Bearer ${cleanToken}` },
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setResultMsg({
          type: 'error',
          text: data.error || 'লগ লোড করা যায়নি। টোকেন যাচাই করুন।',
        });
        return;
      }
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setPendingPayments(Array.isArray(data.pending_payments) ? data.pending_payments : []);
    } catch {
      setResultMsg({
        type: 'error',
        text: 'সার্ভারে কানেক্ট করা যায়নি। ইন্টারনেট ও sms_verify.php আপলোড আছে কি না দেখুন।',
      });
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanToken = smsToken.trim();
    if (!cleanToken) {
      setResultMsg({
        type: 'error',
        text: 'প্রথমে print.php থেকে তৈরি করা SMS টোকেন বসান।',
      });
      return;
    }
    if (!smsText.trim()) {
      setResultMsg({ type: 'error', text: 'পেমেন্ট SMS-এর লেখা পেস্ট করুন।' });
      return;
    }

    setSubmitting(true);
    setResultMsg(null);
    try {
      const res = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cleanToken}`,
        },
        body: JSON.stringify({
          sender: smsSender.trim(),
          message: smsText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setResultMsg({
          type: 'error',
          text: data.message || data.error || 'SMS যাচাই করা যায়নি।',
        });
        return;
      }

      if (data.status === 'matched') {
        setResultMsg({ type: 'success', text: data.message });
        setSmsText('');
        await fetchStatusLogs();
      } else if (data.status === 'duplicate' || data.status === 'unmatched' || data.status === 'amount_mismatch') {
        setResultMsg({ type: 'warn', text: data.message });
        await fetchStatusLogs();
      } else {
        setResultMsg({ type: 'error', text: data.message || 'SMS গ্রহণযোগ্য নয়।' });
      }
    } catch {
      setResultMsg({
        type: 'error',
        text: 'সার্ভারে কানেক্ট করা যায়নি। লাইভে sms_verify.php আপলোড আছে কি না যাচাই করুন।',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs">
      <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <MessageSquareText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                SMS পেমেন্ট যাচাই (অটো)
              </h2>
              <p className="text-xs text-slate-500">
                বিকাশ, নগদ ও রকেট SMS পড়ে অর্ডার স্ট্যাটাস Paid করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {resultMsg && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                resultMsg.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : resultMsg.type === 'warn'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {resultMsg.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{resultMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleVerifySubmit} className="space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">
                  SMS API টোকেন
                </label>
                <a
                  href="https://localmarket247.top/print/print.php"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  <span>print.php থেকে টোকেন নিন</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <input
                type="password"
                value={smsToken}
                onChange={(e) => setSmsToken(e.target.value)}
                placeholder="pf_sms_..."
                autoComplete="off"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                নিরাপত্তার জন্য টোকেন ব্রাউজারে সেভ করা হয় না—সেশন শেষে মুছে যায়।
              </p>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">
                  পেমেন্ট SMS টেক্সট
                </label>
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>ক্লিপবোর্ড থেকে পেস্ট</span>
                </button>
              </div>
              <input
                type="text"
                value={smsSender}
                onChange={(e) => setSmsSender(e.target.value)}
                placeholder="প্রেরক (ঐচ্ছিক, যেমন: bKash / NAGAD / 16216)"
                className="mb-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              <textarea
                rows={3}
                value={smsText}
                onChange={(e) => setSmsText(e.target.value)}
                placeholder="You have received Tk 500.00 from 017... TrxID ..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {parsed && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs ${
                  parsed.ok
                    ? 'border-sky-200 bg-sky-50 text-sky-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {parsed.ok ? (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
                    <span>মাধ্যম: {parsed.method.toUpperCase()}</span>
                    <span>টাকা: ৳{parsed.amount.toFixed(2)}</span>
                    <span>TrxID: {parsed.trxId}</span>
                    {parsed.senderPhone && <span>প্রেরক: {parsed.senderPhone}</span>}
                  </div>
                ) : (
                  <span className="font-semibold">{parsed.reason}</span>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting || (parsed !== null && !parsed.ok)}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <MessageSquareText className="h-4 w-4" />
                <span>{submitting ? 'যাচাই হচ্ছে...' : 'যাচাই ও স্ট্যাটাস আপডেট'}</span>
              </button>
              <button
                type="button"
                onClick={fetchStatusLogs}
                disabled={loadingLogs}
                className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                <span>লগ</span>
              </button>
            </div>
          </form>

          {/* Pending payments + Recent SMS logs */}
          {pendingPayments.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <p className="mb-1.5 text-xs font-bold text-amber-900">
                অপেক্ষমাণ পেমেন্ট ({pendingPayments.length}টি)
              </p>
              <div className="space-y-1.5">
                {pendingPayments.slice(0, 5).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-amber-100"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{p.order_number}</span>
                      <span className="ml-1.5 text-slate-500">
                        {p.method.toUpperCase()} · {p.provider_reference}
                      </span>
                    </div>
                    <span className="font-bold text-amber-800 tabular-nums">
                      ৳{Number(p.amount).toFixed(0)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {logs.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="mb-1.5 text-xs font-bold text-slate-800">
                সর্বশেষ SMS যাচাই লগ ({logs.length}টি)
              </p>
              <div className="space-y-1.5">
                {logs.slice(0, 6).map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] border border-slate-200"
                  >
                    <div>
                      <span className="font-bold text-slate-900">
                        {l.method.toUpperCase()} {l.trx_id}
                      </span>
                      <span className="ml-1.5 text-slate-500">
                        ৳{Number(l.amount).toFixed(0)}
                      </span>
                    </div>
                    <span
                      className={`font-bold ${
                        l.status === 'matched' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {l.status === 'matched'
                        ? `যাচাই${l.order_number ? ` (${l.order_number})` : ''}`
                        : 'অপেক্ষমাণ'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Background Auto-Forwarding Setup Guide */}
          <div className="rounded-xl border border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setShowSetup((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-bold text-slate-800"
            >
              <span>ব্যাকগ্রাউন্ডে ১০০% অটো SMS পড়ার সেটআপ (Android)</span>
              <span className="text-slate-500">{showSetup ? '▲' : '▼'}</span>
            </button>
            {showSetup && (
              <div className="space-y-2 border-t border-slate-200 px-3.5 py-3 text-[11px] leading-relaxed text-slate-700">
                <p>
                  ব্রাউজার নিজে থেকে সরাসরি ফোনের SMS পড়তে পারে না। মোবাইলে আসা বিকাশ/নগদ/রকেট SMS অটোমেটিক সার্ভারে পাঠাতে Play Store থেকে <strong>SMS Forwarder</strong> অথবা <strong>MacroDroid</strong> অ্যাপ ব্যবহার করুন:
                </p>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
                  <code className="truncate font-semibold text-emerald-800">{WEBHOOK_URL}</code>
                  <button
                    type="button"
                    onClick={handleCopyWebhook}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedUrl ? 'কপি হয়েছে' : 'কপি'}</span>
                  </button>
                </div>
                <ul className="list-disc space-y-1 pl-4">
                  <li>Method: <strong>POST (JSON)</strong></li>
                  <li>Header: <code>Authorization: Bearer আপনার_টোকেন</code></li>
                  <li>Body: <code>{'{"sender":"%from%","message":"%text%"}'}</code></li>
                  <li>Filter: প্রেরক <strong>bKash, NAGAD, 16216</strong> হলে ফরওয়ার্ড করবে</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
