/**
 * Salma Food Corner - Standalone Admin & POS Mobile Web App
 * Dedicated for admin.html (Mobile-first, WebView & App wrapping ready)
 */

import React, { Suspense, lazy, useState, useEffect, useMemo, useRef } from 'react';
import { 
  ChefHat, TrendingUp, Utensils, BarChart2, FileText, Truck, Users, 
  Smartphone, Plus, Edit3, Trash2, CheckCircle2, AlertCircle, RefreshCw, 
  Search, Lock, Unlock, LogOut, ArrowUpRight, ArrowDownRight, DollarSign, 
  Printer, Volume2, VolumeX, Eye, ArrowLeft, ShieldCheck, Tag, Sparkles,
  ShoppingBag, Calendar, Clock, MapPin, Hash, Check, X, ShieldAlert,
  BookOpen, Upload, Camera, Image as ImageIcon, Layers,
  ChevronLeft, ChevronRight, Wallet
} from 'lucide-react';
import { 
  FoodItem, Order, LedgerEntry, CustomerProfile, INITIAL_MENU_DATA,
  MenuCategory, DEFAULT_MENU_CATEGORIES 
} from './types';
import { 
  playAddToCartSound, playOrderSuccessSound, isSoundEnabled, setSoundEnabled 
} from './utils/audioFeedback';

const SmsMarketingPanel = lazy(() => import('./components/SmsMarketingPanel'));
const ShopLocationManager = lazy(() => import('./components/ShopLocationManager'));
const DueLedgerManager = lazy(() => import('./components/DueLedgerManager'));
const CategoryManagerModal = lazy(() => import('./components/CategoryManagerModal'));
const AdminHouseholdExpenseManager = lazy(() =>
  import('./components/AdminHouseholdExpenseManager').then((m) => ({ default: m.AdminHouseholdExpenseManager }))
);
import { AdminHouseholdReportSection } from './components/AdminHouseholdReportSection';
import { formatDateDMY, formatMonthMY, getCurrentTime12h } from './utils/dateFormatter';
import {
  ADMIN_HOUSEHOLD_CATEGORIES,
  calculatePeriodExpenseSplit,
  calculateSalmaHouseholdSummary,
  isAdminHouseholdEntry,
} from './utils/adminHousehold';
import {
  buildAdminPeriodReport,
  getAvailableReportYears,
  MONTH_OPTIONS_BN,
  shiftYearMonth,
  shiftYMD
} from './utils/adminReports';
import {
  saveToCpanelDb,
  uploadFoodImageToCpanel,
  normalizeBdPhone,
  getCustomerDueOrAdvanceBalance
} from './utils/sqlSync';
import {
  countActiveOrders,
  removeOrderById,
  setOrderStatusById
} from './utils/syncReconcile';
import { AmountCalcInput } from './components/AmountCalcInput';
import { DateInputDMY } from './components/DateInputDMY';
import { parseAmountValue } from './utils/mathInput';

const ADMIN_PIN_DEFAULT = '1234';

