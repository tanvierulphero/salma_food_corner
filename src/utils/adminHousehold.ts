import { formatDateDMY, parseDateInputToYMD } from './dateFormatter';

export interface AdminHouseholdLedgerLike {
  id: string;
  voucherNo: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  date: string;
  time?: string;
  paymentMethod: string;
  note: string;
  person?: 'Salma' | 'Tanvir';
  isHousehold?: boolean;
  householdCategory?: string;
}

export const ADMIN_HOUSEHOLD_CATEGORIES: ReadonlyArray<string> = [
  'বাজার খরচ',
  'বাসা ভাড়া',
  'ইউটিলিটি বিল',
  'চিকিৎসা',
  'শিক্ষা',
  'যাতায়াত',
  'ব্যক্তিগত খরচ',
  'অন্যান্য সংসার খরচ',
];

export interface SalmaHouseholdSummary {
  todayExpense: number;
  todayCount: number;
  weeklyExpense: number;
  weeklyCount: number;
  monthExpense: number;
  monthCount: number;
  yearExpense: number;
  yearCount: number;
  totalExpense: number;
  totalCount: number;
  salmaMonthExpense: number;
  salmaTotalExpense: number;
  tanvirTotalExpense: number;
}

function normalizeYMD(rawDate?: string | null): string {
  if (!rawDate) return '';
  const parsed = parseDateInputToYMD(rawDate);
  if (parsed) return parsed;
  return String(rawDate).trim();
}

function shiftDays(ymd: string, deltaDays: number): string {
  const normalized = normalizeYMD(ymd);
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dt = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays))
    : new Date();
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isAdminHouseholdEntry(
  entry: Pick<AdminHouseholdLedgerLike, 'isHousehold' | 'category' | 'householdCategory'>
): boolean {
  return Boolean(
    entry.isHousehold ||
      entry.category === 'সংসার খরচ' ||
      entry.category === 'সালমার খরচ' ||
      Boolean(entry.householdCategory)
  );
}

export function calculatePeriodExpenseSplit<T extends AdminHouseholdLedgerLike>(
  entries: ReadonlyArray<T>
): { businessExpense: number; householdExpense: number } {
  let businessExpense = 0;
  let householdExpense = 0;
  for (const entry of entries) {
    if (entry.type !== 'expense') continue;
    const amt = Math.max(0, Number(entry.amount) || 0);
    if (isAdminHouseholdEntry(entry)) {
      householdExpense += amt;
    } else {
      businessExpense += amt;
    }
  }
  return { businessExpense, householdExpense };
}

export function calculateSalmaHouseholdSummary<T extends AdminHouseholdLedgerLike>(
  entries: ReadonlyArray<T>,
  todayStr: string
): SalmaHouseholdSummary {
  const cleanToday = /^\d{4}-\d{2}-\d{2}$/.test(todayStr)
    ? todayStr
    : new Date().toISOString().split('T')[0];
  const weekStart = shiftDays(cleanToday, -6);
  const monthPrefix = cleanToday.slice(0, 7);
  const yearPrefix = cleanToday.slice(0, 4);

  let todayExpense = 0;
  let todayCount = 0;
  let weeklyExpense = 0;
  let weeklyCount = 0;
  let monthExpense = 0;
  let monthCount = 0;
  let yearExpense = 0;
  let yearCount = 0;
  let totalExpense = 0;
  let totalCount = 0;
  let salmaMonthExpense = 0;
  let salmaTotalExpense = 0;
  let tanvirTotalExpense = 0;

  for (const entry of entries) {
    if (entry.type !== 'expense' || !isAdminHouseholdEntry(entry)) continue;
    const amt = Math.max(0, Number(entry.amount) || 0);
    const d = normalizeYMD(entry.date);
    const person = entry.person === 'Tanvir' ? 'Tanvir' : 'Salma';

    totalExpense += amt;
    totalCount += 1;

    if (person === 'Salma') {
      salmaTotalExpense += amt;
    } else {
      tanvirTotalExpense += amt;
    }

    if (d === cleanToday) {
      todayExpense += amt;
      todayCount += 1;
    }
    if (d >= weekStart && d <= cleanToday) {
      weeklyExpense += amt;
      weeklyCount += 1;
    }
    if (d.startsWith(monthPrefix)) {
      monthExpense += amt;
      monthCount += 1;
      if (person === 'Salma') {
        salmaMonthExpense += amt;
      }
    }
    if (d.startsWith(yearPrefix)) {
      yearExpense += amt;
      yearCount += 1;
    }
  }

  return {
    todayExpense,
    todayCount,
    weeklyExpense,
    weeklyCount,
    monthExpense,
    monthCount,
    yearExpense,
    yearCount,
    totalExpense,
    totalCount,
    salmaMonthExpense,
    salmaTotalExpense,
    tanvirTotalExpense,
  };
}

export function filterAdminHouseholdEntries<T extends AdminHouseholdLedgerLike>(
  entries: ReadonlyArray<T>,
  query = '',
  categoryFilter = 'all',
  personFilter: 'All' | 'Salma' | 'Tanvir' = 'All'
): T[] {
  const q = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (entry.type !== 'expense' || !isAdminHouseholdEntry(entry)) return false;
    const person = entry.person === 'Tanvir' ? 'Tanvir' : 'Salma';
    if (personFilter !== 'All' && person !== personFilter) return false;

    const subCat = entry.householdCategory || 'অন্যান্য সংসার খরচ';
    if (categoryFilter !== 'all' && subCat !== categoryFilter) return false;

    if (!q) return true;
    const personBn = person === 'Salma' ? 'সালমা' : 'তানভীর';
    const dmy = formatDateDMY(normalizeYMD(entry.date));
    return (
      subCat.toLowerCase().includes(q) ||
      (entry.category || '').toLowerCase().includes(q) ||
      (entry.note || '').toLowerCase().includes(q) ||
      (entry.voucherNo || '').toLowerCase().includes(q) ||
      (entry.date || '').toLowerCase().includes(q) ||
      dmy.toLowerCase().includes(q) ||
      personBn.includes(q) ||
      person.toLowerCase().includes(q)
    );
  });
}
