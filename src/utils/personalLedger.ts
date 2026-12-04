export interface SourceItem {
  id: string;
  name: string;
}

export interface PersonalEntry {
  id: string;
  source: string;
  person: 'Salma' | 'Tanvir';
  amount: number;
  category: string;
  date: string;
  time?: string;
  note: string;
  createdAt: number;
}

export interface SourceSummary {
  id: string;
  name: string;
  expense: number;
  count: number;
}

export interface PersonSummary {
  person: 'Salma' | 'Tanvir';
  expense: number;
  count: number;
}

export interface OverallSummary {
  totalExpense: number;
  entryCount: number;
}

export const DEFAULT_PERSONAL_SOURCES: SourceItem[] = [
  { id: 'household', name: 'সংসার খরচ' },
  { id: 'personal', name: 'ব্যক্তিগত খরচ' },
  { id: 'other', name: 'অন্যান্য খরচ' },
];

export function normalizeExpenseSources(raw: unknown): SourceItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_PERSONAL_SOURCES;
  }
  const normalized: SourceItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (id && name) {
      normalized.push({ id, name });
    }
  }
  return normalized.length > 0 ? normalized : DEFAULT_PERSONAL_SOURCES;
}

export function normalizeExpenseEntries(raw: unknown): PersonalEntry[] {
  if (!Array.isArray(raw)) return [];
  const result: PersonalEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    // Drop any legacy income records so only expense records remain
    if (obj.type === 'income') continue;
    const amount = Number(obj.amount) || 0;
    if (amount <= 0) continue;
    result.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id : `p-${Date.now()}-${result.length}`,
      source: typeof obj.source === 'string' && obj.source ? obj.source : 'household',
      person: obj.person === 'Tanvir' ? 'Tanvir' : 'Salma',
      amount,
      category: typeof obj.category === 'string' ? obj.category : '',
      date: typeof obj.date === 'string' ? obj.date : new Date().toISOString().split('T')[0],
      time: typeof obj.time === 'string' && obj.time.trim() ? obj.time.trim() : undefined,
      note: typeof obj.note === 'string' ? obj.note : '',
      createdAt: Number(obj.createdAt) || Date.now(),
    });
  }
  return result;
}

export function getSourceName(sources: SourceItem[], sourceId: string): string {
  const found = sources.find((s) => s.id === sourceId);
  if (found) return found.name;
  if (sourceId === 'household') return 'সংসার খরচ';
  if (sourceId === 'personal') return 'ব্যক্তিগত খরচ';
  if (sourceId === 'other') return 'অন্যান্য খরচ';
  if (sourceId === 'business_1') return 'ব্যবসা ১';
  if (sourceId === 'business_2') return 'ব্যবসা ২';
  return sourceId || 'অন্যান্য খরচ';
}

export function calculateSourceSummaries(
  sources: SourceItem[],
  entries: PersonalEntry[]
): SourceSummary[] {
  return sources.map((src) => {
    let expense = 0;
    let count = 0;
    for (const entry of entries) {
      if (entry.source === src.id) {
        count += 1;
        expense += Math.max(0, Number(entry.amount) || 0);
      }
    }
    return {
      id: src.id,
      name: src.name,
      expense,
      count,
    };
  });
}

export function calculatePersonSummary(
  entries: PersonalEntry[],
  person: 'Salma' | 'Tanvir'
): PersonSummary {
  let expense = 0;
  let count = 0;
  for (const entry of entries) {
    if (entry.person === person) {
      count += 1;
      expense += Math.max(0, Number(entry.amount) || 0);
    }
  }
  return {
    person,
    expense,
    count,
  };
}

export function calculateOverallSummary(entries: PersonalEntry[]): OverallSummary {
  let totalExpense = 0;
  for (const entry of entries) {
    totalExpense += Math.max(0, Number(entry.amount) || 0);
  }
  return {
    totalExpense,
    entryCount: entries.length,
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
  return sources[0]?.id || 'household';
}
