/**
 * Salma & Tanvir - Personal & Family Expense Panel
 * Dedicated for personal.html (Expense-only tracking)
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Calendar,
  BarChart2,
  FileText,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Search,
  Lock,
  Unlock,
  LogOut,
  User,
  Home,
  Wallet,
  X,
} from 'lucide-react';
import { saveToCpanelDb } from './utils/sqlSync';
import { AmountCalcInput } from './components/AmountCalcInput';
import { DateInputDMY } from './components/DateInputDMY';
import { parseAmountValue } from './utils/mathInput';
import { formatDateDMY, formatMonthMY } from './utils/dateFormatter';
import {
  DEFAULT_PERSONAL_SOURCES,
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
} from './utils/personalLedger';

export type { PersonalEntry, SourceItem };

const PERSONAL_PIN_KEY = 'salma_personal_auth';
const PERSONAL_LEDGER_KEY = 'salma_personal_ledger';
const PERSONAL_SOURCES_KEY = 'salma_personal_sources';

const SOURCE_CARD_ACCENTS = [
  { text: 'text-rose-600', icon: 'text-rose-500' },
  { text: 'text-sky-700', icon: 'text-sky-600' },
  { text: 'text-amber-700', icon: 'text-amber-600' },
  { text: 'text-indigo-700', icon: 'text-indigo-600' },
];

export default function PersonalApp() {
  const [sources, setSources] = useState<SourceItem[]>(() => {
    const saved = localStorage.getItem(PERSONAL_SOURCES_KEY);
    if (saved) {
      try {
        return normalizeExpenseSources(JSON.parse(saved));
      } catch {
        // Fallback to defaults
      }
    }
    return DEFAULT_PERSONAL_SOURCES;
  });

  useEffect(() => {
    localStorage.setItem(PERSONAL_SOURCES_KEY, JSON.stringify(sources));
    saveToCpanelDb(PERSONAL_SOURCES_KEY, sources);
  }, [sources]);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem(PERSONAL_PIN_KEY) === 'true';
  });
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');

  const [activeTab, setActiveTab] = useState<'dashboard' | 'entries' | 'reports'>('dashboard');

  const todayStr = new Date().toISOString().split('T')[0];

  const [entries, setEntries] = useState<PersonalEntry[]>(() => {
    const saved = localStorage.getItem(PERSONAL_LEDGER_KEY);
    if (saved) {
      try {
        return normalizeExpenseEntries(JSON.parse(saved));
      } catch (e) {
        console.error(e);
      }
    }
    return [
      {
        id: 'p-3',
        source: 'household',
        person: 'Salma',
        amount: 3500,
        category: 'বাজার খরচ',
        date: todayStr,
        note: 'কাঁচা বাজার ও মাছ মাংস',
        createdAt: Date.now() - 1800000,
      },
    ];
  });

  useEffect(() => {
    localStorage.setItem(PERSONAL_LEDGER_KEY, JSON.stringify(entries));
    saveToCpanelDb(PERSONAL_LEDGER_KEY, entries);
  }, [entries]);

  // Modal / Form state for adding/editing expense entry
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    source: resolveDefaultSourceId(sources),
    person: 'Salma' as 'Salma' | 'Tanvir',
    amount: '',
    category: '',
    date: todayStr,
    note: '',
  });

  // Inline source creation & deletion confirmation state (no browser prompt/confirm)
  const [showNewSourceForm, setShowNewSourceForm] = useState(false);
  const [newSourceName, setNewSourceName] = useState('');
  const [confirmDeleteSourceId, setConfirmDeleteSourceId] = useState<string | null>(null);
  const [confirmDeleteEntryId, setConfirmDeleteEntryId] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPerson, setFilterPerson] = useState<'All' | 'Salma' | 'Tanvir'>('All');
  const [filterSource, setFilterSource] = useState<string>('All');

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3500);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === '1234' || pinInput === 'salma123' || pinInput === 'personal123') {
      setIsAuthenticated(true);
      localStorage.setItem(PERSONAL_PIN_KEY, 'true');
      setPinError('');
    } else {
      setPinError('ভুল পিন কোড! সঠিক পিন দিন (যেমন: 1234)।');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem(PERSONAL_PIN_KEY);
  };

  const handleCreateSource = () => {
    const trimmed = newSourceName.trim();
    if (!trimmed) {
      showNotice('err', 'নতুন খরচের খাতের নাম লিখুন।');
      return;
    }
    const id = 'src_' + Date.now();
    const newSource: SourceItem = {
      id,
      name: trimmed,
    };
    const updated = [...sources, newSource];
    setSources(updated);
    setForm((prev) => ({
      ...prev,
      source: id,
    }));
    setNewSourceName('');
    setShowNewSourceForm(false);
    setConfirmDeleteSourceId(null);
    showNotice('ok', `"${trimmed}" খাত সফলভাবে যোগ করা হয়েছে।`);
  };

  const handleDeleteSource = (sourceId: string) => {
    if (sources.length <= 1) {
      showNotice('err', 'কমপক্ষে একটি খাত থাকা আবশ্যক।');
      return;
    }
    const updated = sources.filter((s) => s.id !== sourceId);
    setSources(updated);
    setForm((prev) => ({ ...prev, source: resolveDefaultSourceId(updated) }));
    if (filterSource === sourceId) {
      setFilterSource('All');
    }
    setConfirmDeleteSourceId(null);
    showNotice('ok', 'খরচের খাত মুছে ফেলা হয়েছে।');
  };

  const openAddModal = () => {
    setEditingId(null);
    setShowNewSourceForm(false);
    setConfirmDeleteSourceId(null);
    setForm({
      source: resolveDefaultSourceId(sources),
      person: 'Salma',
      amount: '',
      category: '',
      date: todayStr,
      note: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (entry: PersonalEntry) => {
    setEditingId(entry.id);
    setShowNewSourceForm(false);
    setConfirmDeleteSourceId(null);
    const sourceExists = sources.some((s) => s.id === entry.source);
    setForm({
      source: sourceExists ? entry.source : resolveDefaultSourceId(sources),
      person: entry.person,
      amount: String(entry.amount),
      category: entry.category,
      date: entry.date,
      note: entry.note,
    });
    setIsModalOpen(true);
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseAmountValue(form.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showNotice('err', 'সঠিক টাকার পরিমাণ দিন।');
      return;
    }

    const validSourceId = sources.some((s) => s.id === form.source)
      ? form.source
      : resolveDefaultSourceId(sources);

    if (editingId) {
      setEntries((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? {
                ...item,
                source: validSourceId,
                person: form.person,
                amount: amt,
                category: form.category.trim(),
                date: form.date,
                note: form.note.trim(),
              }
            : item
        )
      );
      showNotice('ok', 'খরচের হিসাব সফলভাবে আপডেট করা হয়েছে।');
    } else {
      const newEntry: PersonalEntry = {
        id: 'p-' + Date.now(),
        source: validSourceId,
        person: form.person,
        amount: amt,
        category: form.category.trim(),
        date: form.date,
        note: form.note.trim(),
        createdAt: Date.now(),
      };
      setEntries((prev) => [newEntry, ...prev]);
      showNotice('ok', 'নতুন খরচ সফলভাবে যোগ করা হয়েছে।');
    }

    setIsModalOpen(false);
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((i) => i.id !== id));
    setConfirmDeleteEntryId(null);
    showNotice('ok', 'খরচের এন্ট্রি মুছে ফেলা হয়েছে।');
  };

  // Calculations for Dashboard & Reports (Expense-only)
  const currentMonthPrefix = todayStr.substring(0, 7); // YYYY-MM
  const currentYearPrefix = todayStr.substring(0, 4); // YYYY

  const sourceSummaries = useMemo(
    () => calculateSourceSummaries(sources, entries),
    [sources, entries]
  );

  const overallSummary = useMemo(
    () => calculateOverallSummary(entries),
    [entries]
  );

  const weeklyEntries = useMemo(
    () => filterEntriesByLastDays(entries, todayStr, 7),
    [entries, todayStr]
  );

  const monthlyEntries = useMemo(
    () => entries.filter((i) => i.date.startsWith(currentMonthPrefix)),
    [entries, currentMonthPrefix]
  );

  const monthlySourceSummaries = useMemo(
    () => calculateSourceSummaries(sources, monthlyEntries),
    [sources, monthlyEntries]
  );

  const yearlyEntries = useMemo(
    () => entries.filter((i) => i.date.startsWith(currentYearPrefix)),
    [entries, currentYearPrefix]
  );

  const todayEntries = useMemo(
    () => entries.filter((i) => i.date === todayStr),
    [entries, todayStr]
  );

  const todayExpense = useMemo(
    () => todayEntries.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [todayEntries]
  );

  const monthExpense = useMemo(
    () => monthlyEntries.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [monthlyEntries]
  );

  const salmaSummary = useMemo(
    () => calculatePersonSummary(entries, 'Salma'),
    [entries]
  );

  const tanvirSummary = useMemo(
    () => calculatePersonSummary(entries, 'Tanvir'),
    [entries]
  );

  const salmaMonthSummary = useMemo(
    () => calculatePersonSummary(monthlyEntries, 'Salma'),
    [monthlyEntries]
  );

  const tanvirMonthSummary = useMemo(
    () => calculatePersonSummary(monthlyEntries, 'Tanvir'),
    [monthlyEntries]
  );

  const salmaMonthExpense = salmaMonthSummary.expense;
  const tanvirMonthExpense = tanvirMonthSummary.expense;

  // Filtered list for entries tab
  const filteredEntries = useMemo(() => {
    return entries.filter((item) => {
      if (filterPerson !== 'All' && item.person !== filterPerson) return false;
      if (filterSource !== 'All' && item.source !== filterSource) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCat = item.category.toLowerCase().includes(q);
        const matchNote = item.note.toLowerCase().includes(q);
        const matchDate = item.date.includes(q) || formatDateDMY(item.date).includes(q);
        const matchSource = getSourceName(sources, item.source).toLowerCase().includes(q);
        if (!matchCat && !matchNote && !matchDate && !matchSource) return false;
      }
      return true;
    });
  }, [entries, filterPerson, filterSource, searchQuery, sources]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-900 via-slate-900 to-indigo-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-8 border border-sky-100 text-center space-y-6">
          <div className="w-16 h-16 bg-sky-100 text-sky-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <Users className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900">Personal Expense Panel</h1>
            <p className="text-sm text-slate-500 mt-1">সালমা ও তানভীর — পারিবারিক ও ব্যক্তিগত খরচের হিসাব প্যানেল</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 text-left">
            <div>
              <label htmlFor="personal-pin-input" className="block text-xs font-bold text-slate-700 mb-1">
                সিকিউরিটি পিন কোড (Security PIN)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="personal-pin-input"
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="পিন দিন (যেমন: 1234)"
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:border-sky-500 transition"
                  autoFocus
                />
              </div>
            </div>
            {pinError && (
              <p className="text-xs font-bold text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{pinError}</span>
              </p>
            )}
            <button
              type="submit"
              className="w-full bg-sky-600 hover:bg-sky-700 text-white font-bold py-3 rounded-xl text-sm shadow-lg transition cursor-pointer flex items-center justify-center gap-2"
            >
              <Unlock className="w-4 h-4" />
              <span>প্যানেলে প্রবেশ করুন</span>
            </button>
          </form>
          <div className="pt-2 border-t border-slate-100 flex justify-between text-xs text-slate-400">
            <a href="/" className="hover:text-sky-600 font-medium">← মূল ওয়েবসাইট</a>
            <a href="/admin.html" className="hover:text-sky-600 font-medium">এডমিন প্যানেল →</a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 sm:py-6 flex items-center justify-center font-['Hind_Siliguri',sans-serif]">
      <div className="max-w-md w-full bg-slate-100 h-screen sm:h-[92vh] sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden relative">
        {/* Top Header */}
        <header className="bg-gradient-to-r from-sky-700 to-indigo-800 text-white shadow-md shrink-0 z-30">
          <div className="px-4 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center font-black">
                ST
              </div>
              <div>
                <h1 className="text-base font-black leading-tight">Personal Panel</h1>
                <p className="text-[10px] text-sky-200">সালমা ও তানভীর — খরচের হিসাব প্যানেল</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href="/"
                className="text-xs font-bold bg-white/15 hover:bg-white/25 px-2.5 py-1.5 rounded-xl transition flex items-center gap-1"
              >
                <span>হোম</span>
              </a>
              <button
                type="button"
                onClick={handleLogout}
                className="text-xs font-bold bg-red-600 hover:bg-red-700 text-white px-2.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>লগআউট</span>
              </button>
            </div>
          </div>
        </header>

        {/* Notice Banner */}
        {notice && (
          <div className="w-full px-4 mt-3">
            <div
              className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm ${
                notice.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {notice.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="w-full p-4 flex-1 space-y-4 pb-6 overflow-y-auto">
          {/* Quick Add Button Bar */}
          <div className="flex items-center justify-between gap-3 bg-white p-4 rounded-2xl shadow-xs border border-slate-200">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-800">পারিবারিক ও ব্যক্তিগত খরচ</h2>
              <p className="text-[11px] text-slate-500">প্রতিদিনের সকল খরচের হিসাব সংরক্ষণ করুন</p>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-3.5 py-2.5 rounded-xl text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন খরচ যোগ করুন</span>
            </button>
          </div>

          {/* TAB 1: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-4">
              {/* Top Expense Overview Cards (Current Month Data) */}
              <div className="grid grid-cols-2 gap-3" data-testid="summary-cards-grid">
                <div
                  data-testid="month-expense-card"
                  className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-1.5 text-slate-600 text-xs font-bold">
                    <span className="leading-snug">চলতি মাসের খরচ</span>
                    <Calendar className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  </div>
                  <p className="text-xl font-black text-rose-600">
                    ৳ {monthExpense.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    চলতি মাসে এন্ট্রি: {monthlyEntries.length} টি
                  </p>
                </div>

                <div
                  data-testid="today-expense-card"
                  className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-1.5 text-slate-600 text-xs font-bold">
                    <span className="leading-snug">আজকের খরচ</span>
                    <Wallet className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  </div>
                  <p className="text-xl font-black text-slate-900">
                    ৳ {todayExpense.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    আজকের এন্ট্রি: {todayEntries.length} টি
                  </p>
                </div>

                {monthlySourceSummaries.map((src, idx) => {
                  const accent = SOURCE_CARD_ACCENTS[idx % SOURCE_CARD_ACCENTS.length];
                  return (
                    <div
                      key={src.id}
                      data-testid={`source-card-${src.id}`}
                      className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-1.5 text-slate-600 text-xs font-bold">
                        <span className="leading-snug break-words">{src.name}</span>
                        <Home className={`w-4 h-4 shrink-0 mt-0.5 ${accent.icon}`} />
                      </div>
                      <p className={`text-xl font-black ${accent.text}`}>
                        ৳ {src.expense.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        চলতি মাসের খরচ • {src.count} টি
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Person-wise Current Month Expense Breakdown */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gradient-to-br from-pink-50 to-rose-50 border border-pink-200 p-4 rounded-2xl shadow-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-pink-700">
                      সালমা (চলতি মাস)
                    </span>
                    <User className="w-4 h-4 text-pink-600" />
                  </div>
                  <p className="text-xl font-black text-rose-600">
                    ৳ {salmaMonthSummary.expense.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-pink-700/80 font-medium">
                    চলতি মাসে {salmaMonthSummary.count} টি খরচ
                  </p>
                </div>

                <div className="bg-gradient-to-br from-blue-50 to-sky-50 border border-blue-200 p-4 rounded-2xl shadow-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-blue-700">
                      তানভীর (চলতি মাস)
                    </span>
                    <User className="w-4 h-4 text-blue-600" />
                  </div>
                  <p className="text-xl font-black text-rose-600">
                    ৳ {tanvirMonthSummary.expense.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-blue-700/80 font-medium">
                    চলতি মাসে {tanvirMonthSummary.count} টি খরচ
                  </p>
                </div>
              </div>

              {/* Recent Expense Entries Preview */}
              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-800">সাম্প্রতিক খরচসমূহ</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('entries')}
                    className="text-xs font-bold text-sky-600 hover:underline cursor-pointer"
                  >
                    সব দেখুন →
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {entries.slice(0, 5).map((item) => (
                    <div key={item.id} className="p-3.5 flex items-center justify-between gap-2 hover:bg-slate-50 transition">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800">
                            খরচ (-)
                          </span>
                          <span className="text-xs font-bold text-slate-700 truncate">
                            {getSourceName(sources, item.source)}
                          </span>
                          <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-medium">
                            {item.person === 'Salma' ? 'সালমা' : 'তানভীর'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">
                          {formatDateDMY(item.date)}
                          {item.note ? ` • ${item.note}` : item.category ? ` • ${item.category}` : ''}
                        </p>
                      </div>
                      <div className="text-sm font-black shrink-0 text-rose-600">
                        - ৳ {item.amount.toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                  {entries.length === 0 && (
                    <div className="p-8 text-center text-xs text-slate-400">কোনো খরচের হিসাব এন্ট্রি করা হয়নি।</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ALL ENTRIES (Mobile Card List) */}
          {activeTab === 'entries' && (
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden space-y-3 p-4">
              <div className="space-y-2.5">
                <div className="relative w-full">
                  <label htmlFor="entries-search-input" className="sr-only">
                    খরচ খুঁজুন
                  </label>
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    id="entries-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="খাত, বিবরণ বা তারিখ দিয়ে খুঁজুন..."
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="filter-person-select" className="sr-only">
                      ব্যক্তি অনুযায়ী ফিল্টার
                    </label>
                    <select
                      id="filter-person-select"
                      value={filterPerson}
                      onChange={(e) => setFilterPerson(e.target.value as 'All' | 'Salma' | 'Tanvir')}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none"
                    >
                      <option value="All">সকল ব্যক্তি (All)</option>
                      <option value="Salma">সালমা</option>
                      <option value="Tanvir">তানভীর</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="filter-source-select" className="sr-only">
                      খাত অনুযায়ী ফিল্টার
                    </label>
                    <select
                      id="filter-source-select"
                      value={filterSource}
                      onChange={(e) => setFilterSource(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none"
                    >
                      <option value="All">সকল খাত (All)</option>
                      {sources.map((src) => (
                        <option key={src.id} value={src.id}>
                          {src.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredEntries.map((item) => (
                  <div key={item.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800">
                            খরচ
                          </span>
                          <span className="text-[11px] font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded-md">
                            {getSourceName(sources, item.source)}
                          </span>
                          <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                            {item.person === 'Salma' ? 'সালমা' : 'তানভীর'}
                          </span>
                        </div>
                        {(item.note || item.category) && (
                          <p className="text-xs font-bold text-slate-900">{item.note || item.category}</p>
                        )}
                        <p className="text-[11px] text-slate-400">
                          {formatDateDMY(item.date)}
                          {item.note && item.category ? ` • ${item.category}` : ''}
                        </p>
                      </div>

                      <div className="text-right shrink-0 space-y-1.5">
                        <p className="text-sm font-black text-rose-600">
                          - ৳ {item.amount.toLocaleString('en-IN')}
                        </p>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-sky-600 bg-sky-50 hover:bg-sky-100 rounded-lg transition cursor-pointer"
                            aria-label={`এডিট করুন ${getSourceName(sources, item.source)} ${item.amount}`}
                            title="এডিট"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteEntryId === item.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteEntry(item.id)}
                                className="px-2 py-1 text-[10px] font-bold bg-red-600 text-white rounded-lg cursor-pointer"
                              >
                                নিশ্চিত
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEntryId(null)}
                                className="px-1.5 py-1 text-[10px] font-bold bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                              >
                                না
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEntryId(item.id)}
                              className="p-1.5 text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition cursor-pointer"
                              aria-label={`ডিলিট করুন ${getSourceName(sources, item.source)} ${item.amount}`}
                              title="ডিলিট"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                {filteredEntries.length === 0 && (
                  <div className="p-8 text-center text-xs text-slate-400">কোনো খরচের হিসাব পাওয়া যায়নি।</div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: REPORTS (Complete All-time, Weekly, Monthly, Yearly, Source-wise, Person-wise) */}
          {activeTab === 'reports' && (
            <div className="space-y-3">
              {/* All-Time Total Expense Report */}
              <div
                data-testid="report-total-expense-card"
                className="bg-gradient-to-r from-rose-600 to-red-700 text-white p-4 rounded-2xl shadow-sm space-y-2"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-rose-100">
                    সর্বমোট খরচ (সম্পূর্ণ হিসাব)
                  </h3>
                  <Wallet className="w-4 h-4 text-rose-200" />
                </div>
                <div className="flex items-baseline justify-between">
                  <p className="text-2xl font-black">
                    ৳ {overallSummary.totalExpense.toLocaleString('en-IN')}
                  </p>
                  <span className="text-[11px] font-bold bg-white/15 px-2.5 py-0.5 rounded-full">
                    মোট এন্ট্রি: {overallSummary.entryCount} টি
                  </span>
                </div>
              </div>

              {/* Weekly Report Summary */}
              <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">সাপ্তাহিক খরচ রিপোর্ট (গত ৭ দিন)</h3>
                  <Calendar className="w-4 h-4 text-teal-600" />
                </div>
                {(() => {
                  const exp = weeklyEntries.reduce((s, i) => s + i.amount, 0);
                  const salmaExp = weeklyEntries
                    .filter((i) => i.person === 'Salma')
                    .reduce((s, i) => s + i.amount, 0);
                  const tanvirExp = weeklyEntries
                    .filter((i) => i.person === 'Tanvir')
                    .reduce((s, i) => s + i.amount, 0);
                  return (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">সালমা:</span>
                        <span className="font-bold text-slate-700">৳ {salmaExp.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">তানভীর:</span>
                        <span className="font-bold text-slate-700">৳ {tanvirExp.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold">
                        <span className="text-slate-700">মোট সাপ্তাহিক খরচ ({weeklyEntries.length} টি):</span>
                        <span className="text-rose-600">৳ {exp.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Monthly Report Summary */}
              <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">
                    চলতি মাস ({formatMonthMY(currentMonthPrefix)})
                  </h3>
                  <Calendar className="w-4 h-4 text-sky-600" />
                </div>
                {(() => {
                  const exp = monthlyEntries.reduce((s, i) => s + i.amount, 0);
                  return (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">সালমা:</span>
                        <span className="font-bold text-slate-700">৳ {salmaMonthExpense.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">তানভীর:</span>
                        <span className="font-bold text-slate-700">৳ {tanvirMonthExpense.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold">
                        <span className="text-slate-700">মোট মাসিক খরচ ({monthlyEntries.length} টি):</span>
                        <span className="text-rose-600">৳ {exp.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Yearly Report Summary */}
              <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">চলতি বছর ({currentYearPrefix})</h3>
                  <Calendar className="w-4 h-4 text-indigo-600" />
                </div>
                {(() => {
                  const exp = yearlyEntries.reduce((s, i) => s + i.amount, 0);
                  const salmaYearExp = yearlyEntries
                    .filter((i) => i.person === 'Salma')
                    .reduce((s, i) => s + i.amount, 0);
                  const tanvirYearExp = yearlyEntries
                    .filter((i) => i.person === 'Tanvir')
                    .reduce((s, i) => s + i.amount, 0);
                  return (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">সালমা:</span>
                        <span className="font-bold text-slate-700">৳ {salmaYearExp.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">তানভীর:</span>
                        <span className="font-bold text-slate-700">৳ {tanvirYearExp.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold">
                        <span className="text-slate-700">মোট বার্ষিক খরচ ({yearlyEntries.length} টি):</span>
                        <span className="text-rose-600">৳ {exp.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Source-wise Expense Breakdown */}
              <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">খাতভিত্তিক খরচ রিপোর্ট</h3>
                  <Wallet className="w-4 h-4 text-sky-600" />
                </div>
                <div className="space-y-2 text-xs">
                  {sourceSummaries.map((src) => (
                    <div key={src.id} className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-center justify-between">
                      <div>
                        <p className="font-extrabold text-slate-800">{src.name}</p>
                        <p className="text-[10px] text-slate-400">{src.count} টি এন্ট্রি</p>
                      </div>
                      <span className="font-bold text-rose-600">৳ {src.expense.toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Person Expense Report */}
              <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">ব্যক্তিভিত্তিক খরচ রিপোর্ট</h3>
                  <Users className="w-4 h-4 text-sky-600" />
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="bg-pink-50 p-2.5 rounded-xl border border-pink-100 flex items-center justify-between">
                    <div>
                      <p className="font-extrabold text-pink-800">সালমা (Salma)</p>
                      <p className="text-[10px] text-pink-600">{salmaSummary.count} টি খরচ</p>
                    </div>
                    <span className="font-black text-rose-600">৳ {salmaSummary.expense.toLocaleString('en-IN')}</span>
                  </div>

                  <div className="bg-blue-50 p-2.5 rounded-xl border border-blue-100 flex items-center justify-between">
                    <div>
                      <p className="font-extrabold text-blue-800">তানভীর (Tanvir)</p>
                      <p className="text-[10px] text-blue-600">{tanvirSummary.count} টি খরচ</p>
                    </div>
                    <span className="font-black text-rose-600">৳ {tanvirSummary.expense.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* ADD / EDIT EXPENSE MODAL */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="bg-white max-w-md w-full rounded-2xl shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-black text-slate-900">
                  {editingId ? 'খরচ এডিট করুন' : 'নতুন খরচ এন্ট্রি করুন'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="মডাল বন্ধ করুন"
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEntry} className="space-y-3 text-xs">
                <div>
                  <label htmlFor="entry-person-select" className="block font-bold text-slate-700 mb-1">
                    কে খরচ করেছে? (Person)
                  </label>
                  <select
                    id="entry-person-select"
                    value={form.person}
                    onChange={(e) => setForm({ ...form, person: e.target.value as 'Salma' | 'Tanvir' })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none"
                  >
                    <option value="Salma">সালমা</option>
                    <option value="Tanvir">তানভীর</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="entry-source-select" className="block font-bold text-slate-700">
                      খরচের খাত (Category)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewSourceForm((v) => !v)}
                      className="text-[11px] font-bold text-sky-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{showNewSourceForm ? 'বন্ধ করুন' : 'নতুন খাত যোগ করুন'}</span>
                    </button>
                  </div>

                  {showNewSourceForm && (
                    <div className="mb-2 p-2.5 bg-sky-50 border border-sky-200 rounded-xl flex gap-2">
                      <input
                        type="text"
                        value={newSourceName}
                        onChange={(e) => setNewSourceName(e.target.value)}
                        placeholder="নতুন খাতের নাম (যেমন: বাড়ি ভাড়া)"
                        aria-label="নতুন খাতের নাম"
                        className="flex-1 p-2 bg-white border border-sky-200 rounded-lg text-xs font-bold focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={handleCreateSource}
                        className="px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg text-[11px] cursor-pointer shrink-0"
                      >
                        যোগ করুন
                      </button>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <select
                      id="entry-source-select"
                      value={form.source}
                      onChange={(e) => {
                        setForm({ ...form, source: e.target.value });
                        setConfirmDeleteSourceId(null);
                      }}
                      className="flex-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none"
                    >
                      {sources.map((src) => (
                        <option key={src.id} value={src.id}>
                          {src.name}
                        </option>
                      ))}
                    </select>
                    {sources.length > 1 && (
                      confirmDeleteSourceId === form.source ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteSource(form.source)}
                            className="px-2.5 py-2 bg-red-600 text-white rounded-xl font-bold text-[11px] cursor-pointer"
                          >
                            মুছুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSourceId(null)}
                            className="px-2 py-2 bg-slate-200 text-slate-700 rounded-xl font-bold text-[11px] cursor-pointer"
                          >
                            না
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSourceId(form.source)}
                          className="px-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold text-xs transition cursor-pointer flex items-center justify-center"
                          aria-label="এই খাত ডিলেট করুন"
                          title="এই খাত ডিলেট করুন"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="entry-amount-input" className="block font-bold text-slate-700 mb-1">
                      টাকার পরিমাণ (৳)
                    </label>
                    <AmountCalcInput
                      id="entry-amount-input"
                      min={0}
                      value={form.amount}
                      onValueChange={(val) => setForm({ ...form, amount: val })}
                      placeholder="0.00 বা 500+250"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="entry-date-input" className="block font-bold text-slate-700 mb-1">
                      তারিখ
                    </label>
                    <DateInputDMY
                      id="entry-date-input"
                      value={form.date}
                      onValueChange={(val) => setForm({ ...form, date: val })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="entry-note-input" className="block font-bold text-slate-700 mb-1">
                    নোট / বিবরণ (ঐচ্ছিক)
                  </label>
                  <input
                    id="entry-note-input"
                    type="text"
                    value={form.note}
                    onChange={(e) => setForm({ ...form, note: e.target.value })}
                    placeholder="কী বাবদ খরচ হলো..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none"
                  />
                </div>

                <div className="pt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-2.5 rounded-xl transition cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 rounded-xl transition cursor-pointer shadow-md"
                  >
                    সংরক্ষণ করুন
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Mobile Bottom Navigation Bar */}
        <nav className="bg-white border-t border-slate-200 py-2 px-4 flex items-center justify-around shrink-0 z-30 shadow-lg">
          {[
            { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: BarChart2 },
            { id: 'entries', label: 'সকল খরচ', icon: FileText },
            { id: 'reports', label: 'রিপোর্ট', icon: Calendar },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as 'dashboard' | 'entries' | 'reports')}
                className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[10px] font-bold transition cursor-pointer ${
                  isActive ? 'text-sky-600 bg-sky-50' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={openAddModal}
            className="flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[10px] font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-md transition cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>নতুন খরচ</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