export default function AdminApp() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('salma_admin_auth') === 'true';
  });
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());

  // Active Navigation Tab
  const [activeTab, setActiveTab] = useState<'dashboard' | 'menu' | 'ledger' | 'due' | 'household' | 'reports' | 'orders' | 'customers' | 'marketing' | 'location'>('dashboard');

  const todayStr = new Date().toISOString().split('T')[0];

  // -------------------------------------------------------------
  // SHARED STATE LOADED FROM LOCALSTORAGE (Instant Sync with Public App)
  // -------------------------------------------------------------
  const [menuItems, setMenuItems] = useState<FoodItem[]>(() => {
    const saved = localStorage.getItem('salma_menu_items');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        console.error(e);
      }
    }
    return INITIAL_MENU_DATA;
  });

  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>(() => {
    const saved = localStorage.getItem('salma_menu_categories');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        console.error(e);
      }
    }
    return DEFAULT_MENU_CATEGORIES;
  });

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState<boolean>(false);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'salma_menu_categories' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMenuCategories(parsed);
          }
        } catch (err) {
          console.error(err);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleSaveCategories = (updatedCats: MenuCategory[], updatedMenu?: FoodItem[]) => {
    setMenuCategories(updatedCats);
    saveToCpanelDb('salma_menu_categories', updatedCats);

    if (updatedMenu) {
      setMenuItems(updatedMenu);
      saveToCpanelDb('salma_menu_items', updatedMenu);
    }
  };

  const [orders, setOrders] = useState<Order[]>(() => {
    const saved = localStorage.getItem('salma_orders');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        console.error(e);
      }
    }
    return [];
  });
  const ordersRef = useRef<Order[]>(orders);
  ordersRef.current = orders;

  const [ledger, setLedger] = useState<LedgerEntry[]>(() => {
    const saved = localStorage.getItem('salma_ledger');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        console.error(e);
      }
    }
    return [];
  });

  const [customers, setCustomers] = useState<Record<string, CustomerProfile>>(() => {
    const saved = localStorage.getItem('salma_customers');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch (e) {
        console.error(e);
      }
    }
    return {};
  });

  const [activeOffer, setActiveOffer] = useState<string>(() => {
    return localStorage.getItem('salma_active_offer') || '🎉 সুখবর! গাজীপুরে দোকানের ১ কি.মি. পরিধিতে দ্রুত হোম ডেলিভারি ও মাত্র ৩০% অগ্রীমে অর্ডার সুবিধা!';
  });

  // Listen to Storage events so changes in index.html sync in real time to admin.html
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'salma_orders' && e.newValue !== null) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            const isNewOrderAdded = parsed.length > ordersRef.current.length;
            ordersRef.current = parsed;
            setOrders(parsed);
            if (soundOn && isNewOrderAdded) playOrderSuccessSound();
          }
        } catch (err) {
          console.error(err);
        }
      }
      if (e.key === 'salma_menu_items' && e.newValue) {
        setMenuItems(JSON.parse(e.newValue));
      }
      if (e.key === 'salma_ledger' && e.newValue) {
        setLedger(JSON.parse(e.newValue));
      }
      if (e.key === 'salma_customers' && e.newValue) {
        setCustomers(JSON.parse(e.newValue));
      }
      if (e.key === 'salma_active_offer' && e.newValue !== null) {
        setActiveOffer(e.newValue);
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [soundOn]);

  // Sync to local storage
  useEffect(() => {
    localStorage.setItem('salma_menu_items', JSON.stringify(menuItems));
  }, [menuItems]);

  useEffect(() => {
    localStorage.setItem('salma_menu_categories', JSON.stringify(menuCategories));
  }, [menuCategories]);

  useEffect(() => {
    localStorage.setItem('salma_orders', JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    localStorage.setItem('salma_ledger', JSON.stringify(ledger));
  }, [ledger]);

  useEffect(() => {
    localStorage.setItem('salma_customers', JSON.stringify(customers));
  }, [customers]);

  useEffect(() => {
    localStorage.setItem('salma_active_offer', activeOffer);
  }, [activeOffer]);

  // -------------------------------------------------------------
  // AUTHENTICATION
  // -------------------------------------------------------------
  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === ADMIN_PIN_DEFAULT) {
      setIsAuthenticated(true);
      localStorage.setItem('salma_admin_auth', 'true');
      setPinError('');
      if (soundOn) playAddToCartSound();
    } else {
      setPinError('ভুল পিন নম্বর! আবার চেষ্টা করুন।');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem('salma_admin_auth');
    setPinInput('');
  };

  // -------------------------------------------------------------
  // MENU MANAGEMENT (সংযোজন, এডিট, বিয়োজন)
  // -------------------------------------------------------------
  const [foodModalOpen, setFoodModalOpen] = useState<boolean>(false);
  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);
  const [menuSearch, setMenuSearch] = useState<string>('');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<string>('all');

  const [foodForm, setFoodForm] = useState({
    nameBn: '',
    nameEn: '',
    category: 'popular' as FoodItem['category'],
    price: '',
    originalPrice: '',
    image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80',
    descriptionBn: '',
    descriptionEn: '',
    spicyLevel: 1,
    isVeg: false,
    isBundle: false,
    bundleItem1: '',
    bundleItem2: '',
    bundleItem3: '',
    bundleSavings: ''
  });

  const handleAutoGenerateBundleInfo = () => {
    const items = [foodForm.bundleItem1.trim(), foodForm.bundleItem2.trim(), foodForm.bundleItem3.trim()].filter(Boolean);
    if (items.length < 2) {
      alert('কমপক্ষে ২টি খাবারের নাম লিখুন (যেমন: কাচ্চি বিরিয়ানি ও বোরহানি)');
      return;
    }
    const combinedName = items.join(' + ') + ' কম্বো';
    const combinedDesc = `স্পেশাল বান্ডেল অফার! এই প্যাকেজে পাচ্ছেন: ${items.join(' এবং ')}।`;
    setFoodForm(prev => ({
      ...prev,
      nameBn: combinedName,
      nameEn: prev.nameEn || (items.join(' + ') + ' Combo'),
      category: 'combo',
      descriptionBn: combinedDesc,
      isBundle: true
    }));
  };

  const handleOpenAddFood = (asBundle = false) => {
    setEditingFoodId(null);
    setUploadImgMsg(null);
    setFoodForm({
      nameBn: '',
      nameEn: '',
      category: asBundle ? 'combo' : 'popular',
      price: '',
      originalPrice: '',
      image: asBundle 
        ? 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80' 
        : 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80',
      descriptionBn: '',
      descriptionEn: '',
      spicyLevel: 1,
      isVeg: false,
      isBundle: asBundle,
      bundleItem1: '',
      bundleItem2: '',
      bundleItem3: '',
      bundleSavings: ''
    });
    setFoodModalOpen(true);
  };

  const handleOpenEditFood = (item: FoodItem) => {
    setEditingFoodId(item.id);
    setUploadImgMsg(null);
    const bItems = item.bundleItems || [];
    setFoodForm({
      nameBn: item.nameBn,
      nameEn: item.nameEn,
      category: item.category,
      price: item.price.toString(),
      originalPrice: item.originalPrice ? item.originalPrice.toString() : '',
      image: item.image,
      descriptionBn: item.descriptionBn,
      descriptionEn: item.descriptionEn,
      spicyLevel: item.spicyLevel || 1,
      isVeg: item.isVeg || false,
      isBundle: item.isBundle || item.category === 'combo' || bItems.length > 0,
      bundleItem1: bItems[0] || '',
      bundleItem2: bItems[1] || '',
      bundleItem3: bItems[2] || '',
      bundleSavings: item.bundleSavings ? item.bundleSavings.toString() : ''
    });
    setFoodModalOpen(true);
  };

  // cPanel Food Image Upload State & Handlers
  const [isUploadingFoodImg, setIsUploadingFoodImg] = useState(false);
  const [uploadImgMsg, setUploadImgMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [uploadingCardId, setUploadingCardId] = useState<string | null>(null);

  const handleFoodModalImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingFoodImg(true);
    setUploadImgMsg(null);
    const res = await uploadFoodImageToCpanel(file);
    setIsUploadingFoodImg(false);
    if (res.ok && res.imageUrl) {
      setFoodForm(prev => ({ ...prev, image: res.imageUrl }));
      setUploadImgMsg({ type: 'ok', text: res.message });
      if (soundOn) playAddToCartSound();
    } else {
      setUploadImgMsg({ type: 'err', text: res.message || 'ছবি আপলোড ব্যর্থ হয়েছে।' });
    }
    e.target.value = '';
  };

  const handleQuickCardImageUpload = async (foodId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCardId(foodId);
    const res = await uploadFoodImageToCpanel(file);
    setUploadingCardId(null);
    if (res.ok && res.imageUrl) {
      setMenuItems(prev => {
        const updated = prev.map(item => item.id === foodId ? { ...item, image: res.imageUrl } : item);
        saveToCpanelDb('salma_menu_items', updated);
        return updated;
      });
      if (soundOn) playAddToCartSound();
      alert('খাবারের নতুন ছবি সফলভাবে cPanel সার্ভারে ও ডাটাবেসে সেভ হয়েছে!');
    } else {
      alert(res.message || 'ছবি আপলোড করতে সমস্যা হয়েছে।');
    }
    e.target.value = '';
  };

  const handleSaveFood = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = parseAmountValue(foodForm.price);
    const parsedOriginalPrice = foodForm.originalPrice.trim() ? parseAmountValue(foodForm.originalPrice) : 0;
    const parsedBundleSavings = foodForm.bundleSavings.trim() ? parseAmountValue(foodForm.bundleSavings) : 0;
    if (!foodForm.nameBn.trim() || !foodForm.price || parsedPrice <= 0) {
      alert('খাবারের নাম এবং সঠিক মূল্য প্রদান করুন।');
      return;
    }

    const bList = [foodForm.bundleItem1.trim(), foodForm.bundleItem2.trim(), foodForm.bundleItem3.trim()].filter(Boolean);
    const isBundleFinal = foodForm.isBundle || foodForm.category === 'combo' || bList.length > 0;
    const computedSavings = foodForm.bundleSavings.trim()
      ? parsedBundleSavings
      : (parsedOriginalPrice > parsedPrice
          ? parsedOriginalPrice - parsedPrice
          : undefined);

    if (editingFoodId) {
      // Edit existing
      const updated = menuItems.map(item => {
        if (item.id === editingFoodId) {
          return {
            ...item,
            nameBn: foodForm.nameBn.trim(),
            nameEn: foodForm.nameEn.trim() || foodForm.nameBn.trim(),
            category: isBundleFinal && foodForm.category !== 'combo' ? 'combo' : foodForm.category,
            price: parsedPrice,
            originalPrice: parsedOriginalPrice > 0 ? parsedOriginalPrice : undefined,
            image: foodForm.image.trim(),
            descriptionBn: foodForm.descriptionBn.trim(),
            descriptionEn: foodForm.descriptionEn.trim(),
            spicyLevel: foodForm.spicyLevel,
            isVeg: foodForm.isVeg,
            isBundle: isBundleFinal,
            bundleItems: bList.length > 0 ? bList : undefined,
            bundleSavings: computedSavings
          };
        }
        return item;
      });
      saveToCpanelDb('salma_menu_items', updated);
      setMenuItems(updated);
      setFoodModalOpen(false);
      alert(`'${foodForm.nameBn}' মেনুতে সফলভাবে আপডেট করা হয়েছে!`);
    } else {
      // Add new
      const newItem: FoodItem = {
        id: 'food-' + Date.now(),
        nameBn: foodForm.nameBn.trim(),
        nameEn: foodForm.nameEn.trim() || foodForm.nameBn.trim(),
        category: isBundleFinal ? 'combo' : foodForm.category,
        price: parsedPrice,
        originalPrice: parsedOriginalPrice > 0 ? parsedOriginalPrice : undefined,
        image: foodForm.image.trim() || 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80',
        rating: 5.0,
        reviewsCount: 1,
        descriptionBn: foodForm.descriptionBn.trim() || 'সালমা ফুড কর্ণারের স্পেশাল রেসিপিতে তৈরি।',
        descriptionEn: foodForm.descriptionEn.trim() || 'Special recipe from Salma Food Corner.',
        spicyLevel: foodForm.spicyLevel,
        isVeg: foodForm.isVeg,
        isBundle: isBundleFinal,
        bundleItems: bList.length > 0 ? bList : undefined,
        bundleSavings: computedSavings
      };
      const updated = [newItem, ...menuItems];
      saveToCpanelDb('salma_menu_items', updated);
      setMenuItems(updated);
      setFoodModalOpen(false);
      alert(`নতুন খাবার '${newItem.nameBn}' সফলভাবে মেনু ও ডাটাবেসে যোগ করা হয়েছে!`);
    }
  };

  const handleDeleteFood = (id: string, nameBn: string) => {
    if (confirm(`আপনি কি সত্যিই '${nameBn}' মেনু থেকে মুছে ফেলতে (বিয়োজন) চান?`)) {
      const updated = menuItems.filter(item => item.id !== id);
      saveToCpanelDb('salma_menu_items', updated);
      setMenuItems(updated);
      alert(`'${nameBn}' মেনু থেকে মুছে ফেলা হয়েছে।`);
    }
  };

  const handleClearAllData = () => {
    if (confirm('আপনি কি সমস্ত ডাটা (মেনু, অর্ডার, লেজার, বাকি খাতা ও কাস্টমার তালিকা) সম্পূর্ণ পরিষ্কার করে নতুন করে শুরু করতে চান?')) {
      setMenuItems([]);
      setOrders([]);
      setLedger([]);
      setCustomers({});
      localStorage.setItem('salma_menu_items', JSON.stringify([]));
      localStorage.setItem('salma_orders', JSON.stringify([]));
      localStorage.setItem('salma_ledger', JSON.stringify([]));
      localStorage.setItem('salma_customers', JSON.stringify({}));
      localStorage.setItem('salma_due_ledger', JSON.stringify([]));
      localStorage.setItem('salma_sms_logs', JSON.stringify([]));
      localStorage.removeItem('salma_logged_customer');
      if (soundOn) playAddToCartSound();
      alert('সকল ডাটা সফলভাবে মুছে ফেলা হয়েছে! এখন আপনি নতুন ফ্রেশ ডাটা এন্ট্রি করতে পারেন।');
    }
  };

  // Customer Add / Edit Modal State
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustOriginalPhone, setEditingCustOriginalPhone] = useState<string | null>(null);
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustPoints, setNewCustPoints] = useState('0');
  const [newCustOrders, setNewCustOrders] = useState('0');
  const [newCustSpent, setNewCustSpent] = useState('0');

  const handleOpenAddCustomer = () => {
    setEditingCustOriginalPhone(null);
    setNewCustPhone('');
    setNewCustName('');
    setNewCustAddress('');
    setNewCustPoints('0');
    setNewCustOrders('0');
    setNewCustSpent('0');
    setCustomerModalOpen(true);
  };

  const handleOpenEditCustomer = (cust: CustomerProfile) => {
    setEditingCustOriginalPhone(cust.phone);
    setNewCustPhone(cust.phone);
    setNewCustName(cust.name);
    setNewCustAddress(cust.address);
    setNewCustPoints(String(cust.loyaltyPoints || 0));
    setNewCustOrders(String(cust.totalOrders || 0));
    setNewCustSpent(String(cust.totalSpent || 0));
    setCustomerModalOpen(true);
  };

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizeBdPhone(newCustPhone.trim()) || newCustPhone.trim();
    const name = newCustName.trim();
    const address = newCustAddress.trim();
    if (!cleanPhone || !name) {
      alert('অনুগ্রহ করে গ্রাহকের নাম ও মোবাইল নম্বর লিখুন।');
      return;
    }

    if (editingCustOriginalPhone) {
      const nextMap = { ...customers };
      const oldRecord = nextMap[editingCustOriginalPhone];
      if (editingCustOriginalPhone !== cleanPhone) {
        delete nextMap[editingCustOriginalPhone];
      }
      nextMap[cleanPhone] = {
        phone: cleanPhone,
        name,
        address: address || 'চান্দনা চৌরাস্তা, গাজীপুর',
        loyaltyPoints: Math.max(0, Number(newCustPoints) || 0),
        registeredAt: oldRecord?.registeredAt || todayStr,
        totalOrders: Math.max(0, Number(newCustOrders) || 0),
        totalSpent: Math.max(0, parseAmountValue(newCustSpent))
      };
      saveToCpanelDb('salma_customers', nextMap);
      setCustomers(nextMap);
      setCustomerModalOpen(false);
      setEditingCustOriginalPhone(null);
      if (soundOn) playAddToCartSound();
      alert(`গ্রাহক '${name}' এর তথ্য সফলভাবে আপডেট হয়েছে!`);
      return;
    }

    const newProfile: CustomerProfile = {
      phone: cleanPhone,
      name,
      address: address || 'চান্দনা চৌরাস্তা, গাজীপুর',
      loyaltyPoints: Math.max(0, Number(newCustPoints) || 0),
      registeredAt: todayStr,
      totalOrders: Math.max(0, Number(newCustOrders) || 0),
      totalSpent: Math.max(0, parseAmountValue(newCustSpent))
    };
    const updatedCustomers = { ...customers, [cleanPhone]: newProfile };
    saveToCpanelDb('salma_customers', updatedCustomers);
    setCustomers(updatedCustomers);
    setCustomerModalOpen(false);
    setNewCustPhone('');
    setNewCustName('');
    setNewCustAddress('');
    if (soundOn) playAddToCartSound();
    alert(`গ্রাহক '${name}' সফলভাবে ডাটাবেজে যুক্ত হয়েছেন!`);
  };

  const handleDeleteCustomer = (phoneKey: string, custName: string) => {
    if (confirm(`আপনি কি সত্যিই গ্রাহক '${custName} (${phoneKey})' এর প্রোফাইল ডাটাবেজ থেকে মুছে ফেলতে চান?`)) {
      const updated = { ...customers };
      delete updated[phoneKey];
      saveToCpanelDb('salma_customers', updated);
      setCustomers(updated);
      if (soundOn) playAddToCartSound();
    }
  };


  // -------------------------------------------------------------
  // POS LEDGER & ACCOUNTING (দৈনিক আয় ও ব্যয়ের হিসাব + এডিট ও ডিলেট)
  // -------------------------------------------------------------
  const [quickIncome, setQuickIncome] = useState({ category: 'খাবার বিক্রয় (Food Sales)', amount: '', paymentMethod: 'Cash' as const, note: '' });
  const [quickExpense, setQuickExpense] = useState({ category: 'কাঁচামাল ও বাজার (Raw Materials)', amount: '', paymentMethod: 'Cash' as const, note: '' });
  const [ledgerNotice, setLedgerNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const showLedgerNotice = (type: 'ok' | 'err', text: string) => {
    setLedgerNotice({ type, text });
    window.setTimeout(() => {
      setLedgerNotice(prev => (prev && prev.text === text ? null : prev));
    }, 4000);
  };

  // Edit Ledger Modal State
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [editingLedgerId, setEditingLedgerId] = useState<string | null>(null);
  const [ledgerEditForm, setLedgerEditForm] = useState({
    type: 'income' as 'income' | 'expense',
    voucherNo: '',
    category: '',
    amount: '',
    date: todayStr,
    paymentMethod: 'Cash' as LedgerEntry['paymentMethod'],
    note: ''
  });

  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'business' | 'household'>('all');

  // Salma Household Expense Modal State
  const [householdModalOpen, setHouseholdModalOpen] = useState(false);
  const [editingHouseholdId, setEditingHouseholdId] = useState<string | null>(null);
  const [householdForm, setHouseholdForm] = useState({
    person: 'Salma' as 'Salma' | 'Tanvir',
    householdCategory: ADMIN_HOUSEHOLD_CATEGORIES[0],
    amount: '',
    date: todayStr,
    paymentMethod: 'Cash' as LedgerEntry['paymentMethod'],
    note: ''
  });

  const handleOpenAddHousehold = () => {
    setEditingHouseholdId(null);
    setHouseholdForm({
      person: 'Salma',
      householdCategory: ADMIN_HOUSEHOLD_CATEGORIES[0],
      amount: '',
      date: todayStr,
      paymentMethod: 'Cash',
      note: ''
    });
    setHouseholdModalOpen(true);
  };

  const handleOpenEditHousehold = (entry: LedgerEntry) => {
    setEditingHouseholdId(entry.id);
    setHouseholdForm({
      person: entry.person === 'Tanvir' ? 'Tanvir' : 'Salma',
      householdCategory: entry.householdCategory || ADMIN_HOUSEHOLD_CATEGORIES[0],
      amount: String(entry.amount),
      date: entry.date || todayStr,
      paymentMethod: entry.paymentMethod || 'Cash',
      note: entry.note || ''
    });
    setHouseholdModalOpen(true);
  };

  const handleSaveHousehold = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseAmountValue(householdForm.amount);
    if (!amt || amt <= 0) {
      showLedgerNotice('err', 'সঠিক টাকার পরিমাণ দিন।');
      return;
    }
    const cleanCat = householdForm.householdCategory || ADMIN_HOUSEHOLD_CATEGORIES[0];
    const cleanNote = householdForm.note.trim();

    if (editingHouseholdId) {
      const updated = ledger.map(item =>
        item.id === editingHouseholdId
          ? {
              ...item,
              type: 'expense' as const,
              category: 'সংসার খরচ',
              isHousehold: true,
              person: householdForm.person,
              householdCategory: cleanCat,
              amount: amt,
              date: householdForm.date || item.date,
              paymentMethod: householdForm.paymentMethod,
              note: cleanNote
            }
          : item
      );
      saveToCpanelDb('salma_ledger', updated);
      setLedger(updated);
      setHouseholdModalOpen(false);
      setEditingHouseholdId(null);
      if (soundOn) playAddToCartSound();
      showLedgerNotice('ok', 'সংসার খরচ সফলভাবে আপডেট করা হয়েছে!');
    } else {
      const entry: LedgerEntry = {
        id: 'sal-' + Date.now(),
        voucherNo: 'SAL-' + Math.floor(100 + Math.random() * 900),
        type: 'expense',
        category: 'সংসার খরচ',
        isHousehold: true,
        person: householdForm.person,
        householdCategory: cleanCat,
        amount: amt,
        date: householdForm.date || todayStr,
        time: getCurrentTime12h(),
        paymentMethod: householdForm.paymentMethod,
        note: cleanNote || cleanCat
      };
      const updated = [entry, ...ledger];
      saveToCpanelDb('salma_ledger', updated);
      setLedger(updated);
      setHouseholdModalOpen(false);
      if (soundOn) playAddToCartSound();
      showLedgerNotice('ok', `৳${entry.amount} সংসার খরচ সফলভাবে যোগ হয়েছে!`);
    }
  };

  const handleDeleteHousehold = (id: string) => {
    const updated = ledger.filter(l => l.id !== id);
    saveToCpanelDb('salma_ledger', updated);
    setLedger(updated);
    if (soundOn) playAddToCartSound();
    showLedgerNotice('ok', 'খরচের এন্ট্রিটি মুছে ফেলা হয়েছে।');
  };

  const handleOpenEditLedger = (entry: LedgerEntry) => {
    if (isAdminHouseholdEntry(entry)) {
      handleOpenEditHousehold(entry);
      return;
    }
    setEditingLedgerId(entry.id);
    setLedgerEditForm({
      type: entry.type,
      voucherNo: entry.voucherNo,
      category: entry.category,
      amount: String(entry.amount),
      date: entry.date,
      paymentMethod: entry.paymentMethod,
      note: entry.note || ''
    });
    setLedgerModalOpen(true);
  };

  const handleSaveEditLedger = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLedgerId) return;
    const amt = parseAmountValue(ledgerEditForm.amount);
    if (!amt || amt <= 0) {
      showLedgerNotice('err', 'সঠিক টাকার পরিমাণ দিন।');
      return;
    }
    const updated = ledger.map(item => {
      if (item.id === editingLedgerId) {
        return {
          ...item,
          type: ledgerEditForm.type,
          voucherNo: ledgerEditForm.voucherNo.trim() || item.voucherNo,
          category: ledgerEditForm.category.trim() || item.category,
          amount: amt,
          date: ledgerEditForm.date || item.date,
          paymentMethod: ledgerEditForm.paymentMethod,
          note: ledgerEditForm.note.trim()
        };
      }
      return item;
    });
    saveToCpanelDb('salma_ledger', updated);
    setLedger(updated);
    setLedgerModalOpen(false);
    setEditingLedgerId(null);
    if (soundOn) playAddToCartSound();
    showLedgerNotice('ok', 'হিসাব এন্ট্রিটি সফলভাবে এডিট ও সংরক্ষণ করা হয়েছে!');
  };

  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const incomeAmt = parseAmountValue(quickIncome.amount);
    if (incomeAmt <= 0) return;
    const entry: LedgerEntry = {
      id: 'inc-' + Date.now(),
      voucherNo: 'VCH-Q' + Math.floor(100 + Math.random() * 900),
      type: 'income',
      category: quickIncome.category,
      amount: incomeAmt,
      date: todayStr,
      time: getCurrentTime12h(),
      paymentMethod: quickIncome.paymentMethod,
      note: quickIncome.note || 'দৈনিক নগদ আয়'
    };
    const updated = [entry, ...ledger];
    saveToCpanelDb('salma_ledger', updated);
    setLedger(updated);
    setQuickIncome({ category: 'খাবার বিক্রয় (Food Sales)', amount: '', paymentMethod: 'Cash', note: '' });
    if (soundOn) playAddToCartSound();
    showLedgerNotice('ok', `৳${entry.amount} আয় সফলভাবে এন্ট্রি হয়েছে!`);
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const expenseAmt = parseAmountValue(quickExpense.amount);
    if (expenseAmt <= 0) return;
    const entry: LedgerEntry = {
      id: 'exp-' + Date.now(),
      voucherNo: 'VCH-E' + Math.floor(100 + Math.random() * 900),
      type: 'expense',
      category: quickExpense.category,
      amount: expenseAmt,
      date: todayStr,
      time: getCurrentTime12h(),
      paymentMethod: quickExpense.paymentMethod,
      note: quickExpense.note || 'দৈনিক খরচ'
    };
    const updated = [entry, ...ledger];
    saveToCpanelDb('salma_ledger', updated);
    setLedger(updated);
    setQuickExpense({ category: 'কাঁচামাল ও বাজার (Raw Materials)', amount: '', paymentMethod: 'Cash', note: '' });
    if (soundOn) playAddToCartSound();
    showLedgerNotice('ok', `৳${entry.amount} ব্যয় সফলভাবে এন্ট্রি হয়েছে!`);
  };

  const handleDeleteLedger = (id: string) => {
    if (confirm('আপনি কি এই হিসাব এন্ট্রিটি মুছে ফেলতে চান?')) {
      const updated = ledger.filter(l => l.id !== id);
      saveToCpanelDb('salma_ledger', updated);
      setLedger(updated);
    }
  };

  // Calculations (single-pass memoized over ledger & orders)
  const currentMonthStr = todayStr.substring(0, 7); // 'YYYY-MM'
  const ledgerMetrics = useMemo(() => {
    let todayIncomeSum = 0;
    let todayExpenseSum = 0;
    let totalIncomeSum = 0;
    let totalExpenseSum = 0;
    let totalBusinessExpSum = 0;
    let totalHouseholdExpSum = 0;
    let monthIncomeSum = 0;
    let monthExpenseSum = 0;
    let monthBusinessExpSum = 0;
    let monthHouseholdExpSum = 0;

    for (let i = 0; i < ledger.length; i++) {
      const l = ledger[i];
      const amt = Number(l.amount) || 0;
      const isToday = l.date === todayStr;
      const isMonth = Boolean(l.date && l.date.startsWith(currentMonthStr));
      if (l.type === 'income') {
        totalIncomeSum += amt;
        if (isToday) todayIncomeSum += amt;
        if (isMonth) monthIncomeSum += amt;
      } else {
        const isHh = isAdminHouseholdEntry(l);
        totalExpenseSum += amt;
        if (isHh) totalHouseholdExpSum += amt;
        else totalBusinessExpSum += amt;
        if (isToday) todayExpenseSum += amt;
        if (isMonth) {
          monthExpenseSum += amt;
          if (isHh) monthHouseholdExpSum += amt;
          else monthBusinessExpSum += amt;
        }
      }
    }

    return {
      todayIncome: todayIncomeSum,
      todayExpense: todayExpenseSum,
      totalIncome: totalIncomeSum,
      totalExpense: totalExpenseSum,
      totalBusinessExpense: totalBusinessExpSum,
      totalHouseholdExpense: totalHouseholdExpSum,
      netBalance: totalIncomeSum - totalExpenseSum,
      monthIncome: monthIncomeSum,
      monthExpense: monthExpenseSum,
      monthBusinessExpense: monthBusinessExpSum,
      monthHouseholdExpense: monthHouseholdExpSum,
      monthNetBalance: monthIncomeSum - monthExpenseSum,
    };
  }, [ledger, todayStr, currentMonthStr]);

  const {
    todayIncome,
    todayExpense,
    totalIncome,
    totalExpense,
    totalBusinessExpense,
    totalHouseholdExpense,
    netBalance,
    monthIncome,
    monthExpense,
    monthBusinessExpense,
    monthHouseholdExpense,
    monthNetBalance,
  } = ledgerMetrics;

  const monthOrders = useMemo(
    () => orders.filter(o => (o.date || '').startsWith(currentMonthStr)),
    [orders, currentMonthStr]
  );
  const salmaSummary = useMemo(
    () => calculateSalmaHouseholdSummary(ledger, todayStr),
    [ledger, todayStr]
  );
  const filteredLedger = useMemo(
    () =>
      ledger.filter(entry => {
        if (ledgerFilter === 'business') return !isAdminHouseholdEntry(entry);
        if (ledgerFilter === 'household') return isAdminHouseholdEntry(entry);
        return true;
      }),
    [ledger, ledgerFilter]
  );

  // -------------------------------------------------------------
  // ORDERS MANAGEMENT (স্ট্যাটাস, এডিট ও ডিলেট)
  // -------------------------------------------------------------
  const [orderFilter, setOrderFilter] = useState<'All' | 'Placed' | 'Preparing' | 'Out for Delivery' | 'Delivered' | 'Cancelled'>('All');
  const [orderActionConfirm, setOrderActionConfirm] = useState<{ type: 'delete' | 'cancel'; order: Order } | null>(null);
  const [orderActionNotice, setOrderActionNotice] = useState<string | null>(null);
  const [selectedReceiptOrder, setSelectedReceiptOrder] = useState<Order | null>(null);

  // Order Edit Modal State
  const [orderEditModalOpen, setOrderEditModalOpen] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [orderEditForm, setOrderEditForm] = useState({
    customerName: '',
    phone: '',
    address: '',
    totalAmount: '',
    advancePaid: '',
    dueAmount: '',
    advancePaymentMethod: 'bKash' as 'bKash' | 'Nagad' | 'Card',
    transactionId: '',
    status: 'Placed' as Order['status']
  });

  const handleOpenEditOrder = (order: Order) => {
    setEditingOrderId(order.id);
    setOrderEditForm({
      customerName: order.customerName,
      phone: order.phone,
      address: order.address,
      totalAmount: String(order.totalAmount),
      advancePaid: String(order.advancePaid),
      dueAmount: String(order.dueAmount),
      advancePaymentMethod: order.advancePaymentMethod || 'bKash',
      transactionId: order.transactionId || '',
      status: order.status
    });
    setOrderEditModalOpen(true);
  };

  const handleSaveEditOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrderId) return;
    const total = Math.max(0, parseAmountValue(orderEditForm.totalAmount));
    const adv = Math.max(0, parseAmountValue(orderEditForm.advancePaid));
    const due = Math.max(0, parseAmountValue(orderEditForm.dueAmount));
    const updatedList = orders.map(o => {
      if (o.id === editingOrderId) {
        return {
          ...o,
          customerName: orderEditForm.customerName.trim() || o.customerName,
          phone: normalizeBdPhone(orderEditForm.phone.trim()) || orderEditForm.phone.trim() || o.phone,
          address: orderEditForm.address.trim() || o.address,
          totalAmount: total,
          advancePaid: adv,
          dueAmount: due,
          advancePaymentMethod: orderEditForm.advancePaymentMethod,
          transactionId: orderEditForm.transactionId.trim(),
          paymentStatus: (due === 0 ? 'Fully Paid (100%)' : '30% Advance Paid (Due on Delivery)') as Order['paymentStatus'],
          status: orderEditForm.status
        };
      }
      return o;
    });
    saveToCpanelDb('salma_orders', updatedList);
    setOrders(updatedList);
    setOrderEditModalOpen(false);
    setEditingOrderId(null);
    if (soundOn) playAddToCartSound();
    alert(`অর্ডার #${editingOrderId} এর তথ্য সফলভাবে আপডেট করা হয়েছে!`);
  };

  const preserveCustomerFromOrder = (order: Order) => {
    const cleanPhone = normalizeBdPhone(order.phone) || order.phone.trim();
    if (!cleanPhone) return;
    const existing = customers[cleanPhone];
    const preserved: CustomerProfile = existing
      ? {
          ...existing,
          phone: cleanPhone,
          name: existing.name || order.customerName,
          address: existing.address || order.address
        }
      : {
          phone: cleanPhone,
          name: order.customerName || 'সম্মানিত গ্রাহক',
          address: order.address || 'চান্দনা চৌরাস্তা, গাজীপুর',
          loyaltyPoints: 50,
          registeredAt: order.date || todayStr,
          totalOrders: 1,
          totalSpent: order.totalAmount || 0
        };
    const nextMap = { ...customers, [cleanPhone]: preserved };
    saveToCpanelDb('salma_customers', nextMap);
    setCustomers(nextMap);
  };

  const showOrderNotice = (msg: string) => {
    setOrderActionNotice(msg);
    setTimeout(() => {
      setOrderActionNotice(prev => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleDeleteOrder = (orderId: string) => {
    const targetOrder = ordersRef.current.find(o => o.id === orderId);
    if (!targetOrder) return;
    setOrderActionConfirm({ type: 'delete', order: targetOrder });
  };

  const executeConfirmedOrderAction = async () => {
    if (!orderActionConfirm) return;
    const { type, order } = orderActionConfirm;
    setOrderActionConfirm(null);

    preserveCustomerFromOrder(order);

    if (type === 'delete') {
      const updatedList = removeOrderById(ordersRef.current, order.id);
      ordersRef.current = updatedList;
      setOrders(updatedList);
      await saveToCpanelDb('salma_orders', updatedList);
      if (soundOn) playAddToCartSound();
      showOrderNotice(`অর্ডার #${order.id} স্থায়ীভাবে ডিলেট করা হয়েছে (গ্রাহক প্রোফাইল সংরক্ষিত আছে)।`);
    } else {
      const updatedList = setOrderStatusById(ordersRef.current, order.id, 'Cancelled');
      ordersRef.current = updatedList;
      setOrders(updatedList);
      await saveToCpanelDb('salma_orders', updatedList);
      if (soundOn) playAddToCartSound();
      showOrderNotice(`অর্ডার #${order.id} বাতিল (Cancelled) করা হয়েছে।`);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, newStatus: Order['status']) => {
    const currentList = ordersRef.current;
    const targetOrder = currentList.find(o => o.id === orderId);
    if (targetOrder) {
      preserveCustomerFromOrder(targetOrder);
    }
    const updatedList = currentList.map(o => {
      if (o.id === orderId) {
        const updated = { ...o, status: newStatus };
        if (o.status === 'Preparing' && newStatus === 'Out for Delivery') {
          localStorage.setItem('salma_delivery_toast', JSON.stringify(updated));
        }
        return updated;
      }
      return o;
    });
    ordersRef.current = updatedList;
    setOrders(updatedList);
    await saveToCpanelDb('salma_orders', updatedList);
    if (soundOn) playAddToCartSound();
    if (newStatus === 'Cancelled') {
      showOrderNotice(`অর্ডার #${orderId} বাতিল (Cancelled) হিসেবে আপডেট করা হয়েছে।`);
    }
  };

  const filteredOrders = useMemo(
    () => orders.filter(o => orderFilter === 'All' || o.status === orderFilter),
    [orders, orderFilter]
  );

  // -------------------------------------------------------------
  // FINANCIAL REPORTS
  // -------------------------------------------------------------
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'monthly' | 'yearly'>('daily');
  const currentMonth = todayStr.substring(0, 7); // YYYY-MM
  const currentYear = todayStr.substring(0, 4); // YYYY
  const [reportDate, setReportDate] = useState<string>(todayStr);
  const [reportMonth, setReportMonth] = useState<string>(currentMonth);
  const [reportYear, setReportYear] = useState<string>(currentYear);

  const availableReportYears = useMemo(
    () =>
      Array.from(
        new Set([
          ...getAvailableReportYears(ledger, currentYear, 5, 1),
          reportMonth.slice(0, 4),
          reportYear
        ])
      ).sort((a, b) => b.localeCompare(a)),
    [ledger, currentYear, reportMonth, reportYear]
  );

  const periodReport = useMemo(
    () =>
      buildAdminPeriodReport({
        entries: ledger,
        period: reportPeriod,
        selectedDate: reportDate,
        selectedMonth: reportMonth,
        selectedYear: reportYear
      }),
    [ledger, reportPeriod, reportDate, reportMonth, reportYear]
  );

  const reportEntries = periodReport.filteredEntries;
  const repIncome = periodReport.totalIncome;
  const repExpense = periodReport.totalExpense;
  const repProfit = periodReport.netProfit;
  const repExpenseSplit = useMemo(
    () => calculatePeriodExpenseSplit(reportEntries),
    [reportEntries]
  );
  const repHouseholdStats = useMemo(() => {
    let salma = 0;
    let tanvir = 0;
    let count = 0;
    for (const entry of reportEntries) {
      if (entry.type !== 'expense' || !isAdminHouseholdEntry(entry)) continue;
      const amt = Number(entry.amount) || 0;
      count += 1;
      if (entry.person === 'Tanvir') tanvir += amt;
      else salma += amt;
    }
    return {
      count: periodReport.householdCount ?? count,
      salma: periodReport.householdSalmaExpense ?? salma,
      tanvir: periodReport.householdTanvirExpense ?? tanvir,
      total: periodReport.householdExpense ?? repExpenseSplit.householdExpense,
      businessNetProfit: periodReport.businessNetProfit ?? (repIncome - repExpenseSplit.businessExpense),
    };
  }, [reportEntries, periodReport, repExpenseSplit, repIncome]);

  // -------------------------------------------------------------
  // BULK SMS MARKETING
  // -------------------------------------------------------------
  const [smsMessage, setSmsMessage] = useState<string>('🎉 সালমা ফুড কর্ণারে আজকের স্পেশাল কাচ্চি বিরিয়ানিতে ২০% ছাড়! অর্ডার করতে ভিজিট করুন আমাদের অনলাইন অ্যাপে।');
  const [isSendingSms, setIsSendingSms] = useState<boolean>(false);
  const [smsStatus, setSmsStatus] = useState<string | null>(null);

  const handleSendBulkSms = () => {
    const customerList = Object.values(customers);
    if (customerList.length === 0) {
      alert('ডাটাবেজে কোনো গ্রাহকের নম্বর পাওয়া যায়নি!');
      return;
    }
    setIsSendingSms(true);
    setSmsStatus('এসএমএস পাঠানো হচ্ছে...');
    setTimeout(() => {
      setIsSendingSms(false);
      setSmsStatus(`সফলভাবে ${customerList.length} জন গ্রাহকের মোবাইলে এসএমএস পাঠানো সম্পন্ন হয়েছে!`);
      if (soundOn) playOrderSuccessSound();
    }, 1200);
  };

  // Filtered menu
  const filteredMenu = useMemo(() => {
    const normalizedMenuSearch = String(menuSearch || '').toLowerCase();
    return (Array.isArray(menuItems) ? menuItems : []).filter(item => {
      if (!item) return false;
      const matchCat = menuCategoryFilter === 'all' || item.category === menuCategoryFilter;
      const bn = String(item.nameBn || (item as any).name || '').toLowerCase();
      const en = String(item.nameEn || '').toLowerCase();
      const matchSearch = bn.includes(normalizedMenuSearch) || en.includes(normalizedMenuSearch);
      return matchCat && matchSearch;
    });
  }, [menuItems, menuCategoryFilter, menuSearch]);

  // -------------------------------------------------------------
  // PIN LOCK SCREEN (If not authenticated)
  // -------------------------------------------------------------
  if (!isAuthenticated) {
    return (
      <div className="max-w-[430px] w-full mx-auto min-h-screen bg-gradient-to-br from-red-900 via-gray-900 to-emerald-950 flex flex-col justify-between p-5 shadow-[0_0_60px_rgba(0,0,0,0.6)] border-x border-white/10">

        <div className="bg-white rounded-3xl p-6 w-full shadow-2xl text-center space-y-5 border border-amber-200 my-auto">
          <div className="w-16 h-16 bg-gradient-to-tr from-red-600 via-amber-500 to-emerald-600 rounded-2xl flex items-center justify-center mx-auto text-white shadow-lg">
            <ChefHat className="w-9 h-9" />
          </div>
          <div>
            <h1 className="text-xl font-black text-gray-900">সালমা ফুড কর্ণার, গাজীপুর</h1>
            <p className="text-xs text-red-600 font-bold uppercase tracking-wider mt-0.5">গাজীপুর এডমিন ও পিওএস অ্যাপ</p>
            <p className="text-xs text-gray-500 mt-1.5">এডমিন প্যানেলে প্রবেশ করতে ৪ ডিজিটের পিন নম্বর দিন</p>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div className="relative">
              <input 
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError('');
                }}
                placeholder="••••"
                className="w-full text-center text-2xl tracking-[0.5em] font-mono py-3 px-4 border-2 border-red-300 focus:border-red-600 rounded-2xl focus:outline-none bg-red-50/40 text-gray-800"
                autoFocus
              />
            </div>

            {pinError && (
              <p className="text-xs text-red-600 font-bold flex items-center justify-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{pinError}</span>
              </p>
            )}

            <button 
              type="submit"
              className="w-full bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-700 hover:to-amber-700 text-white font-bold py-3.5 rounded-2xl shadow-lg transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>লগইন করুন</span>
            </button>
          </form>

          <div className="pt-2 border-t border-gray-100 flex items-center justify-center text-xs text-gray-500">
            <a href="/index.html" className="text-emerald-700 font-bold hover:underline flex items-center gap-1">
              <Eye className="w-3 h-3" />
              <span>গ্রাহক অ্যাপ ভিউ</span>
            </a>
          </div>
        </div>

        <div className="text-center text-[10px] text-white/50 pb-1">
          ১০০% মোবাইল অ্যাপ ভিউ • সালমা ফুড কর্ণার
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // MAIN ADMIN APP SHELL (100% Dedicated Mobile App View)
  // -------------------------------------------------------------
  return (
    <div className="max-w-[430px] w-full mx-auto min-h-screen bg-gray-50 flex flex-col font-sans text-gray-800 pb-24 shadow-[0_0_60px_rgba(0,0,0,0.5)] relative border-x border-gray-300 overflow-x-hidden">
      
      {/* Top Native Mobile Status Bar + App Header */}
      <header className="sticky top-0 z-40 bg-gradient-to-r from-red-800 via-red-700 to-emerald-900 text-white shadow-md">

        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-400 text-red-900 flex items-center justify-center font-black shadow shrink-0">
              <ChefHat className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h1 className="text-[13px] font-black leading-tight truncate">সালমা ফুড এডমিন</h1>
                <span className="bg-emerald-500/30 text-emerald-300 border border-emerald-400/30 text-[9px] font-bold px-1 py-0.5 rounded shrink-0">
                  POS
                </span>
              </div>
              <p className="text-[10px] text-amber-200 truncate">গাজীপুর রেস্টুরেন্ট ম্যানেজার</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Audio Toggle */}
            <button 
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                setSoundEnabled(next);
                if (next) playAddToCartSound();
              }}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
              title={soundOn ? 'সাউন্ড সক্রিয়' : 'সাউন্ড বন্ধ'}
            >
              {soundOn ? <Volume2 className="w-3.5 h-3.5 text-amber-300" /> : <VolumeX className="w-3.5 h-3.5 text-gray-300" />}
            </button>

            {/* Logout PIN */}
            <button 
              onClick={handleLogout}
              className="p-1.5 rounded-full bg-red-950/60 hover:bg-red-900 text-red-200 transition cursor-pointer shrink-0"
              title="লগআউট"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Horizontal Touch-Scrollable Mobile Feature Pills (All 8 Modules) */}
        <div className="flex px-3 gap-1.5 overflow-x-auto scrollbar-none border-t border-white/10 py-2 text-[11px] font-bold">
          {[
            { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: TrendingUp },
            { id: 'menu', label: 'খাবার মেনু', icon: Utensils, badge: menuItems.length },
            { id: 'ledger', label: 'POS লেজার', icon: BarChart2 },
            { id: 'due', label: 'বাকি খাতা', icon: BookOpen },
            { id: 'household', label: 'সংসার খরচ', icon: Wallet },
            { id: 'reports', label: 'রিপোর্টস', icon: FileText },
            { id: 'orders', label: 'লাইভ অর্ডার', icon: Truck, badge: countActiveOrders(orders) },
            { id: 'customers', label: 'গ্রাহক', icon: Users, badge: Object.keys(customers).length },
            { id: 'marketing', label: 'বাল্ক এসএমএস', icon: Smartphone },
            { id: 'location', label: 'দোকানের অবস্থান', icon: MapPin }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl transition cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive ? 'bg-white text-red-800 shadow-sm' : 'bg-white/10 text-white/90 hover:bg-white/20'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-black ${
                    isActive ? 'bg-red-700 text-white' : 'bg-amber-400 text-red-950'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Mobile Screen Content Area */}
      <main className="w-full px-3.5 py-4 flex-1 space-y-4">

        {/* ============================================================== */}
        {/* TAB 1: DASHBOARD OVERVIEW & 2 FUNCTIONAL POS LEDGER CARDS     */}
        {/* ============================================================== */}
        {activeTab === 'dashboard' && (
          <div className="space-y-4">
            
            {/* Top 2x2 Mobile Stat Cards (Current Month Data) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-gray-200">
                <div className="flex items-center justify-between text-gray-500 text-[11px] mb-1">
                  <span>চলতি মাসের আয়</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <p className="text-lg font-black text-gray-900">৳ {monthIncome}</p>
                <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">আজকের আয়: ৳{todayIncome}</p>
              </div>

              <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-gray-200">
                <div className="flex items-center justify-between text-gray-500 text-[11px] mb-1">
                  <span>চলতি মাসের ব্যয়</span>
                  <ArrowDownRight className="w-3.5 h-3.5 text-red-600" />
                </div>
                <p className="text-lg font-black text-gray-900">৳ {monthExpense}</p>
                <p className="text-[10px] text-red-600 font-semibold mt-0.5">
                  আজকের ব্যয়: ৳{todayExpense}
                </p>
                {monthHouseholdExpense > 0 && (
                  <p className="text-[9px] text-gray-500 mt-0.5 tabular-nums">
                    দোকান: ৳{monthBusinessExpense} · সংসার খরচ: ৳{monthHouseholdExpense}
                  </p>
                )}
              </div>

              <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-gray-200">
                <div className="flex items-center justify-between text-gray-500 text-[11px] mb-1">
                  <span>চলতি মাসের নিট ক্যাশ</span>
                  <DollarSign className="w-3.5 h-3.5 text-amber-600" />
                </div>
                <p className={`text-lg font-black ${monthNetBalance >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                  ৳ {monthNetBalance}
                </p>
                <p className="text-[10px] text-gray-500 font-semibold mt-0.5">চলতি মাসের নিট প্রফিট</p>
              </div>

              <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-gray-200">
                <div className="flex items-center justify-between text-gray-500 text-[11px] mb-1">
                  <span>চলতি মাসের অর্ডার</span>
                  <Truck className="w-3.5 h-3.5 text-blue-600" />
                </div>
                <p className="text-lg font-black text-gray-900">{monthOrders.length} টি</p>
                <p className="text-[10px] text-blue-600 font-semibold mt-0.5">
                  সক্রিয়: {countActiveOrders(monthOrders)} টি
                </p>
              </div>
            </div>

            {/* Quick Due Ledger Alert Card in Dashboard */}
            <div 
              onClick={() => setActiveTab('due')}
              className="bg-gradient-to-r from-rose-50 via-red-50 to-amber-50 border border-rose-200 p-3.5 rounded-2xl flex items-center justify-between cursor-pointer hover:shadow-xs transition"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center font-bold shadow-xs">
                  <BookOpen className="w-4 h-4 text-amber-200" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-gray-900 flex items-center gap-1.5">
                    <span>বাকি খাতা (Due Ledger)</span>
                    <span className="bg-red-100 text-red-800 text-[9px] font-bold px-1.5 py-0.2 rounded-full">সক্রিয়</span>
                  </h4>
                  <p className="text-[10px] text-gray-600">খদ্দেরের বাকি ট্র্যাকিং, দেনা-পাওনা ও বকেয়া আদায় পরিচালনা করুন</p>
                </div>
              </div>
              <div className="flex items-center gap-1 text-xs font-bold text-red-700 bg-white px-2.5 py-1.5 rounded-xl border border-rose-200 shadow-2xs">
                <span>খুলুন</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Salma Household / Personal Expense Quick Strip */}
            <div className="bg-gradient-to-r from-pink-50 via-rose-50 to-white border border-pink-200 p-3.5 rounded-2xl flex items-center justify-between gap-2.5 shadow-2xs">
              <button
                type="button"
                onClick={() => setActiveTab('household')}
                className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
                  <Wallet className="w-4 h-4 text-pink-100" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-black text-gray-900">
                      সংসার খরচ ({formatMonthMY(currentMonthStr)}):
                    </span>
                    <span className="font-black text-rose-700 tabular-nums">
                      ৳ {salmaSummary.monthExpense.toLocaleString('en-US')}
                    </span>
                  </div>
                  <p className="text-[10px] text-rose-700 font-semibold underline mt-0.5">
                    বিস্তারিত দেখুন ও হিসাব করুন →
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={handleOpenAddHousehold}
                className="bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold px-3 py-2 rounded-xl flex items-center gap-1 shadow-2xs transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>খরচ এন্ট্রি</span>
              </button>
            </div>

            {/* THE TWO FUNCTIONAL POS CARDS (Today's Income & Expense Entry - Stacked for Mobile) */}
            {ledgerNotice && (
              <div className={`p-3 rounded-2xl text-xs font-bold border flex items-center justify-between gap-2 ${
                ledgerNotice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-red-50 border-red-300 text-red-700'
              }`}>
                <span>{ledgerNotice.text}</span>
                <button type="button" onClick={() => setLedgerNotice(null)} className="text-current opacity-70 hover:opacity-100 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4">
              
              {/* Card 1: Today's Income Card */}
              <div className="bg-gradient-to-br from-emerald-50 via-teal-50/40 to-white rounded-3xl p-5 shadow-sm border border-emerald-300 space-y-4">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold shadow-sm">
                      <ArrowUpRight className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-black text-gray-900 text-sm sm:text-base">দৈনিক আয় কার্ড (Today's Income)</h3>
                      <p className="text-xs text-emerald-700 font-semibold font-mono">{formatDateDMY(todayStr)}</p>
                    </div>
                  </div>
                  <span className="text-2xl font-black text-emerald-700">৳ {todayIncome}</span>
                </div>

                <form onSubmit={handleAddIncome} className="bg-white/95 p-4 rounded-2xl border border-emerald-200 space-y-3">
                  <p className="text-xs font-bold text-emerald-950 flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5 text-emerald-600" />
                    <span>তাত্ক্ষণিক আয় এন্ট্রি করুন (Quick Cash Entry)</span>
                  </p>
                  
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={quickIncome.category}
                      onChange={(e) => setQuickIncome({ ...quickIncome, category: e.target.value })}
                      className="border border-emerald-300 rounded-xl p-2 text-xs bg-white font-medium"
                    >
                      <option value="খাবার বিক্রয় (Food Sales)">খাবার বিক্রয় (Sales)</option>
                      <option value="ক্যাটারিং সার্ভিস (Catering)">ক্যাটারিং সার্ভিস</option>
                      <option value="অন্যান্য আয় (Other)">অন্যান্য আয়</option>
                    </select>

                    <AmountCalcInput
                      min={1}
                      placeholder="টাকার পরিমাণ (৳)"
                      value={quickIncome.amount}
                      onValueChange={(val) => setQuickIncome({ ...quickIncome, amount: val })}
                      className="w-full border border-emerald-300 rounded-xl p-2 text-xs bg-white font-bold"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={quickIncome.paymentMethod}
                      onChange={(e) => setQuickIncome({ ...quickIncome, paymentMethod: e.target.value as any })}
                      className="border border-emerald-300 rounded-xl p-2 text-xs bg-white"
                    >
                      <option value="Cash">ক্যাশ (Cash)</option>
                      <option value="bKash">বিকাশ (bKash)</option>
                      <option value="Nagad">নগদ (Nagad)</option>
                      <option value="Bank">ব্যাংক (Bank)</option>
                    </select>

                    <input 
                      type="text"
                      placeholder="বিবরণ / নোট (ঐচ্ছিক)"
                      value={quickIncome.note}
                      onChange={(e) => setQuickIncome({ ...quickIncome, note: e.target.value })}
                      className="border border-emerald-300 rounded-xl p-2 text-xs bg-white"
                    />
                  </div>

                  <button 
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-xs shadow-sm transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ আয় জমা করুন (Add Income)</span>
                  </button>
                </form>
              </div>

              {/* Card 2: Today's Expense Card */}
              <div className="bg-gradient-to-br from-red-50 via-rose-50/40 to-white rounded-3xl p-5 shadow-sm border border-red-300 space-y-4">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-red-600 text-white flex items-center justify-center font-bold shadow-sm">
                      <ArrowDownRight className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-black text-gray-900 text-sm sm:text-base">দৈনিক ব্যয় কার্ড (Today's Expense)</h3>
                      <p className="text-xs text-red-700 font-semibold font-mono">{formatDateDMY(todayStr)}</p>
                    </div>
                  </div>
                  <span className="text-2xl font-black text-red-600">৳ {todayExpense}</span>
                </div>

                <form onSubmit={handleAddExpense} className="bg-white/95 p-4 rounded-2xl border border-red-200 space-y-3">
                  <p className="text-xs font-bold text-red-950 flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5 text-red-600" />
                    <span>তাত্ক্ষণিক ব্যয় এন্ট্রি করুন (Quick Expense Entry)</span>
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={quickExpense.category}
                      onChange={(e) => setQuickExpense({ ...quickExpense, category: e.target.value })}
                      className="border border-red-300 rounded-xl p-2 text-xs bg-white font-medium"
                    >
                      <option value="কাঁচামাল ও বাজার (Raw Materials)">কাঁচামাল ও বাজার</option>
                      <option value="গ্যাস ও বিদ্যুৎ বিল (Utilities)">গ্যাস ও বিদ্যুৎ বিল</option>
                      <option value="কর্মচারী বেতন (Staff Salary)">কর্মচারী বেতন</option>
                      <option value="দোকান ভাড়া (Shop Rent)">দোকান ভাড়া</option>
                      <option value="প্যাকেজিং খরচ (Packaging)">প্যাকেজিং বক্স/ব্যাগ</option>
                      <option value="অন্যান্য ব্যয় (Other)">অন্যান্য ব্যয়</option>
                    </select>

                    <AmountCalcInput
                      min={1}
                      placeholder="টাকার পরিমাণ (৳)"
                      value={quickExpense.amount}
                      onValueChange={(val) => setQuickExpense({ ...quickExpense, amount: val })}
                      className="w-full border border-red-300 rounded-xl p-2 text-xs bg-white font-bold"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={quickExpense.paymentMethod}
                      onChange={(e) => setQuickExpense({ ...quickExpense, paymentMethod: e.target.value as any })}
                      className="border border-red-300 rounded-xl p-2 text-xs bg-white"
                    >
                      <option value="Cash">ক্যাশ (Cash)</option>
                      <option value="bKash">বিকাশ (bKash)</option>
                      <option value="Nagad">নগদ (Nagad)</option>
                      <option value="Bank">ব্যাংক (Bank)</option>
                    </select>

                    <input 
                      type="text"
                      placeholder="বিবরণ / ভাউচার নোট (ঐচ্ছিক)"
                      value={quickExpense.note}
                      onChange={(e) => setQuickExpense({ ...quickExpense, note: e.target.value })}
                      className="border border-red-300 rounded-xl p-2 text-xs bg-white"
                    />
                  </div>

                  <button 
                    type="submit"
                    className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-xl text-xs shadow-sm transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ ব্যয় রেকর্ড করুন (Record Expense)</span>
                  </button>
                </form>
              </div>

            </div>

            {/* Quick Actions Bar */}
            <div className="bg-white p-4 rounded-3xl border border-gray-200 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span className="text-xs font-bold text-gray-700">দ্রুত অ্যাক্সেস:</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button 
                  onClick={() => handleOpenAddFood(false)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>নতুন খাবার যোগ</span>
                </button>
                <button 
                  onClick={() => setActiveTab('orders')}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>অর্ডার তালিকা ({orders.length})</span>
                </button>
                <button 
                  onClick={() => setActiveTab('due')}
                  className="bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>বাকি খাতা (Due)</span>
                </button>
                <button 
                  onClick={() => setActiveTab('household')}
                  className="bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>সংসার খরচ</span>
                </button>
                <button 
                  onClick={() => setActiveTab('reports')}
                  className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>আর্থিক রিপোর্টস</span>
                </button>
                <button 
                  onClick={() => setActiveTab('location')}
                  className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>দোকানের অবস্থান (GPS)</span>
                </button>
              </div>
            </div>

          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: FOOD MENU MANAGEMENT (সংযোজন, এডিট, বিয়োজন)           */}
        {/* ============================================================== */}
        {activeTab === 'menu' && (
          <div className="space-y-4">
            
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
              <div>
                <h2 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
                  <Utensils className="w-5 h-5 text-red-600" />
                  <span>খাবার মেনু ব্যবস্থাপনা ({menuItems.length} টি আইটেম)</span>
                </h2>
                <p className="text-xs text-gray-500">মেনুতে নতুন খাবার সংযোজন করুন, দাম পরিবর্তন ও এডিট বা বিয়োজন করুন</p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button 
                  onClick={() => setIsCategoryModalOpen(true)}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1.5 shadow transition active:scale-95 cursor-pointer"
                  title="ক্যাটাগরি এডিট, ডিলেট ও নতুন যোগ"
                >
                  <Layers className="w-4 h-4 text-amber-200" />
                  <span>⚙️ ক্যাটাগরি ম্যানেজমেন্ট</span>
                </button>
                <button 
                  onClick={() => handleOpenAddFood(false)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1.5 shadow transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ সাধারণ খাবার</span>
                </button>
                <button 
                  onClick={() => handleOpenAddFood(true)}
                  className="bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-700 hover:to-amber-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow transition active:scale-95 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-200" />
                  <span>🎁 + কম্বো বান্ডেল তৈরি</span>
                </button>
              </div>
            </div>

            {/* Search & Category Filter */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                <input 
                  type="text"
                  placeholder="খাবারের নাম দিয়ে খুঁজুন..."
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none focus:border-red-500 shadow-xs"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                <button
                  onClick={() => setMenuCategoryFilter('all')}
                  className={`text-xs px-3 py-2 rounded-xl font-bold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                    menuCategoryFilter === 'all' ? 'bg-red-600 text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  <span>সব খাবার</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                    menuCategoryFilter === 'all' ? 'bg-white/25 text-white' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {menuItems.length}
                  </span>
                </button>
                {menuCategories.map(cat => {
                  const count = menuItems.filter(item => item.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setMenuCategoryFilter(cat.id)}
                      className={`text-xs px-3 py-2 rounded-xl font-bold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                        menuCategoryFilter === cat.id ? 'bg-red-600 text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <span>{cat.icon || '🍽️'}</span>
                      <span>{cat.nameBn}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                        menuCategoryFilter === cat.id ? 'bg-white/25 text-white' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Menu Items Mobile Cards */}
            {filteredMenu.length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-gray-300 p-8 text-center space-y-3">
                <div className="w-14 h-14 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                  <Utensils className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">মেনুতে কোনো খাবার নেই</h3>
                  <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
                    সকল ডেমো ডাটা মুছে ফেলা হয়েছে। আপনার আসল খাবার বা কম্বো বান্ডেল যোগ করতে নিচের বাটনে চাপ দিন।
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button 
                    onClick={() => handleOpenAddFood(false)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ খাবার যোগ</span>
                  </button>
                  <button 
                    onClick={() => handleOpenAddFood(true)}
                    className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>🎁 + কম্বো বান্ডেল তৈরি</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {filteredMenu.map(item => {
                  const isCombo = item.isBundle || item.category === 'combo';
                  return (
                    <div key={item.id} className="bg-white rounded-2xl border border-gray-200 p-3 shadow-xs flex gap-3 items-center hover:shadow-md transition">
                      <div className="relative w-24 h-24 rounded-xl overflow-hidden shrink-0 bg-gray-100">
                        <img src={item.image} alt={item.nameBn} className="w-full h-full object-cover" />
                        <span className={`absolute top-1 left-1 text-white text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${
                          isCombo ? 'bg-amber-600' : 'bg-black/70'
                        }`}>
                          {isCombo ? '🎁 কম্বো' : item.category}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start gap-1">
                          <h3 className="font-bold text-gray-900 text-sm truncate flex items-center gap-1">
                            <span>{item.nameBn}</span>
                            {isCombo && (
                              <span className="bg-amber-100 text-amber-900 text-[9px] font-bold px-1.5 py-0.2 rounded shrink-0">
                                বান্ডেল
                              </span>
                            )}
                          </h3>
                          <div className="text-right shrink-0">
                            <span className="text-sm font-black text-red-600">৳{item.price}</span>
                            {item.originalPrice && (
                              <span className="text-[10px] text-gray-400 line-through block">৳{item.originalPrice}</span>
                            )}
                          </div>
                        </div>

                        {/* Bundle item pills if present */}
                        {item.bundleItems && item.bundleItems.length > 0 ? (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {item.bundleItems.map((bi, idx) => (
                              <span key={idx} className="bg-amber-50 text-amber-950 border border-amber-200 text-[9px] font-semibold px-1.5 py-0.2 rounded">
                                ✓ {bi}
                              </span>
                            ))}
                            {item.bundleSavings && (
                              <span className="bg-emerald-600 text-white text-[9px] font-bold px-1.5 py-0.2 rounded">
                                ৳{item.bundleSavings} ছাড়
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-gray-500 truncate">{item.nameEn}</p>
                        )}

                        <p className="text-[11px] text-gray-600 line-clamp-1 mt-0.5">{item.descriptionBn}</p>

                        <div className="pt-2 mt-1.5 border-t border-gray-100 flex items-center justify-between gap-1">
                          <span className="text-[10px] text-gray-400">
                            ⭐ {item.rating} ({item.reviewsCount})
                          </span>
                          <div className="flex items-center gap-1.5">
                            <label className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-2 py-1 rounded-lg text-[10px] font-bold transition flex items-center gap-1 border border-emerald-200 cursor-pointer">
                              <Camera className="w-3 h-3 text-emerald-700" />
                              <span>{uploadingCardId === item.id ? 'আপলোড হচ্ছে...' : 'ছবি পরিবর্তন'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleQuickCardImageUpload(item.id, e)}
                                className="hidden"
                                disabled={uploadingCardId === item.id}
                              />
                            </label>
                            <button 
                              onClick={() => handleOpenEditFood(item)}
                              className="bg-amber-50 hover:bg-amber-100 text-amber-800 px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 border border-amber-200 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>এডিট</span>
                            </button>
                            <button 
                              onClick={() => handleDeleteFood(item.id, item.nameBn)}
                              className="bg-red-50 hover:bg-red-100 text-red-700 p-1.5 rounded-lg text-xs font-bold transition border border-red-200 cursor-pointer"
                              title="মুছে ফেলুন (বিয়োজন)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: POS LEDGER & DETAILED ACCOUNTING                       */}
        {/* ============================================================== */}
        {activeTab === 'ledger' && (
          <div className="space-y-4">
            {ledgerNotice && (
              <div className={`p-3 rounded-2xl text-xs font-bold border flex items-center justify-between gap-2 ${
                ledgerNotice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-red-50 border-red-300 text-red-700'
              }`}>
                <span>{ledgerNotice.text}</span>
                <button type="button" onClick={() => setLedgerNotice(null)} className="text-current opacity-70 hover:opacity-100 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
              <div>
                <h2 className="text-sm font-black text-gray-900 flex items-center gap-1.5">
                  <BarChart2 className="w-4 h-4 text-emerald-700" />
                  <span>দৈনিক আয় ও ব্যয়ের খতিয়ান (POS Ledger)</span>
                </h2>
                <p className="text-[11px] text-gray-500">মোট লেনদেন: {ledger.length} টি | নিট ক্যাশ: ৳ {netBalance}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                <div className="bg-emerald-50 text-emerald-800 px-3 py-2 rounded-xl border border-emerald-200 flex justify-between">
                  <span>মোট আয়:</span>
                  <span>৳{totalIncome}</span>
                </div>
                <div className="bg-red-50 text-red-800 px-3 py-2 rounded-xl border border-red-200 flex justify-between">
                  <span>মোট ব্যয়:</span>
                  <span>৳{totalExpense}</span>
                </div>
              </div>

              {totalHouseholdExpense > 0 && (
                <div className="grid grid-cols-2 gap-2 text-[11px] font-bold">
                  <div className="bg-gray-50 text-gray-700 px-3 py-1.5 rounded-xl border border-gray-200 flex justify-between">
                    <span>দোকানের ব্যয়:</span>
                    <span>৳{totalBusinessExpense}</span>
                  </div>
                  <div className="bg-pink-50 text-rose-800 px-3 py-1.5 rounded-xl border border-pink-200 flex justify-between">
                    <span>সংসার খরচ:</span>
                    <span>৳{totalHouseholdExpense}</span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-100">
                <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-[11px] font-bold">
                  {([
                    { id: 'all', label: 'সব' },
                    { id: 'business', label: 'দোকান' },
                    { id: 'household', label: 'সংসার খরচ' },
                  ] as const).map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLedgerFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        ledgerFilter === f.id ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setActiveTab('due')}
                  className="text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>বাকি খাতা (Due)</span>
                </button>
              </div>
            </div>

            {/* Mobile Ledger Cards List */}
            {filteredLedger.length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-gray-300 p-8 text-center text-gray-400 space-y-2">
                <BarChart2 className="w-10 h-10 mx-auto text-gray-300" />
                <p className="text-sm font-bold text-gray-700">খতিয়ানে কোনো হিসাব এন্ট্রি নেই</p>
                <p className="text-xs text-gray-400">ড্যাশবোর্ডের দৈনিক আয় বা ব্যয় কার্ড থেকে নতুন হিসাব এন্ট্রি করুন।</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-gray-200 shadow-xs divide-y divide-gray-100 overflow-hidden">
                {filteredLedger.map(entry => {
                  const isHH = isAdminHouseholdEntry(entry);
                  return (
                  <div key={entry.id} className="p-3.5 flex items-center justify-between gap-2 hover:bg-gray-50 transition">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center gap-0.5 px-2 py-0.2 rounded-full text-[10px] font-bold ${
                          entry.type === 'income' 
                            ? 'bg-emerald-100 text-emerald-800' 
                            : isHH
                              ? 'bg-pink-100 text-rose-800'
                              : 'bg-red-100 text-red-800'
                        }`}>
                          {entry.type === 'income' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                          <span>{entry.type === 'income' ? 'আয়' : isHH ? 'সংসার খরচ' : 'ব্যয়'}</span>
                        </span>
                        <span className="font-mono text-[10px] font-bold text-gray-500">{entry.voucherNo}</span>
                        <span className="bg-gray-100 text-gray-700 px-1.5 py-0.2 rounded font-mono text-[10px]">{entry.paymentMethod}</span>
                      </div>
                      <p className="text-xs font-bold text-gray-900 truncate">
                        {isHH && entry.householdCategory ? `সংসার খরচ · ${entry.householdCategory}` : isHH ? 'সংসার খরচ' : entry.category}
                      </p>
                      {entry.note && <p className="text-[10px] text-gray-500 line-clamp-1">{entry.note}</p>}
                      <p className="text-[10px] text-gray-400 font-mono">
                        {formatDateDMY(entry.date)}
                        {entry.time ? ` • ${entry.time}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`font-black text-sm ${
                        entry.type === 'income' ? 'text-emerald-700' : 'text-red-600'
                      }`}>
                        {entry.type === 'income' ? '+' : '-'}৳{entry.amount}
                      </span>
                      <button 
                        onClick={() => handleOpenEditLedger(entry)}
                        className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        title="এডিট করুন"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>এডিট</span>
                      </button>
                      <button 
                        onClick={() => handleDeleteLedger(entry.id)}
                        className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 p-1.5 rounded-lg transition cursor-pointer"
                        title="মুছে ফেলুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* ============================================================== */}
        {/* TAB: DUE LEDGER (বাকি খাতা ও দেনা-পাওনা খতিয়ান)                 */}
        {/* ============================================================== */}
        {activeTab === 'due' && (
          <Suspense fallback={<div className="bg-white rounded-2xl border border-gray-200 p-6 text-center text-xs font-bold text-gray-500">লোড হচ্ছে...</div>}>
            <DueLedgerManager
              ledger={ledger}
              setLedger={setLedger}
              orders={orders}
              setOrders={setOrders}
              customers={customers}
              setCustomers={setCustomers}
              soundOn={soundOn}
            />
          </Suspense>
        )}

        {/* ============================================================== */}
        {/* TAB: SALMA HOUSEHOLD & PERSONAL EXPENSE MANAGER                */}
        {/* ============================================================== */}
        {activeTab === 'household' && (
          <div className="space-y-4">
            {ledgerNotice && (
              <div className={`p-3 rounded-2xl text-xs font-bold border flex items-center justify-between gap-2 ${
                ledgerNotice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-red-50 border-red-300 text-red-700'
              }`}>
                <span>{ledgerNotice.text}</span>
                <button type="button" onClick={() => setLedgerNotice(null)} className="text-current opacity-70 hover:opacity-100 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            <Suspense fallback={<div className="bg-white rounded-2xl border border-gray-200 p-6 text-center text-xs font-bold text-gray-500">লোড হচ্ছে...</div>}>
              <AdminHouseholdExpenseManager
                todayStr={todayStr}
                ledger={ledger}
                onAddHousehold={handleOpenAddHousehold}
                onEditHousehold={handleOpenEditHousehold}
                onDeleteHousehold={handleDeleteHousehold}
              />
            </Suspense>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 4: FINANCIAL REPORTS (দৈনিক, মাসিক ও বাৎসরিক রিপোর্ট)     */}
        {/* ============================================================== */}
        {activeTab === 'reports' && (
          <div className="space-y-4">
            
            <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
              <div>
                <h2 className="text-sm font-black text-gray-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-600" />
                  <span>আর্থিক হিসাব ও লাভ-ক্ষতি রিপোর্ট</span>
                </h2>
                <p className="text-[11px] text-gray-500">দৈনিক, মাসিক এবং বাৎসরিক রিপোর্ট বিশ্লেষণ করুন</p>
              </div>

              <div className="grid grid-cols-3 gap-1.5 bg-gray-100 p-1 rounded-xl">
                {(['daily', 'monthly', 'yearly'] as const).map(p => (
                  <button
                    key={p}
                    onClick={() => setReportPeriod(p)}
                    className={`text-xs py-1.5 rounded-lg font-bold transition cursor-pointer ${
                      reportPeriod === p ? 'bg-amber-500 text-white shadow-xs' : 'text-gray-700 hover:text-gray-900'
                    }`}
                  >
                    {p === 'daily' ? 'দৈনিক' : p === 'monthly' ? 'মাসিক' : 'বাৎসরিক'}
                  </button>
                ))}
              </div>

              {/* Dynamic Date / Month / Year Selector */}
              <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                {reportPeriod === 'daily' && (
                  <div className="flex items-center gap-1.5 flex-wrap w-full">
                    <button
                      type="button"
                      onClick={() => setReportDate(prev => shiftYMD(prev, -1))}
                      aria-label="আগের দিন"
                      className="p-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <DateInputDMY
                      aria-label="রিপোর্টের তারিখ"
                      value={reportDate}
                      onValueChange={(val) => val && setReportDate(val)}
                      wrapperClassName="flex-1 min-w-[140px]"
                      className="w-full py-1.5 px-3 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900"
                    />
                    <button
                      type="button"
                      onClick={() => setReportDate(prev => shiftYMD(prev, 1))}
                      aria-label="পরের দিন"
                      className="p-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    {reportDate !== todayStr && (
                      <button
                        type="button"
                        onClick={() => setReportDate(todayStr)}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                      >
                        আজকে
                      </button>
                    )}
                  </div>
                )}

                {reportPeriod === 'monthly' && (
                  <div className="flex items-center gap-1.5 flex-wrap w-full">
                    <button
                      type="button"
                      onClick={() => setReportMonth(prev => shiftYearMonth(prev, -1))}
                      aria-label="আগের মাস"
                      className="p-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <select
                      aria-label="মাস নির্বাচন করুন"
                      value={reportMonth.slice(5, 7)}
                      onChange={(e) => setReportMonth(`${reportMonth.slice(0, 4)}-${e.target.value}`)}
                      className="flex-1 min-w-[120px] py-2 px-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900 cursor-pointer"
                    >
                      {MONTH_OPTIONS_BN.map(m => (
                        <option key={m.value} value={m.value}>
                          {m.label} ({m.value})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="মাসিক রিপোর্টের বছর নির্বাচন করুন"
                      value={reportMonth.slice(0, 4)}
                      onChange={(e) => setReportMonth(`${e.target.value}-${reportMonth.slice(5, 7)}`)}
                      className="w-24 py-2 px-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900 cursor-pointer"
                    >
                      {availableReportYears.map(yr => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setReportMonth(prev => shiftYearMonth(prev, 1))}
                      aria-label="পরের মাস"
                      className="p-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    {reportMonth !== currentMonth && (
                      <button
                        type="button"
                        onClick={() => setReportMonth(currentMonth)}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                      >
                        চলতি মাস
                      </button>
                    )}
                  </div>
                )}

                {reportPeriod === 'yearly' && (
                  <div className="flex items-center gap-1.5 flex-wrap w-full">
                    <button
                      type="button"
                      onClick={() => setReportYear(prev => String((Number(prev) || Number(currentYear)) - 1))}
                      aria-label="আগের বছর"
                      className="p-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <select
                      aria-label="বাৎসরিক রিপোর্টের বছর নির্বাচন করুন"
                      value={reportYear}
                      onChange={(e) => setReportYear(e.target.value)}
                      className="flex-1 min-w-[140px] py-2 px-3 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900 cursor-pointer"
                    >
                      {availableReportYears.map(yr => (
                        <option key={yr} value={yr}>
                          {yr} সাল
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setReportYear(prev => String((Number(prev) || Number(currentYear)) + 1))}
                      aria-label="পরের বছর"
                      className="p-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    {reportYear !== currentYear && (
                      <button
                        type="button"
                        onClick={() => setReportYear(currentYear)}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                      >
                        চলতি বছর
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Summary KPI Cards for Selected Period */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 flex justify-between items-center">
                <div>
                  <span className="text-xs text-emerald-800 font-bold uppercase block">পিরিয়ডের মোট আয়</span>
                  <span className="text-[10px] text-emerald-900 font-medium">{periodReport.incomeCount} টি আয় ভাউচার</span>
                </div>
                <p className="text-xl font-black text-emerald-700 tabular-nums">৳ {repIncome}</p>
              </div>

              <div className="bg-red-50 border border-red-300 rounded-2xl p-4 flex justify-between items-center gap-2">
                <div>
                  <span className="text-xs text-red-800 font-bold uppercase block">পিরিয়ডের মোট ব্যয়</span>
                  <span className="text-[10px] text-red-900 font-medium block">{periodReport.expenseCount} টি ব্যয় ভাউচার</span>
                  <span className="text-[10px] text-rose-800 font-bold block mt-0.5 tabular-nums">
                    দোকান: ৳{repExpenseSplit.businessExpense} · সংসার খরচ: ৳{repExpenseSplit.householdExpense}
                  </span>
                </div>
                <p className="text-xl font-black text-red-600 shrink-0 tabular-nums">৳ {repExpense}</p>
              </div>

              <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 flex justify-between items-center gap-2">
                <div>
                  <span className="text-xs text-rose-900 font-bold uppercase block">পিরিয়ডের সংসার খরচ</span>
                  <span className="text-[10px] text-rose-800 font-medium block">
                    {repHouseholdStats.count} টি এন্ট্রি
                  </span>
                  <span className="text-[10px] text-rose-800 font-bold block mt-0.5 tabular-nums">
                    সালমা: ৳{repHouseholdStats.salma} · তানভীর: ৳{repHouseholdStats.tanvir}
                  </span>
                </div>
                <p className="text-xl font-black text-rose-700 shrink-0 tabular-nums">৳ {repHouseholdStats.total}</p>
              </div>

              <div className={`border rounded-2xl p-4 flex justify-between items-center gap-2 ${repProfit >= 0 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-red-100 border-red-400 text-red-900'}`}>
                <div>
                  <span className="text-xs font-bold uppercase block">নিট ব্যালেন্স (সংসার খরচসহ)</span>
                  <span className="text-[10px] font-semibold block">
                    দোকান নিট লাভ: ৳{repHouseholdStats.businessNetProfit} ({repProfit >= 0 ? '✓ প্রফিটেবল' : '⚠ ঘাটতি'})
                  </span>
                </div>
                <p className="text-xl font-black shrink-0 tabular-nums">৳ {repProfit}</p>
              </div>
            </div>

            {/* Month-by-Month Yearly Breakdown (Only in Yearly Report) */}
            {reportPeriod === 'yearly' && (
              <div className="bg-white p-4 sm:p-5 rounded-3xl border border-gray-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                  <div>
                    <h3 className="font-bold text-gray-900 text-sm">
                      {reportYear} সালের ১২ মাসের হিসাব
                    </h3>
                    <p className="text-[11px] text-gray-500">যেকোনো মাসে ক্লিক করে উক্ত মাসের বিস্তারিত রিপোর্ট দেখুন</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 text-[11px] font-bold text-gray-600 border-b border-gray-100">
                      <tr>
                        <th className="py-2 px-2.5">মাস</th>
                        <th className="py-2 px-2 text-right">আয়</th>
                        <th className="py-2 px-2 text-right">দোকান ব্যয়</th>
                        <th className="py-2 px-2 text-right text-rose-700">সংসার খরচ</th>
                        <th className="py-2 px-2.5 text-right">নিট</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {periodReport.monthlyBreakdown.map(row => {
                        const hasActivity = row.income > 0 || row.expense > 0;
                        return (
                          <tr key={row.ym} className={hasActivity ? 'bg-amber-50/30' : ''}>
                            <td className="py-2 px-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setReportMonth(row.ym);
                                  setReportPeriod('monthly');
                                }}
                                className="font-bold text-gray-800 hover:text-amber-700 hover:underline text-left cursor-pointer"
                              >
                                {row.monthLabelBn}
                              </button>
                            </td>
                            <td className="py-2 px-2 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                              ৳{row.income}
                            </td>
                            <td className="py-2 px-2 text-right font-bold text-red-600 tabular-nums whitespace-nowrap">
                              ৳{row.businessExpense}
                            </td>
                            <td className="py-2 px-2 text-right font-bold text-rose-700 tabular-nums whitespace-nowrap">
                              ৳{row.householdExpense}
                            </td>
                            <td className={`py-2 px-2.5 text-right font-black tabular-nums whitespace-nowrap ${row.netProfit >= 0 ? 'text-gray-900' : 'text-red-700'}`}>
                              ৳{row.netProfit}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-gray-50 border-t-2 border-gray-200 font-black text-gray-900">
                      <tr>
                        <td className="py-2.5 px-2.5">মোট ({reportYear})</td>
                        <td className="py-2.5 px-2 text-right text-emerald-700 tabular-nums whitespace-nowrap">৳{repIncome}</td>
                        <td className="py-2.5 px-2 text-right text-red-600 tabular-nums whitespace-nowrap">৳{periodReport.businessExpense}</td>
                        <td className="py-2.5 px-2 text-right text-rose-700 tabular-nums whitespace-nowrap">৳{periodReport.householdExpense}</td>
                        <td className={`py-2.5 px-2.5 text-right tabular-nums whitespace-nowrap ${repProfit >= 0 ? 'text-gray-900' : 'text-red-700'}`}>৳{repProfit}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {/* Dedicated Household Expense Report Section (সংসার খরচের বিস্তারিত রিপোর্ট) */}
            <AdminHouseholdReportSection
              report={periodReport}
              onAddHousehold={() => handleOpenAddHousehold()}
              onEditEntry={(entry) => handleOpenEditLedger(entry)}
              onDeleteEntry={(id) => handleDeleteLedger(id)}
            />

            {/* Printable Report Statement */}
            <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
              <div className="flex justify-between items-center border-b pb-3 gap-2">
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">
                    {periodReport.periodTitle}
                  </h3>
                  <p className="text-xs text-gray-500">সালমা ফুড কর্ণার অডিট স্টেটমেন্ট</p>
                </div>
                <button 
                  onClick={() => window.print()}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>প্রিন্ট রিপোর্ট</span>
                </button>
              </div>

              {reportEntries.length === 0 ? (
                <p className="text-center py-8 text-xs text-gray-400">এই সময়ের কোনো হিসাব এন্ট্রি নেই।</p>
              ) : (
                <div className="space-y-2">
                  {reportEntries.map(entry => {
                    const isHH = isAdminHouseholdEntry(entry);
                    const personLabel = entry.person === 'Tanvir' ? 'তানভীর' : 'সালমা';
                    return (
                    <div key={entry.id} className="flex justify-between items-center text-xs py-2 border-b border-gray-100 gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {isHH && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-pink-100 text-rose-800 shrink-0">
                              সংসার ({personLabel})
                            </span>
                          )}
                          <span className="font-bold text-gray-800 truncate">
                            {isHH && entry.householdCategory ? entry.householdCategory : entry.category}
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-400 block font-mono">
                          {formatDateDMY(entry.date)}
                          {entry.time ? ` • ${entry.time}` : ''} • {entry.voucherNo}{' '}
                          {entry.note ? `• ${entry.note}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`font-black ${entry.type === 'income' ? 'text-emerald-700' : isHH ? 'text-rose-700' : 'text-red-600'}`}>
                          {entry.type === 'income' ? '+' : '-'} ৳ {entry.amount}
                        </span>
                        <button
                          onClick={() => handleOpenEditLedger(entry)}
                          className="p-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer"
                          title="এডিট"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleDeleteLedger(entry.id)}
                          className="p-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer"
                          title="ডিলেট"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 5: LIVE ORDERS & 30% ADVANCE PAYMENT VERIFICATION          */}
        {/* ============================================================== */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
              <div>
                <h2 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
                  <Truck className="w-5 h-5 text-red-600" />
                  <span>লাইভ অর্ডার তালিকা ({orders.length} টি)</span>
                </h2>
                <p className="text-xs text-gray-500">৩০% অগ্রীম পেমেন্ট যাচাই, ট্রানজেকশন আইডি এবং ১ কি.মি. লোকাল ডেলিভারি তথ্য</p>
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none text-xs">
                {(['All', 'Placed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'] as const).map(st => (
                  <button
                    key={st}
                    onClick={() => setOrderFilter(st)}
                    className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition cursor-pointer ${
                      orderFilter === st ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {st === 'All' ? 'সব' : st === 'Placed' ? 'গৃহীত' : st === 'Preparing' ? 'রান্না হচ্ছে' : st === 'Out for Delivery' ? 'ডেলিভারিতে' : st === 'Delivered' ? 'সম্পন্ন' : 'বাতিল'}
                  </button>
                ))}
              </div>
            </div>

            {orderActionNotice && (
              <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{orderActionNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOrderActionNotice(null)}
                  className="text-emerald-700 hover:text-emerald-950 p-0.5 cursor-pointer"
                  aria-label="নোটিশ বন্ধ করুন"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Orders Cards */}
            {filteredOrders.length === 0 ? (
              <div className="bg-white p-12 rounded-3xl border border-gray-200 text-center text-gray-400 space-y-2">
                <Truck className="w-12 h-12 mx-auto opacity-30 text-gray-500" />
                <p className="text-sm font-bold">কোনো অর্ডার পাওয়া যায়নি।</p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map(order => (
                  <div key={order.id} className={`bg-white p-5 rounded-3xl border shadow-xs space-y-4 ${order.status === 'Cancelled' ? 'border-red-300 bg-red-50/20' : 'border-gray-200'}`}>
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-gray-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="bg-red-100 text-red-800 text-xs font-black px-2.5 py-0.5 rounded-lg">
                            {order.id}
                          </span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                            order.status === 'Cancelled'
                              ? 'bg-red-100 text-red-700 border-red-300'
                              : order.status === 'Delivered'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : order.status === 'Out for Delivery'
                                  ? 'bg-blue-100 text-blue-800 border-blue-300'
                                  : order.status === 'Preparing'
                                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                                    : 'bg-gray-100 text-gray-800 border-gray-300'
                          }`}>
                            {order.status === 'Cancelled'
                              ? '✗ বাতিলকৃত (Cancelled)'
                              : order.status === 'Delivered'
                                ? '✓ সম্পন্ন'
                                : order.status === 'Out for Delivery'
                                  ? 'ডেলিভারিতে'
                                  : order.status === 'Preparing'
                                    ? 'রান্না হচ্ছে'
                                    : 'গৃহীত'}
                          </span>
                          <span className="text-xs text-gray-500 font-mono">{formatDateDMY(order.date)} • {order.createdAt}</span>
                          {order.isFreeDeliveryWithin1km && (
                            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                              ১ কি.মি. লোকাল ডেলিভারি
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-gray-900 text-sm mt-1">{order.customerName} (📱 {order.phone})</h4>
                        <p className="text-xs text-gray-500 mt-0.5">📍 {order.address}</p>
                      </div>

                      <div className="text-left sm:text-right space-y-1">
                        <span className="text-base font-black text-gray-900">৳ {order.totalAmount}</span>
                        <div className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          অগ্রীম প্রাপ্তি: ৳ {order.advancePaid} ({order.advancePaymentMethod}) ✓
                        </div>
                        {order.dueAmount > 0 && (
                          <div className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                            বাকি বকেয়া: ৳ {order.dueAmount} (ডেলিভারিতে নগদ প্রদেয়)
                          </div>
                        )}
                        {order.transactionId && (
                          <p className="text-[10px] text-gray-400 font-mono">TrxID: {order.transactionId}</p>
                        )}
                      </div>
                    </div>

                    {/* Order Food Items List */}
                    <div className="bg-gray-50 p-3 rounded-2xl space-y-1">
                      <p className="text-[11px] font-bold text-gray-700 uppercase">খাবারের আইটেমসমূহ:</p>
                      {order.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between items-center text-xs">
                          <span>• {it.nameBn} × {it.quantity}</span>
                          <span className="font-bold">৳ {it.price * it.quantity}</span>
                        </div>
                      ))}
                    </div>

                    {/* Status Changer (Admin Only) & KOT Print */}
                    <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-3 space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <span className="text-xs font-black text-gray-800 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                          <span>স্ট্যাটাস পরিবর্তন (শুধুমাত্র এডমিন):</span>
                        </span>
                        <span className="text-[10px] text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full font-bold">
                          🔒 ইউজার অ্যাপে গ্রাহক শুধু দেখতে পাবেন
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(['Placed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'] as const).map(st => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleUpdateOrderStatus(order.id, st)}
                              className={`text-[11px] px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                                order.status === st 
                                  ? st === 'Cancelled'
                                    ? 'bg-red-600 text-white shadow-sm ring-2 ring-red-300'
                                    : 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-300' 
                                  : st === 'Cancelled'
                                    ? 'bg-red-50 border border-red-200 text-red-700 hover:bg-red-100'
                                    : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
                              }`}
                            >
                              {st === 'Placed' ? 'গৃহীত' : st === 'Preparing' ? 'রান্না হচ্ছে' : st === 'Out for Delivery' ? 'ডেলিভারিতে' : st === 'Delivered' ? 'সম্পন্ন' : 'বাতিল (Cancel)'}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button 
                            type="button"
                            onClick={() => handleOpenEditOrder(order)}
                            className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>এডিট</span>
                          </button>
                          <button 
                            type="button"
                            onClick={() => handleDeleteOrder(order.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ডিলেট</span>
                          </button>
                          <button 
                            type="button"
                            onClick={() => setSelectedReceiptOrder(order)}
                            className="bg-gray-800 hover:bg-black text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 shadow-xs transition cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>KOT প্রিন্ট</span>
                          </button>
                        </div>
                      </div>
                    </div>

                  </div>
                ))}
              </div>
            )}

          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 6: CUSTOMER DIRECTORY (পাসওয়ার্ড ছাড়া প্রোফাইল ডাটাবেজ)    */}
        {/* ============================================================== */}
        {activeTab === 'customers' && (
          <div className="space-y-4">
            
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
              <div>
                <h2 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-600" />
                  <span>গ্রাহক ডাটাবেজ ({Object.keys(customers).length} জন রেজিস্টার্ড)</span>
                </h2>
                <p className="text-xs text-gray-500">পাসওয়ার্ড ছাড়া শুধুমাত্র মোবাইল নম্বর দিয়ে যুক্ত সকল গ্রাহক প্রোফাইল</p>
              </div>

              <button 
                onClick={handleOpenAddCustomer}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ নতুন গ্রাহক যোগ</span>
              </button>
            </div>

            {Object.keys(customers).length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-gray-300 p-8 text-center text-gray-400 space-y-3">
                <Users className="w-12 h-12 mx-auto opacity-30 text-blue-600" />
                <div>
                  <h3 className="font-bold text-gray-800 text-sm">কোনো গ্রাহকের তথ্য নেই</h3>
                  <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
                    সকল ডেমো কাস্টমার ডাটা মুছে ফেলা হয়েছে। সরাসরি নতুন নিয়মিত কাস্টমার যুক্ত করতে নিচের বাটনে চাপ দিন।
                  </p>
                </div>
                <button 
                  onClick={handleOpenAddCustomer}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ নতুন গ্রাহক যোগ করুন</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {Object.values(customers).map(cust => {
                  const dueBal = getCustomerDueOrAdvanceBalance(cust.phone, cust.name);
                  return (
                    <div key={cust.phone} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-600 to-amber-500 text-white flex items-center justify-center font-black text-base shadow-sm shrink-0">
                            {cust.name.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-gray-900 text-sm truncate">{cust.name}</h4>
                              {/* Remaining Due or Advance Deposit Badge next to Customer Name */}
                              {dueBal.remainingDue > 0 ? (
                                <span className="bg-red-100 text-red-700 border border-red-300 text-[10px] font-black px-2 py-0.5 rounded-full">
                                  অবশিষ্ট বাকি: ৳{dueBal.remainingDue}
                                </span>
                              ) : dueBal.advanceDeposit > 0 ? (
                                <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black px-2 py-0.5 rounded-full">
                                  অগ্রীম জমা: ৳{dueBal.advanceDeposit}
                                </span>
                              ) : (
                                <span className="bg-gray-100 text-gray-600 border border-gray-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  অবশিষ্ট বাকি: ৳০
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 font-mono">
                              📱 {cust.phone} {cust.registeredAt ? `• নিবন্ধন: ${formatDateDMY(cust.registeredAt)}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditCustomer(cust)}
                            className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>এডিট</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(cust.phone, cust.name)}
                            className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>ডিলেট</span>
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-gray-600">📍 {cust.address}</p>

                      <div className="bg-amber-50 p-2.5 rounded-xl border border-amber-200 grid grid-cols-4 gap-2 items-center text-xs">
                        <div>
                          <span className="text-gray-500 text-[10px] block">লয়্যালটি পয়েন্ট</span>
                          <span className="font-black text-amber-700">🎁 {cust.loyaltyPoints} Pts</span>
                        </div>
                        <div>
                          <span className="text-gray-500 text-[10px] block">মোট অর্ডার</span>
                          <span className="font-black text-gray-800">{cust.totalOrders} টি</span>
                        </div>
                        <div>
                          <span className="text-gray-500 text-[10px] block">মোট খরচ</span>
                          <span className="font-black text-emerald-700">৳ {cust.totalSpent}</span>
                        </div>
                        <div>
                          <span className="text-gray-500 text-[10px] block">
                            {dueBal.advanceDeposit > 0 ? 'অগ্রীম জমা' : 'অবশিষ্ট বাকি'}
                          </span>
                          <span className={`font-black ${dueBal.remainingDue > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                            ৳ {dueBal.advanceDeposit > 0 ? dueBal.advanceDeposit : dueBal.remainingDue}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 7: BULK SMS MARKETING                                      */}
        {/* ============================================================== */}
        {activeTab === 'marketing' && (
          <Suspense fallback={<div className="bg-white rounded-2xl border border-gray-200 p-6 text-center text-xs font-bold text-gray-500">লোড হচ্ছে...</div>}>
            <SmsMarketingPanel 
              customers={customers}
              soundOn={soundOn}
              activeOffer={activeOffer}
              onOfferUpdate={setActiveOffer}
            />
          </Suspense>
        )}

        {/* ============================================================== */}
        {/* TAB 8: SHOP LOCATION & 1 KM FREE DELIVERY ZONE SETTINGS       */}
        {/* ============================================================== */}
        {activeTab === 'location' && (
          <Suspense fallback={<div className="bg-white rounded-2xl border border-gray-200 p-6 text-center text-xs font-bold text-gray-500">লোড হচ্ছে...</div>}>
            <ShopLocationManager 
              soundOn={soundOn}
            />
          </Suspense>
        )}

      </main>

      {/* ============================================================== */}
      {/* PERSISTENT MOBILE BOTTOM NAVIGATION BAR (Always Visible)        */}
      {/* ============================================================== */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-[430px] mx-auto bg-white/95 backdrop-blur border-t border-gray-200 z-40 px-2 py-1.5 flex justify-around items-center shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
        {[
          { id: 'dashboard', label: 'হোম', icon: TrendingUp },
          { id: 'menu', label: 'মেনু', icon: Utensils },
          { id: 'orders', label: 'অর্ডার', icon: Truck, badge: countActiveOrders(orders) },
          { id: 'ledger', label: 'POS হিসাব', icon: BarChart2 },
          { id: 'location', label: 'লোকেশন', icon: MapPin }
        ].map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as any)}
              className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition cursor-pointer relative ${
                isActive ? 'text-red-700 font-black bg-red-50/80' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] mt-0.5">{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute -top-0.5 right-1 bg-red-600 text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ============================================================== */}
      {/* MODAL: ADD / EDIT FOOD ITEM (Mobile Bottom Sheet)              */}
      {/* ============================================================== */}
      {foodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-t-3xl p-5 max-w-[430px] w-full shadow-2xl max-h-[90vh] overflow-y-auto space-y-4 border-t border-amber-200">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-black text-gray-900 text-base flex items-center gap-2">
                <Utensils className="w-5 h-5 text-red-600" />
                <span>{editingFoodId ? 'খাবার তথ্য এডিট করুন' : '+ নতুন খাবার সংযোজন করুন'}</span>
              </h3>
              <button onClick={() => setFoodModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFood} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">খাবারের বাংলা নাম *</label>
                <input 
                  type="text"
                  placeholder="যেমন: স্পেশাল বিফ তেহারি"
                  value={foodForm.nameBn}
                  onChange={(e) => setFoodForm({ ...foodForm, nameBn: e.target.value })}
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs font-bold"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">ইংরেজি নাম</label>
                <input 
                  type="text"
                  placeholder="e.g. Special Beef Tehari"
                  value={foodForm.nameEn}
                  onChange={(e) => setFoodForm({ ...foodForm, nameEn: e.target.value })}
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">ক্যাটাগরি</label>
                  <select
                    value={foodForm.category}
                    onChange={(e) => {
                      const val = e.target.value as any;
                      setFoodForm({ 
                        ...foodForm, 
                        category: val,
                        isBundle: val === 'combo' ? true : foodForm.isBundle
                      });
                    }}
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs bg-white font-bold"
                  >
                    {menuCategories.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {cat.icon ? `${cat.icon} ` : ''}{cat.nameBn} ({cat.nameEn})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">বিক্রয় মূল্য (৳) *</label>
                  <AmountCalcInput
                    min={1}
                    placeholder="৳ 250"
                    value={foodForm.price}
                    onValueChange={(val) => setFoodForm({ ...foodForm, price: val })}
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs font-black text-red-600"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">আসল রেগুলার মূল্য (৳, ঐচ্ছিক)</label>
                <AmountCalcInput
                  min={0}
                  placeholder="যেমন: 300"
                  value={foodForm.originalPrice}
                  onValueChange={(val) => setFoodForm({ ...foodForm, originalPrice: val })}
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs text-gray-600"
                />
              </div>

              {/* CPANEL FOOD IMAGE UPLOAD & PREVIEW BOX */}
              <div className="bg-emerald-50/70 border border-emerald-300 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-black text-emerald-950 text-xs flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-emerald-700" />
                    <span>খাবারের ছবি আপলোড (সরাসরি cPanel সার্ভারে সেভ হবে)</span>
                  </label>
                  <span className="bg-emerald-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
                    cPanel Storage
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  {/* Live Image Preview */}
                  <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-emerald-300 bg-white shrink-0 shadow-xs flex items-center justify-center">
                    {foodForm.image ? (
                      <img src={foodForm.image} alt="Food Preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-7 h-7 text-gray-300" />
                    )}
                  </div>

                  {/* Upload Button & Info */}
                  <div className="flex-1 space-y-1.5">
                    <label className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{isUploadingFoodImg ? 'cPanel সার্ভারে আপলোড হচ্ছে...' : '📤 গ্যালারি / ফোন থেকে ছবি আপলোড করুন'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFoodModalImageUpload}
                        className="hidden"
                        disabled={isUploadingFoodImg}
                      />
                    </label>
                    <p className="text-[10px] text-gray-600 leading-tight">
                      আপলোড করা ছবি অটোমেটিক অপ্টিমাইজ হয়ে আপনার cPanel-এর <code className="font-mono bg-white px-1 rounded">uploads/</code> ফোল্ডার ও MySQL ডাটাবেসে স্থায়ীভাবে সেভ থাকবে।
                    </p>
                  </div>
                </div>

                {uploadImgMsg && (
                  <div className={`p-2 rounded-xl text-[11px] font-bold flex items-center gap-1.5 ${
                    uploadImgMsg.type === 'ok'
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-red-100 text-red-700 border border-red-300'
                  }`}>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{uploadImgMsg.text}</span>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-gray-600 text-[10px] mb-1">অথবা সরাসরি ছবির লিংক (URL) দিন:</label>
                  <input 
                    type="text"
                    placeholder="uploads/food_...jpg বা https://..."
                    value={foodForm.image}
                    onChange={(e) => setFoodForm({ ...foodForm, image: e.target.value })}
                    className="w-full border border-emerald-200 bg-white rounded-xl p-2 text-xs font-mono"
                  />
                </div>
              </div>

              {/* BUNDLE / COMBO OFFER BUILDER */}
              <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100/60 border border-amber-300 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-black text-amber-950 cursor-pointer text-xs">
                    <input 
                      type="checkbox"
                      checked={foodForm.isBundle || foodForm.category === 'combo'}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setFoodForm(prev => ({
                          ...prev,
                          isBundle: checked,
                          category: checked ? 'combo' : (prev.category === 'combo' ? 'popular' : prev.category)
                        }));
                      }}
                      className="w-4 h-4 text-red-600 rounded cursor-pointer"
                    />
                    <span>🎁 এটি কি একটি কম্বো / বান্ডেল অফার? (২ বা ততোধিক খাবার)</span>
                  </label>
                  {(foodForm.isBundle || foodForm.category === 'combo') && (
                    <span className="bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-2xs">
                      বান্ডেল মোড সক্রিয়
                    </span>
                  )}
                </div>

                {(foodForm.isBundle || foodForm.category === 'combo') && (
                  <div className="space-y-2.5 pt-1 border-t border-amber-200">
                    <p className="text-[11px] text-amber-900 leading-tight">
                      যে খাবারগুলো একসাথে দিয়ে বান্ডেল করছেন সেগুলো নিচে লিখুন:
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block font-bold text-gray-700 text-[11px] mb-0.5">খাবার ১ (প্রথম আইটেম) *</label>
                        <input 
                          type="text"
                          placeholder="যেমন: স্পেশাল কাচ্চি বিরিয়ানি (১ প্লেট)"
                          value={foodForm.bundleItem1}
                          onChange={(e) => setFoodForm({ ...foodForm, bundleItem1: e.target.value })}
                          className="w-full border border-amber-300 bg-white rounded-xl p-2 text-xs font-semibold focus:outline-none focus:border-red-500"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-gray-700 text-[11px] mb-0.5">খাবার ২ (দ্বিতীয় আইটেম) *</label>
                        <input 
                          type="text"
                          placeholder="যেমন: শাহী বোরহানি (২৫০ মি.লি.)"
                          value={foodForm.bundleItem2}
                          onChange={(e) => setFoodForm({ ...foodForm, bundleItem2: e.target.value })}
                          className="w-full border border-amber-300 bg-white rounded-xl p-2 text-xs font-semibold focus:outline-none focus:border-red-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 text-[11px] mb-0.5">খাবার ৩ (ঐচ্ছিক তৃতীয় আইটেম)</label>
                      <input 
                        type="text"
                        placeholder="যেমন: ১টি জালি কাবাব বা ফিরনি"
                        value={foodForm.bundleItem3}
                        onChange={(e) => setFoodForm({ ...foodForm, bundleItem3: e.target.value })}
                        className="w-full border border-amber-300 bg-white rounded-xl p-2 text-xs focus:outline-none focus:border-red-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 bg-white/70 p-2 rounded-xl border border-amber-200">
                      <button
                        type="button"
                        onClick={handleAutoGenerateBundleInfo}
                        className="bg-amber-500 hover:bg-amber-600 text-amber-950 font-bold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-2xs"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-950" />
                        <span>⚡ নাম ও বিবরণ অটো তৈরি করুন</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-gray-700">ছাড়/সাশ্রয় (৳):</span>
                        <div className="w-24">
                          <AmountCalcInput
                            min={0}
                            placeholder="যেমন: 50"
                            value={foodForm.bundleSavings}
                            onValueChange={(val) => setFoodForm({ ...foodForm, bundleSavings: val })}
                            className="w-full border border-amber-300 bg-white rounded-xl p-1.5 text-xs font-black text-emerald-700 text-center"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">খাবারের বর্ণনা (বাংলা)</label>
                <textarea 
                  rows={2}
                  value={foodForm.descriptionBn}
                  onChange={(e) => setFoodForm({ ...foodForm, descriptionBn: e.target.value })}
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs"
                  placeholder="খাবারের স্বাদ, উপকরণ ও স্পেশালিটি লিখুন..."
                />
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-1.5 font-bold text-gray-700 cursor-pointer">
                  <input 
                    type="checkbox"
                    checked={foodForm.isVeg}
                    onChange={(e) => setFoodForm({ ...foodForm, isVeg: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>ভেজিটেরিয়ান খাবার</span>
                </label>
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button 
                  type="button"
                  onClick={() => setFoodModalOpen(false)}
                  className="border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold px-4 py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  বাতিল
                </button>
                <button 
                  type="submit"
                  className="bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs shadow transition active:scale-95 cursor-pointer"
                >
                  {editingFoodId ? 'সংরক্ষণ করুন' : 'মেনুতে যোগ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: CATEGORY MANAGER (ADD, EDIT, DELETE CATEGORIES)         */}
      {/* ============================================================== */}
      {isCategoryModalOpen && (
        <Suspense fallback={null}>
          <CategoryManagerModal
            isOpen={isCategoryModalOpen}
            onClose={() => setIsCategoryModalOpen(false)}
            categories={menuCategories}
            menuItems={menuItems}
            onSaveCategories={handleSaveCategories}
          />
        </Suspense>
      )}

      {/* ============================================================== */}
      {/* MODAL: KOT / ORDER RECEIPT PRINT MODAL                          */}
      {/* ============================================================== */}
      {selectedReceiptOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4 border border-gray-200">
            <div className="text-center space-y-1 border-b pb-3">
              <h3 className="font-black text-gray-900 text-base">সালমা ফুড কর্ণার, গাজীপুর</h3>
              <p className="text-[10px] text-gray-500">চান্দনা চৌরাস্তা (জয়দেবপুর রোড মোড়), গাজীপুর-১৭০০ | 📱 01712-345678</p>
              <p className="text-xs font-bold text-red-600 font-mono mt-1">অর্ডার #{selectedReceiptOrder.id}</p>
            </div>

            <div className="text-xs space-y-1">
              <p><b>গ্রাহক:</b> {selectedReceiptOrder.customerName} ({selectedReceiptOrder.phone})</p>
              <p><b>ঠিকানা:</b> {selectedReceiptOrder.address}</p>
              <p><b>তারিখ ও সময়:</b> <span className="font-mono">{formatDateDMY(selectedReceiptOrder.date)}</span> {selectedReceiptOrder.createdAt}</p>
              {selectedReceiptOrder.isFreeDeliveryWithin1km && (
                <p className="text-emerald-700 font-bold">✓ ১ কি.মি. লোকাল সার্ভিস জোন</p>
              )}
            </div>

            <div className="border-t border-b py-2 space-y-1 text-xs">
              {selectedReceiptOrder.items.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>{it.nameBn} × {it.quantity}</span>
                  <span className="font-bold">৳ {it.price * it.quantity}</span>
                </div>
              ))}
            </div>

            <div className="text-xs space-y-1 font-bold">
              <div className="flex justify-between">
                <span>সর্বমোট বিল:</span>
                <span>৳ {selectedReceiptOrder.totalAmount}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>অগ্রীম প্রাপ্তি:</span>
                <span>৳ {selectedReceiptOrder.advancePaid} ({selectedReceiptOrder.advancePaymentMethod})</span>
              </div>
              {selectedReceiptOrder.dueAmount > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>বাকি বকেয়া (নগদ প্রদেয়):</span>
                  <span>৳ {selectedReceiptOrder.dueAmount}</span>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button 
                onClick={() => setSelectedReceiptOrder(null)}
                className="flex-1 border border-gray-300 py-2 rounded-xl text-xs font-bold hover:bg-gray-100"
              >
                বন্ধ করুন
              </button>
              <button 
                onClick={() => window.print()}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2 rounded-xl text-xs font-bold shadow flex items-center justify-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>প্রিন্ট করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: ADD / EDIT CUSTOMER MODAL                               */}
      {/* ============================================================== */}
      {customerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4 border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                <Users className="w-4 h-4 text-blue-600" />
                <span>{editingCustOriginalPhone ? '✏️ গ্রাহক প্রোফাইল এডিট করুন' : '+ নতুন গ্রাহক প্রোফাইল যোগ করুন'}</span>
              </h3>
              <button onClick={() => setCustomerModalOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCustomer} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">গ্রাহকের নাম *</label>
                <input 
                  type="text"
                  placeholder="যেমন: মো: আরিফুল ইসলাম"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs font-bold"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">মোবাইল নম্বর * (১১ ডিজিট, +88 ছাড়া)</label>
                <input 
                  type="tel"
                  maxLength={11}
                  placeholder="01712345678"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(normalizeBdPhone(e.target.value))}
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">ঠিকানা / এলাকা (গাজীপুর)</label>
                <input 
                  type="text"
                  placeholder="যেমন: চান্দনা চৌরাস্তা, ভোগড়া বাইপাস, গাজীপুর"
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-gray-700 text-[10px] mb-1">লয়্যালটি পয়েন্ট</label>
                  <input 
                    type="number"
                    min="0"
                    value={newCustPoints}
                    onChange={(e) => setNewCustPoints(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-bold text-amber-700"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 text-[10px] mb-1">মোট অর্ডার</label>
                  <input 
                    type="number"
                    min="0"
                    value={newCustOrders}
                    onChange={(e) => setNewCustOrders(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 text-[10px] mb-1">মোট খরচ (৳)</label>
                  <AmountCalcInput
                    min={0}
                    value={newCustSpent}
                    onValueChange={setNewCustSpent}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-bold text-emerald-700"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t">
                <button 
                  type="button"
                  onClick={() => setCustomerModalOpen(false)}
                  className="flex-1 border border-gray-300 py-2.5 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  বাতিল
                </button>
                <button 
                  type="submit"
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-xs font-bold shadow transition active:scale-95 cursor-pointer"
                >
                  {editingCustOriginalPhone ? 'আপডেট সংরক্ষণ করুন' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: EDIT ORDER MODAL                                        */}
      {/* ============================================================== */}
      {orderEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-5 max-w-md w-full shadow-2xl space-y-4 border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-black text-gray-900 text-sm flex items-center gap-1.5">
                <Edit3 className="w-4 h-4 text-amber-600" />
                <span>✏️ অর্ডার #{editingOrderId} এডিট করুন</span>
              </h3>
              <button onClick={() => setOrderEditModalOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditOrder} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">গ্রাহকের নাম *</label>
                  <input
                    type="text"
                    required
                    value={orderEditForm.customerName}
                    onChange={(e) => setOrderEditForm({ ...orderEditForm, customerName: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">মোবাইল নম্বর * (+88 ছাড়া)</label>
                  <input
                    type="tel"
                    maxLength={11}
                    required
                    value={orderEditForm.phone}
                    onChange={(e) => setOrderEditForm({ ...orderEditForm, phone: normalizeBdPhone(e.target.value) })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">ডেলিভারি ঠিকানা *</label>
                <textarea
                  rows={2}
                  required
                  value={orderEditForm.address}
                  onChange={(e) => setOrderEditForm({ ...orderEditForm, address: e.target.value })}
                  className="w-full border border-gray-300 rounded-xl p-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">মোট বিল (৳)</label>
                  <AmountCalcInput
                    min={0}
                    required
                    value={orderEditForm.totalAmount}
                    onValueChange={(val) => {
                      const tot = parseAmountValue(val);
                      const adv = parseAmountValue(orderEditForm.advancePaid);
                      setOrderEditForm({
                        ...orderEditForm,
                        totalAmount: val,
                        dueAmount: String(Math.max(0, tot - adv))
                      });
                    }}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-black text-gray-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">অগ্রীম জমা (৳)</label>
                  <AmountCalcInput
                    min={0}
                    required
                    value={orderEditForm.advancePaid}
                    onValueChange={(val) => {
                      const tot = parseAmountValue(orderEditForm.totalAmount);
                      const adv = parseAmountValue(val);
                      setOrderEditForm({
                        ...orderEditForm,
                        advancePaid: val,
                        dueAmount: String(Math.max(0, tot - adv))
                      });
                    }}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-black text-emerald-700"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">বাকি বকেয়া (৳)</label>
                  <AmountCalcInput
                    min={0}
                    required
                    value={orderEditForm.dueAmount}
                    onValueChange={(val) => setOrderEditForm({ ...orderEditForm, dueAmount: val })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-black text-red-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">পেমেন্ট মেথড</label>
                  <select
                    value={orderEditForm.advancePaymentMethod}
                    onChange={(e) => setOrderEditForm({ ...orderEditForm, advancePaymentMethod: e.target.value as any })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs bg-white font-bold"
                  >
                    <option value="bKash">বিকাশ (bKash)</option>
                    <option value="Nagad">নগদ (Nagad)</option>
                    <option value="Card">কার্ড / ক্যাশ (Card/Cash)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">ট্রানজেকশন আইডি</label>
                  <input
                    type="text"
                    value={orderEditForm.transactionId}
                    onChange={(e) => setOrderEditForm({ ...orderEditForm, transactionId: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">অর্ডার স্ট্যাটাস</label>
                <select
                  value={orderEditForm.status}
                  onChange={(e) => setOrderEditForm({ ...orderEditForm, status: e.target.value as any })}
                  className="w-full border border-gray-300 rounded-xl p-2 text-xs bg-white font-bold text-emerald-800"
                >
                  <option value="Placed">গৃহীত (Placed)</option>
                  <option value="Preparing">রান্না হচ্ছে (Preparing)</option>
                  <option value="Out for Delivery">ডেলিভারিতে (Out for Delivery)</option>
                  <option value="Delivered">সম্পন্ন (Delivered)</option>
                  <option value="Cancelled">বাতিলকৃত (Cancelled)</option>
                </select>
              </div>

              <div className="flex gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setOrderEditModalOpen(false)}
                  className="flex-1 border border-gray-300 py-2.5 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl text-xs font-bold shadow transition active:scale-95 cursor-pointer"
                >
                  অর্ডার আপডেট করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: EDIT POS LEDGER ENTRY MODAL                             */}
      {/* ============================================================== */}
      {ledgerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl space-y-4 border border-gray-200">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-black text-gray-900 text-sm flex items-center gap-1.5">
                <BarChart2 className="w-4 h-4 text-emerald-700" />
                <span>✏️ হিসাব খতিয়ান এন্ট্রি এডিট করুন</span>
              </h3>
              <button onClick={() => setLedgerModalOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditLedger} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">হিসাবের ধরন</label>
                  <select
                    value={ledgerEditForm.type}
                    onChange={(e) => setLedgerEditForm({ ...ledgerEditForm, type: e.target.value as any })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs bg-white font-bold"
                  >
                    <option value="income">আয় (Income)</option>
                    <option value="expense">ব্যয় (Expense)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">ভাউচার নম্বর</label>
                  <input
                    type="text"
                    value={ledgerEditForm.voucherNo}
                    onChange={(e) => setLedgerEditForm({ ...ledgerEditForm, voucherNo: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">ক্যাটাগরি / খাত *</label>
                <input
                  type="text"
                  required
                  value={ledgerEditForm.category}
                  onChange={(e) => setLedgerEditForm({ ...ledgerEditForm, category: e.target.value })}
                  className="w-full border border-gray-300 rounded-xl p-2 text-xs font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">টাকার পরিমাণ (৳) *</label>
                  <AmountCalcInput
                    min={1}
                    required
                    value={ledgerEditForm.amount}
                    onValueChange={(val) => setLedgerEditForm({ ...ledgerEditForm, amount: val })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs font-black text-emerald-700"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">পেমেন্ট মেথড</label>
                  <select
                    value={ledgerEditForm.paymentMethod}
                    onChange={(e) => setLedgerEditForm({ ...ledgerEditForm, paymentMethod: e.target.value as any })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs bg-white font-bold"
                  >
                    <option value="Cash">ক্যাশ (Cash)</option>
                    <option value="bKash">বিকাশ (bKash)</option>
                    <option value="Nagad">নগদ (Nagad)</option>
                    <option value="Bank">ব্যাংক (Bank)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">তারিখ</label>
                  <DateInputDMY
                    value={ledgerEditForm.date}
                    onValueChange={(val) => setLedgerEditForm({ ...ledgerEditForm, date: val })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">নোট / বিবরণ</label>
                  <input
                    type="text"
                    value={ledgerEditForm.note}
                    onChange={(e) => setLedgerEditForm({ ...ledgerEditForm, note: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setLedgerModalOpen(false)}
                  className="flex-1 border border-gray-300 py-2.5 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl text-xs font-bold shadow transition active:scale-95 cursor-pointer"
                >
                  আপডেট সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: ADD / EDIT SALMA HOUSEHOLD EXPENSE MODAL                */}
      {/* ============================================================== */}
      {householdModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl space-y-4 border border-rose-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-black text-gray-900 text-sm flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-rose-600" />
                <span>{editingHouseholdId ? '✏️ সংসার খরচ এডিট করুন' : '+ নতুন সংসার খরচ যোগ করুন'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setHouseholdModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHousehold} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">খরচের খাত *</label>
                <select
                  aria-label="খরচের খাত নির্বাচন করুন"
                  value={householdForm.householdCategory}
                  onChange={(e) =>
                    setHouseholdForm({ ...householdForm, householdCategory: e.target.value })
                  }
                  className="w-full border border-gray-300 rounded-xl p-2 text-xs bg-white font-bold"
                >
                  {ADMIN_HOUSEHOLD_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">টাকার পরিমাণ (৳) *</label>
                  <AmountCalcInput
                    min={1}
                    required
                    placeholder="যেমন: 500"
                    value={householdForm.amount}
                    onValueChange={(val) => setHouseholdForm({ ...householdForm, amount: val })}
                    className="w-full border border-rose-300 rounded-xl p-2 text-xs font-black text-rose-700"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">পেমেন্ট মেথড</label>
                  <select
                    aria-label="পেমেন্ট মেথড"
                    value={householdForm.paymentMethod}
                    onChange={(e) =>
                      setHouseholdForm({
                        ...householdForm,
                        paymentMethod: e.target.value as LedgerEntry['paymentMethod']
                      })
                    }
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs bg-white font-bold"
                  >
                    <option value="Cash">ক্যাশ (Cash)</option>
                    <option value="bKash">বিকাশ (bKash)</option>
                    <option value="Nagad">নগদ (Nagad)</option>
                    <option value="Bank">ব্যাংক (Bank)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">তারিখ</label>
                  <DateInputDMY
                    value={householdForm.date}
                    onValueChange={(val) => setHouseholdForm({ ...householdForm, date: val })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">বিবরণ / নোট</label>
                  <input
                    type="text"
                    placeholder="যেমন: কাঁচা বাজার, মাছ..."
                    value={householdForm.note}
                    onChange={(e) => setHouseholdForm({ ...householdForm, note: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl p-2 text-xs"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">
                এই খরচ সংরক্ষণ করলে নিট ক্যাশ থেকে ৳{' '}
                <span className="font-black tabular-nums">
                  {parseAmountValue(householdForm.amount || '0').toLocaleString('en-US')}
                </span>{' '}
                সমন্বয় হবে।
              </div>

              <div className="flex gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setHouseholdModalOpen(false)}
                  className="flex-1 border border-gray-300 py-2.5 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl text-xs font-bold shadow transition active:scale-95 cursor-pointer"
                >
                  {editingHouseholdId ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* IN-APP ORDER DELETE / CANCEL CONFIRMATION MODAL                */}
      {/* ============================================================== */}
      {orderActionConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-[380px] w-full p-5 shadow-2xl border border-red-200 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm text-gray-900">
                  {orderActionConfirm.type === 'delete'
                    ? `অর্ডার #${orderActionConfirm.order.id} ডিলেট করবেন?`
                    : `অর্ডার #${orderActionConfirm.order.id} বাতিল করবেন?`}
                </h3>
                <p className="text-[11px] text-gray-500">
                  গ্রাহক: {orderActionConfirm.order.customerName} ({orderActionConfirm.order.phone})
                </p>
              </div>
            </div>

            <p className="text-xs text-gray-700 bg-amber-50 border border-amber-200 rounded-2xl p-3 leading-relaxed">
              {orderActionConfirm.type === 'delete'
                ? 'অর্ডারটি স্থায়ীভাবে ডাটাবেজ থেকে মুছে যাবে। তবে গ্রাহকের প্রোফাইল ও মোবাইল নম্বর ডাটাবেজে সংরক্ষিত থাকবে।'
                : 'অর্ডারটির স্ট্যাটাস বাতিল (Cancelled) হিসেবে সংরক্ষিত হবে এবং গ্রাহকের প্রোফাইল সুরক্ষিত থাকবে।'}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOrderActionConfirm(null)}
                className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold py-2.5 rounded-xl text-xs cursor-pointer transition"
              >
                না, থাকুক
              </button>
              <button
                type="button"
                onClick={executeConfirmedOrderAction}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-xl text-xs shadow cursor-pointer transition"
              >
                {orderActionConfirm.type === 'delete' ? 'হ্যাঁ, ডিলেট করুন' : 'হ্যাঁ, বাতিল করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
