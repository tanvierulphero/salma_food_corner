import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOverallSummary,
  calculatePersonSummary,
  calculateSourceSummaries,
  filterEntriesByLastDays,
  getSourceName,
  resolveDefaultSourceId,
  type PersonalEntry,
  type SourceItem,
} from './personalLedger';

test('calculateSourceSummaries maps custom added business names to their exact entry totals', () => {
  const sources: SourceItem[] = [
    { id: 'src_food', name: 'সালমা ফুড কর্ণার', type: 'business' },
    { id: 'src_shop', name: 'তানভীর শপ', type: 'business' },
    { id: 'src_home', name: 'সংসার খরচ', type: 'household' },
  ];

  const entries: PersonalEntry[] = [
    {
      id: '1',
      type: 'income',
      source: 'src_food',
      person: 'Salma',
      amount: 1000,
      category: 'বিক্রি',
      date: '2026-11-30',
      note: '',
      createdAt: 1,
    },
    {
      id: '2',
      type: 'expense',
      source: 'src_home',
      person: 'Salma',
      amount: 600,
      category: 'বাজার',
      date: '2026-11-30',
      note: '',
      createdAt: 2,
    },
    {
      id: '3',
      type: 'income',
      source: 'src_shop',
      person: 'Tanvir',
      amount: 500,
      category: 'সার্ভিস',
      date: '2026-11-30',
      note: '',
      createdAt: 3,
    },
  ];

  const sourceSummaries = calculateSourceSummaries(sources, entries);
  assert.equal(sourceSummaries.length, 3);
  assert.equal(sourceSummaries[0].name, 'সালমা ফুড কর্ণার');
  assert.equal(sourceSummaries[0].income, 1000);
  assert.equal(sourceSummaries[1].name, 'তানভীর শপ');
  assert.equal(sourceSummaries[1].income, 500);
  assert.equal(sourceSummaries[2].name, 'সংসার খরচ');
  assert.equal(sourceSummaries[2].expense, 600);

  const overall = calculateOverallSummary(entries, sources);
  assert.equal(overall.totalIncome, 1500);
  assert.equal(overall.totalExpense, 600);
  assert.equal(overall.householdExpense, 600);
  assert.equal(overall.netBalance, 900);

  const salma = calculatePersonSummary(entries, 'Salma');
  assert.equal(salma.income, 1000);
  assert.equal(salma.expense, 600);
  assert.equal(salma.balance, 400);

  const tanvir = calculatePersonSummary(entries, 'Tanvir');
  assert.equal(tanvir.income, 500);
  assert.equal(tanvir.expense, 0);
  assert.equal(tanvir.balance, 500);
});

test('overall summary still counts entries even if their source was deleted or renamed', () => {
  const sources: SourceItem[] = [
    { id: 'src_new', name: 'নতুন ব্যবসা', type: 'business' },
  ];

  const entries: PersonalEntry[] = [
    {
      id: '1',
      type: 'income',
      source: 'src_deleted',
      person: 'Salma',
      amount: 1000,
      category: 'আয়',
      date: '2026-11-30',
      note: '',
      createdAt: 1,
    },
    {
      id: '2',
      type: 'expense',
      source: 'src_new',
      person: 'Salma',
      amount: 600,
      category: 'খরচ',
      date: '2026-11-30',
      note: '',
      createdAt: 2,
    },
  ];

  const overall = calculateOverallSummary(entries, sources);
  assert.equal(overall.totalIncome, 1000);
  assert.equal(overall.totalExpense, 600);
  assert.equal(overall.netBalance, 400);
  assert.equal(resolveDefaultSourceId(sources), 'src_new');
  assert.equal(getSourceName(sources, 'src_new'), 'নতুন ব্যবসা');
});

test('filterEntriesByLastDays returns entries within 7-day window', () => {
  const entries: PersonalEntry[] = [
    {
      id: 'recent',
      type: 'income',
      source: 'src_new',
      person: 'Tanvir',
      amount: 500,
      category: 'আজকের আয়',
      date: '2026-11-28',
      note: '',
      createdAt: 1,
    },
    {
      id: 'old',
      type: 'income',
      source: 'src_new',
      person: 'Tanvir',
      amount: 900,
      category: 'পুরোনো আয়',
      date: '2026-11-10',
      note: '',
      createdAt: 2,
    },
  ];

  const weekly = filterEntriesByLastDays(entries, '2026-11-30', 7);
  assert.equal(weekly.length, 1);
  assert.equal(weekly[0].id, 'recent');
});
