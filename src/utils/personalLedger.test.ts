import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOverallSummary,
  calculatePersonSummary,
  calculateSourceSummaries,
  filterEntriesByLastDays,
  getSourceName,
  normalizeExpenseEntries,
  normalizeExpenseSources,
  resolveDefaultSourceId,
  type PersonalEntry,
  type SourceItem,
} from './personalLedger';

test('calculateSourceSummaries, calculatePersonSummary, and calculateOverallSummary compute expense-only totals accurately', () => {
  const sources: SourceItem[] = [
    { id: 'household', name: 'সংসার খরচ' },
    { id: 'personal', name: 'ব্যক্তিগত খরচ' },
    { id: 'medical', name: 'চিকিৎসা খরচ' },
  ];

  const entries: PersonalEntry[] = [
    {
      id: '1',
      source: 'household',
      person: 'Salma',
      amount: 1200,
      category: 'বাজার খরচ',
      date: '2026-11-30',
      note: 'মাছ ও সবজি',
      createdAt: 1,
    },
    {
      id: '2',
      source: 'personal',
      person: 'Tanvir',
      amount: 500,
      category: 'যাতায়াত',
      date: '2026-11-30',
      note: '',
      createdAt: 2,
    },
    {
      id: '3',
      source: 'household',
      person: 'Salma',
      amount: 300,
      category: 'নাস্তা',
      date: '2026-11-30',
      note: '',
      createdAt: 3,
    },
  ];

  const sourceSummaries = calculateSourceSummaries(sources, entries);
  assert.equal(sourceSummaries.length, 3);
  assert.equal(sourceSummaries[0].name, 'সংসার খরচ');
  assert.equal(sourceSummaries[0].expense, 1500);
  assert.equal(sourceSummaries[0].count, 2);
  assert.equal(sourceSummaries[1].expense, 500);
  assert.equal(sourceSummaries[2].expense, 0);

  const overall = calculateOverallSummary(entries);
  assert.equal(overall.totalExpense, 2000);
  assert.equal(overall.entryCount, 3);

  const salma = calculatePersonSummary(entries, 'Salma');
  assert.equal(salma.expense, 1500);
  assert.equal(salma.count, 2);

  const tanvir = calculatePersonSummary(entries, 'Tanvir');
  assert.equal(tanvir.expense, 500);
  assert.equal(tanvir.count, 1);
});

test('normalizeExpenseEntries strips any legacy income records and keeps valid expense records including time', () => {
  const raw = [
    { id: 'old-inc', type: 'income', source: 'business_1', person: 'Salma', amount: 15000, date: '2026-11-30' },
    { id: 'old-exp', type: 'expense', source: 'household', person: 'Tanvir', amount: 850, category: 'বাজার', date: '2026-11-30', time: '04:20 PM', note: 'চাল-ডাল' },
    { id: 'new-exp', source: 'personal', person: 'Salma', amount: 400, date: '2026-12-01', note: 'ওষুধ' },
  ];

  const normalized = normalizeExpenseEntries(raw);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].id, 'old-exp');
  assert.equal(normalized[0].amount, 850);
  assert.equal(normalized[0].time, '04:20 PM');
  assert.equal(normalized[1].id, 'new-exp');
  assert.equal(normalized[1].amount, 400);
  assert.equal(normalized[1].time, undefined);

  const sources = normalizeExpenseSources([{ id: 'src_home', name: 'বাড়ি ভাড়া', type: 'household' }]);
  assert.equal(sources.length, 1);
  assert.deepEqual(sources[0], { id: 'src_home', name: 'বাড়ি ভাড়া' });
  assert.equal(resolveDefaultSourceId(sources), 'src_home');
  assert.equal(getSourceName(sources, 'src_home'), 'বাড়ি ভাড়া');
});

test('filterEntriesByLastDays returns expense entries within 7-day window', () => {
  const entries: PersonalEntry[] = [
    {
      id: 'recent',
      source: 'household',
      person: 'Tanvir',
      amount: 500,
      category: 'আজকের খরচ',
      date: '2026-11-28',
      note: '',
      createdAt: 1,
    },
    {
      id: 'old',
      source: 'household',
      person: 'Tanvir',
      amount: 900,
      category: 'পুরোনো খরচ',
      date: '2026-11-10',
      note: '',
      createdAt: 2,
    },
  ];

  const weekly = filterEntriesByLastDays(entries, '2026-11-30', 7);
  assert.equal(weekly.length, 1);
  assert.equal(weekly[0].id, 'recent');
});
