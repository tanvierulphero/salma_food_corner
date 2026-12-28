import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  ExternalLink,
  MessageSquareText,
  RefreshCw,
  Save,
  Trash2,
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
  const [savedTokenName, setSavedTokenName] = useState<string | null>(null);
  const [editingToken, setEditingToken] = useState(false);
  const [checkingSaved, setCheckingSaved] = useState(false);
  const [savingToken, setSavingToken] = useState(false);
  const [clearingToken, setClearingToken] = useState(false);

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
  const [deletingLogId, setDeletingLogId] = useState<number | null>(null);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);
  const [clearingAllLogs, setClearingAllLogs] = useState(false);

  const parsed = useMemo(() => {
    if (!smsText.trim()) return null;
    return parseMfsSmsMessage(smsText, smsSender);
  }, [smsText, smsSender]);

  const buildHeaders = useCallback(
    (includeJson = false): Record<string, string> => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'DocumentComputerApp',
      };
      if (includeJson) {
        headers['Content-Type'] = 'application/json';
      }
      const cleanToken = smsToken.trim();
      if (cleanToken) {
        headers.Authorization = `Bearer ${cleanToken}`;
      }
      return headers;
    },
    [smsToken]
  );

  // Check if an HttpOnly cookie token is already saved when the modal opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setCheckingSaved(true);
    setResultMsg(null);

    fetch(WEBHOOK_URL, {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'DocumentComputerApp' },
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!active) return;
        if (res.ok && data && data.ok) {
          if (data.token_saved) {
            setSavedTokenName(String(data.token_name || 'সংরক্ষিত টোকেন'));
            setEditingToken(false);
          }
          setLogs(Array.isArray(data.logs) ? data.logs : []);
          setPendingPayments(Array.isArray(data.pending_payments) ? data.pending_payments : []);
        } else {
          setSavedTokenName(null);
        }
      })
      .catch(() => {
        // Offline or not yet uploaded on live server — keep input visible quietly
      })
      .finally(() => {
        if (active) setCheckingSaved(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveToken = async () => {
    const cleanToken = smsToken.trim();
    if (!cleanToken) {
      setResultMsg({
        type: 'error',
        text: 'সেভ করার আগে print.php থেকে কপি করা SMS টোকেন বসান।',
      });
      return;
    }

    setSavingToken(true);
    setResultMsg(null);
    try {
      const res = await fetch(WEBHOOK_URL, {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({ action: 'save_token' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        setResultMsg({
          type: 'error',
          text: data?.error || 'টোকেন সেভ করা যায়নি। সঠিক সক্রিয় টোকেন দিন।',
        });
        return;
      }

      setSavedTokenName(String(data.token_name || 'সংরক্ষিত টোকেন'));
      setSmsToken('');
      setEditingToken(false);
      setResultMsg({
        type: 'success',
        text: data.message || 'টোকেন নিরাপদে সেভ হয়েছে!',
      });
      // Immediately load pending payments & recent logs using the saved cookie
      await fetchStatusLogs(true);
    } catch {
      setResultMsg({
        type: 'error',
        text: 'সার্ভারে কানেক্ট করা যায়নি। লাইভে sms_verify.php আপডেট আছে কি না দেখুন।',
      });
    } finally {
      setSavingToken(false);
    }
  };

  const handleClearSavedToken = async () => {
    setClearingToken(true);
    setResultMsg(null);
    try {
      await fetch(WEBHOOK_URL, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'DocumentComputerApp',
        },
        body: JSON.stringify({ action: 'clear_token' }),
      });
      setSavedTokenName(null);
      setSmsToken('');
      setEditingToken(false);
      setLogs([]);
      setPendingPayments([]);
      setResultMsg({ type: 'warn', text: 'সংরক্ষিত টোকেন মুছে ফেলা হয়েছে।' });
    } catch {
      setResultMsg({ type: 'error', text: 'টোকেন মোছা যায়নি। ইন্টারনেট সংযোগ দেখুন।' });
    } finally {
      setClearingToken(false);
    }
  };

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

  const fetchStatusLogs = async (skipClearMsg = false) => {
    if (!savedTokenName && !smsToken.trim()) {
      setResultMsg({
        type: 'error',
        text: 'আগে print.php থেকে তৈরি করা SMS টোকেন বসান বা সেভ করুন।',
      });
      return;
    }
    setLoadingLogs(true);
    if (!skipClearMsg) setResultMsg(null);
    try {
      const res = await fetch(WEBHOOK_URL, {
        method: 'GET',
        credentials: 'include',
        headers: buildHeaders(false),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        if (res.status === 401 || res.status === 403) {
          setSavedTokenName(null);
        }
        setResultMsg({
          type: 'error',
          text: data?.error || 'লগ লোড করা যায়নি। টোকেন যাচাই করুন।',
        });
        return;
      }
      if (data.token_saved) {
        setSavedTokenName(String(data.token_name || 'সংরক্ষিত টোকেন'));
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
    if (!savedTokenName && !smsToken.trim()) {
      setResultMsg({
        type: 'error',
        text: 'প্রথমে print.php থেকে তৈরি করা SMS টোকেন বসান ও সেভ করুন।',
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
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({
          sender: smsSender.trim(),
          message: smsText.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        if (res.status === 401 || res.status === 403) {
          setSavedTokenName(null);
        }
        setResultMsg({
          type: 'error',
          text: data?.message || data?.error || 'SMS যাচাই করা যায়নি।',
        });
        return;
      }

      if (data.status === 'matched') {
        setResultMsg({ type: 'success', text: data.message });
        setSmsText('');
        await fetchStatusLogs(true);
      } else if (
        data.status === 'duplicate' ||
        data.status === 'unmatched' ||
        data.status === 'amount_mismatch'
      ) {
        setResultMsg({ type: 'warn', text: data.message });
        await fetchStatusLogs(true);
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

  const handleDeleteSmsLog = async (logId: number) => {
    setDeletingLogId(logId);
    setResultMsg(null);
    try {
      const res = await fetch(WEBHOOK_URL, {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({ action: 'delete_sms_log', log_id: logId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        setResultMsg({
          type: 'error',
          text: data?.error || 'SMS লগটি মুছে ফেলা যায়নি।',
        });
        return;
      }
      setLogs((prev) => prev.filter((item) => item.id !== logId));
      setResultMsg({
        type: 'success',
        text: data.message || 'SMS লগটি cPanel ডাটাবেজ থেকে মুছে ফেলা হয়েছে।',
      });
    } catch {
      setResultMsg({
        type: 'error',
        text: 'সার্ভারে কানেক্ট করা যায়নি। লাইভে sms_verify.php আপডেট আছে কি না দেখুন।',
      });
    } finally {
      setDeletingLogId(null);
    }
  };

  const handleClearAllSmsLogs = async () => {
    setClearingAllLogs(true);
    setResultMsg(null);
    try {
      const res = await fetch(WEBHOOK_URL, {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({ action: 'clear_sms_logs' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        setResultMsg({
          type: 'error',
          text: data?.error || 'SMS লগগুলো মুছে ফেলা যায়নি।',
        });
        return;
      }
      setLogs([]);
      setConfirmClearLogs(false);
      setResultMsg({
        type: 'success',
        text: data.message || 'সকল SMS লগ cPanel ডাটাবেজ থেকে মুছে ফেলা হয়েছে।',
      });
    } catch {
      setResultMsg({
        type: 'error',
        text: 'সার্ভারে কানেক্ট করা যায়নি। লাইভে sms_verify.php আপডেট আছে কি না দেখুন।',
      });
    } finally {
      setClearingAllLogs(false);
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

              {checkingSaved ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                  সংরক্ষিত টোকেন চেক হচ্ছে...
                </div>
              ) : savedTokenName && !editingToken ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>টোকেন সেভ আছে: {savedTokenName}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingToken(true)}
                      className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      পরিবর্তন
                    </button>
                    <button
                      type="button"
                      onClick={handleClearSavedToken}
                      disabled={clearingToken}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>মুছুন</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={smsToken}
                      onChange={(e) => setSmsToken(e.target.value)}
                      placeholder="pf_sms_..."
                      autoComplete="off"
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveToken}
                      disabled={savingToken || !smsToken.trim()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{savingToken ? 'সেভ হচ্ছে...' : 'সেভ করুন'}</span>
                    </button>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500">
                      “সেভ করুন” চাপলে নিরাপদ HttpOnly কুকিতে ৬ মাসের জন্য সেভ থাকবে—বারবার দিতে হবে না।
                    </p>
                    {editingToken && savedTokenName && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingToken(false);
                          setSmsToken('');
                        }}
                        className="shrink-0 text-[11px] font-semibold text-slate-500 hover:underline"
                      >
                        বাতিল
                      </button>
                    )}
                  </div>
                </>
              )}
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
                onClick={() => fetchStatusLogs(false)}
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
                    className="flex items-center justify-between gap-2 rounded-lg border border-amber-100 bg-white px-2.5 py-1.5 text-[11px]"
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
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">
                  সর্বশেষ SMS যাচাই লগ ({logs.length}টি)
                </p>
                {confirmClearLogs ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearAllSmsLogs}
                      disabled={clearingAllLogs}
                      className="rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      {clearingAllLogs ? 'মুছছে...' : 'নিশ্চিত মুছুন'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearLogs(false)}
                      disabled={clearingAllLogs}
                      className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      বাতিল
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearLogs(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>সব মুছুন</span>
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {logs.slice(0, 6).map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
                  >
                    <div>
                      <span className="font-bold text-slate-900">
                        {l.method.toUpperCase()} {l.trx_id}
                      </span>
                      <span className="ml-1.5 text-slate-500">
                        ৳{Number(l.amount).toFixed(0)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-bold ${
                          l.status === 'matched' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {l.status === 'matched'
                          ? `যাচাই${l.order_number ? ` (${l.order_number})` : ''}`
                          : 'অপেক্ষমাণ'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSmsLog(l.id)}
                        disabled={deletingLogId === l.id}
                        aria-label={`লগ ${l.trx_id} মুছুন`}
                        title="cPanel থেকে মুছুন"
                        className="rounded p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
