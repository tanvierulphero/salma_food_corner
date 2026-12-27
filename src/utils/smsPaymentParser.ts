export type MfsMethod = 'bkash' | 'nagad' | 'rocket';

export type SmsParseResult =
  | {
      ok: true;
      method: MfsMethod;
      trxId: string;
      amount: number;
      senderPhone: string | null;
    }
  | {
      ok: false;
      reason: string;
    };

const DEBIT_PATTERNS: RegExp[] = [
  /\bcash[\s-]*out\b/i,
  /\bsend\s+money\b/i,
  /\byou\s+have\s+sent\b/i,
  /\bmobile\s+recharge\b/i,
  /\bpayment\s+of\s+tk\b/i,
  /\bpaid\s+tk\b/i,
  /\bwithdraw\b/i,
  /\btransferred\s+to\b/i,
];

const INCOMING_PATTERN =
  /(you\s+have\s+received|cash[\s-]*in|money\s+received|payment\s+received|received\s+(?:tk|bdt)|received\s+from|received\s+payment)/i;

const TRX_PATTERN =
  /\b(?:TrxID|TxnID|Txn\s*Id|Trx\s*Id|Trans(?:action)?\s*ID)\s*[:#]?\s*([A-Za-z0-9]{6,32})\b/i;

const AMOUNT_PATTERNS: RegExp[] = [
  /(?:amount|received(?:\s+payment)?|cash[\s-]*in(?:\s+of)?)\s*[:-]?\s*(?:tk\.?|bdt)\s*([\d,]+(?:\.\d{1,2})?)/i,
  /(?:tk\.?|bdt)\s*([\d,]+(?:\.\d{1,2})?)\s+received/i,
  /\b(?:tk\.?|bdt)\s*([\d,]+(?:\.\d{1,2})?)/i,
];

function parseAmount(raw: string): number {
  const clean = raw.replace(/[,\s]/g, '');
  const val = Number(clean);
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val * 100) / 100;
}

export function parseMfsSmsMessage(rawMessage: string, rawSender = ''): SmsParseResult {
  const msg = rawMessage.replace(/\s+/g, ' ').trim();
  const sender = rawSender.trim().toUpperCase();

  if (!msg) {
    return { ok: false, reason: 'মেসেজ খালি রয়েছে।' };
  }

  const lower = msg.toLowerCase();

  for (const pat of DEBIT_PATTERNS) {
    if (pat.test(msg)) {
      return {
        ok: false,
        reason: 'এটি টাকা পাঠানোর (Outgoing) মেসেজ—পেমেন্ট রিসিভ হিসেবে ধরা হয়নি।',
      };
    }
  }

  if (!INCOMING_PATTERN.test(msg)) {
    return {
      ok: false,
      reason: 'এটি টাকা গ্রহণের (Incoming Payment) SMS হিসেবে শনাক্ত করা যায়নি।',
    };
  }

  let method: MfsMethod | '' = '';
  if (sender.includes('BKASH') || lower.includes('bkash') || /\btrxid\b/i.test(msg)) {
    method = 'bkash';
  }
  if (
    sender.includes('NAGAD') ||
    lower.includes('nagad') ||
    /\btxnid\s*:/i.test(msg)
  ) {
    if (
      sender.includes('NAGAD') ||
      lower.includes('nagad') ||
      lower.includes('money received') ||
      lower.includes('cash in successful') ||
      lower.includes('payment received')
    ) {
      method = 'nagad';
    }
  }
  if (
    sender.includes('16216') ||
    sender.includes('ROCKET') ||
    sender.includes('DBBL') ||
    lower.includes('rocket') ||
    lower.includes('a/c:')
  ) {
    method = 'rocket';
  }

  if (!method) {
    return { ok: false, reason: 'বিকাশ, নগদ বা রকেট মাধ্যম শনাক্ত করা যায়নি।' };
  }

  const trxMatch = msg.match(TRX_PATTERN);
  const trxId = trxMatch ? trxMatch[1].trim().toUpperCase() : '';
  if (!trxId) {
    return { ok: false, reason: 'SMS থেকে TrxID / TxnID পাওয়া যায়নি।' };
  }

  let amount = 0;
  for (const pat of AMOUNT_PATTERNS) {
    const m = msg.match(pat);
    if (m) {
      amount = parseAmount(m[1]);
      if (amount > 0) break;
    }
  }
  if (amount <= 0) {
    return { ok: false, reason: 'SMS থেকে টাকার পরিমাণ পাওয়া যায়নি।' };
  }

  let senderPhone: string | null = null;
  const phoneLabeled = msg.match(
    /(?:from|sender|customer|a\/c)\s*[:-]?\s*(?:\+?88)?(01[3-9]\d{8,9})/i
  );
  if (phoneLabeled) {
    senderPhone = phoneLabeled[1];
  } else {
    const phoneAny = msg.match(/(?:\+?88)?(01[3-9]\d{8})/);
    if (phoneAny) senderPhone = phoneAny[1];
  }

  return {
    ok: true,
    method,
    trxId,
    amount,
    senderPhone,
  };
}
