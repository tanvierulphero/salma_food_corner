import { normalizeBdPhone } from './sqlSync';
import type { BakiRecord, DocumentComputerTx, InventoryItem } from './documentComputerLedger';
import type { InvoiceShopSettings, SalesInvoiceRecord } from './documentComputerInvoice';

export type CustomerSource = 'manual' | 'service' | 'invoice' | 'baki' | 'print';

export type CustomerCategory = 'service' | 'baki';
export type CustomerGroup = 'service' | 'baki' | 'both';

export type CustomerTag = 'VIP' | 'নিয়মিত' | 'সার্ভিস' | 'এক্সেসরিজ' | 'বাকি কাস্টমার';

export const CUSTOMER_TAGS: CustomerTag[] = [
  'VIP',
  'নিয়মিত',
  'সার্ভিস',
  'এক্সেসরিজ',
  'বাকি কাস্টমার',
];

export interface DocumentComputerCustomer {
  id: string;
  name: string;
  phone: string; // normalized 01XXXXXXXXX or ''
  address?: string;
  customerType?: CustomerCategory;
  tags: CustomerTag[];
  note?: string;
  optedOut?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PrintPortalCustomer {
  key: string; // 'phone:01XXXXXXXXX' or 'name:<lower>'
  name: string;
  phone: string; // normalized 01XXXXXXXXX or ''
  orderCount: number;
  lastOrderDate?: string; // YYYY-MM-DD
  lastOrderNumber?: string;
  note?: string;
  syncedAt: number;
}

export interface UnifiedCustomerRecord {
  key: string; // normalized phone or 'name:<lowercase>'
  manualId?: string;
  bakiCustomerId?: string;
  name: string;
  phone: string;
  hasValidPhone: boolean;
  address?: string;
  customerType?: CustomerCategory;
  customerGroup: CustomerGroup;
  isServiceCustomer: boolean;
  isBakiCustomer: boolean;
  tags: CustomerTag[];
  note?: string;
  optedOut: boolean;
  sources: CustomerSource[];
  serviceCount: number;
  serviceSpent: number;
  printCount: number;
  invoiceCount: number;
  totalSpent: number;
  bakiDue: number;
  lastActivityDate?: string;
}

export interface PromotionCampaignLog {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string;
  productId?: string;
  productName: string;
  channel: 'WhatsApp' | 'Mobile SMS' | 'Copy / CSV';
  recipientCount: number;
  message: string;
  createdAt: number;
}

export function isValidBdMobile(rawPhone: string): boolean {
  const norm = normalizeBdPhone(rawPhone);
  return /^01[3-9]\d{8}$/.test(norm);
}

export function formatPhoneForDisplay(rawPhone: string): string {
  const norm = normalizeBdPhone(rawPhone);
  if (norm) return norm;
  return rawPhone.trim();
}

function resolveIdentityKey(name: string, rawPhone?: string): {
  key: string;
  phone: string;
  hasValidPhone: boolean;
} {
  const cleanName = name.trim().toLowerCase();
  const normPhone = normalizeBdPhone(rawPhone || '');
  const hasValidPhone = /^01[3-9]\d{8}$/.test(normPhone);
  if (hasValidPhone) {
    return { key: `phone:${normPhone}`, phone: normPhone, hasValidPhone: true };
  }
  if (normPhone.length >= 8) {
    return { key: `phone:${normPhone}`, phone: normPhone, hasValidPhone: false };
  }
  return { key: `name:${cleanName}`, phone: '', hasValidPhone: false };
}

function mergeTags(existing: CustomerTag[], incoming: CustomerTag[]): CustomerTag[] {
  const set = new Set<CustomerTag>(existing);
  for (const t of incoming) {
    set.add(t);
  }
  return Array.from(set);
}

function maxDateStr(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return b > a ? b : a;
}

export function buildUnifiedCustomerList(input: {
  manualCustomers: DocumentComputerCustomer[];
  bakiRecords: BakiRecord[];
  salesInvoices: SalesInvoiceRecord[];
  transactions?: DocumentComputerTx[];
  printCustomers?: PrintPortalCustomer[];
  dismissedPrintKeys?: string[];
}): UnifiedCustomerRecord[] {
  const map = new Map<string, UnifiedCustomerRecord>();
  const nameToKey = new Map<string, string>();
  const dismissedPrintSet = new Set(input.dismissedPrintKeys || []);

  const getOrCreate = (
    name: string,
    rawPhone?: string
  ): UnifiedCustomerRecord | null => {
    const cleanName = name.trim();
    if (!cleanName && !rawPhone?.trim()) return null;

    const idInfo = resolveIdentityKey(cleanName || 'সম্মানিত গ্রাহক', rawPhone);
    let targetKey = idInfo.key;

    // If incoming entry has no phone, attach by exact name if a phone-backed record already exists with same name
    if (!idInfo.phone && cleanName) {
      const matchedKey = nameToKey.get(cleanName.toLowerCase());
      if (matchedKey) {
        targetKey = matchedKey;
      }
    } else if (idInfo.phone && cleanName) {
      // If a name-only record existed earlier, upgrade it to phone key
      const oldNameKey = `name:${cleanName.toLowerCase()}`;
      if (map.has(oldNameKey) && !map.has(targetKey)) {
        const existingNameOnly = map.get(oldNameKey)!;
        map.delete(oldNameKey);
        existingNameOnly.key = targetKey;
        existingNameOnly.phone = idInfo.phone;
        existingNameOnly.hasValidPhone = idInfo.hasValidPhone;
        map.set(targetKey, existingNameOnly);
      }
    }

    let rec = map.get(targetKey);
    if (!rec) {
      rec = {
        key: targetKey,
        name: cleanName || idInfo.phone,
        phone: idInfo.phone,
        hasValidPhone: idInfo.hasValidPhone,
        address: undefined,
        customerType: undefined,
        customerGroup: 'service',
        isServiceCustomer: false,
        isBakiCustomer: false,
        tags: [],
        note: undefined,
        optedOut: false,
        sources: [],
        serviceCount: 0,
        serviceSpent: 0,
        printCount: 0,
        invoiceCount: 0,
        totalSpent: 0,
        bakiDue: 0,
        lastActivityDate: undefined,
      };
      map.set(targetKey, rec);
    }

    if (cleanName) {
      nameToKey.set(cleanName.toLowerCase(), targetKey);
      if (rec.name === rec.phone) {
        rec.name = cleanName;
      }
    }
    return rec;
  };

  // 1) Manual directory customers first (authoritative profile fields)
  for (const cust of input.manualCustomers) {
    const rec = getOrCreate(cust.name, cust.phone);
    if (!rec) continue;
    rec.manualId = cust.id;
    rec.name = cust.name.trim() || rec.name;
    if (cust.address?.trim()) rec.address = cust.address.trim();
    if (cust.note?.trim()) rec.note = cust.note.trim();
    if (cust.customerType) rec.customerType = cust.customerType;
    rec.optedOut = Boolean(cust.optedOut);
    rec.tags = mergeTags(rec.tags, cust.tags || []);
    if (!rec.sources.includes('manual')) rec.sources.push('manual');
  }

  // 2) Service / Income transactions with optional customer details
  for (const tx of input.transactions || []) {
    if (
      (tx.kind !== 'service_income' && tx.kind !== 'tools_income' && tx.kind !== 'income') ||
      tx.bakiEntryId
    ) {
      continue;
    }
    if (!tx.customerName?.trim() && !tx.customerPhone?.trim()) continue;
    const rec = getOrCreate(tx.customerName || 'সার্ভিস গ্রাহক', tx.customerPhone);
    if (!rec) continue;
    const spent = Math.max(0, Number(tx.sellingPrice ?? tx.amount) || 0);
    rec.serviceCount += 1;
    rec.serviceSpent = Math.round((rec.serviceSpent + spent) * 100) / 100;
    rec.totalSpent = Math.round((rec.totalSpent + spent) * 100) / 100;
    rec.lastActivityDate = maxDateStr(rec.lastActivityDate, tx.date);
    if (!rec.sources.includes('service')) rec.sources.push('service');
  }

  // 3) Online Print Portal customers (synced from localmarket247.top/print)
  for (const pc of input.printCustomers || []) {
    const cleanName = pc.name?.trim() || '';
    const normPhone = normalizeBdPhone(pc.phone || '');
    const idInfo = resolveIdentityKey(cleanName || 'প্রিন্ট গ্রাহক', normPhone);
    if (dismissedPrintSet.has(pc.key) || dismissedPrintSet.has(idInfo.key)) {
      continue;
    }
    const rec = getOrCreate(cleanName || 'প্রিন্ট গ্রাহক', normPhone);
    if (!rec) continue;
    rec.printCount += Math.max(1, Number(pc.orderCount) || 1);
    rec.lastActivityDate = maxDateStr(rec.lastActivityDate, pc.lastOrderDate);
    if (!rec.note && pc.note?.trim()) {
      rec.note = pc.note.trim();
    }
    if (!rec.sources.includes('print')) rec.sources.push('print');
  }

  // 4) Sales Invoices (service & cash/invoice customers)
  for (const inv of input.salesInvoices) {
    const rec = getOrCreate(inv.customerName, inv.customerPhone);
    if (!rec) continue;
    rec.invoiceCount += 1;
    rec.totalSpent = Math.round((rec.totalSpent + (inv.totalAmount || 0)) * 100) / 100;
    rec.lastActivityDate = maxDateStr(rec.lastActivityDate, inv.date);
    if (!rec.address && inv.customerAddress?.trim()) {
      rec.address = inv.customerAddress.trim();
    }
    if (!rec.sources.includes('invoice')) rec.sources.push('invoice');
  }

  // 5) Baki Customers
  for (const baki of input.bakiRecords) {
    const rec = getOrCreate(baki.customerName, baki.phone);
    if (!rec) continue;
    rec.bakiCustomerId = baki.id;
    const due = Math.max(0, (baki.totalAmount || 0) - (baki.paidAmount || 0));
    rec.bakiDue = Math.round((rec.bakiDue + due) * 100) / 100;
    rec.lastActivityDate = maxDateStr(rec.lastActivityDate, baki.date);
    if (!rec.address && baki.address?.trim()) {
      rec.address = baki.address.trim();
    }
    if (!rec.sources.includes('baki')) rec.sources.push('baki');
  }

  // Classify each customer cleanly into Service vs Baki (or both)
  const records = Array.from(map.values());
  for (const rec of records) {
    const hasBaki =
      rec.sources.includes('baki') ||
      rec.bakiDue > 0 ||
      rec.customerType === 'baki' ||
      rec.tags.includes('বাকি কাস্টমার');

    const hasService =
      rec.sources.includes('service') ||
      rec.sources.includes('print') ||
      rec.sources.includes('invoice') ||
      rec.customerType === 'service' ||
      rec.tags.includes('সার্ভিস') ||
      (rec.sources.includes('manual') && !hasBaki);

    rec.isBakiCustomer = hasBaki;
    rec.isServiceCustomer = hasService;
    rec.customerGroup = hasService && hasBaki ? 'both' : hasBaki ? 'baki' : 'service';
  }

  return records.sort((a, b) => {
    const dateA = a.lastActivityDate || '';
    const dateB = b.lastActivityDate || '';
    if (dateB !== dateA) return dateB.localeCompare(dateA);
    if (b.totalSpent !== a.totalSpent) return b.totalSpent - a.totalSpent;
    return a.name.localeCompare(b.name, 'bn');
  });
}

export interface IncomingPrintCustomerRaw {
  name?: string | null;
  phone?: string | null;
  orderCount?: number | null;
  lastOrderDate?: string | null;
  lastOrderNumber?: string | null;
  note?: string | null;
}

export function mergeSyncedPrintCustomers(
  existing: PrintPortalCustomer[],
  incoming: IncomingPrintCustomerRaw[],
  dismissedPrintKeys: string[] = [],
  now = Date.now()
): {
  merged: PrintPortalCustomer[];
  addedCount: number;
  updatedCount: number;
} {
  const dismissedSet = new Set(dismissedPrintKeys);
  const existingByKey = new Map<string, PrintPortalCustomer>();
  for (const item of existing) {
    if (item && item.key) {
      existingByKey.set(item.key, item);
    }
  }

  const nextMap = new Map<string, PrintPortalCustomer>(existingByKey);
  let addedCount = 0;
  let updatedCount = 0;

  for (const raw of incoming) {
    const cleanName = (raw.name || '').trim();
    const normPhone = normalizeBdPhone(raw.phone || '');
    if (!cleanName && !normPhone) continue;

    const idInfo = resolveIdentityKey(cleanName || 'প্রিন্ট গ্রাহক', normPhone);
    if (dismissedSet.has(idInfo.key)) continue;

    const orderCount = Math.max(1, Number(raw.orderCount) || 1);
    const lastOrderDate = raw.lastOrderDate?.trim() || undefined;
    const lastOrderNumber = raw.lastOrderNumber?.trim() || undefined;
    const note = raw.note?.trim() || undefined;

    const prev = nextMap.get(idInfo.key);
    if (!prev) {
      nextMap.set(idInfo.key, {
        key: idInfo.key,
        name: cleanName || idInfo.phone,
        phone: idInfo.phone,
        orderCount,
        lastOrderDate,
        lastOrderNumber,
        note,
        syncedAt: now,
      });
      addedCount += 1;
    } else {
      const nextDate = maxDateStr(prev.lastOrderDate, lastOrderDate);
      const nextName =
        prev.name === prev.phone && cleanName
          ? cleanName
          : cleanName && nextDate === lastOrderDate && lastOrderDate !== prev.lastOrderDate
            ? cleanName
            : prev.name;
      const nextOrders = Math.max(prev.orderCount, orderCount);
      const nextOrderNum =
        nextDate === lastOrderDate && lastOrderNumber
          ? lastOrderNumber
          : prev.lastOrderNumber || lastOrderNumber;
      const nextNote = prev.note || note;

      const changed =
        nextName !== prev.name ||
        nextOrders !== prev.orderCount ||
        nextDate !== prev.lastOrderDate ||
        nextOrderNum !== prev.lastOrderNumber ||
        nextNote !== prev.note;

      if (changed) {
        updatedCount += 1;
      }

      nextMap.set(idInfo.key, {
        ...prev,
        name: nextName,
        phone: idInfo.phone || prev.phone,
        orderCount: nextOrders,
        lastOrderDate: nextDate,
        lastOrderNumber: nextOrderNum,
        note: nextNote,
        syncedAt: now,
      });
    }
  }

  const merged = Array.from(nextMap.values()).sort((a, b) => {
    const da = a.lastOrderDate || '';
    const db = b.lastOrderDate || '';
    if (db !== da) return db.localeCompare(da);
    return a.name.localeCompare(b.name, 'bn');
  });

  return { merged, addedCount, updatedCount };
}

export function saveManualCustomer(
  existingList: DocumentComputerCustomer[],
  input: {
    id?: string;
    name: string;
    phone: string;
    address?: string;
    customerType?: CustomerCategory;
    tags?: CustomerTag[];
    note?: string;
    optedOut?: boolean;
    now?: number;
  }
): {
  ok: boolean;
  error?: string;
  updatedList: DocumentComputerCustomer[];
  customer?: DocumentComputerCustomer;
} {
  const name = input.name.trim();
  const normPhone = normalizeBdPhone(input.phone || '');
  if (!name) {
    return { ok: false, error: 'কাস্টমারের নাম লিখুন।', updatedList: existingList };
  }
  if (!isValidBdMobile(normPhone)) {
    return {
      ok: false,
      error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।',
      updatedList: existingList,
    };
  }

  const now = input.now ?? Date.now();
  const duplicate = existingList.find(
    (c) => c.phone === normPhone && c.id !== input.id
  );
  if (duplicate) {
    return {
      ok: false,
      error: `এই নম্বর (${normPhone}) আগে থেকেই "${duplicate.name}" নামে সেভ আছে।`,
      updatedList: existingList,
    };
  }

  if (input.id) {
    let saved: DocumentComputerCustomer | undefined;
    const updatedList = existingList.map((c) => {
      if (c.id !== input.id) return c;
      saved = {
        ...c,
        name,
        phone: normPhone,
        address: input.address?.trim() || undefined,
        customerType: input.customerType ?? c.customerType,
        tags: input.tags ?? c.tags,
        note: input.note?.trim() || undefined,
        optedOut: input.optedOut ?? c.optedOut,
        updatedAt: now,
      };
      return saved;
    });
    return { ok: true, updatedList, customer: saved };
  }

  const newCustomer: DocumentComputerCustomer = {
    id: `cust-${now}`,
    name,
    phone: normPhone,
    address: input.address?.trim() || undefined,
    customerType: input.customerType ?? 'service',
    tags: input.tags ?? (input.customerType === 'baki' ? ['বাকি কাস্টমার'] : ['সার্ভিস']),
    note: input.note?.trim() || undefined,
    optedOut: Boolean(input.optedOut),
    createdAt: now,
    updatedAt: now,
  };
  return {
    ok: true,
    updatedList: [newCustomer, ...existingList],
    customer: newCustomer,
  };
}

export function parseBulkCustomersInput(
  rawText: string,
  existingCustomers: UnifiedCustomerRecord[],
  defaultTags: CustomerTag[] = ['নিয়মিত'],
  now = Date.now(),
  customerType: CustomerCategory = 'service'
): {
  newCustomers: DocumentComputerCustomer[];
  skippedExistingCount: number;
  invalidLinesCount: number;
} {
  const existingPhones = new Set(
    existingCustomers.map((c) => c.phone).filter((p) => p.length > 0)
  );
  const seenInBatch = new Set<string>();
  const newCustomers: DocumentComputerCustomer[] = [];
  let skippedExistingCount = 0;
  let invalidLinesCount = 0;

  // Support comma-separated phone list on one line OR line-by-line "Name, Phone, Address"
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let idx = 0;
  for (const line of lines) {
    const parts = line.split(/[,;\t|]+/).map((p) => p.trim()).filter(Boolean);
    const allArePhones =
      parts.length > 1 && parts.every((p) => isValidBdMobile(p));

    if (allArePhones) {
      for (const phPart of parts) {
        const norm = normalizeBdPhone(phPart);
        if (existingPhones.has(norm) || seenInBatch.has(norm)) {
          skippedExistingCount += 1;
          continue;
        }
        seenInBatch.add(norm);
        idx += 1;
        newCustomers.push({
          id: `cust-${now}-${idx}`,
          name: `কাস্টমার (${norm.slice(-4)})`,
          phone: norm,
          customerType,
          tags: [...defaultTags],
          createdAt: now,
          updatedAt: now,
        });
      }
      continue;
    }

    // Single line: find phone token in parts
    let phone = '';
    const nonPhoneParts: string[] = [];
    for (const part of parts) {
      if (!phone && isValidBdMobile(part)) {
        phone = normalizeBdPhone(part);
      } else {
        nonPhoneParts.push(part);
      }
    }

    if (!phone) {
      // Try finding any BD phone regex inside freeform line
      const match = line.match(/(?:\+?88)?0?1[3-9][\d০-৯\-\s]{8,12}/);
      if (match && isValidBdMobile(match[0])) {
        phone = normalizeBdPhone(match[0]);
        const nameGuess = line.replace(match[0], '').replace(/[,;\-|]/g, ' ').trim();
        if (nameGuess) nonPhoneParts.push(nameGuess);
      }
    }

    if (!phone) {
      invalidLinesCount += 1;
      continue;
    }

    if (existingPhones.has(phone) || seenInBatch.has(phone)) {
      skippedExistingCount += 1;
      continue;
    }

    seenInBatch.add(phone);
    idx += 1;
    const name = nonPhoneParts[0] || `কাস্টমার (${phone.slice(-4)})`;
    const address = nonPhoneParts.slice(1).join(', ') || undefined;

    newCustomers.push({
      id: `cust-${now}-${idx}`,
      name,
      phone,
      address,
      customerType,
      tags: [...defaultTags],
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    newCustomers,
    skippedExistingCount,
    invalidLinesCount,
  };
}

export function buildProductPromotionMessage(input: {
  product?: Pick<InventoryItem, 'name' | 'sellingPrice' | 'category'> | null;
  customTitle?: string;
  customPrice?: number;
  offerNote?: string;
  shopSettings: InvoiceShopSettings;
}): string {
  const shopName = input.shopSettings.shopName.trim() || 'ডকুমেন্ট কম্পিউটার';
  const productName =
    input.product?.name.trim() || input.customTitle?.trim() || 'নতুন প্রডাক্ট';
  const price = input.product?.sellingPrice ?? input.customPrice;
  const priceLine =
    price && price > 0 ? `মূল্য: মাত্র ৳${price.toLocaleString('en-US')}` : '';
  const offerLine = input.offerNote?.trim() ? `${input.offerNote.trim()}` : '';
  const contactParts = [
    input.shopSettings.phone.trim() ? `যোগাযোগ: ${input.shopSettings.phone.trim()}` : '',
    input.shopSettings.address.trim() ? input.shopSettings.address.trim() : '',
  ].filter(Boolean);

  const lines = [
    `আসসালামু আলাইকুম {name},`,
    `${shopName}-এ নতুন প্রডাক্ট এসেছে: "${productName}"।`,
  ];
  if (priceLine) lines.push(priceLine);
  if (offerLine) lines.push(offerLine);
  lines.push('সংগ্রহ করতে আজই চলে আসুন অথবা রিপ্লাই দিয়ে অর্ডার করুন।');
  if (contactParts.length > 0) {
    lines.push(contactParts.join(' · '));
  }
  return lines.join('\n');
}

export function personalizePromoText(
  template: string,
  customer: Pick<UnifiedCustomerRecord, 'name' | 'phone'>,
  shopSettings: InvoiceShopSettings
): string {
  const shopName = shopSettings.shopName.trim() || 'ডকুমেন্ট কম্পিউটার';
  const custName = customer.name.trim() || 'সম্মানিত গ্রাহক';
  return template
    .replace(/\{name\}/g, custName)
    .replace(/\{phone\}/g, customer.phone || '')
    .replace(/\{shop\}/g, shopName);
}

export function buildWhatsAppUrl(phone: string, message: string): string | null {
  const norm = normalizeBdPhone(phone);
  if (!isValidBdMobile(norm)) return null;
  const intl = `88${norm}`; // 8801XXXXXXXXX
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

export function buildSmsGroupUri(phones: string[], message: string): string | null {
  const validPhones = Array.from(
    new Set(phones.map((p) => normalizeBdPhone(p)).filter((p) => isValidBdMobile(p)))
  );
  if (validPhones.length === 0) return null;
  return `sms:${validPhones.join(',')}?body=${encodeURIComponent(message)}`;
}

function escapeCsvCell(val: string | number | undefined): string {
  const s = val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCustomersCsv(customers: UnifiedCustomerRecord[]): string {
  const header = [
    'নাম',
    'মোবাইল',
    'ধরন',
    'ঠিকানা',
    'ট্যাগ',
    'উৎস',
    'মোট বিল (৳)',
    'বাকি (৳)',
    'প্রমোশন স্ট্যাটাস',
    'সর্বশেষ তারিখ',
  ];
  const sourceLabels: Record<CustomerSource, string> = {
    manual: 'ডিরেক্টরি',
    service: 'সার্ভিস',
    invoice: 'ইনভয়েস',
    baki: 'বাকি খাতা',
    print: 'অনলাইন প্রিন্ট',
  };
  const groupLabels: Record<CustomerGroup, string> = {
    service: 'সার্ভিসের কাস্টমার',
    baki: 'বাকির কাস্টমার',
    both: 'সার্ভিস ও বাকি',
  };
  const rows = customers.map((c) => [
    escapeCsvCell(c.name),
    escapeCsvCell(c.phone || ''),
    escapeCsvCell(groupLabels[c.customerGroup]),
    escapeCsvCell(c.address || ''),
    escapeCsvCell(c.tags.join(' | ')),
    escapeCsvCell(c.sources.map((s) => sourceLabels[s]).join(', ')),
    escapeCsvCell(c.totalSpent),
    escapeCsvCell(c.bakiDue),
    escapeCsvCell(c.optedOut ? 'বন্ধ' : 'সক্রিয়'),
    escapeCsvCell(c.lastActivityDate || ''),
  ]);
  return '\uFEFF' + [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}
