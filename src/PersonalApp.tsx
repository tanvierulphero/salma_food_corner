/**
 * Salma & Tanvir - Personal & Family Finance Panel
 * Dedicated for personal.html
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  DollarSign, TrendingUp, TrendingDown, Users, Calendar, BarChart2, 
  FileText, Plus, Edit3, Trash2, CheckCircle2, AlertCircle, RefreshCw, 
  Search, Lock, Unlock, LogOut, ArrowUpRight, ArrowDownRight, User, 
  Home, Briefcase, Check, X, ShieldCheck
} from 'lucide-react';
import { saveToCpanelDb } from './utils/sqlSync';
import { formatDateDMY } from './utils/dateFormatter';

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

const PERSONAL_PIN_KEY = 'salma_personal_auth';
const PERSONAL_LEDGER_KEY = 'salma_personal_ledger';
const PERSONAL_SOURCES_KEY = 'salma_personal_sources';

export default function PersonalApp() {
  const [sources, setSources] = useState<SourceItem[]>(() => {
    const saved = localStorage.getItem(PERSONAL_SOURCES_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return [
      { id: 'business_1', name: 'ব্যবসা ১ (Business Income)', type: 'business' },
      { id: 'business_2', name: 'ব্যবসা ২ (Business Income)', type: 'business' },
      { id: 'household', name: 'সংসার খরচ (Household Expense)', type: 'household' },
    ];
  });

  useEffect(() => {
    localStorage.setItem(PERSONAL_SOURCES_KEY, JSON.stringify(sources));
    saveToCpanelDb(PERSONAL_SOURCES_KEY, sources);
  }, [sources]);

  const handleAddSourcePrompt = () => {
    const name = window.prompt('নতুন খাতা বা উৎসের নাম লিখুন (যেমন: নতুন ব্যবসা, অতিরিক্ত আয় ইত্যাদি):');
    if (name && name.trim()) {
      const id = 'src_' + Date.now();
      const newSource: SourceItem = {
        id,
        name: name.trim(),
        type: 'business'
      };
      const updated = [...sources, newSource];
      setSources(updated);
      setForm(prev => ({ ...prev, source: id }));
      showNotice('ok', 'নতুন খাতা বা উৎস সফলভাবে যোগ করা হয়েছে।');
    }
  };

  const handleDeleteSource = (sourceId: string) => {
    if (window.confirm('এই খাতা বা উৎসটি মুছে ফেলতে চান?')) {
      const updated = sources.filter(s => s.id !== sourceId);
      setSources(updated);
      setForm(prev => ({ ...prev, source: updated[0]?.id || 'business_1' }));
      showNotice('ok', 'খাতা বা উৎস মুছে ফেলা হয়েছে।');
    }
  };

  const getSourceName = (sourceId: string) => {
    const found = sources.find(s => s.id === sourceId);
    if (found) return found.name;
    if (sourceId === 'business_1') return 'ব্যবসা ১';
    if (sourceId === 'business_2') return 'ব্যবসা ২';
    if (sourceId === 'household') return 'সংসার খরচ';
    return sourceId;
  };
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
        createdAt: Date.now() - 3600000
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
        createdAt: Date.now() - 7200000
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
        createdAt: Date.now() - 1800000
      }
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
    source: 'business_1' as string,
    person: 'Salma' as 'Salma' | 'Tanvir',
    amount: '',
    category: '',
    date: todayStr,
    note: ''
  });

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

  const openAddModal = () => {
    setEditingId(null);
    setForm({
      type: 'income',
      source: 'business_1',
      person: 'Salma',
      amount: '',
      category: '',
      date: todayStr,
      note: ''
    });
    setIsModalOpen(true);
  };

  const openEditModal = (entry: PersonalEntry) => {
    setEditingId(entry.id);
    setForm({
      type: entry.type,
      source: entry.source,
      person: entry.person,
      amount: String(entry.amount),
      category: entry.category,
      date: entry.date,
      note: entry.note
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

    if (editingId) {
      setEntries(prev => prev.map(item => item.id === editingId ? {
        ...item,
        type: form.type,
        source: form.source,
        person: form.person,
        amount: amt,
        category: form.category.trim(),
        date: form.date,
        note: form.note.trim()
      } : item));
      showNotice('ok', 'হিসাব সফলভাবে আপডেট করা হয়েছে।');
    } else {
      const newEntry: PersonalEntry = {
        id: 'p-' + Date.now(),
        type: form.type,
        source: form.source,
        person: form.person,
        amount: amt,
        category: form.category.trim(),
        date: form.date,
        note: form.note.trim(),
        createdAt: Date.now()
      };
      setEntries(prev => [newEntry, ...prev]);
      showNotice('ok', 'নতুন হিসাব সফলভাবে যোগ করা হয়েছে।');
    }

    setIsModalOpen(false);
  };

  const handleDeleteEntry = (id: string) => {
    if (window.confirm('এই হিসাবটি মুছে ফেলতে চান?')) {
      setEntries(prev => prev.filter(i => i.id !== id));
      showNotice('ok', 'হিসাব মুছে ফেলা হয়েছে।');
    }
  };

  // Calculations for Dashboard & Reports
  const business1SourceId = sources[0]?.id || 'business_1';
  const business2SourceId = sources[1]?.id || 'business_2';
  const householdSourceId = sources.find(s => s.type === 'household')?.id || 'household';

  const totalBusiness1Income = useMemo(() => {
    return entries.filter(i => (i.source === business1SourceId || i.source === 'business_1' || (!sources.some(s => s.id === i.source) && i.type === 'income')) && i.type === 'income').reduce((s, i) => s + i.amount, 0);
  }, [entries, business1SourceId, sources]);

  const totalBusiness2Income = useMemo(() => {
    return entries.filter(i => (i.source === business2SourceId || i.source === 'business_2') && i.type === 'income').reduce((s, i) => s + i.amount, 0);
  }, [entries, business2SourceId]);

  const totalIncome = useMemo(() => {
    return entries.filter(i => i.type === 'income').reduce((s, i) => s + i.amount, 0);
  }, [entries]);

  const totalExpense = useMemo(() => {
    return entries.filter(i => i.type === 'expense').reduce((s, i) => s + i.amount, 0);
  }, [entries]);

  const totalHouseholdExpense = useMemo(() => {
    return entries.filter(i => (i.source === householdSourceId || i.source === 'household' || i.type === 'expense') && i.type === 'expense').reduce((s, i) => s + i.amount, 0);
  }, [entries, householdSourceId]);

  const netBalance = totalIncome - totalExpense;

  const salmaIncome = useMemo(() => {
    return entries.filter(i => i.person === 'Salma' && i.type === 'income').reduce((s, i) => s + i.amount, 0);
  }, [entries]);

  const salmaExpense = useMemo(() => {
    return entries.filter(i => i.person === 'Salma' && i.type === 'expense').reduce((s, i) => s + i.amount, 0);
  }, [entries]);

  const salmaTotal = salmaIncome - salmaExpense;

  const tanvirIncome = useMemo(() => {
    return entries.filter(i => i.person === 'Tanvir' && i.type === 'income').reduce((s, i) => s + i.amount, 0);
  }, [entries]);

  const tanvirExpense = useMemo(() => {
    return entries.filter(i => i.person === 'Tanvir' && i.type === 'expense').reduce((s, i) => s + i.amount, 0);
  }, [entries]);

  const tanvirTotal = tanvirIncome - tanvirExpense;

  // Filtered list for entries tab
  const filteredEntries = useMemo(() => {
    return entries.filter(item => {
      if (filterPerson !== 'All' && item.person !== filterPerson) return false;
      if (filterSource !== 'All' && item.source !== filterSource) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCat = item.category.toLowerCase().includes(q);
        const matchNote = item.note.toLowerCase().includes(q);
        const matchDate = item.date.includes(q);
        if (!matchCat && !matchNote && !matchDate) return false;
      }
      return true;
    });
  }, [entries, filterPerson, filterSource, searchQuery]);

  // Report filters / computations
  const currentMonthPrefix = todayStr.substring(0, 7); // YYYY-MM
  const currentYearPrefix = todayStr.substring(0, 4); // YYYY

  const monthlyEntries = useMemo(() => {
    return entries.filter(i => i.date.startsWith(currentMonthPrefix));
  }, [entries, currentMonthPrefix]);

  const yearlyEntries = useMemo(() => {
    return entries.filter(i => i.date.startsWith(currentYearPrefix));
  }, [entries, currentYearPrefix]);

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
              <label className="block text-xs font-bold text-slate-700 mb-1">সিকিউরিটি পিন কোড (Security PIN)</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </span>
                <input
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
      <div className="max-w-md w-full bg-slate-100 min-h-screen sm:min-h-[92vh] sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden relative">
        {/* Top Header */}
        <header className="bg-gradient-to-r from-sky-700 to-indigo-800 text-white shadow-md sticky top-0 z-30">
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
            <div className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm ${
              notice.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'
            }`}>
              {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />}
              <span>{notice.text}</span>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="w-full p-4 flex-1 space-y-4 pb-24 overflow-y-auto">
        
        {/* Quick Add Button Bar */}
        <div className="flex items-center justify-between bg-white p-4 rounded-2xl shadow-xs border border-slate-200">
          <div>
            <h2 className="text-sm font-bold text-slate-800">পারিবারিক ও ব্যবসা হিসাব ব্যবস্থাপনা</h2>
            <p className="text-xs text-slate-500">দুটি ব্যবসা থেকে আয় এবং সংসার খরচের সঠিক হিসাব রাখুন</p>
          </div>
          <button
            onClick={openAddModal}
            className="bg-sky-600 hover:bg-sky-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-md transition flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন হিসাব যোগ করুন</span>
          </button>
        </div>

        {/* TAB 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Top Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                  <span>ব্যবসা ১ থেকে আয়</span>
                  <Briefcase className="w-4 h-4 text-sky-600" />
                </div>
                <p className="text-2xl font-black text-sky-700">৳ {totalBusiness1Income.toLocaleString('en-IN')}</p>
                <p className="text-[11px] text-slate-400">প্রথম ব্যবসার মোট আয়</p>
              </div>

              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                  <span>ব্যবসা ২ থেকে আয়</span>
                  <Briefcase className="w-4 h-4 text-indigo-600" />
                </div>
                <p className="text-2xl font-black text-indigo-700">৳ {totalBusiness2Income.toLocaleString('en-IN')}</p>
                <p className="text-[11px] text-slate-400">দ্বিতীয় ব্যবসার মোট আয়</p>
              </div>

              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                  <span>মোট সংসার খরচ</span>
                  <Home className="w-4 h-4 text-rose-600" />
                </div>
                <p className="text-2xl font-black text-rose-600">৳ {totalHouseholdExpense.toLocaleString('en-IN')}</p>
                <p className="text-[11px] text-slate-400">প্রতিদিনের পারিবারিক খরচ</p>
              </div>

              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                  <span>নিট উদ্বৃত্ত / ক্যাশ</span>
                  <DollarSign className="w-4 h-4 text-emerald-600" />
                </div>
                <p className={`text-2xl font-black ${netBalance >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                  ৳ {netBalance.toLocaleString('en-IN')}
                </p>
                <p className="text-[11px] text-slate-400">মোট আয় - মোট খরচ</p>
              </div>
            </div>

            {/* Person-wise breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-gradient-to-br from-pink-50 to-rose-50 border border-pink-200 p-5 rounded-2xl shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-pink-700 uppercase tracking-wider">সালমা (Salma) হিসাব</span>
                  <User className="w-5 h-5 text-pink-600" />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center bg-white/70 p-3 rounded-xl border border-pink-100 text-xs">
                  <div>
                    <p className="text-slate-400 font-medium text-[10px]">মোট আয়</p>
                    <p className="font-black text-emerald-700">৳ {salmaIncome.toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium text-[10px]">মোট খরচ</p>
                    <p className="font-black text-rose-600">৳ {salmaExpense.toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium text-[10px]">ব্যালেন্স</p>
                    <p className={`font-black ${salmaTotal >= 0 ? 'text-pink-900' : 'text-red-600'}`}>৳ {salmaTotal.toLocaleString('en-IN')}</p>
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-br from-blue-50 to-sky-50 border border-blue-200 p-5 rounded-2xl shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-blue-700 uppercase tracking-wider">তানভীর (Tanvir) হিসাব</span>
                  <User className="w-5 h-5 text-blue-600" />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center bg-white/70 p-3 rounded-xl border border-blue-100 text-xs">
                  <div>
                    <p className="text-slate-400 font-medium text-[10px]">মোট আয়</p>
                    <p className="font-black text-emerald-700">৳ {tanvirIncome.toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium text-[10px]">মোট খরচ</p>
                    <p className="font-black text-rose-600">৳ {tanvirExpense.toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium text-[10px]">ব্যালেন্স</p>
                    <p className={`font-black ${tanvirTotal >= 0 ? 'text-blue-900' : 'text-red-600'}`}>৳ {tanvirTotal.toLocaleString('en-IN')}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Entries Preview */}
            <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800">সাম্প্রতিক লেনদেনসমূহ</h3>
                <button
                  onClick={() => setActiveTab('entries')}
                  className="text-xs font-bold text-sky-600 hover:underline"
                >
                  সব দেখুন →
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {entries.slice(0, 5).map(item => (
                  <div key={item.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          item.type === 'income' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {item.type === 'income' ? 'আয় (+)' : 'খরচ (-)'}
                        </span>
                        <span className="text-xs font-bold text-slate-700">{item.category}</span>
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-medium">
                          {item.person}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        {getSourceName(item.source)} • {formatDateDMY(item.date)} {item.note ? `• ${item.note}` : ''}
                      </p>
                    </div>
                    <div className={`text-sm font-black ${item.type === 'income' ? 'text-emerald-700' : 'text-rose-600'}`}>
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

        {/* TAB 2: ALL ENTRIES */}
        {activeTab === 'entries' && (
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden space-y-4 p-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Search className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ক্যাটাগরি বা নোট দিয়ে খুঁজুন..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={filterPerson}
                  onChange={(e) => setFilterPerson(e.target.value as any)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none"
                >
                  <option value="All">সকল ব্যক্তি (All)</option>
                  <option value="Salma">সালমা</option>
                  <option value="Tanvir">তানভীর</option>
                </select>

                <select
                  value={filterSource}
                  onChange={(e) => setFilterSource(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none"
                >
                  <option value="All">সকল খাত (All)</option>
                  {sources.map(src => (
                    <option key={src.id} value={src.id}>{src.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">তারিখ</th>
                    <th className="p-3">ধরন</th>
                    <th className="p-3">খাত / উৎস</th>
                    <th className="p-3">নাম</th>
                    <th className="p-3">ক্যাটাগরি ও বিবরণ</th>
                    <th className="p-3 text-right">পরিমাণ</th>
                    <th className="p-3 text-center">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.map(item => (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="p-3 font-medium text-slate-600">{formatDateDMY(item.date)}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          item.type === 'income' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {item.type === 'income' ? 'আয়' : 'খরচ'}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-slate-700">
                        {getSourceName(item.source)}
                      </td>
                      <td className="p-3">
                        <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md">
                          {item.person}
                        </span>
                      </td>
                      <td className="p-3">
                        <p className="font-bold text-slate-900">{item.category}</p>
                        {item.note && <p className="text-[11px] text-slate-400">{item.note}</p>}
                      </td>
                      <td className={`p-3 text-right font-black ${item.type === 'income' ? 'text-emerald-700' : 'text-rose-600'}`}>
                        ৳ {item.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-3 text-center space-x-1">
                        <button
                          onClick={() => openEditModal(item)}
                          className="p-1.5 text-sky-600 hover:bg-sky-50 rounded-lg transition cursor-pointer"
                          title="এডিট"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteEntry(item.id)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                          title="ডিলিট"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredEntries.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">কোনো হিসাব পাওয়া যায়নি।</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: REPORTS (Weekly, Monthly, Yearly) */}
        {activeTab === 'reports' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Monthly Report Summary */}
              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">চলতি মাস ({currentMonthPrefix})</h3>
                  <Calendar className="w-4 h-4 text-sky-600" />
                </div>
                {(() => {
                  const inc = monthlyEntries.filter(i => i.type === 'income').reduce((s, i) => s + i.amount, 0);
                  const exp = monthlyEntries.filter(i => i.type === 'expense').reduce((s, i) => s + i.amount, 0);
                  const net = inc - exp;
                  return (
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between"><span className="text-slate-500">মোট আয়:</span><span className="font-bold text-emerald-700">৳ {inc.toLocaleString('en-IN')}</span></div>
                      <div className="flex justify-between"><span className="text-slate-500">মোট খরচ:</span><span className="font-bold text-rose-600">৳ {exp.toLocaleString('en-IN')}</span></div>
                      <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold"><span className="text-slate-700">নিট সঞ্চয়:</span><span className={net >= 0 ? 'text-emerald-700' : 'text-red-600'}>৳ {net.toLocaleString('en-IN')}</span></div>
                    </div>
                  );
                })()}
              </div>

              {/* Yearly Report Summary */}
              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">চলতি বছর ({currentYearPrefix})</h3>
                  <Calendar className="w-4 h-4 text-indigo-600" />
                </div>
                {(() => {
                  const inc = yearlyEntries.filter(i => i.type === 'income').reduce((s, i) => s + i.amount, 0);
                  const exp = yearlyEntries.filter(i => i.type === 'expense').reduce((s, i) => s + i.amount, 0);
                  const net = inc - exp;
                  return (
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between"><span className="text-slate-500">মোট বার্ষিক আয়:</span><span className="font-bold text-emerald-700">৳ {inc.toLocaleString('en-IN')}</span></div>
                      <div className="flex justify-between"><span className="text-slate-500">মোট বার্ষিক খরচ:</span><span className="font-bold text-rose-600">৳ {exp.toLocaleString('en-IN')}</span></div>
                      <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold"><span className="text-slate-700">বার্ষিক সঞ্চয়:</span><span className={net >= 0 ? 'text-emerald-700' : 'text-red-600'}>৳ {net.toLocaleString('en-IN')}</span></div>
                    </div>
                  );
                })()}
              </div>

              {/* Person Contribution & Expense Report */}
              <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase">ব্যক্তিভিত্তিক আয় ও খরচ রিপোর্ট</h3>
                  <Users className="w-4 h-4 text-sky-600" />
                </div>
                <div className="space-y-3 text-xs">
                  <div className="bg-pink-50 p-2.5 rounded-xl border border-pink-100 space-y-1">
                    <p className="font-extrabold text-pink-800">সালমা (Salma)</p>
                    <div className="flex justify-between text-[11px]"><span className="text-slate-500">মোট আয়:</span><span className="font-bold text-emerald-700">৳ {salmaIncome.toLocaleString('en-IN')}</span></div>
                    <div className="flex justify-between text-[11px]"><span className="text-slate-500">মোট খরচ:</span><span className="font-bold text-rose-600">৳ {salmaExpense.toLocaleString('en-IN')}</span></div>
                    <div className="flex justify-between text-[11px] pt-1 border-t border-pink-200 font-bold"><span className="text-slate-700">নেট ব্যালেন্স:</span><span className={salmaTotal >= 0 ? 'text-pink-900' : 'text-red-600'}>৳ {salmaTotal.toLocaleString('en-IN')}</span></div>
                  </div>

                  <div className="bg-blue-50 p-2.5 rounded-xl border border-blue-100 space-y-1">
                    <p className="font-extrabold text-blue-800">তানভীর (Tanvir)</p>
                    <div className="flex justify-between text-[11px]"><span className="text-slate-500">মোট আয়:</span><span className="font-bold text-emerald-700">৳ {tanvirIncome.toLocaleString('en-IN')}</span></div>
                    <div className="flex justify-between text-[11px]"><span className="text-slate-500">মোট খরচ:</span><span className="font-bold text-rose-600">৳ {tanvirExpense.toLocaleString('en-IN')}</span></div>
                    <div className="flex justify-between text-[11px] pt-1 border-t border-blue-200 font-bold"><span className="text-slate-700">নেট ব্যালেন্স:</span><span className={tanvirTotal >= 0 ? 'text-blue-900' : 'text-red-600'}>৳ {tanvirTotal.toLocaleString('en-IN')}</span></div>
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
          <div className="bg-white max-w-md w-full rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900">
                {editingId ? 'হিসাব এডিট করুন' : 'নতুন হিসাব এন্ট্রি করুন'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">লেনদেনের ধরন</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as any })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none"
                  >
                    <option value="income">আয় (Income +)</option>
                    <option value="expense">খরচ (Expense -)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">নাম (Person)</label>
                  <select
                    value={form.person}
                    onChange={(e) => setForm({ ...form, person: e.target.value as any })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none"
                  >
                    <option value="Salma">সালমা</option>
                    <option value="Tanvir">তানভীর</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700">খাত / উৎস (Source)</label>
                  <button
                    type="button"
                    onClick={handleAddSourcePrompt}
                    className="text-[11px] font-bold text-sky-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>নতুন খাত যোগ করুন</span>
                  </button>
                </div>
                <div className="flex gap-2">
                  <select
                    value={form.source}
                    onChange={(e) => setForm({ ...form, source: e.target.value })}
                    className="flex-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold focus:outline-none"
                  >
                    {sources.map(src => (
                      <option key={src.id} value={src.id}>{src.name}</option>
                    ))}
                  </select>
                  {sources.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSource(form.source)}
                      className="px-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold text-xs transition cursor-pointer flex items-center justify-center"
                      title="এই খাত ডিলেট করুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">টাকার পরিমাণ (৳)</label>
                  <input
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
                  <label className="block font-bold text-slate-700 mb-1">তারিখ</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ক্যাটাগরি বা বিবরণ</label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  placeholder="যেমন: বাজার খরচ, রেস্টুরেন্ট প্রফিট, ইত্যাদি"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">নোট (ঐচ্ছিক)</label>
                <input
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
      <nav className="bg-white border-t border-slate-200 py-2 px-4 flex items-center justify-around absolute inset-x-0 bottom-0 z-30 shadow-lg">
          {[
            { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: BarChart2 },
            { id: 'entries', label: 'সকল হিসাব', icon: FileText },
            { id: 'reports', label: 'রিপোর্ট', icon: Calendar },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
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
