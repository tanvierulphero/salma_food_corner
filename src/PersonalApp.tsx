/**
 * Salma & Tanvir - Personal & Family Finance Panel
 * Dedicated for personal.html
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  DollarSign,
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
  Briefcase,
  X,
} from 'lucide-react';
import { saveToCpanelDb } from './utils/sqlSync';
import { formatDateDMY } from './utils/dateFormatter';
import {
  DEFAULT_PERSONAL_SOURCES,
  calculateOverallSummary,
  calculatePersonSummary,
  calculateSourceSummaries,
  filterEntriesByLastDays,
  getSourceName,
  resolveDefaultSourceId,
  type PersonalEntry,
  type SourceItem,
} from './utils/personalLedger';

export type { PersonalEntry, SourceItem };

const PERSONAL_PIN_KEY = 'salma_personal_auth';
const PERSONAL_LEDGER_KEY = 'salma_personal_ledger';
const PERSONAL_SOURCES_KEY = 'salma_personal_sources';

const SOURCE_CARD_ACCENTS = [
  { text: 'text-sky-700', icon: 'text-sky-600', border: 'border-sky-100', bg: 'bg-sky-50/40' },
  { text: 'text-indigo-700', icon: 'text-indigo-600', border: 'border-indigo-100', bg: 'bg-indigo-50/40' },
  { text: 'text-teal-700', icon: 'text-teal-600', border: 'border-teal-100', bg: 'bg-teal-50/40' },
  { text: 'text-amber-700', icon: 'text-amber-600', border: 'border-amber-100', bg: 'bg-amber-50/40' },
];

export default function PersonalApp() {
  const [sources, setSources] = useState<SourceItem[]>(() => {
    const saved = localStorage.getItem(PERSONAL_SOURCES_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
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
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        console.error(e);
      }
    }
    // Initial sample demo data if empty
    return [
      {
        id: 'p-1',
        type: 'income',
        source: 'business_1',
        person: 'Salma',
        amount: 15000,
        category: 'রেস্টুরেন্ট লাভ / ক্যাশ',
        date: todayStr,
        note: 'সালমা ফুড কর্ণার থেকে দৈনিক শেয়ার',
        createdAt: Date.now() - 3600000,
      },
      {
        id: 'p-2',
        type: 'income',
        source: 'business_2',
        person: 'Tanvir',
        amount: 22000,
        category: 'অনলাইন সার্ভিস / শপ',
        date: todayStr,
        note: '২য় ব্যবসা থেকে মাসিক আয়',
        createdAt: Date.now() - 7200000,
      },
      {
        id: 'p-3',
        type: 'expense',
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

  // Modal / Form state for adding/editing entry
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    type: 'income' as 'income' | 'expense',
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
  const [newSourceType, setNewSourceType] = useState<'business' | 'household'>('business');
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
      showNotice('err', 'নতুন ব্যবসা বা খাতের নাম লিখুন।');
      return;
    }
    const id = 'src_' + Date.now();
    const newSource: SourceItem = {
      id,
      name: trimmed,
      type: newSourceType,
    };
    const updated = [...sources, newSource];
    setSources(updated);
    setForm((prev) => ({
      ...prev,
      source: id,
      type: newSourceType === 'household' ? 'expense' : prev.type,
    }));
    setNewSourceName('');
    setNewSourceType('business');
    setShowNewSourceForm(false);
    setConfirmDeleteSourceId(null);
    showNotice('ok', `"${trimmed}" সফলভাবে যোগ করা হয়েছে।`);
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
    showNotice('ok', 'খাত বা উৎস মুছে ফেলা হয়েছে।');
  };

  const openAddModal = () => {
    setEditingId(null);
    setShowNewSourceForm(false);
    setConfirmDeleteSourceId(null);
    setForm({
      type: 'income',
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
      type: entry.type,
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
    const amt = Number(form.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showNotice('err', 'সঠিক টাকার পরিমাণ দিন।');
      return;
    }
    if (!form.category.trim()) {
      showNotice('err', 'ক্যাটাগরি বা বিবরণ লিখুন।');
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
                type: form.type,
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
      showNotice('ok', 'হিসাব সফলভাবে আপডেট করা হয়েছে।');
    } else {
      const newEntry: PersonalEntry = {
        id: 'p-' + Date.now(),
        type: form.type,
        source: validSourceId,
        person: form.person,
        amount: amt,
        category: form.category.trim(),
        date: form.date,
        note: form.note.trim(),
        createdAt: Date.now(),
      };
      setEntries((prev) => [newEntry, ...prev]);
      showNotice('ok', 'নতুন হিসাব সফলভাবে যোগ করা হয়েছে।');
    }

    setIsModalOpen(false);
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((i) => i.id !== id));
    setConfirmDeleteEntryId(null);
    showNotice('ok', 'হিসাব মুছে ফেলা হয়েছে।');
  };

  // Calculations for Dashboard & Reports
  const sourceSummaries = useMemo(
    () => calculateSourceSummaries(sources, entries),
    [sources, entries]
  );

  const businessSourceCards = useMemo(
    () => sourceSummaries.filter((s) => s.type !== 'household'),
    [sourceSummaries]
  );

  const overallSummary = useMemo(
    () => calculateOverallSummary(entries, sources),
    [entries, sources]
  );

  const salmaSummary = useMemo(
    () => calculatePersonSummary(entries, 'Salma'),
    [entries]
  );

  const tanvirSummary = useMemo(
    () => calculatePersonSummary(entries, 'Tanvir'),
    [entries]
  );

  // Filtered list for entries tab
  const filteredEntries = useMemo(() => {
    return entries.filter((item) => {
      if (filterPerson !== 'All' && item.person !== filterPerson) return false;
      if (filterSource !== 'All' && item.source !== filterSource) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCat = item.category.toLowerCase().includes(q);
        const matchNote = item.note.toLowerCase().includes(q);
        const matchDate = item.date.includes(q);
        const matchSource = getSourceName(sources, item.source).toLowerCase().includes(q);
        if (!matchCat && !matchNote && !matchDate && !matchSource) return false;
      }
      return true;
    });
  }, [entries, filterPerson, filterSource, searchQuery, sources]);

  // Report filters / computations
  const currentMonthPrefix = todayStr.substring(0, 7); // YYYY-MM
  const currentYearPrefix = todayStr.substring(0, 4); // YYYY

  const weeklyEntries = useMemo(
    () => filterEntriesByLastDays(entries, todayStr, 7),
    [entries, todayStr]
  );

  const monthlyEntries = useMemo(
    () => entries.filter((i) => i.date.startsWith(currentMonthPrefix)),
    [entries, currentMonthPrefix]
  );

  const yearlyEntries = useMemo(
    () => entries.filter((i) => i.date.startsWith(currentYearPrefix)),
    [entries, currentYearPrefix]
  );

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-900 via-slate-900 to-indigo-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-8 border border-sky-100 text-center space-y-6">
          <div className="w-16 h-16 bg-sky-100 text-sky-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <Users className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900">Personal Panel</h1>
            <p className="text-sm text-slate-500 mt-1">সালমা ও তানভীর — পারিবারিক ও ব্যবসা হিসাব প্যানেল</p>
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
                <p className="text-[10px] text-sky-200">সালমা ও তানভীর — হিসাব প্যানেল</p>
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
              <h2 className="text-sm font-bold text-slate-800">পারিবারিক ও ব্যবসা হিসাব</h2>
              <p className="text-[11px] text-slate-500">ব্যবসা অনুযায়ী আয় ও সংসার খরচ রাখুন</p>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="bg-sky-600 hover:bg-sky-700 text-white font-bold px-3.5 py-2.5 rounded-xl text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন হিসাব যোগ করুন</span>
            </button>
          </div>

          {/* TAB 1: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-4">
              {/* Top Summary Cards (2-column mobile grid: Dynamic Added Business Names + Total Expense + Net Cash) */}
              <div className="grid grid-cols-2 gap-3" data-testid="summary-cards-grid">
                {businessSourceCards.map((src, idx) => {
                  const accent = SOURCE_CARD_ACCENTS[idx % SOURCE_CARD_ACCENTS.length];
                  const showExpenseOnly = src.income === 0 && src.expense > 0;
                  return (
                    <div
                      key={src.id}
                      data-testid={`source-card-${src.id}`}
                      className={`bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-1.5`}
                    >
                      <div className="flex items-start justify-between gap-1.5 text-slate-600 text-xs font-bold">
                        <span className="leading-snug break-words">{src.name}</span>
                        <Briefcase className={`w-4 h-4 shrink-0 mt-0.5 ${accent.icon}`} />
                      </div>
                      <p className={`text-xl font-black ${showExpenseOnly ? 'text-rose-600' : accent.text}`}>
                        {showExpenseOnly ? '- ' : ''}৳ {(showExpenseOnly ? src.expense : src.income).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {src.income > 0 && src.expense > 0
                          ? `আয়: ৳${src.income.toLocaleString('en-IN')} • খরচ: ৳${src.expense.toLocaleString('en-IN')}`
                          : showExpenseOnly
                            ? 'মোট খরচ'
                            : 'মোট আয়'}
                      </p>
                    </div>
                  );
                })}

                <div
                  data-testid="total-expense-card"
                  className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-1.5 text-slate-600 text-xs font-bold">
                    <span className="leading-snug">মোট সংসার ও অন্যান্য খরচ</span>
                    <Home className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  </div>
                  <p className="text-xl font-black text-rose-600">
                    ৳ {overallSummary.totalExpense.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {overallSummary.householdExpense > 0 && overallSummary.householdExpense !== overallSummary.totalExpense
                      ? `সংসার: ৳${overallSummary.householdExpense.toLocaleString('en-IN')}`
                      : 'প্রতিদিনের মোট খরচ'}
                  </p>
                </div>

                <div
                  data-testid="net-balance-card"
                  className={`bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-1.5 ${
                    (businessSourceCards.length + 2) % 2 !== 0 ? 'col-span-2' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5 text-slate-600 text-xs font-bold">
                    <span className="leading-snug">নিট উদ্বৃত্ত / ক্যাশ</span>
                    <DollarSign className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  </div>
                  <p
                    className={`text-xl font-black ${
                      overallSummary.netBalance >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    ৳ {overallSummary.netBalance.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    আয় ৳{overallSummary.totalIncome.toLocaleString('en-IN')} - খরচ ৳{overallSummary.totalExpense.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              {/* Person-wise breakdown */}
              <div className="grid grid-cols-1 gap-3">
                <div className="bg-gradient-to-br from-pink-50 to-rose-50 border border-pink-200 p-4 rounded-2xl shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-pink-700 uppercase tracking-wider">
                      সালমা (Salma) হিসাব
                    </span>
                    <User className="w-4 h-4 text-pink-600" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center bg-white/75 p-2.5 rounded-xl border border-pink-100 text-xs">
                    <div>
                      <p className="text-slate-400 font-medium text-[10px]">মোট আয়</p>
                      <p className="font-black text-emerald-700">৳ {salmaSummary.income.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-medium text-[10px]">মোট খরচ</p>
                      <p className="font-black text-rose-600">৳ {salmaSummary.expense.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-medium text-[10px]">ব্যালেন্স</p>
                      <p className={`font-black ${salmaSummary.balance >= 0 ? 'text-pink-900' : 'text-red-600'}`}>
                        ৳ {salmaSummary.balance.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-blue-50 to-sky-50 border border-blue-200 p-4 rounded-2xl shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-blue-700 uppercase tracking-wider">
                      তানভীর (Tanvir) হিসাব
                    </span>
                    <User className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center bg-white/75 p-2.5 rounded-xl border border-blue-100 text-xs">
                    <div>
                      <p className="text-slate-400 font-medium text-[10px]">মোট আয়</p>
                      <p className="font-black text-emerald-700">৳ {tanvirSummary.income.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-medium text-[10px]">মোট খরচ</p>
                      <p className="font-black text-rose-600">৳ {tanvirSummary.expense.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-medium text-[10px]">ব্যালেন্স</p>
                      <p className={`font-black ${tanvirSummary.balance >= 0 ? 'text-blue-900' : 'text-red-600'}`}>
                        ৳ {tanvirSummary.balance.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Entries Preview */}
              <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-800">সাম্প্রতিক লেনদেনসমূহ</h3>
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
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              item.type === 'income'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {item.type === 'income' ? 'আয় (+)' : 'খরচ (-)'}
                          </span>
                          <span className="text-xs font-bold text-slate-700 truncate">{item.category}</span>
                          <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-medium">
                            {item.person === 'Salma' ? 'সালমা' : 'তানভীর'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">
                          {getSourceName(sources, item.source)} • {formatDateDMY(item.date)}
                          {item.note ? ` • ${item.note}` : ''}
                        </p>
                      </div>
                      <div
                        className={`text-sm font-black shrink-0 ${
                          item.type === 'income' ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {item.type === 'income' ? '+' : '-'} ৳ {item.amount.toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                  {entries.length === 0 && (
                    <div className="p-8 text-center text-xs text-slate-400">কোনো হিসাব এন্ট্রি করা হয়নি।</div>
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
                    হিসাব খুঁজুন
                  </label>
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    id="entries-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ক্যাটাগরি, ব্যবসা বা নোট দিয়ে খুঁজুন..."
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
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              item.type === 'income'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {item.type === 'income' ? 'আয়' : 'খরচ'}
                          </span>
                          <span className="text-[11px] font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded-md">
                            {getSourceName(sources, item.source)}
                          </span>
                          <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                            {item.person === 'Salma' ? 'সালমা' : 'তানভীর'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900">{item.category}</p>
                        <p className="text-[11px] text-slate-400">
                          {formatDateDMY(item.date)}
                          {item.note ? ` • ${item.note}` : ''}
                        </p>
                      </div>

                      <div className="text-right shrink-0 space-y-1.5">
                        <p
                          className={`text-sm font-black ${
                            item.type === 'income' ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {item.type === 'income' ? '+' : '-'} ৳ {item.amount.toLocaleString('en-IN')}
                        </p>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-sky-600 bg-sky-50 hover:bg-sky-100 rounded-lg transition cursor-pointer"
                            aria-label={`এডিট করুন ${item.category}`}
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
                              aria-label={`ডিলিট করুন ${item.category}`}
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
                  <div className="p-8 text-center text-xs text-slate-400">কোনো হিসাব পাওয়া যায়নি।</div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: REPORTS (Weekly, Monthly, Yearly, Business-wise, Person-wise) */}
          {activeTab === 'reports' && (
            <div className="space-y-3">
              {/* Weekly Report Summary */}
              <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">সাপ্তাহিক রিপোর্ট (গত ৭ দিন)</h3>
                  <Calendar className="w-4 h-4 text-teal-600" />
                </div>
                {(() => {
                  const inc = weeklyEntries.filter((i) => i.type === 'income').reduce((s, i) => s + i.amount, 0);
                  const exp = weeklyEntries.filter((i) => i.type === 'expense').reduce((s, i) => s + i.amount, 0);
                  const net = inc - exp;
                  return (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">সাপ্তাহিক আয়:</span>
                        <span className="font-bold text-emerald-700">৳ {inc.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">সাপ্তাহিক খরচ:</span>
                        <span className="font-bold text-rose-600">৳ {exp.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold">
                        <span className="text-slate-700">সাপ্তাহিক সঞ্চয়:</span>
                        <span className={net >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                          ৳ {net.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Monthly Report Summary */}
              <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">চলতি মাস ({currentMonthPrefix})</h3>
                  <Calendar className="w-4 h-4 text-sky-600" />
                </div>
                {(() => {
                  const inc = monthlyEntries.filter((i) => i.type === 'income').reduce((s, i) => s + i.amount, 0);
                  const exp = monthlyEntries.filter((i) => i.type === 'expense').reduce((s, i) => s + i.amount, 0);
                  const net = inc - exp;
                  return (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">মোট আয়:</span>
                        <span className="font-bold text-emerald-700">৳ {inc.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">মোট খরচ:</span>
                        <span className="font-bold text-rose-600">৳ {exp.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold">
                        <span className="text-slate-700">নিট সঞ্চয়:</span>
                        <span className={net >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                          ৳ {net.toLocaleString('en-IN')}
                        </span>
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
                  const inc = yearlyEntries.filter((i) => i.type === 'income').reduce((s, i) => s + i.amount, 0);
                  const exp = yearlyEntries.filter((i) => i.type === 'expense').reduce((s, i) => s + i.amount, 0);
                  const net = inc - exp;
                  return (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">মোট বার্ষিক আয়:</span>
                        <span className="font-bold text-emerald-700">৳ {inc.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">মোট বার্ষিক খরচ:</span>
                        <span className="font-bold text-rose-600">৳ {exp.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold">
                        <span className="text-slate-700">বার্ষিক সঞ্চয়:</span>
                        <span className={net >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                          ৳ {net.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Source/Business-wise Breakdown */}
              <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">ব্যবসা ও খাতভিত্তিক রিপোর্ট</h3>
                  <Briefcase className="w-4 h-4 text-sky-600" />
                </div>
                <div className="space-y-2 text-xs">
                  {sourceSummaries.map((src) => (
                    <div key={src.id} className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 space-y-1">
                      <p className="font-extrabold text-slate-800">{src.name}</p>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">আয়:</span>
                        <span className="font-bold text-emerald-700">৳ {src.income.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">খরচ:</span>
                        <span className="font-bold text-rose-600">৳ {src.expense.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Person Contribution & Expense Report */}
              <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">ব্যক্তিভিত্তিক আয় ও খরচ রিপোর্ট</h3>
                  <Users className="w-4 h-4 text-sky-600" />
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="bg-pink-50 p-2.5 rounded-xl border border-pink-100 space-y-1">
                    <p className="font-extrabold text-pink-800">সালমা (Salma)</p>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">মোট আয়:</span>
                      <span className="font-bold text-emerald-700">৳ {salmaSummary.income.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">মোট খরচ:</span>
                      <span className="font-bold text-rose-600">৳ {salmaSummary.expense.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-[11px] pt-1 border-t border-pink-200 font-bold">
                      <span className="text-slate-700">নেট ব্যালেন্স:</span>
                      <span className={salmaSummary.balance >= 0 ? 'text-pink-900' : 'text-red-600'}>
                        ৳ {salmaSummary.balance.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="bg-blue-50 p-2.5 rounded-xl border border-blue-100 space-y-1">
                    <p className="font-extrabold text-blue-800">তানভীর (Tanvir)</p>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">মোট আয়:</span>
                      <span className="font-bold text-emerald-700">৳ {tanvirSummary.income.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">মোট খরচ:</span>
                      <span className="font-bold text-rose-600">৳ {tanvirSummary.expense.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-[11px] pt-1 border-t border-blue-200 font-bold">
                      <span className="text-slate-700">নেট ব্যালেন্স:</span>
                      <span className={tanvirSummary.balance >= 0 ? 'text-blue-900' : 'text-red-600'}>
                        ৳ {tanvirSummary.balance.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* ADD / EDIT MODAL */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="bg-white max-w-md w-full rounded-2xl shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-black text-slate-900">
                  {editingId ? 'হিসাব এডিট করুন' : 'নতুন হিসাব এন্ট্রি করুন'}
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
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="entry-type-select" className="block font-bold text-slate-700 mb-1">
                      লেনদেনের ধরন
                    </label>
                    <select
                      id="entry-type-select"
                      value={form.type}
                      onChange={(e) => setForm({ ...form, type: e.target.value as 'income' | 'expense' })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none"
                    >
                      <option value="income">আয় (Income +)</option>
                      <option value="expense">খরচ (Expense -)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="entry-person-select" className="block font-bold text-slate-700 mb-1">
                      নাম (Person)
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
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="entry-source-select" className="block font-bold text-slate-700">
                      খাত / উৎস (Source)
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
                    <div className="mb-2 p-2.5 bg-sky-50 border border-sky-200 rounded-xl space-y-2">
                      <input
                        type="text"
                        value={newSourceName}
                        onChange={(e) => setNewSourceName(e.target.value)}
                        placeholder="ব্যবসা বা খাতের নাম লিখুন (যেমন: ফুড কর্ণার)"
                        aria-label="নতুন খাতের নাম"
                        className="w-full p-2 bg-white border border-sky-200 rounded-lg text-xs font-bold focus:outline-none focus:border-sky-500"
                      />
                      <div className="flex gap-2">
                        <select
                          value={newSourceType}
                          onChange={(e) => setNewSourceType(e.target.value as 'business' | 'household')}
                          aria-label="খাতের ধরন"
                          className="flex-1 p-2 bg-white border border-sky-200 rounded-lg text-[11px] font-bold focus:outline-none"
                        >
                          <option value="business">ব্যবসা (আয় কার্ড)</option>
                          <option value="household">সংসার / খরচ খাত</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleCreateSource}
                          className="px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg text-[11px] cursor-pointer"
                        >
                          যোগ করুন
                        </button>
                      </div>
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
                    <input
                      id="entry-amount-input"
                      type="number"
                      step="any"
                      value={form.amount}
                      onChange={(e) => setForm({ ...form, amount: e.target.value })}
                      placeholder="0.00"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="entry-date-input" className="block font-bold text-slate-700 mb-1">
                      তারিখ
                    </label>
                    <input
                      id="entry-date-input"
                      type="date"
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="entry-category-input" className="block font-bold text-slate-700 mb-1">
                    ক্যাটাগরি বা বিবরণ
                  </label>
                  <input
                    id="entry-category-input"
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="যেমন: বাজার খরচ, রেস্টুরেন্ট প্রফিট, ইত্যাদি"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="entry-note-input" className="block font-bold text-slate-700 mb-1">
                    নোট (ঐচ্ছিক)
                  </label>
                  <input
                    id="entry-note-input"
                    type="text"
                    value={form.note}
                    onChange={(e) => setForm({ ...form, note: e.target.value })}
                    placeholder="অতিরিক্ত কোনো তথ্য..."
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
                    className="flex-1 bg-sky-600 hover:bg-sky-700 text-white font-bold py-2.5 rounded-xl transition cursor-pointer shadow-md"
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
            { id: 'entries', label: 'সকল হিসাব', icon: FileText },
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
            className="flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[10px] font-bold text-white bg-sky-600 hover:bg-sky-700 shadow-md transition cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>নতুন এন্ট্রি</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
