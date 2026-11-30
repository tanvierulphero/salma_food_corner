export interface SourceItem {
  id: string;
  name: string;
  type: 'business' | 'household' | 'other';
}

export interface PersonalEntry {
  id: string;
  type: 'income' | 'expense';
  source: string;
  person: 'Salma' | 'Tanvir';
  amount: number;
  category: string;
  date: string;
  note: string;
  createdAt: number;
}

export interface SourceSummary {
  id: string;
  name: string;
  type: 'business' | 'household' | 'other';
  income: number;
  expense: number;
  net: number;
  count: number;
}

export interface PersonSummary {
  person: 'Salma' | 'Tanvir';
  income: number;
  expense: number;
  balance: number;
}

export interface OverallSummary {
  totalIncome: number;
  totalExpense: number;
  householdExpense: number;
  netBalance: number;
}

export const DEFAULT_PERSONAL_SOURCES: SourceItem[] = [
  { id: 'business_1', name: 'ব্যবসা ১', type: 'business' },
  { id: 'business_2', name: 'ব্যবসা ২', type: 'business' },
  { id: 'household', name: 'সংসার খরচ', type: 'household' },
];

export function getSourceName(sources: SourceItem[], sourceId: string): string {
  const found = sources.find((s) => s.id === sourceId);
  if (found) return found.name;
  if (sourceId === 'business_1') return 'ব্যবসা ১';
  if (sourceId === 'business_2') return 'ব্যবসা ২';
  if (sourceId === 'household') return 'সংসার খরচ';
  return sourceId || 'অন্যান্য';
}

export function calculateSourceSummaries(
  sources: SourceItem[],
  entries: PersonalEntry[]
): SourceSummary[] {
  return sources.map((src) => {
    let income = 0;
    let expense = 0;
    let count = 0;
    for (const entry of entries) {
      if (entry.source === src.id) {
        count += 1;
        if (entry.type === 'income') {
          income += Number(entry.amount) || 0;
        } else {
          expense += Number(entry.amount) || 0;
        }
      }
    }
    return {
      id: src.id,
      name: src.name,
      type: src.type,
      income,
      expense,
      net: income - expense,
      count,
    };
  });
}

export function calculatePersonSummary(
  entries: PersonalEntry[],
  person: 'Salma' | 'Tanvir'
): PersonSummary {
  let income = 0;
  let expense = 0;
  for (const entry of entries) {
    if (entry.person === person) {
      if (entry.type === 'income') {
        income += Number(entry.amount) || 0;
      } else {
        expense += Number(entry.amount) || 0;
      }
    }
  }
  return {
    person,
    income,
    expense,
    balance: income - expense,
  };
}

export function calculateOverallSummary(
  entries: PersonalEntry[],
  sources: SourceItem[]
): OverallSummary {
  const householdIds = new Set(
    sources.filter((s) => s.type === 'household').map((s) => s.id)
  );
  householdIds.add('household');

  let totalIncome = 0;
  let totalExpense = 0;
  let householdExpense = 0;

  for (const entry of entries) {
    const amt = Number(entry.amount) || 0;
    if (entry.type === 'income') {
      totalIncome += amt;
    } else {
      totalExpense += amt;
      if (householdIds.has(entry.source)) {
        householdExpense += amt;
      }
    }
  }

  return {
    totalIncome,
    totalExpense,
    householdExpense,
    netBalance: totalIncome - totalExpense,
  };
}

export function filterEntriesByLastDays(
  entries: PersonalEntry[],
  referenceDateStr: string,
  days: number
): PersonalEntry[] {
  const refTime = new Date(referenceDateStr + 'T23:59:59').getTime();
  if (!Number.isFinite(refTime)) return [];
  const startTime = refTime - days * 24 * 60 * 60 * 1000;
  return entries.filter((entry) => {
    const t = new Date(entry.date + 'T12:00:00').getTime();
    return Number.isFinite(t) && t >= startTime && t <= refTime;
  });
}

export function resolveDefaultSourceId(sources: SourceItem[]): string {
  return sources[0]?.id || 'business_1';
}
