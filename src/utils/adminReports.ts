import { formatDateDMY, formatMonthMY, parseDateInputToYMD } from './dateFormatter';

export type AdminReportPeriod = 'daily' | 'monthly' | 'yearly';

export interface AdminLedgerLike {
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

export function isAdminHouseholdEntry(
  entry: Pick<AdminLedgerLike, 'isHousehold' | 'category' | 'householdCategory'>
): boolean {
  return Boolean(
    entry.isHousehold ||
      entry.category === 'সংসার খরচ' ||
      entry.category === 'সালমার খরচ' ||
      Boolean(entry.householdCategory)
  );
}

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

export const MONTH_OPTIONS_BN: ReadonlyArray<{ value: string; label: string }> = [
  { value: '01', label: 'জানুয়ারি' },
  { value: '02', label: 'ফেব্রুয়ারি' },
  { value: '03', label: 'মার্চ' },
  { value: '04', label: 'এপ্রিল' },
  { value: '05', label: 'মে' },
  { value: '06', label: 'জুন' },
  { value: '07', label: 'জুলাই' },
  { value: '08', label: 'আগস্ট' },
  { value: '09', label: 'সেপ্টেম্বর' },
  { value: '10', label: 'অক্টোবর' },
  { value: '11', label: 'নভেম্বর' },
  { value: '12', label: 'ডিসেম্বর' },
];

export interface MonthlyBreakdownRow {
  month: string; // '01' .. '12'
  ym: string; // 'YYYY-MM'
  monthLabelBn: string;
  income: number;
  expense: number;
  businessExpense: number;
  householdExpense: number;
  netProfit: number;
  incomeCount: number;
  expenseCount: number;
}

export interface HouseholdCategoryBreakdownItem {
  category: string;
  amount: number;
  count: number;
}

export interface AdminPeriodReport<T extends AdminLedgerLike = AdminLedgerLike> {
  period: AdminReportPeriod;
  periodTitle: string;
  filteredEntries: T[];
  incomeCount: number;
  expenseCount: number;
  totalIncome: number;
  totalExpense: number;
  businessExpense: number;
  householdExpense: number;
  businessNetProfit: number;
  netProfit: number;
  householdCount: number;
  householdSalmaExpense: number;
  householdSalmaCount: number;
  householdTanvirExpense: number;
  householdTanvirCount: number;
  householdEntries: T[];
  householdCategoryBreakdown: HouseholdCategoryBreakdownItem[];
  monthlyBreakdown: MonthlyBreakdownRow[];
}

export function normalizeEntryYMD(rawDate?: string | null): string {
  if (!rawDate) return '';
  const parsed = parseDateInputToYMD(rawDate);
  if (parsed) return parsed;
  return String(rawDate).trim();
}

export function getBengaliMonthName(ymOrMonth?: string | null): string {
  if (!ymOrMonth) return '';
  const trimmed = ymOrMonth.trim();
  const mm = trimmed.includes('-') ? trimmed.split('-')[1] : trimmed;
  const padded = mm ? mm.padStart(2, '0') : '';
  const found = MONTH_OPTIONS_BN.find((m) => m.value === padded);
  return found ? found.label : trimmed;
}

export function shiftYearMonth(ym: string, deltaMonths: number): string {
  const match = String(ym || '').trim().match(/^(\d{4})-(\d{1,2})$/);
  const baseYear = match ? Number(match[1]) : new Date().getFullYear();
  const baseMonth = match ? Number(match[2]) : new Date().getMonth() + 1;
  const date = new Date(Date.UTC(baseYear, baseMonth - 1 + deltaMonths, 1));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function shiftYMD(ymd: string, deltaDays: number): string {
  const normalized = normalizeEntryYMD(ymd);
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dt = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays))
    : new Date();
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getAvailableReportYears(
  entries: ReadonlyArray<{ date?: string }>,
  anchorYear?: string,
  pastYears = 5,
  futureYears = 1
): string[] {
  const baseYear = Number(anchorYear) || new Date().getFullYear();
  const yearSet = new Set<string>();
  for (let y = baseYear - pastYears; y <= baseYear + futureYears; y++) {
    yearSet.add(String(y));
  }
  for (const entry of entries) {
    const normalized = normalizeEntryYMD(entry?.date);
    if (/^\d{4}/.test(normalized)) {
      yearSet.add(normalized.slice(0, 4));
    }
  }
  return Array.from(yearSet).sort((a, b) => b.localeCompare(a));
}

export function calculateSalmaHouseholdSummary<T extends AdminLedgerLike>(
  entries: ReadonlyArray<T>,
  todayStr: string
): SalmaHouseholdSummary {
  const cleanToday = /^\d{4}-\d{2}-\d{2}$/.test(todayStr)
    ? todayStr
    : new Date().toISOString().split('T')[0];
  const weekStart = shiftYMD(cleanToday, -6);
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
    const d = normalizeEntryYMD(entry.date);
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

export function filterAdminHouseholdEntries<T extends AdminLedgerLike>(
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
    const dmy = formatDateDMY(normalizeEntryYMD(entry.date));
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

export function buildAdminPeriodReport<T extends AdminLedgerLike>({
  entries,
  period,
  selectedDate,
  selectedMonth,
  selectedYear,
}: {
  entries: ReadonlyArray<T>;
  period: AdminReportPeriod;
  selectedDate: string;
  selectedMonth: string;
  selectedYear: string;
}): AdminPeriodReport<T> {
  const safeDate = normalizeEntryYMD(selectedDate) || selectedDate;
  const safeMonth = /^\d{4}-\d{2}$/.test(selectedMonth)
    ? selectedMonth
    : safeDate.slice(0, 7);
  const safeYear = /^\d{4}$/.test(selectedYear)
    ? selectedYear
    : safeMonth.slice(0, 4);

  const filteredEntries = entries.filter((entry) => {
    const ymd = normalizeEntryYMD(entry.date);
    if (!ymd) return false;
    if (period === 'daily') return ymd === safeDate;
    if (period === 'monthly') return ymd.startsWith(safeMonth);
    if (period === 'yearly') return ymd.startsWith(safeYear);
    return true;
  });

  let totalIncome = 0;
  let totalExpense = 0;
  let businessExpense = 0;
  let householdExpense = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let householdCount = 0;
  let householdSalmaExpense = 0;
  let householdSalmaCount = 0;
  let householdTanvirExpense = 0;
  let householdTanvirCount = 0;
  const householdEntries: T[] = [];
  const hhCategoryMap = new Map<string, { amount: number; count: number }>();

  for (const entry of filteredEntries) {
    const amt = Number(entry.amount) || 0;
    if (entry.type === 'income') {
      totalIncome += amt;
      incomeCount += 1;
    } else if (entry.type === 'expense') {
      totalExpense += amt;
      expenseCount += 1;
      if (isAdminHouseholdEntry(entry)) {
        householdExpense += amt;
        householdCount += 1;
        householdEntries.push(entry);

        const person = entry.person === 'Tanvir' ? 'Tanvir' : 'Salma';
        if (person === 'Tanvir') {
          householdTanvirExpense += amt;
          householdTanvirCount += 1;
        } else {
          householdSalmaExpense += amt;
          householdSalmaCount += 1;
        }

        const catName = entry.householdCategory || 'অন্যান্য সংসার খরচ';
        const prevCat = hhCategoryMap.get(catName) || { amount: 0, count: 0 };
        hhCategoryMap.set(catName, {
          amount: prevCat.amount + amt,
          count: prevCat.count + 1,
        });
      } else {
        businessExpense += amt;
      }
    }
  }

  householdEntries.sort((a, b) => normalizeEntryYMD(b.date).localeCompare(normalizeEntryYMD(a.date)));
  const householdCategoryBreakdown: HouseholdCategoryBreakdownItem[] = Array.from(hhCategoryMap.entries())
    .map(([category, stats]) => ({
      category,
      amount: stats.amount,
      count: stats.count,
    }))
    .sort((a, b) => b.amount - a.amount || b.count - a.count);

  const monthlyMap = new Map<string, MonthlyBreakdownRow>();
  for (const m of MONTH_OPTIONS_BN) {
    monthlyMap.set(m.value, {
      month: m.value,
      ym: `${safeYear}-${m.value}`,
      monthLabelBn: m.label,
      income: 0,
      expense: 0,
      businessExpense: 0,
      householdExpense: 0,
      netProfit: 0,
      incomeCount: 0,
      expenseCount: 0,
    });
  }

  for (const entry of entries) {
    const ymd = normalizeEntryYMD(entry.date);
    if (!ymd.startsWith(`${safeYear}-`)) continue;
    const mm = ymd.slice(5, 7);
    const bucket = monthlyMap.get(mm);
    if (!bucket) continue;
    const amt = Number(entry.amount) || 0;
    if (entry.type === 'income') {
      bucket.income += amt;
      bucket.incomeCount += 1;
    } else if (entry.type === 'expense') {
      bucket.expense += amt;
      bucket.expenseCount += 1;
      if (isAdminHouseholdEntry(entry)) {
        bucket.householdExpense += amt;
      } else {
        bucket.businessExpense += amt;
      }
    }
    bucket.netProfit = bucket.income - bucket.expense;
  }

  const monthlyBreakdown = MONTH_OPTIONS_BN.map((m) => monthlyMap.get(m.value)!);

  let periodTitle = '';
  if (period === 'daily') {
    periodTitle = `দৈনিক রিপোর্ট (${formatDateDMY(safeDate)})`;
  } else if (period === 'monthly') {
    periodTitle = `মাসিক রিপোর্ট — ${getBengaliMonthName(safeMonth)} (${formatMonthMY(safeMonth)})`;
  } else {
    periodTitle = `বাৎসরিক রিপোর্ট (${safeYear} সাল)`;
  }

  return {
    period,
    periodTitle,
    filteredEntries,
    incomeCount,
    expenseCount,
    totalIncome,
    totalExpense,
    businessExpense,
    householdExpense,
    businessNetProfit: totalIncome - businessExpense,
    netProfit: totalIncome - totalExpense,
    householdCount,
    householdSalmaExpense,
    householdSalmaCount,
    householdTanvirExpense,
    householdTanvirCount,
    householdEntries,
    householdCategoryBreakdown,
    monthlyBreakdown,
  };
}
