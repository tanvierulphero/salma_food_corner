import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  CheckCircle2,
  Contact,
  LayoutDashboard,
  Lock,
  LogOut,
  Monitor,
  Package,
  PiggyBank,
  Receipt,
  Unlock,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { saveToCpanelDb } from './utils/sqlSync';
import { isSoundEnabled, playAddToCartSound, setSoundEnabled } from './utils/audioFeedback';
import { AmountCalcInput } from './components/AmountCalcInput';
import { DateInputDMY } from './components/DateInputDMY';
import { getCurrentTime12h } from './utils/dateFormatter';
import { parseAmountValue } from './utils/mathInput';
import {
  DEFAULT_SAVINGS_FUNDS,
  DEFAULT_TOOL_NAMES,
  HOUSEHOLD_CATEGORIES,
  INVENTORY_CATEGORIES,
  RECHARGE_COMMISSION_TYPES,
  SHOP_SERVICE_TYPES,
  MOBILE_OPERATORS,
  isHouseholdTx,
  addCustomerBakiEntry,
  applyLoanRepayment,
  buildTopSellerStockReminders,
  calculateSavingsByFund,
  calculateDocumentComputerSummary,
  canDeleteInventoryItem,
  createBakiCustomer,
  createSeedSavingsFunds,
  deductInventoryStock,
  deleteCustomerBakiEntry,
  hasInventoryItemSales,
  normalizeCustomerBakiRecords,
  recordBakiSaleForCustomer,
  removeCustomerBakiIncomeTransactions,
  stripDocumentComputerDemoData,
  syncCustomerBakiIncomeTransactions,
  updateBakiCustomerProfile,
  updateCustomerBakiEntry,
  validateLossInput,
  addDocumentComputerTool,
  deleteDocumentComputerTool,
  normalizeDocumentComputerTools,
  resolveDocumentComputerTxTitle,
  type BakiDueSource,
  type BakiRecord,
  type InventoryCategory,
  type InventoryItem,
  type LoanInstallmentType,
  type LoanLenderType,
  type LoanRecord,
  type LossRecord,
  type RechargeCommissionType,
  type SavingsAction,
  type SavingsFundItem,
  type SavingsRecord,
  type ShopServiceType,
  type TopSellerReminderSeverity,
  type DocumentComputerTx,
  type DocumentComputerTxKind,
  type DocumentComputerToolItem,
} from './utils/documentComputerLedger';
import { DocumentComputerDashboardTab } from './components/documentComputer/DocumentComputerDashboardTab';
import { StockReminderCenter } from './components/documentComputer/StockReminderCenter';
import { ShopQrModal } from './components/documentComputer/ShopQrModal';
import { SmsVerifyModal } from './components/documentComputer/SmsVerifyModal';
import {
  applyPurchaseDuePayment,
  applyPurchaseToInventory,
  createPurchaseRecord,
  type PurchaseRecord,
} from './utils/documentComputerPurchase';
import {
  DEFAULT_INVOICE_SHOP_SETTINGS,
  applyInvoiceDuePayment,
  createSalesInvoiceRecord,
  deductInvoiceItemsFromInventory,
  type InvoicePaperSize,
  type InvoiceRotation,
  type InvoiceShopSettings,
  type SalesInvoiceRecord,
} from './utils/documentComputerInvoice';
import type { CustomerEntryInput } from './components/documentComputer/DocumentComputerBakiLoanTab';
import type { PurchaseFormSubmitPayload } from './components/documentComputer/DocumentComputerPurchaseModal';
import type { SalesInvoiceSubmitPayload } from './components/documentComputer/DocumentComputerSalesInvoiceModal';
import type { CustomerFormPayload } from './components/documentComputer/DocumentComputerCustomerModal';
import {
  buildUnifiedCustomerList,
  mergeSyncedPrintCustomers,
  parseBulkCustomersInput,
  saveManualCustomer,
  type CustomerCategory,
  type CustomerTag,
  type DocumentComputerCustomer,
  type PrintPortalCustomer,
  type PromotionCampaignLog,
  type UnifiedCustomerRecord,
} from './utils/documentComputerCustomers';
import {
  fetchPrintPortalCustomers,
  savePrintSyncTokenAndFetch,
} from './utils/printCustomerSync';

const DocumentComputerLedgerTab = lazy(() =>
  import('./components/documentComputer/DocumentComputerLedgerTab').then((m) => ({ default: m.DocumentComputerLedgerTab }))
);
const DocumentComputerInventoryTab = lazy(() =>
  import('./components/documentComputer/DocumentComputerInventoryTab').then((m) => ({ default: m.DocumentComputerInventoryTab }))
);
const DocumentComputerBakiLoanTab = lazy(() =>
  import('./components/documentComputer/DocumentComputerBakiLoanTab').then((m) => ({ default: m.DocumentComputerBakiLoanTab }))
);
const DocumentComputerSavingsTab = lazy(() =>
  import('./components/documentComputer/DocumentComputerSavingsTab').then((m) => ({ default: m.DocumentComputerSavingsTab }))
);
const DocumentComputerLossTab = lazy(() =>
  import('./components/documentComputer/DocumentComputerLossTab').then((m) => ({ default: m.DocumentComputerLossTab }))
);
const DocumentComputerReportsTab = lazy(() =>
  import('./components/documentComputer/DocumentComputerReportsTab').then((m) => ({ default: m.DocumentComputerReportsTab }))
);
const DocumentComputerToolsTab = lazy(() =>
  import('./components/documentComputer/DocumentComputerToolsTab').then((m) => ({ default: m.DocumentComputerToolsTab }))
);
const DocumentComputerHouseholdTab = lazy(() =>
  import('./components/documentComputer/DocumentComputerHouseholdTab').then((m) => ({
    default: m.DocumentComputerHouseholdTab,
  }))
);
const DocumentComputerCustomersTab = lazy(() =>
  import('./components/documentComputer/DocumentComputerCustomersTab').then((m) => ({
    default: m.DocumentComputerCustomersTab,
  }))
);

const DOCUMENT_COMPUTER_AUTH_KEY = 'document_computer_auth';
const DOCUMENT_COMPUTER_INVENTORY_KEY = 'document_computer_inventory';
const DOCUMENT_COMPUTER_TX_KEY = 'document_computer_transactions';
const DOCUMENT_COMPUTER_BAKI_KEY = 'document_computer_baki';
const DOCUMENT_COMPUTER_LOANS_KEY = 'document_computer_loans';
const DOCUMENT_COMPUTER_SAVINGS_KEY = 'document_computer_savings';
const DOCUMENT_COMPUTER_SAVINGS_FUNDS_KEY = 'document_computer_savings_funds';
const DOCUMENT_COMPUTER_LOSSES_KEY = 'document_computer_losses';
const DOCUMENT_COMPUTER_TOOLS_KEY = 'document_computer_tools';
const DOCUMENT_COMPUTER_PURCHASES_KEY = 'document_computer_purchases';
const DOCUMENT_COMPUTER_SALES_INVOICES_KEY = 'document_computer_sales_invoices';
const DOCUMENT_COMPUTER_INVOICE_SETTINGS_KEY = 'document_computer_invoice_settings';
const DOCUMENT_COMPUTER_CUSTOMERS_KEY = 'document_computer_customers';
const DOCUMENT_COMPUTER_PROMO_LOGS_KEY = 'document_computer_promo_logs';
const DOCUMENT_COMPUTER_PRINT_CUSTOMERS_KEY = 'document_computer_print_customers';
const DOCUMENT_COMPUTER_PRINT_DISMISSED_KEY = 'document_computer_print_dismissed';
const DOCUMENT_COMPUTER_DEMO_RESET_KEY = 'document_computer_demo_cleared_v1';
const DOCUMENT_COMPUTER_REMINDER_DISMISSED_KEY = 'document_computer_reminder_dismissed_v1';

type DocumentComputerTab =
  | 'dashboard'
  | 'ledger'
  | 'inventory'
  | 'baki_loan'
  | 'customers'
  | 'savings'
  | 'household'
  | 'loss'
  | 'reports'
  | 'tools';

function loadStoredArray<T>(key: string, fallback: () => T[]): T[] {
  const raw = localStorage.getItem(key);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fallback to default seed
    }
  }
  return fallback();
}

export default function DocumentComputerApp() {
  const todayStr = new Date().toISOString().split('T')[0];

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem(DOCUMENT_COMPUTER_AUTH_KEY) === 'true';
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [activeTab, setActiveTab] = useState<DocumentComputerTab>('dashboard');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [stockAlertBanner, setStockAlertBanner] = useState<{
    text: string;
    severity: TopSellerReminderSeverity;
  } | null>(null);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => isSoundEnabled());
  const [browserNotifStatus, setBrowserNotifStatus] = useState<
    'unsupported' | 'default' | 'granted' | 'denied'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [dismissedReminder, setDismissedReminder] = useState<{
    date: string;
    signature: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(DOCUMENT_COMPUTER_REMINDER_DISMISSED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.date === 'string' && typeof parsed.signature === 'string') {
          return parsed;
        }
      }
    } catch {
      // ignore invalid storage
    }
    return null;
  });

  const [initialState] = useState(() => {
    const rawInventory = loadStoredArray<InventoryItem>(DOCUMENT_COMPUTER_INVENTORY_KEY, () => []);
    const rawTransactions = loadStoredArray<DocumentComputerTx>(DOCUMENT_COMPUTER_TX_KEY, () => []);
    const rawBaki = loadStoredArray<BakiRecord>(DOCUMENT_COMPUTER_BAKI_KEY, () => []);
    const rawLoans = loadStoredArray<LoanRecord>(DOCUMENT_COMPUTER_LOANS_KEY, () => []);
    const rawSavings = loadStoredArray<SavingsRecord>(DOCUMENT_COMPUTER_SAVINGS_KEY, () => []);
    const needsReset = localStorage.getItem(DOCUMENT_COMPUTER_DEMO_RESET_KEY) !== 'true';
    if (!needsReset) {
      return {
        inventory: rawInventory,
        transactions: rawTransactions,
        bakiRecords: normalizeCustomerBakiRecords(rawBaki),
        loans: rawLoans,
        savings: rawSavings,
        demoStripped: false,
      };
    }
    const stripped = stripDocumentComputerDemoData({
      inventory: rawInventory,
      transactions: rawTransactions,
      bakiRecords: rawBaki,
      loans: rawLoans,
      savings: rawSavings,
    });
    return {
      inventory: stripped.inventory,
      transactions: stripped.transactions,
      bakiRecords: normalizeCustomerBakiRecords(stripped.bakiRecords),
      loans: stripped.loans,
      savings: stripped.savings,
      demoStripped: stripped.changed,
    };
  });

  const [inventory, setInventory] = useState<InventoryItem[]>(initialState.inventory);
  const [transactions, setTransactions] = useState<DocumentComputerTx[]>(initialState.transactions);
  const [bakiRecords, setBakiRecords] = useState<BakiRecord[]>(initialState.bakiRecords);
  const [loans, setLoans] = useState<LoanRecord[]>(initialState.loans);
  const [savings, setSavings] = useState<SavingsRecord[]>(initialState.savings);
  const [savingsFunds, setSavingsFunds] = useState<SavingsFundItem[]>(() =>
    loadStoredArray(DOCUMENT_COMPUTER_SAVINGS_FUNDS_KEY, () => createSeedSavingsFunds())
  );
  const [losses, setLosses] = useState<LossRecord[]>(() =>
    loadStoredArray<LossRecord>(DOCUMENT_COMPUTER_LOSSES_KEY, () => [])
  );
  const [tools, setTools] = useState<DocumentComputerToolItem[]>(() =>
    normalizeDocumentComputerTools(loadStoredArray<DocumentComputerToolItem>(DOCUMENT_COMPUTER_TOOLS_KEY, () => []))
  );
  const [purchases, setPurchases] = useState<PurchaseRecord[]>(() =>
    loadStoredArray<PurchaseRecord>(DOCUMENT_COMPUTER_PURCHASES_KEY, () => [])
  );
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoiceRecord[]>(() =>
    loadStoredArray<SalesInvoiceRecord>(DOCUMENT_COMPUTER_SALES_INVOICES_KEY, () => [])
  );
  const [manualCustomers, setManualCustomers] = useState<DocumentComputerCustomer[]>(() =>
    loadStoredArray<DocumentComputerCustomer>(DOCUMENT_COMPUTER_CUSTOMERS_KEY, () => [])
  );
  const [printCustomers, setPrintCustomers] = useState<PrintPortalCustomer[]>(() =>
    loadStoredArray<PrintPortalCustomer>(DOCUMENT_COMPUTER_PRINT_CUSTOMERS_KEY, () => [])
  );
  const [dismissedPrintKeys, setDismissedPrintKeys] = useState<string[]>(() =>
    loadStoredArray<string>(DOCUMENT_COMPUTER_PRINT_DISMISSED_KEY, () => [])
  );
  const [printSyncState, setPrintSyncState] = useState<{
    syncing: boolean;
    needsToken: boolean;
    lastSyncedAt: number | null;
    error: string | null;
  }>({
    syncing: false,
    needsToken: false,
    lastSyncedAt: null,
    error: null,
  });
  const lastPrintAutoSyncAtRef = useRef(0);
  const [promoLogs, setPromoLogs] = useState<PromotionCampaignLog[]>(() =>
    loadStoredArray<PromotionCampaignLog>(DOCUMENT_COMPUTER_PROMO_LOGS_KEY, () => [])
  );
  const [customersSubView, setCustomersSubView] = useState<'list' | 'promote'>('list');
  const [promoteProductId, setPromoteProductId] = useState<string | null>(null);
  const [invoiceShopSettings, setInvoiceShopSettings] = useState<InvoiceShopSettings>(() => {
    try {
      const raw = localStorage.getItem(DOCUMENT_COMPUTER_INVOICE_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_INVOICE_SHOP_SETTINGS, ...parsed };
        }
      }
    } catch {
      // ignore invalid storage
    }
    return DEFAULT_INVOICE_SHOP_SETTINGS;
  });

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_TOOLS_KEY, JSON.stringify(tools));
  }, [tools]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_PURCHASES_KEY, JSON.stringify(purchases));
  }, [purchases]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_SALES_INVOICES_KEY, JSON.stringify(salesInvoices));
  }, [salesInvoices]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_CUSTOMERS_KEY, JSON.stringify(manualCustomers));
  }, [manualCustomers]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_PRINT_CUSTOMERS_KEY, JSON.stringify(printCustomers));
  }, [printCustomers]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_PRINT_DISMISSED_KEY, JSON.stringify(dismissedPrintKeys));
  }, [dismissedPrintKeys]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_PROMO_LOGS_KEY, JSON.stringify(promoLogs));
  }, [promoLogs]);

  useEffect(() => {
    localStorage.setItem(
      DOCUMENT_COMPUTER_INVOICE_SETTINGS_KEY,
      JSON.stringify(invoiceShopSettings)
    );
  }, [invoiceShopSettings]);

  useEffect(() => {
    if (localStorage.getItem(DOCUMENT_COMPUTER_DEMO_RESET_KEY) !== 'true') {
      localStorage.setItem(DOCUMENT_COMPUTER_DEMO_RESET_KEY, 'true');
      if (initialState.demoStripped) {
        saveToCpanelDb(DOCUMENT_COMPUTER_INVENTORY_KEY, initialState.inventory);
        saveToCpanelDb(DOCUMENT_COMPUTER_TX_KEY, initialState.transactions);
        saveToCpanelDb(DOCUMENT_COMPUTER_BAKI_KEY, initialState.bakiRecords);
        saveToCpanelDb(DOCUMENT_COMPUTER_LOANS_KEY, initialState.loans);
        saveToCpanelDb(DOCUMENT_COMPUTER_SAVINGS_KEY, initialState.savings);
      }
    }
  }, [initialState]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_INVENTORY_KEY, JSON.stringify(inventory));
  }, [inventory]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_TX_KEY, JSON.stringify(transactions));
  }, [transactions]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_BAKI_KEY, JSON.stringify(bakiRecords));
  }, [bakiRecords]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_LOANS_KEY, JSON.stringify(loans));
  }, [loans]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_SAVINGS_KEY, JSON.stringify(savings));
  }, [savings]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_SAVINGS_FUNDS_KEY, JSON.stringify(savingsFunds));
  }, [savingsFunds]);

  useEffect(() => {
    localStorage.setItem(DOCUMENT_COMPUTER_LOSSES_KEY, JSON.stringify(losses));
  }, [losses]);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3200);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setSoundEnabledState(next);
    showToast(next ? 'স্টক রিমাইন্ডার শব্দ চালু হয়েছে।' : 'স্টক রিমাইন্ডার শব্দ বন্ধ করা হয়েছে।');
  };

  const handleEnableBrowserNotif = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotifStatus('unsupported');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setBrowserNotifStatus(permission);
      if (permission === 'granted') {
        showToast('ব্রাউজার নোটিফিকেশন চালু হয়েছে।');
      } else if (permission === 'denied') {
        showToast('ব্রাউজার সেটিংস থেকে নোটিফিকেশন অনুমোদন বন্ধ রয়েছে।', 'error');
      }
    } catch {
      showToast('ব্রাউজার নোটিফিকেশন চালু করা যায়নি।', 'error');
    }
  };

  const notifyIfTopSellerStockLow = (
    soldInventoryId: string,
    nextInventory: InventoryItem[],
    nextTransactions: DocumentComputerTx[],
    nextBakiRecords: BakiRecord[]
  ) => {
    const nextReminders = buildTopSellerStockReminders({
      todayStr,
      inventory: nextInventory,
      transactions: nextTransactions,
      bakiRecords: nextBakiRecords,
    });
    const matched = nextReminders.items.find((r) => r.inventoryId === soldInventoryId);
    if (!matched) return;

    const alertText =
      matched.severity === 'out_of_stock'
        ? `সতর্কতা: সর্বোচ্চ বিক্রিত পণ্য "${matched.name}" এর স্টক শেষ হয়ে গেছে! দ্রুত রিস্টক করুন।`
        : matched.severity === 'low_stock'
          ? `স্টক রিমাইন্ডার: সর্বোচ্চ বিক্রিত পণ্য "${matched.name}" মাত্র ${matched.stock} পিস বাকি আছে।`
          : `স্টক রিমাইন্ডার: "${matched.name}" দ্রুত বিক্রি হচ্ছে (৭ দিনে ${matched.sold7Days} পিস) — বর্তমান স্টক ${matched.stock} পিস।`;

    setStockAlertBanner({ text: alertText, severity: matched.severity });
    playAddToCartSound();

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('ডকুমেন্ট কম্পিউটার — স্টক রিমাইন্ডার', { body: alertText });
      } catch {
        // Ignore if environment blocks constructors
      }
    }
  };

  // Modals
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txForm, setTxForm] = useState<{
    kind: DocumentComputerTxKind;
    title: string;
    amount: string;
    date: string;
    toolName: string;
    commissionType: RechargeCommissionType;
    operatorName: string;
    serviceType: ShopServiceType;
    customerName: string;
    customerPhone: string;
    inventoryId: string;
    quantity: string;
    note: string;
  }>({
    kind: 'service_income',
    title: '',
    amount: '',
    date: todayStr,
    toolName: tools[0]?.name || 'UnlockTool',
    commissionType: RECHARGE_COMMISSION_TYPES[0],
    operatorName: MOBILE_OPERATORS[0],
    serviceType: SHOP_SERVICE_TYPES[0],
    customerName: '',
    customerPhone: '',
    inventoryId: '',
    quantity: '1',
    note: '',
  });

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState<{
    name: string;
    category: InventoryCategory;
    purchasePrice: string;
    sellingPrice: string;
    stock: string;
    lowStockAlert: string;
    promoteAfterSave: boolean;
  }>({
    name: '',
    category: INVENTORY_CATEGORIES[0],
    purchasePrice: '',
    sellingPrice: '',
    stock: '',
    lowStockAlert: '5',
    promoteAfterSave: false,
  });

  const [sellItem, setSellItem] = useState<InventoryItem | null>(null);
  const [sellForm, setSellForm] = useState<{
    quantity: string;
    unitPrice: string;
    paymentMode: 'cash' | 'baki';
    customerId: string;
    customerName: string;
    phone: string;
    paidNow: string;
    note: string;
  }>({
    quantity: '1',
    unitPrice: '',
    paymentMode: 'cash',
    customerId: '',
    customerName: '',
    phone: '',
    paidNow: '0',
    note: '',
  });

  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    () => initialState.bakiRecords[0]?.id || null
  );
  const [bakiModalOpen, setBakiModalOpen] = useState(false);
  const [bakiForm, setBakiForm] = useState<{
    customerName: string;
    phone: string;
    address: string;
    note: string;
    initialDueAmount: string;
    initialDueDescription: string;
    initialDueSource: BakiDueSource;
    initialServiceType: ShopServiceType;
    initialProductProfit: string;
    initialPaidAmount: string;
    date: string;
  }>({
    customerName: '',
    phone: '',
    address: '',
    note: '',
    initialDueAmount: '',
    initialDueDescription: '',
    initialDueSource: 'service',
    initialServiceType: SHOP_SERVICE_TYPES[4],
    initialProductProfit: '',
    initialPaidAmount: '',
    date: todayStr,
  });

  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [loanForm, setLoanForm] = useState<{
    lenderName: string;
    lenderType: LoanLenderType;
    principalAmount: string;
    totalPayable: string;
    installmentType: LoanInstallmentType;
    startDate: string;
    installmentDueDate: string;
    note: string;
  }>({
    lenderName: '',
    lenderType: 'ব্যক্তিগত / মহাজন',
    principalAmount: '',
    totalPayable: '',
    installmentType: 'মাসিক',
    startDate: todayStr,
    installmentDueDate: '',
    note: '',
  });

  const [savingsModalOpen, setSavingsModalOpen] = useState(false);
  const [savingsForm, setSavingsForm] = useState<{
    fundName: string;
    customFundName: string;
    isCreatingNewFund: boolean;
    action: SavingsAction;
    amount: string;
    date: string;
    note: string;
  }>({
    fundName: savingsFunds[0]?.name || DEFAULT_SAVINGS_FUNDS[0],
    customFundName: '',
    isCreatingNewFund: false,
    action: 'deposit',
    amount: '',
    date: todayStr,
    note: '',
  });

  const [lossModalOpen, setLossModalOpen] = useState(false);
  const [editingLossId, setEditingLossId] = useState<string | null>(null);
  const [lossForm, setLossForm] = useState({
    whatLost: '',
    reason: '',
    amount: '',
    date: todayStr,
  });

  const [toolModalOpen, setToolModalOpen] = useState(false);
  const [shopQrModalOpen, setShopQrModalOpen] = useState(false);
  const [smsVerifyModalOpen, setSmsVerifyModalOpen] = useState(false);
  const [toolForm, setToolForm] = useState({
    name: '',
    purchaseDate: todayStr,
    purchaseCost: '',
    note: '',
    recordExpense: true,
  });

  const [householdModalOpen, setHouseholdModalOpen] = useState(false);
  const [editingHouseholdId, setEditingHouseholdId] = useState<string | null>(null);
  const [householdForm, setHouseholdForm] = useState({
    householdCategory: HOUSEHOLD_CATEGORIES[0] as string,
    amount: '',
    date: todayStr,
    note: '',
  });

  const unifiedCustomers = useMemo(
    () =>
      buildUnifiedCustomerList({
        manualCustomers,
        bakiRecords,
        salesInvoices,
        transactions,
        printCustomers,
        dismissedPrintKeys,
      }),
    [manualCustomers, bakiRecords, salesInvoices, transactions, printCustomers, dismissedPrintKeys]
  );

  const summary = useMemo(
    () =>
      calculateDocumentComputerSummary({
        inventory,
        transactions,
        bakiRecords,
        loans,
        savings,
        losses,
      }),
    [inventory, transactions, bakiRecords, loans, savings, losses]
  );

  const currentMonthPrefix = todayStr.slice(0, 7);

  const monthlySummary = useMemo(
    () =>
      calculateDocumentComputerSummary({
        inventory,
        transactions,
        bakiRecords,
        loans,
        savings,
        losses,
        monthFilter: currentMonthPrefix,
      }),
    [inventory, transactions, bakiRecords, loans, savings, losses, currentMonthPrefix]
  );

  const currentMonthTransactions = useMemo(
    () => transactions.filter((tx) => (tx.date || '').startsWith(currentMonthPrefix)),
    [transactions, currentMonthPrefix]
  );

  const todaySummary = useMemo(
    () =>
      calculateDocumentComputerSummary({
        inventory,
        transactions,
        bakiRecords,
        loans,
        savings,
        losses,
        dateFilter: todayStr,
      }),
    [inventory, transactions, bakiRecords, loans, savings, losses, todayStr]
  );

  const soldProductIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of inventory) {
      if (hasInventoryItemSales(item, transactions, bakiRecords)) {
        ids.add(item.id);
      }
    }
    return ids;
  }, [inventory, transactions, bakiRecords]);

  const topSellerReminders = useMemo(
    () =>
      buildTopSellerStockReminders({
        todayStr,
        inventory,
        transactions,
        bakiRecords,
      }),
    [todayStr, inventory, transactions, bakiRecords]
  );

  const reminderBannerDismissed = Boolean(
    dismissedReminder &&
      dismissedReminder.date === todayStr &&
      dismissedReminder.signature === topSellerReminders.signature
  );

  const handleDismissReminderBanner = () => {
    const payload = { date: todayStr, signature: topSellerReminders.signature };
    setDismissedReminder(payload);
    try {
      localStorage.setItem(DOCUMENT_COMPUTER_REMINDER_DISMISSED_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage failure
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === '1234' || pinInput.trim() === '2026') {
      localStorage.setItem(DOCUMENT_COMPUTER_AUTH_KEY, 'true');
      setIsAuthenticated(true);
      setPinError('');
    } else {
      setPinError('সঠিক পিন কোড দিন (ডিফল্ট: 1234)');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(DOCUMENT_COMPUTER_AUTH_KEY);
    setIsAuthenticated(false);
    setPinInput('');
  };

  const openTxModal = (
    defaultKind: DocumentComputerTxKind = 'service_income',
    existing?: DocumentComputerTx,
    defaultToolName?: string
  ) => {
    const fallbackTool = defaultToolName || tools[0]?.name || DEFAULT_TOOL_NAMES[0];
    if (existing) {
      setEditingTxId(existing.id);
      setTxForm({
        kind: existing.kind,
        title: existing.title,
        amount: String(existing.amount),
        date: existing.date,
        toolName: existing.toolName || fallbackTool,
        commissionType: existing.commissionType || RECHARGE_COMMISSION_TYPES[0],
        operatorName: existing.operatorName || MOBILE_OPERATORS[0],
        serviceType: existing.serviceType || SHOP_SERVICE_TYPES[0],
        customerName: existing.customerName || '',
        customerPhone: existing.customerPhone || '',
        inventoryId: '',
        quantity: String(existing.quantity || 1),
        note: existing.note || '',
      });
    } else {
      setEditingTxId(null);
      setTxForm({
        kind: defaultKind,
        title:
          defaultKind === 'recharge_income'
            ? RECHARGE_COMMISSION_TYPES[0]
            : defaultKind === 'service_income'
              ? SHOP_SERVICE_TYPES[0]
              : defaultKind === 'tools_income' && defaultToolName
                ? `${defaultToolName} সার্ভিস`
                : '',
        amount: '',
        date: todayStr,
        toolName: fallbackTool,
        commissionType: RECHARGE_COMMISSION_TYPES[0],
        operatorName: MOBILE_OPERATORS[0],
        serviceType: SHOP_SERVICE_TYPES[0],
        customerName: '',
        customerPhone: '',
        inventoryId: '',
        quantity: '1',
        note: '',
      });
    }
    setTxModalOpen(true);
  };

  const handleSaveTx = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmountValue(txForm.amount);
    if (!amount || amount <= 0) {
      showToast('সঠিক টাকার পরিমাণ দিন।', 'error');
      return;
    }

    let updatedInv = inventory;
    let unitCost: number | undefined;
    let quantity: number | undefined;
    let inventoryId: string | undefined;
    let soldItemName: string | undefined;

    if (!editingTxId && txForm.kind === 'income' && txForm.inventoryId) {
      const qty = Math.floor(Number(txForm.quantity) || 1);
      const res = deductInventoryStock(inventory, txForm.inventoryId, qty);
      if (!res.ok) {
        showToast(res.error || 'স্টক সমস্যা', 'error');
        return;
      }
      updatedInv = res.updatedInventory;
      setInventory(updatedInv);
      quantity = qty;
      inventoryId = txForm.inventoryId;
      soldItemName = res.item?.name;
      unitCost = res.item ? res.item.purchasePrice * qty : undefined;
    }

    const isTools = txForm.kind === 'tools_income' || txForm.kind === 'tools_expense';
    const isRecharge = txForm.kind === 'recharge_income';
    const isService = txForm.kind === 'service_income';
    const categoryLabel =
      txForm.kind === 'income'
        ? inventoryId
          ? 'পণ্য বিক্রি'
          : 'দৈনিক আয়'
        : txForm.kind === 'expense'
          ? 'দৈনিক খরচ'
          : txForm.kind === 'tools_income'
            ? 'টুলস সার্ভিস'
            : txForm.kind === 'tools_expense'
              ? 'টুলস খরচ'
              : txForm.kind === 'service_income'
                ? txForm.serviceType
                : txForm.commissionType;

    const resolvedTitle = resolveDocumentComputerTxTitle({
      kind: txForm.kind,
      serviceType: txForm.serviceType,
      commissionType: txForm.commissionType,
      toolName: txForm.toolName,
      note: txForm.note,
      existingTitle: editingTxId ? txForm.title : undefined,
      inventoryItemName: soldItemName,
      quantity,
    });

    if (editingTxId) {
      setTransactions((prev) =>
        prev.map((tx) =>
          tx.id === editingTxId
            ? {
                ...tx,
                kind: txForm.kind,
                title: resolvedTitle,
                category: categoryLabel,
                amount,
                date: txForm.date,
                toolName: isTools ? txForm.toolName.trim() : undefined,
                commissionType: isRecharge ? txForm.commissionType : undefined,
                operatorName: isRecharge ? txForm.operatorName : undefined,
                serviceType: isService ? txForm.serviceType : undefined,
                customerName:
                  isService || txForm.kind === 'income' || isTools
                    ? txForm.customerName.trim() || undefined
                    : undefined,
                customerPhone:
                  isService || txForm.kind === 'income' || isTools
                    ? txForm.customerPhone.trim() || undefined
                    : undefined,
                note: txForm.note.trim(),
              }
            : tx
        )
      );
      showToast('লেনদেন আপডেট হয়েছে।');
    } else {
      const newTx: DocumentComputerTx = {
        id: `tx-${Date.now()}`,
        kind: txForm.kind,
        title: resolvedTitle,
        category: categoryLabel,
        amount,
        quantity,
        unitCost,
        inventoryId,
        toolName: isTools ? txForm.toolName.trim() : undefined,
        commissionType: isRecharge ? txForm.commissionType : undefined,
        operatorName: isRecharge ? txForm.operatorName : undefined,
        serviceType: isService ? txForm.serviceType : undefined,
        customerName:
          isService || txForm.kind === 'income' || isTools
            ? txForm.customerName.trim() || undefined
            : undefined,
        customerPhone:
          isService || txForm.kind === 'income' || isTools
            ? txForm.customerPhone.trim() || undefined
            : undefined,
        date: txForm.date,
        time: getCurrentTime12h(),
        note: txForm.note.trim(),
        createdAt: Date.now(),
      };
      const nextTransactions = [newTx, ...transactions];
      setTransactions(nextTransactions);
      showToast('নতুন লেনদেন সংরক্ষিত হয়েছে।');
      if (inventoryId) {
        notifyIfTopSellerStockLow(inventoryId, updatedInv, nextTransactions, bakiRecords);
      }
    }

    setTxModalOpen(false);
  };

  const openProductModal = (existing?: InventoryItem) => {
    if (existing) {
      setEditingProductId(existing.id);
      setProductForm({
        name: existing.name,
        category: existing.category,
        purchasePrice: String(existing.purchasePrice),
        sellingPrice: String(existing.sellingPrice),
        stock: String(existing.stock),
        lowStockAlert: String(existing.lowStockAlert),
        promoteAfterSave: false,
      });
    } else {
      setEditingProductId(null);
      setProductForm({
        name: '',
        category: INVENTORY_CATEGORIES[0],
        purchasePrice: '',
        sellingPrice: '',
        stock: '',
        lowStockAlert: '5',
        promoteAfterSave: false,
      });
    }
    setProductModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const purchasePrice = productForm.purchasePrice.trim()
      ? parseAmountValue(productForm.purchasePrice)
      : 0;
    const sellingPrice = parseAmountValue(productForm.sellingPrice);
    const stock = Math.max(0, Math.floor(Number(productForm.stock) || 0));
    const lowStockAlert = Math.max(0, Math.floor(Number(productForm.lowStockAlert) || 0));

    if (!productForm.name.trim()) {
      showToast('পণ্যের নাম লিখুন।', 'error');
      return;
    }
    if (purchasePrice < 0 || sellingPrice <= 0 || Number.isNaN(purchasePrice) || Number.isNaN(sellingPrice)) {
      showToast('সঠিক ক্রয়মূল্য ও বিক্রয়মূল্য দিন।', 'error');
      return;
    }

    if (editingProductId) {
      setInventory((prev) =>
        prev.map((item) =>
          item.id === editingProductId
            ? {
                ...item,
                name: productForm.name.trim(),
                category: productForm.category,
                purchasePrice,
                sellingPrice,
                stock,
                lowStockAlert,
                updatedAt: Date.now(),
              }
            : item
        )
      );
      showToast('পণ্যের তথ্য আপডেট হয়েছে।');
    } else {
      const newItem: InventoryItem = {
        id: `inv-${Date.now()}`,
        name: productForm.name.trim(),
        category: productForm.category,
        purchasePrice,
        sellingPrice,
        stock,
        lowStockAlert,
        updatedAt: Date.now(),
      };
      setInventory((prev) => [newItem, ...prev]);

      if (purchasePrice > 0 && stock > 0) {
        const costTotal = purchasePrice * stock;
        const expTx: DocumentComputerTx = {
          id: `tx-${Date.now()}`,
          kind: 'expense',
          title: `${newItem.name} প্রাথমিক স্টক ক্রয় (${stock} পিস)`,
          category: 'স্টক ক্রয়',
          amount: costTotal,
          quantity: stock,
          unitCost: purchasePrice,
          inventoryId: newItem.id,
          date: todayStr,
          time: getCurrentTime12h(),
          note: 'ইনভেন্টরি প্রডাক্ট সংযোজন (ক্রয় বাবদ ক্যাশ খরচ)',
          createdAt: Date.now(),
        };
        setTransactions((prev) => [expTx, ...prev]);
      }

      if (productForm.promoteAfterSave) {
        setPromoteProductId(newItem.id);
        setCustomersSubView('promote');
        setActiveTab('customers');
        showToast('নতুন পণ্য যোগ হয়েছে — এখন কাস্টমারদের কাছে প্রমোশন পাঠাতে পারেন!');
      } else {
        showToast('নতুন পণ্য ইনভেন্টরিতে যোগ হয়েছে এবং ক্রয় বাবদ ক্যাশ থেকে খরচ কাটা হয়েছে।');
      }
    }
    setProductModalOpen(false);
  };

  const handlePromoteInventoryProduct = (item: InventoryItem) => {
    setPromoteProductId(item.id);
    setCustomersSubView('promote');
    setActiveTab('customers');
  };

  const handleSaveManualCustomer = (
    payload: CustomerFormPayload
  ): { ok: boolean; error?: string } => {
    const res = saveManualCustomer(manualCustomers, {
      id: payload.id,
      name: payload.name,
      phone: payload.phone,
      address: payload.address,
      customerType: payload.customerType,
      tags: payload.tags,
      note: payload.note,
      optedOut: payload.optedOut,
    });
    if (!res.ok) return { ok: false, error: res.error };
    setManualCustomers(res.updatedList);
    showToast(
      payload.id
        ? 'কাস্টমার তথ্য আপডেট হয়েছে।'
        : `"${payload.name.trim()}" (${
            payload.customerType === 'baki' ? 'বাকির কাস্টমার' : 'সার্ভিসের কাস্টমার'
          }) তালিকায় সংরক্ষিত হয়েছে।`
    );
    return { ok: true };
  };

  const handleBulkAddCustomers = (
    rawText: string,
    tags: CustomerTag[],
    customerType: CustomerCategory
  ): { ok: boolean; error?: string } => {
    const res = parseBulkCustomersInput(rawText, unifiedCustomers, tags, undefined, customerType);
    if (res.newCustomers.length === 0) {
      if (res.skippedExistingCount > 0) {
        return {
          ok: false,
          error: `সব নম্বর (${res.skippedExistingCount}টি) আগে থেকেই কাস্টমার তালিকায় রয়েছে।`,
        };
      }
      return {
        ok: false,
        error: 'সঠিক ১১ ডিজিটের কোনো বাংলাদেশি মোবাইল নম্বর পাওয়া যায়নি।',
      };
    }
    setManualCustomers((prev) => [...res.newCustomers, ...prev]);
    const skippedNote =
      res.skippedExistingCount > 0 ? ` (${res.skippedExistingCount}টি ডুপ্লিকেট বাদ)` : '';
    showToast(`${res.newCustomers.length} জন নতুন কাস্টমার যুক্ত হয়েছে${skippedNote}!`);
    return { ok: true };
  };

  const handleDeleteManualCustomer = (manualId: string) => {
    setManualCustomers((prev) => prev.filter((c) => c.id !== manualId));
    showToast('ডিরেক্টরি থেকে কাস্টমার মুছে ফেলা হয়েছে।');
  };

  const handleDismissPrintCustomer = (customerKey: string) => {
    setDismissedPrintKeys((prev) => (prev.includes(customerKey) ? prev : [...prev, customerKey]));
    setPrintCustomers((prev) => prev.filter((p) => p.key !== customerKey));
    showToast('অনলাইন প্রিন্ট তালিকা থেকে কাস্টমারটি সরানো হয়েছে।');
  };

  const applyFetchedPrintCustomers = useCallback(
    (incoming: Parameters<typeof mergeSyncedPrintCustomers>[1], silent: boolean) => {
      const result = mergeSyncedPrintCustomers(printCustomers, incoming, dismissedPrintKeys);
      setPrintCustomers(result.merged);
      setPrintSyncState({
        syncing: false,
        needsToken: false,
        lastSyncedAt: Date.now(),
        error: null,
      });
      if (!silent) {
        if (result.addedCount > 0) {
          showToast(`প্রিন্ট প্যানেল থেকে ${result.addedCount} জন নতুন কাস্টমার যুক্ত হয়েছে!`);
        } else if (result.updatedCount > 0) {
          showToast(`প্রিন্ট প্যানেলের ${result.updatedCount} জন কাস্টমারের তথ্য আপডেট হয়েছে।`);
        } else {
          showToast(`প্রিন্ট প্যানেলের সব (${result.merged.length} জন) কাস্টমার আপডেট আছে।`);
        }
      }
    },
    [printCustomers, dismissedPrintKeys]
  );

  const handleSyncPrintCustomers = useCallback(
    async (silent = false): Promise<{ ok: boolean; needsToken: boolean }> => {
      setPrintSyncState((prev) => ({ ...prev, syncing: true, error: null }));
      const res = await fetchPrintPortalCustomers();
      if (res.ok === true) {
        applyFetchedPrintCustomers(res.customers, silent);
        return { ok: true, needsToken: false };
      }
      setPrintSyncState((prev) => ({
        ...prev,
        syncing: false,
        needsToken: res.needsToken,
        error: silent && res.needsToken ? null : res.error,
      }));
      if (!silent) {
        showToast(res.error, 'error');
      }
      return { ok: false, needsToken: res.needsToken };
    },
    [applyFetchedPrintCustomers]
  );

  const handleConnectPrintSyncToken = useCallback(
    async (token: string) => {
      setPrintSyncState((prev) => ({ ...prev, syncing: true, error: null }));
      const res = await savePrintSyncTokenAndFetch(token);
      if (res.ok === true) {
        applyFetchedPrintCustomers(res.customers, false);
        return { ok: true };
      }
      setPrintSyncState((prev) => ({
        ...prev,
        syncing: false,
        needsToken: res.needsToken,
        error: res.error,
      }));
      return { ok: false, error: res.error };
    },
    [applyFetchedPrintCustomers]
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    if (activeTab !== 'customers' && lastPrintAutoSyncAtRef.current > 0) return;
    const now = Date.now();
    if (now - lastPrintAutoSyncAtRef.current < 20000) return;
    lastPrintAutoSyncAtRef.current = now;
    void handleSyncPrintCustomers(true);
  }, [isAuthenticated, activeTab, handleSyncPrintCustomers]);

  const handleToggleCustomerOptOut = (customer: UnifiedCustomerRecord) => {
    const nextOptOut = !customer.optedOut;
    if (customer.manualId) {
      setManualCustomers((prev) =>
        prev.map((c) =>
          c.id === customer.manualId
            ? { ...c, optedOut: nextOptOut, updatedAt: Date.now() }
            : c
        )
      );
    } else {
      if (!customer.hasValidPhone) {
        showToast('বৈধ মোবাইল নম্বর ছাড়া অপ্ট-আউট পরিবর্তন করা যাবে না।', 'error');
        return;
      }
      const inferredType: CustomerCategory =
        customer.isBakiCustomer && !customer.isServiceCustomer ? 'baki' : 'service';
      const defaultTags: CustomerTag[] =
        customer.tags.length > 0
          ? customer.tags
          : inferredType === 'baki'
            ? ['বাকি কাস্টমার']
            : ['সার্ভিস'];
      const res = saveManualCustomer(manualCustomers, {
        name: customer.name,
        phone: customer.phone,
        address: customer.address,
        customerType: inferredType,
        tags: defaultTags,
        note: customer.note,
        optedOut: nextOptOut,
      });
      if (!res.ok) {
        showToast(res.error || 'স্ট্যাটাস আপডেট করা যায়নি।', 'error');
        return;
      }
      setManualCustomers(res.updatedList);
    }
    showToast(
      nextOptOut
        ? `"${customer.name}" এর জন্য প্রমোশনাল মেসেজ বন্ধ করা হয়েছে।`
        : `"${customer.name}" এর জন্য প্রমোশনাল মেসেজ চালু করা হয়েছে।`
    );
  };

  const handleLogPromoCampaign = (input: {
    productId?: string;
    productName: string;
    channel: 'WhatsApp' | 'Mobile SMS' | 'Copy / CSV';
    recipientCount: number;
    message: string;
  }) => {
    const now = Date.now();
    const newLog: PromotionCampaignLog = {
      id: `promo-${now}`,
      date: todayStr,
      time: getCurrentTime12h(),
      productId: input.productId,
      productName: input.productName,
      channel: input.channel,
      recipientCount: input.recipientCount,
      message: input.message,
      createdAt: now,
    };
    setPromoLogs((prev) => [newLog, ...prev]);
  };

  const handleDeletePromoCampaignLog = (logId: string) => {
    setPromoLogs((prev) => prev.filter((l) => l.id !== logId));
    showToast('প্রমোশন হিস্ট্রি মুছে ফেলা হয়েছে।');
  };

  const handleRestockProduct = (id: string, addedQty: number, recordAsExpense: boolean) => {
    const target = inventory.find((i) => i.id === id);
    if (!target || addedQty <= 0) return;

    setInventory((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, stock: item.stock + addedQty, updatedAt: Date.now() } : item
      )
    );

    if (recordAsExpense && target.purchasePrice > 0) {
      const costTotal = target.purchasePrice * addedQty;
      const expTx: DocumentComputerTx = {
        id: `tx-${Date.now()}`,
        kind: 'expense',
        title: `${target.name} স্টক ক্রয় (${addedQty} পিস)`,
        category: 'স্টক ক্রয়',
        amount: costTotal,
        quantity: addedQty,
        inventoryId: target.id,
        date: todayStr,
        time: getCurrentTime12h(),
        note: 'ইনভেন্টরি রিস্টক',
        createdAt: Date.now(),
      };
      setTransactions((prev) => [expTx, ...prev]);
    }
    showToast(`${target.name} (+${addedQty} পিস) স্টকে যোগ হয়েছে।`);
  };

  const handleSavePurchase = (payload: PurchaseFormSubmitPayload): boolean => {
    const now = Date.now();
    const record = createPurchaseRecord({
      supplierName: payload.supplierName,
      supplierPhone: payload.supplierPhone,
      invoiceNo: payload.invoiceNo,
      date: payload.date,
      time: getCurrentTime12h(),
      items: payload.items,
      paidAmount: payload.paidAmount,
      stockUpdated: payload.updateStock,
      costUpdated: payload.updateUnitCost,
      expenseLogged: payload.logCashExpense && payload.paidAmount > 0,
      note: payload.note,
      now,
    });

    setPurchases((prev) => [record, ...prev]);

    if (payload.updateStock || payload.updateUnitCost) {
      const invRes = applyPurchaseToInventory(inventory, record.items, {
        updateStock: payload.updateStock,
        updateUnitCost: payload.updateUnitCost,
        now,
      });
      if (invRes.updatedCount > 0) {
        setInventory(invRes.updatedInventory);
      }
    }

    if (payload.logCashExpense && record.paidAmount > 0) {
      const itemSummary = record.items
        .map((i) => `${i.name} ×${i.quantity}`)
        .slice(0, 3)
        .join(', ');
      const extraCount = record.items.length > 3 ? ` (+${record.items.length - 3}টি)` : '';
      const invLabel = record.invoiceNo ? ` [${record.invoiceNo}]` : '';
      const expTx: DocumentComputerTx = {
        id: `tx-pur-${now}`,
        kind: 'expense',
        title: `ক্রয় বিল: ${record.supplierName}${invLabel}`,
        category: 'স্টক ক্রয়',
        amount: record.paidAmount,
        date: record.date,
        time: record.time,
        note: `${itemSummary}${extraCount}${record.dueAmount > 0 ? ` · বাকি: ৳${record.dueAmount.toLocaleString('en-US')}` : ''}`,
        createdAt: now,
      };
      setTransactions((prev) => [expTx, ...prev]);
    }

    showToast(
      record.dueAmount > 0
        ? `ক্রয় রেকর্ড সংরক্ষিত হয়েছে (বাকি: ৳ ${record.dueAmount.toLocaleString('en-US')})।`
        : 'ক্রয় রেকর্ড সফলভাবে সংরক্ষিত হয়েছে!'
    );
    return true;
  };

  const handlePayPurchaseDue = (
    purchaseId: string,
    payload: { amount: number; date: string; note?: string; logCashExpense: boolean }
  ): boolean => {
    const target = purchases.find((p) => p.id === purchaseId);
    if (!target) return false;
    const now = Date.now();
    const res = applyPurchaseDuePayment(target, {
      amount: payload.amount,
      date: payload.date,
      time: getCurrentTime12h(),
      note: payload.note,
      now,
    });
    if (!res.ok || !res.updated || !res.payment) {
      showToast(res.error || 'বাকি পরিশোধ করা যায়নি।', 'error');
      return false;
    }

    setPurchases((prev) =>
      prev.map((p) => (p.id === purchaseId ? res.updated! : p))
    );

    if (payload.logCashExpense) {
      const invLabel = target.invoiceNo ? ` [${target.invoiceNo}]` : '';
      const expTx: DocumentComputerTx = {
        id: `tx-purpay-${now}`,
        kind: 'expense',
        title: `ক্রয় বাকি পরিশোধ: ${target.supplierName}${invLabel}`,
        category: 'স্টক ক্রয়',
        amount: res.payment.amount,
        date: res.payment.date,
        time: res.payment.time,
        note: res.payment.note || 'সাপ্লায়ার বাকি পরিশোধ',
        createdAt: now,
      };
      setTransactions((prev) => [expTx, ...prev]);
    }

    showToast(
      res.updated.dueAmount > 0
        ? `৳ ${res.payment.amount.toLocaleString('en-US')} পরিশোধ হয়েছে (বাকি: ৳ ${res.updated.dueAmount.toLocaleString('en-US')})।`
        : `৳ ${res.payment.amount.toLocaleString('en-US')} পরিশোধ হয়েছে — বিল সম্পূর্ণ পরিশোধিত!`
    );
    return true;
  };

  const handleDeletePurchase = (purchaseId: string) => {
    setPurchases((prev) => prev.filter((p) => p.id !== purchaseId));
    showToast('ক্রয় রেকর্ড মুছে ফেলা হয়েছে।');
  };

  const handleSaveSalesInvoice = (payload: SalesInvoiceSubmitPayload): SalesInvoiceRecord | null => {
    const now = Date.now();
    const record = createSalesInvoiceRecord({
      invoiceNo: payload.invoiceNo,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      customerAddress: payload.customerAddress,
      bakiCustomerId: payload.bakiCustomerId,
      date: payload.date,
      time: getCurrentTime12h(),
      items: payload.items,
      discount: payload.discount,
      paidAmount: payload.paidAmount,
      stockDeducted: payload.deductStock,
      incomeLogged: payload.logIncome && payload.paidAmount > 0,
      bakiSynced: false,
      note: payload.note,
      now,
    });

    let nextInventory = inventory;
    if (payload.deductStock) {
      const stockRes = deductInvoiceItemsFromInventory(inventory, record.items, now);
      if (stockRes.deductedCount > 0) {
        nextInventory = stockRes.updatedInventory;
        setInventory(nextInventory);
      }
    }

    let nextBaki = bakiRecords;
    let bakiSynced = false;
    let resolvedBakiCustomerId = record.bakiCustomerId;

    if (payload.syncToBaki && record.dueAmount > 0) {
      const itemSummary = record.items
        .map((i) => `${i.name} ×${i.quantity}`)
        .slice(0, 3)
        .join(', ');
      const extraCount = record.items.length > 3 ? ` (+${record.items.length - 3}টি)` : '';
      const hasInventory = record.items.some((i) => i.source === 'inventory');
      const hasOnlyServices = record.items.every((i) => i.source === 'custom_service');
      const dueSource: BakiDueSource = hasOnlyServices
        ? 'service'
        : hasInventory
          ? 'product'
          : 'general';
      const dueDesc = `ইনভয়েস ${record.invoiceNo}: ${itemSummary}${extraCount}`;
      const dueNote = record.note || `সেলস ইনভয়েস ${record.invoiceNo} এর বাকি টাকা`;

      const existingCustomer =
        (payload.bakiCustomerId
          ? bakiRecords.find((c) => c.id === payload.bakiCustomerId)
          : undefined) ||
        bakiRecords.find(
          (c) => c.customerName.trim().toLowerCase() === record.customerName.trim().toLowerCase()
        );

      if (existingCustomer) {
        const entryRes = addCustomerBakiEntry(bakiRecords, existingCustomer.id, {
          type: 'due',
          amount: record.dueAmount,
          date: record.date,
          description: dueDesc,
          note: dueNote,
          dueSource,
          costAmount: 0,
          totalProfit: 0,
          syncIncome: false,
        });
        if (entryRes.ok) {
          nextBaki = entryRes.updatedRecords;
          resolvedBakiCustomerId = existingCustomer.id;
          bakiSynced = true;
          setBakiRecords(nextBaki);
        }
      } else {
        const createRes = createBakiCustomer(bakiRecords, {
          customerName: record.customerName,
          phone: record.customerPhone,
          address: record.customerAddress,
          date: record.date,
          note: dueNote,
          initialDueAmount: record.dueAmount,
          initialDueDescription: dueDesc,
          initialDueSource: dueSource,
          initialProductProfit: 0,
          initialPaidAmount: 0,
        });
        if (createRes.ok && createRes.customer) {
          nextBaki = createRes.updatedRecords;
          resolvedBakiCustomerId = createRes.customer.id;
          bakiSynced = true;
          setBakiRecords(nextBaki);
        }
      }
    }

    const finalRecord: SalesInvoiceRecord = {
      ...record,
      bakiSynced,
      bakiCustomerId: resolvedBakiCustomerId,
    };

    setSalesInvoices((prev) => [finalRecord, ...prev]);

    let nextTransactions = transactions;
    if (payload.logIncome && finalRecord.paidAmount > 0) {
      const itemSummary = finalRecord.items
        .map((i) => `${i.name} ×${i.quantity}`)
        .slice(0, 3)
        .join(', ');
      const extraCount = finalRecord.items.length > 3 ? ` (+${finalRecord.items.length - 3}টি)` : '';
      const hasOnlyServices = finalRecord.items.every((i) => i.source === 'custom_service');
      const incTx: DocumentComputerTx = {
        id: `tx-sinv-${now}`,
        kind: hasOnlyServices ? 'service_income' : 'income',
        title: `ইনভয়েস ${finalRecord.invoiceNo}: ${finalRecord.customerName}`,
        category: hasOnlyServices ? 'সার্ভিস আয়' : 'ইনভয়েস বিক্রি',
        amount: finalRecord.paidAmount,
        sellingPrice: finalRecord.paidAmount,
        date: finalRecord.date,
        time: finalRecord.time,
        note: `${itemSummary}${extraCount}${finalRecord.dueAmount > 0 ? ` · বাকি: ৳${finalRecord.dueAmount.toLocaleString('en-US')}` : ''}`,
        createdAt: now,
      };
      nextTransactions = [incTx, ...transactions];
      setTransactions(nextTransactions);
    }

    showToast(
      finalRecord.dueAmount > 0
        ? `ইনভয়েস ${finalRecord.invoiceNo} সেভ হয়েছে (বাকি: ৳ ${finalRecord.dueAmount.toLocaleString('en-US')})। প্রিন্টের আগে ঘুরিয়ে নিন।`
        : `ইনভয়েস ${finalRecord.invoiceNo} সফলভাবে সেভ হয়েছে! প্রিন্টের আগে ঘুরিয়ে নিতে পারবেন।`
    );
    return finalRecord;
  };

  const handlePaySalesInvoiceDue = (
    invoiceId: string,
    payload: { amount: number; date: string; note?: string; logIncome: boolean }
  ): boolean => {
    const target = salesInvoices.find((i) => i.id === invoiceId);
    if (!target) return false;
    const now = Date.now();
    const res = applyInvoiceDuePayment(target, {
      amount: payload.amount,
      date: payload.date,
      time: getCurrentTime12h(),
      note: payload.note,
      now,
    });
    if (!res.ok || !res.updated || !res.payment) {
      showToast(res.error || 'বাকি আদায় করা যায়নি।', 'error');
      return false;
    }

    setSalesInvoices((prev) =>
      prev.map((inv) => (inv.id === invoiceId ? res.updated! : inv))
    );

    if (payload.logIncome) {
      const incTx: DocumentComputerTx = {
        id: `tx-sinvpay-${now}`,
        kind: 'income',
        title: `ইনভয়েস বাকি আদায় (${target.invoiceNo}): ${target.customerName}`,
        category: 'ইনভয়েস বিক্রি',
        amount: res.payment.amount,
        sellingPrice: res.payment.amount,
        date: res.payment.date,
        time: res.payment.time,
        note: res.payment.note || 'ইনভয়েস বাকি আদায়',
        createdAt: now,
      };
      setTransactions((prev) => [incTx, ...prev]);
    }

    showToast(
      res.updated.dueAmount > 0
        ? `৳ ${res.payment.amount.toLocaleString('en-US')} জমা হয়েছে (বাকি: ৳ ${res.updated.dueAmount.toLocaleString('en-US')})।`
        : `৳ ${res.payment.amount.toLocaleString('en-US')} জমা হয়েছে — ইনভয়েস পরিশোধিত!`
    );
    return true;
  };

  const handleDeleteSalesInvoice = (invoiceId: string) => {
    setSalesInvoices((prev) => prev.filter((inv) => inv.id !== invoiceId));
    showToast('সেলস ইনভয়েস মুছে ফেলা হয়েছে।');
  };

  const handleUpdateInvoicePrintPrefs = (
    invoiceId: string,
    prefs: { lastRotation: InvoiceRotation; lastPaperSize: InvoicePaperSize }
  ) => {
    setSalesInvoices((prev) =>
      prev.map((inv) => (inv.id === invoiceId ? { ...inv, ...prefs } : inv))
    );
  };

  const openSellModal = (item: InventoryItem) => {
    setSellItem(item);
    setSellForm({
      quantity: '1',
      unitPrice: String(item.sellingPrice),
      paymentMode: 'cash',
      customerId: '',
      customerName: '',
      phone: '',
      paidNow: '0',
      note: '',
    });
  };

  const handleConfirmSell = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellItem) return;

    const qty = Math.floor(Number(sellForm.quantity) || 0);
    const unitPrice = parseAmountValue(sellForm.unitPrice);
    if (qty <= 0 || unitPrice <= 0) {
      showToast('সঠিক পরিমাণ ও বিক্রয়মূল্য দিন।', 'error');
      return;
    }

    const stockRes = deductInventoryStock(inventory, sellItem.id, qty);
    if (!stockRes.ok) {
      showToast(stockRes.error || 'স্টক পর্যাপ্ত নয়।', 'error');
      return;
    }

    const totalSellingPrice = qty * unitPrice;
    const totalPurchaseCost = sellItem.purchasePrice * qty;
    const profit = Math.max(0, totalSellingPrice - totalPurchaseCost);

    if (sellForm.paymentMode === 'cash') {
      setInventory(stockRes.updatedInventory);
      const saleTx: DocumentComputerTx = {
        id: `tx-${Date.now()}`,
        kind: 'income',
        title: `${sellItem.name} বিক্রি (${qty} পিস)`,
        category: 'পণ্য বিক্রি',
        amount: profit, // Profit shown as income/earnings
        sellingPrice: totalSellingPrice, // Full selling price added to cash
        quantity: qty,
        unitCost: totalPurchaseCost,
        inventoryId: sellItem.id,
        date: todayStr,
        time: getCurrentTime12h(),
        note: sellForm.note.trim() || `ক্যাশ বিক্রি (বিক্রয়মূল্য: ৳${totalSellingPrice}, লভ্যাংশ: ৳${profit})`,
        createdAt: Date.now(),
      };
      const nextTransactions = [saleTx, ...transactions];
      setTransactions(nextTransactions);
      showToast(`৳ ${totalSellingPrice.toLocaleString('en-US')} ক্যাশ যোগ হয়েছে এবং ৳ ${profit.toLocaleString('en-US')} লভ্যাংশ আয় হিসেবে দেখানো হয়েছে।`);
      notifyIfTopSellerStockLow(sellItem.id, stockRes.updatedInventory, nextTransactions, bakiRecords);
    } else {
      const paidNow = Math.max(0, Math.min(totalSellingPrice, parseAmountValue(sellForm.paidNow)));
      const bakiSaleRes = recordBakiSaleForCustomer(bakiRecords, {
        customerId: sellForm.customerId || undefined,
        customerName: sellForm.customerName,
        phone: sellForm.phone,
        productName: sellItem.name,
        quantity: qty,
        totalAmount: totalSellingPrice,
        costAmount: totalPurchaseCost,
        totalProfit: profit,
        paidNow,
        inventoryId: sellItem.id,
        date: todayStr,
        note: sellForm.note,
      });
      if (!bakiSaleRes.ok) {
        showToast(bakiSaleRes.error || 'বাকি বিক্রি সম্পন্ন করা যায়নি।', 'error');
        return;
      }
      const updatedCustomer = bakiSaleRes.updatedRecords.find(
        (c) => c.id === bakiSaleRes.customerId
      );
      let nextTransactions = transactions;
      let paidProfitIncome = 0;
      if (updatedCustomer) {
        const synced = syncCustomerBakiIncomeTransactions({
          transactions,
          customer: updatedCustomer,
          inventory: stockRes.updatedInventory,
        });
        nextTransactions = synced.updatedTransactions;
        if (bakiSaleRes.paymentEntryId) {
          paidProfitIncome =
            synced.generatedByEntryId[bakiSaleRes.paymentEntryId]?.productProfit || 0;
        }
      }
      setInventory(stockRes.updatedInventory);
      setBakiRecords(bakiSaleRes.updatedRecords);
      setTransactions(nextTransactions);
      setSelectedCustomerId(bakiSaleRes.customerId);
      showToast(
        paidProfitIncome > 0
          ? `বাকি বিক্রি সংরক্ষিত হয়েছে ও নগদ জমার আনুপাতিক লভ্যাংশ (৳ ${paidProfitIncome.toLocaleString('en-US')}) আয় হিসেবে যোগ হয়েছে।`
          : 'বাকি বিক্রি কাস্টমারের খাতায় সংরক্ষিত হয়েছে।'
      );
      notifyIfTopSellerStockLow(
        sellItem.id,
        stockRes.updatedInventory,
        nextTransactions,
        bakiSaleRes.updatedRecords
      );
    }

    setSellItem(null);
  };

  const handleSaveBaki = (e: React.FormEvent) => {
    e.preventDefault();
    const initialDueAmount = bakiForm.initialDueAmount.trim()
      ? parseAmountValue(bakiForm.initialDueAmount)
      : 0;
    const initialPaidAmount = bakiForm.initialPaidAmount.trim()
      ? parseAmountValue(bakiForm.initialPaidAmount)
      : 0;
    const initialProductProfit = bakiForm.initialProductProfit.trim()
      ? parseAmountValue(bakiForm.initialProductProfit)
      : 0;

    const res = createBakiCustomer(bakiRecords, {
      customerName: bakiForm.customerName,
      phone: bakiForm.phone,
      address: bakiForm.address,
      date: bakiForm.date,
      note: bakiForm.note,
      initialDueAmount,
      initialDueDescription: bakiForm.initialDueDescription,
      initialDueSource: bakiForm.initialDueSource,
      initialServiceType: bakiForm.initialServiceType,
      initialProductProfit,
      initialPaidAmount,
    });

    if (!res.ok || !res.customer) {
      showToast(res.error || 'কাস্টমার তৈরি করা যায়নি।', 'error');
      return;
    }

    const synced = syncCustomerBakiIncomeTransactions({
      transactions,
      customer: res.customer,
      inventory,
    });

    setBakiRecords(res.updatedRecords);
    setTransactions(synced.updatedTransactions);
    setSelectedCustomerId(res.customer.id);
    setBakiModalOpen(false);
    setBakiForm({
      customerName: '',
      phone: '',
      address: '',
      note: '',
      initialDueAmount: '',
      initialDueDescription: '',
      initialDueSource: 'service',
      initialServiceType: SHOP_SERVICE_TYPES[4],
      initialProductProfit: '',
      initialPaidAmount: '',
      date: todayStr,
    });
    showToast(`নতুন কাস্টমার "${res.customer.customerName}" তৈরি হয়েছে।`);
  };

  const handleUpdateCustomer = (
    customerId: string,
    input: { customerName: string; phone?: string; address?: string; description?: string }
  ): boolean => {
    const res = updateBakiCustomerProfile(bakiRecords, customerId, input);
    if (!res.ok) {
      showToast(res.error || 'কাস্টমারের তথ্য আপডেট করা যায়নি।', 'error');
      return false;
    }
    setBakiRecords(res.updatedRecords);
    showToast('কাস্টমারের তথ্য আপডেট হয়েছে।');
    return true;
  };

  const handleDeleteCustomer = (customerId: string) => {
    const next = bakiRecords.filter((r) => r.id !== customerId);
    setBakiRecords(next);
    setTransactions((prev) => removeCustomerBakiIncomeTransactions(prev, customerId));
    if (selectedCustomerId === customerId) {
      setSelectedCustomerId(next[0]?.id || null);
    }
    showToast('কাস্টমার ও তার খাতা মুছে ফেলা হয়েছে।');
  };

  const handleAddCustomerEntry = (customerId: string, input: CustomerEntryInput): boolean => {
    const res = addCustomerBakiEntry(bakiRecords, customerId, input);
    if (!res.ok) {
      showToast(res.error || 'লেনদেন সংরক্ষণ করা যায়নি।', 'error');
      return false;
    }
    const updatedCustomer = res.updatedRecords.find((c) => c.id === customerId);
    let addedIncome = 0;
    if (updatedCustomer) {
      const synced = syncCustomerBakiIncomeTransactions({
        transactions,
        customer: updatedCustomer,
        inventory,
      });
      setTransactions(synced.updatedTransactions);
      if (res.entry) {
        addedIncome = synced.generatedByEntryId[res.entry.id]?.totalIncomeToAdd || 0;
      }
    }
    setBakiRecords(res.updatedRecords);
    if (input.type === 'due') {
      showToast(`৳ ${input.amount.toLocaleString('en-US')} বাকি / দিলাম যোগ হয়েছে।`);
    } else if (addedIncome > 0) {
      showToast(
        `৳ ${input.amount.toLocaleString('en-US')} আদায় হয়েছে এবং ৳ ${addedIncome.toLocaleString('en-US')} আয় হিসেবে যোগ হয়েছে।`
      );
    } else {
      showToast(`৳ ${input.amount.toLocaleString('en-US')} জমা / পেলাম সংরক্ষিত হয়েছে।`);
    }
    return true;
  };

  const handleUpdateCustomerEntry = (
    customerId: string,
    entryId: string,
    input: CustomerEntryInput
  ): boolean => {
    const res = updateCustomerBakiEntry(bakiRecords, customerId, entryId, input);
    if (!res.ok) {
      showToast(res.error || 'লেনদেন আপডেট করা যায়নি।', 'error');
      return false;
    }
    const updatedCustomer = res.updatedRecords.find((c) => c.id === customerId);
    if (updatedCustomer) {
      const synced = syncCustomerBakiIncomeTransactions({
        transactions,
        customer: updatedCustomer,
        inventory,
      });
      setTransactions(synced.updatedTransactions);
    }
    setBakiRecords(res.updatedRecords);
    showToast('লেনদেন আপডেট হয়েছে ও আয় সমন্বয় করা হয়েছে।');
    return true;
  };

  const handleDeleteCustomerEntry = (customerId: string, entryId: string) => {
    const res = deleteCustomerBakiEntry(bakiRecords, customerId, entryId);
    if (!res.ok) {
      showToast(res.error || 'লেনদেন মুছা যায়নি।', 'error');
      return;
    }
    const updatedCustomer = res.updatedRecords.find((c) => c.id === customerId);
    if (updatedCustomer) {
      const synced = syncCustomerBakiIncomeTransactions({
        transactions,
        customer: updatedCustomer,
        inventory,
      });
      setTransactions(synced.updatedTransactions);
    }
    setBakiRecords(res.updatedRecords);
    showToast('লেনদেন মুছে ফেলা হয়েছে।');
  };

  const handleSaveLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const principalAmount = parseAmountValue(loanForm.principalAmount);
    const totalPayable = parseAmountValue(loanForm.totalPayable) || principalAmount;

    if (!loanForm.lenderName.trim() || principalAmount <= 0 || totalPayable < principalAmount) {
      showToast('দাতার নাম ও সঠিক লোনের পরিমাণ দিন।', 'error');
      return;
    }

    const rec: LoanRecord = {
      id: `loan-${Date.now()}`,
      lenderName: loanForm.lenderName.trim(),
      lenderType: loanForm.lenderType,
      principalAmount,
      totalPayable,
      paidAmount: 0,
      installmentType: loanForm.installmentType,
      startDate: loanForm.startDate,
      time: getCurrentTime12h(),
      ...(loanForm.installmentDueDate
        ? { installmentDueDate: loanForm.installmentDueDate }
        : {}),
      note: loanForm.note.trim(),
      repayments: [],
      createdAt: Date.now(),
    };
    setLoans((prev) => [rec, ...prev]);
    setLoanModalOpen(false);
    setLoanForm({
      lenderName: '',
      lenderType: 'ব্যক্তিগত / মহাজন',
      principalAmount: '',
      totalPayable: '',
      installmentType: 'মাসিক',
      startDate: todayStr,
      installmentDueDate: '',
      note: '',
    });
    showToast('নতুন ব্যবসা লোন যুক্ত হয়েছে ও ক্যাশে যোগ হয়েছে।');
  };

  const handleRepayLoan = (
    loanId: string,
    amount: number,
    date: string,
    note: string
  ): boolean => {
    const res = applyLoanRepayment(loans, loanId, amount, date, note);
    if (!res.ok) {
      showToast(res.error || 'লোন পরিশোধ ব্যর্থ হয়েছে।', 'error');
      return false;
    }
    setLoans(res.updatedLoans);
    showToast(`৳ ${amount.toLocaleString('en-US')} লোন কিস্তি পরিশোধ হয়েছে।`);
    return true;
  };

  const handleUpdateLoanDueDate = (loanId: string, installmentDueDate: string) => {
    setLoans((prev) =>
      prev.map((l) =>
        l.id === loanId
          ? {
              ...l,
              installmentDueDate: installmentDueDate || undefined,
            }
          : l
      )
    );
    showToast(
      installmentDueDate
        ? 'কিস্তি পরিশোধের তারিখ আপডেট হয়েছে।'
        : 'কিস্তি পরিশোধের তারিখ মুছে ফেলা হয়েছে।'
    );
  };

  const handleCreateSavingsFund = (rawName: string): boolean => {
    const trimmed = rawName.trim();
    if (!trimmed) {
      showToast('সঞ্চয় খাতের নাম লিখুন।', 'error');
      return false;
    }
    const exists = savingsFunds.some(
      (f) => f.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      showToast('এই নামে একটি সঞ্চয় খাত ইতিমধ্যে রয়েছে।', 'error');
      return false;
    }
    const newFund: SavingsFundItem = {
      id: `sf-${Date.now()}`,
      name: trimmed,
      createdAt: Date.now(),
    };
    setSavingsFunds((prev) => [...prev, newFund]);
    showToast(`নতুন সঞ্চয় খাত "${trimmed}" তৈরি হয়েছে।`);
    return true;
  };

  const handleDeleteSavingsFund = (fundId: string, fundName: string) => {
    const hasEntries = savings.some((s) => s.fundName.trim() === fundName.trim());
    if (hasEntries) {
      showToast('এই খাতে জমা/উত্তোলনের হিসাব রয়েছে; আগে এন্ট্রিগুলো মুছুন।', 'error');
      return;
    }
    setSavingsFunds((prev) => prev.filter((f) => f.id !== fundId));
    showToast(`সঞ্চয় খাত "${fundName}" মুছে ফেলা হয়েছে।`);
  };

  const openSavingsModal = (action: SavingsAction, defaultFundName?: string) => {
    const fundSummaries = calculateSavingsByFund(savings, savingsFunds);
    const positiveFund = fundSummaries.find((f) => f.balance > 0)?.fundName;
    const firstFund =
      defaultFundName ||
      (action !== 'deposit' ? positiveFund : undefined) ||
      savingsFunds[0]?.name ||
      DEFAULT_SAVINGS_FUNDS[0];
    setSavingsForm({
      fundName: firstFund,
      customFundName: '',
      isCreatingNewFund: false,
      action,
      amount: '',
      date: todayStr,
      note: '',
    });
    setSavingsModalOpen(true);
  };

  const handleSaveSavings = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmountValue(savingsForm.amount);
    const targetFundName = savingsForm.isCreatingNewFund
      ? savingsForm.customFundName.trim()
      : savingsForm.fundName.trim();

    if (!targetFundName || amount <= 0) {
      showToast('সঞ্চয় খাতের নাম ও সঠিক টাকার পরিমাণ দিন।', 'error');
      return;
    }

    const fundSummaries = calculateSavingsByFund(savings, savingsFunds);
    const currentFundSummary = fundSummaries.find(
      (f) => f.fundName.toLowerCase() === targetFundName.toLowerCase()
    );
    const currentFundBalance = currentFundSummary?.balance ?? 0;

    if (savingsForm.action === 'withdraw' || savingsForm.action === 'to_cash') {
      if (amount > currentFundBalance) {
        showToast(
          `"${targetFundName}" খাতে পর্যাপ্ত ব্যালেন্স নেই (বর্তমান ব্যালেন্স: ৳${currentFundBalance})।`,
          'error'
        );
        return;
      }
      if (amount > summary.netSavingsBalance) {
        showToast(
          `মোট সঞ্চয় ব্যালেন্সের (৳${summary.netSavingsBalance}) বেশি উত্তোলন করা যাবে না।`,
          'error'
        );
        return;
      }
    }

    let resolvedFundId = savingsFunds.find(
      (f) => f.name.trim().toLowerCase() === targetFundName.toLowerCase()
    )?.id;

    if (!resolvedFundId) {
      const createdFund: SavingsFundItem = {
        id: `sf-${Date.now()}`,
        name: targetFundName,
        createdAt: Date.now(),
      };
      resolvedFundId = createdFund.id;
      setSavingsFunds((prev) => [...prev, createdFund]);
    }

    const rec: SavingsRecord = {
      id: `sav-${Date.now()}`,
      fundId: resolvedFundId,
      fundName: targetFundName,
      action: savingsForm.action,
      amount,
      date: savingsForm.date,
      time: getCurrentTime12h(),
      note: savingsForm.note.trim(),
      createdAt: Date.now(),
    };
    setSavings((prev) => [rec, ...prev]);
    setSavingsModalOpen(false);
    setSavingsForm({
      fundName: targetFundName,
      customFundName: '',
      isCreatingNewFund: false,
      action: 'deposit',
      amount: '',
      date: todayStr,
      note: '',
    });
    showToast(
      savingsForm.action === 'deposit'
        ? `৳ ${amount.toLocaleString('en-US')} "${targetFundName}" খাতে জমা হয়েছে (ক্যাশ থেকে সমন্বয় হয়েছে)।`
        : savingsForm.action === 'to_cash'
          ? `৳ ${amount.toLocaleString('en-US')} "${targetFundName}" খাত থেকে ক্যাশে আনা হয়েছে।`
          : `৳ ${amount.toLocaleString('en-US')} "${targetFundName}" খাত থেকে উত্তোলন হয়েছে।`
    );
  };

  const openLossModal = (existing?: LossRecord) => {
    if (existing) {
      setEditingLossId(existing.id);
      setLossForm({
        whatLost: existing.whatLost,
        reason: existing.reason,
        amount: String(existing.amount),
        date: existing.date,
      });
    } else {
      setEditingLossId(null);
      setLossForm({
        whatLost: '',
        reason: '',
        amount: '',
        date: todayStr,
      });
    }
    setLossModalOpen(true);
  };

  const handleSaveLoss = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmountValue(lossForm.amount);
    const check = validateLossInput({
      whatLost: lossForm.whatLost,
      reason: lossForm.reason,
      amount,
      date: lossForm.date,
    });
    if (!check.ok) {
      showToast(check.error || 'সঠিক তথ্য দিন।', 'error');
      return;
    }

    if (editingLossId) {
      setLosses((prev) =>
        prev.map((item) =>
          item.id === editingLossId
            ? {
                ...item,
                whatLost: lossForm.whatLost.trim(),
                reason: lossForm.reason.trim(),
                amount,
                date: lossForm.date,
              }
            : item
        )
      );
      showToast('আর্থিক ক্ষতির তথ্য আপডেট হয়েছে।');
    } else {
      const rec: LossRecord = {
        id: `loss-${Date.now()}`,
        whatLost: lossForm.whatLost.trim(),
        reason: lossForm.reason.trim(),
        amount,
        date: lossForm.date,
        time: getCurrentTime12h(),
        createdAt: Date.now(),
      };
      setLosses((prev) => [rec, ...prev]);
      showToast('নতুন আর্থিক ক্ষতি সংরক্ষিত হয়েছে।');
    }
    setLossModalOpen(false);
  };

  const openHouseholdModal = (existing?: DocumentComputerTx) => {
    if (existing) {
      setEditingHouseholdId(existing.id);
      setHouseholdForm({
        householdCategory: existing.householdCategory || HOUSEHOLD_CATEGORIES[0],
        amount: String(existing.amount),
        date: existing.date,
        note: existing.note || '',
      });
    } else {
      setEditingHouseholdId(null);
      setHouseholdForm({
        householdCategory: HOUSEHOLD_CATEGORIES[0],
        amount: '',
        date: todayStr,
        note: '',
      });
    }
    setHouseholdModalOpen(true);
  };

  const handleSaveHousehold = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmountValue(householdForm.amount);
    if (!amount || amount <= 0) {
      showToast('সঠিক টাকার পরিমাণ দিন।', 'error');
      return;
    }

    const cat = householdForm.householdCategory || HOUSEHOLD_CATEGORIES[0];
    const cleanNote = householdForm.note.trim();
    const resolvedTitle = `সংসার খরচ: ${cat}`;

    if (editingHouseholdId) {
      setTransactions((prev) =>
        prev.map((tx) =>
          tx.id === editingHouseholdId
            ? {
                ...tx,
                kind: 'expense',
                title: resolvedTitle,
                category: 'সংসার খরচ',
                person: 'Tanvir',
                isHousehold: true,
                householdCategory: cat,
                amount,
                date: householdForm.date,
                note: cleanNote,
              }
            : tx
        )
      );
      showToast('সংসার খরচ আপডেট হয়েছে।');
    } else {
      const newTx: DocumentComputerTx = {
        id: `tx-hh-${Date.now()}`,
        kind: 'expense',
        title: resolvedTitle,
        category: 'সংসার খরচ',
        person: 'Tanvir',
        isHousehold: true,
        householdCategory: cat,
        amount,
        date: householdForm.date,
        time: getCurrentTime12h(),
        note: cleanNote,
        createdAt: Date.now(),
      };
      setTransactions((prev) => [newTx, ...prev]);
      showToast('নতুন সংসার খরচ সংরক্ষিত হয়েছে ও ক্যাশ থেকে সমন্বয় হয়েছে।');
    }

    setHouseholdModalOpen(false);
  };

  const handleDeleteHousehold = (id: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    showToast('সংসার খরচ মুছে ফেলা হয়েছে।');
  };

  const handleQuickAction = (
    action: DocumentComputerTxKind | 'savings_deposit' | 'baki_add' | 'household_expense'
  ) => {
    if (action === 'savings_deposit') {
      openSavingsModal('deposit');
    } else if (action === 'baki_add') {
      setBakiModalOpen(true);
    } else if (action === 'household_expense') {
      openHouseholdModal();
    } else {
      openTxModal(action);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-center text-2xl font-bold text-slate-900">ডকুমেন্ট কম্পিউটার</h1>
          <p className="mt-1 text-center text-sm text-slate-500">
            ইনভেন্টরি, দৈনিক আয়-খরচ, টুলস, বাকি, লোন ও সঞ্চয় প্যানেল
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="document-computer-pin" className="block text-xs font-semibold text-slate-700">
                সিকিউরিটি পিন কোড
              </label>
              <input
                id="document-computer-pin"
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="পিন দিন (যেমন: 1234)"
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-center text-lg font-bold tracking-widest text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
              />
            </div>

            {pinError && (
              <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-rose-600">
                <AlertCircle className="h-4 w-4" />
                <span>{pinError}</span>
              </p>
            )}

            <button
              type="submit"
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              <Unlock className="h-4 w-4" />
              <span>ডকুমেন্ট কম্পিউটারে প্রবেশ করুন</span>
            </button>
          </form>

          <div className="mt-5 flex items-center justify-center border-t border-slate-100 pt-4 text-xs text-slate-500">
            <a href="/" className="hover:text-slate-900 hover:underline">
              ← মূল ওয়েবসাইট
            </a>
          </div>
        </div>
      </div>
    );
  }

  const handleOpenAddTool = () => {
    setToolForm({
      name: '',
      purchaseDate: todayStr,
      purchaseCost: '',
      note: '',
      recordExpense: true,
    });
    setToolModalOpen(true);
  };

  const handleSaveTool = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addDocumentComputerTool(tools, {
      name: toolForm.name,
      purchaseDate: toolForm.purchaseDate,
      purchaseCost: parseAmountValue(toolForm.purchaseCost),
      note: toolForm.note,
    });
    if (!res.ok) {
      showToast(res.error || 'টুলস যোগ করা যায়নি।', 'error');
      return;
    }
    setTools(res.updatedTools);

    const cost = parseAmountValue(toolForm.purchaseCost);
    if (toolForm.recordExpense && cost > 0) {
      const newTx: DocumentComputerTx = {
        id: `tx-${Date.now()}`,
        kind: 'tools_expense',
        title: `টুলস ক্রয়: ${toolForm.name.trim()}`,
        category: 'টুলস খরচ',
        amount: cost,
        date: toolForm.purchaseDate,
        time: getCurrentTime12h(),
        toolName: toolForm.name.trim(),
        note: toolForm.note.trim() ? `ক্রয় নোট: ${toolForm.note.trim()}` : 'টুলস ও সফটওয়্যার ক্রয় খরচ',
        createdAt: Date.now(),
      };
      setTransactions((prev) => [newTx, ...prev]);
    }

    setToolModalOpen(false);
    showToast(`"${toolForm.name.trim()}" সফলভাবে যুক্ত হয়েছে!`);
  };

  const handleDeleteTool = (id: string) => {
    const res = deleteDocumentComputerTool(tools, id);
    if (!res.ok) {
      showToast(res.error || 'টুলস মোছা যায়নি।', 'error');
      return;
    }
    setTools(res.updatedTools);
    showToast('টুলস সফলভাবে মুছে ফেলা হয়েছে।');
  };

  const navItems: Array<{
    id: DocumentComputerTab;
    label: string;
    mobileLabel?: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
    { id: 'ledger', label: 'আয়-খরচ', icon: Receipt },
    { id: 'inventory', label: 'ইনভেন্টরি', icon: Package },
    { id: 'baki_loan', label: 'বাকি ও লোন', icon: BookOpen },
    { id: 'customers', label: 'কাস্টমার', icon: Contact },
    { id: 'savings', label: 'সঞ্চয়', icon: PiggyBank },
    { id: 'household', label: 'সংসার খরচ', mobileLabel: 'সংসার', icon: Users },
    { id: 'loss', label: 'আর্থিক ক্ষতি', mobileLabel: 'ক্ষতি', icon: AlertTriangle },
    { id: 'reports', label: 'রিপোর্ট', icon: BarChart3 },
    { id: 'tools', label: 'টুলস', icon: Wrench },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 md:pb-10 print:bg-white print:pb-0">
      {/* Two-Row Sticky Header on Desktop, Compact App Bar on Mobile */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md print:hidden">
        {/* Row 1: Expanded Brand + Action Buttons */}
        <div className="mx-auto flex min-h-[60px] max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-2 sm:flex-nowrap sm:gap-4 sm:py-2">
          <a
            href="/document-computer"
            className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 via-teal-50/50 to-transparent px-3.5 py-2 transition-colors hover:border-emerald-300 sm:w-auto sm:flex-1"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs sm:h-10 sm:w-10">
              <Monitor className="h-5 w-5" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-xl font-bold tracking-wide text-slate-900 sm:text-2xl">
                ডকুমেন্ট কম্পিউটার
              </span>
              <span className="block truncate text-[11px] font-medium text-emerald-700">
                অনলাইন প্রিন্ট, সার্ভিস, ইনভেন্টরি ও হিসাব ম্যানেজমেন্ট প্যানেল
              </span>
            </span>
          </a>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setReminderOpen(true)}
              aria-label={`সর্বোচ্চ বিক্রয়কৃত প্রডাক্টের স্টক রিমাইন্ডার (${topSellerReminders.totalCount}টি)`}
              className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                topSellerReminders.outOfStockCount > 0
                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : topSellerReminders.totalCount > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {topSellerReminders.totalCount > 0 ? (
                <BellRing className="h-4 w-4 shrink-0" />
              ) : (
                <Bell className="h-4 w-4 shrink-0" />
              )}
              <span className="hidden sm:inline">রিমাইন্ডার</span>
              {topSellerReminders.totalCount > 0 && (
                <span
                  data-testid="stock-reminder-badge"
                  className={`inline-flex min-w-[20px] items-center justify-center rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums ${
                    topSellerReminders.outOfStockCount > 0 ? 'bg-rose-600' : 'bg-amber-600'
                  }`}
                >
                  {topSellerReminders.totalCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSmsVerifyModalOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 sm:px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap"
            >
              <span>💬 SMS যাচাই</span>
            </button>
            <button
              type="button"
              onClick={() => setShopQrModalOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2.5 sm:px-3 text-xs font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap"
            >
              <span>📱 দোকান QR</span>
            </button>
            <a
              href="https://localmarket247.top/print/print.php"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 sm:px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
            >
              <span>🖨️ প্রিন্ট প্যানেল</span>
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 sm:px-3 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">লগআউট</span>
            </button>
          </div>
        </div>

        {/* Row 2: Desktop Navigation Tabs (Full width, no horizontal scrollbar) */}
        <div className="hidden border-t border-slate-100 bg-slate-50/70 md:block">
          <nav
            aria-label="প্রধান মেনু"
            className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-0.5 px-4 text-sm font-semibold text-slate-600"
          >
            {navItems.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === 'customers') setCustomersSubView('list');
                  setActiveTab(tab.id);
                }}
                className={`min-h-[42px] whitespace-nowrap shrink-0 border-b-2 px-1 transition-colors ${
                  activeTab === tab.id
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <ShopQrModal isOpen={shopQrModalOpen} onClose={() => setShopQrModalOpen(false)} />
      <SmsVerifyModal isOpen={smsVerifyModalOpen} onClose={() => setSmsVerifyModalOpen(false)} />

      {/* Toast Banner */}
      {toast && (
        <div className="mx-auto max-w-6xl px-4 pt-3">
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold ${
              toast.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Immediate Post-Sale Top-Seller Stock Reminder Alert */}
      {stockAlertBanner && (
        <div className="mx-auto max-w-6xl px-4 pt-3 print:hidden">
          <div
            role="alert"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold sm:text-sm ${
              stockAlertBanner.severity === 'out_of_stock'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : stockAlertBanner.severity === 'low_stock'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 shrink-0" />
              <span>{stockAlertBanner.text}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setReminderOpen(true);
                  setStockAlertBanner(null);
                }}
                className="min-h-[32px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
              >
                রিমাইন্ডার খুলুন
              </button>
              <button
                type="button"
                onClick={() => setStockAlertBanner(null)}
                aria-label="স্টক সতর্কতা বন্ধ করুন"
                className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-5">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500">
              লোড হচ্ছে...
            </div>
          }
        >
          {activeTab === 'dashboard' && (
            <DocumentComputerDashboardTab
              summary={summary}
              monthlySummary={monthlySummary}
              todaySummary={todaySummary}
              currentMonthPrefix={currentMonthPrefix}
              recentTransactions={currentMonthTransactions}
              topSellerReminders={topSellerReminders}
              reminderBannerDismissed={reminderBannerDismissed}
              onDismissReminderBanner={handleDismissReminderBanner}
              onOpenReminderCenter={() => setReminderOpen(true)}
              onQuickAction={handleQuickAction}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'ledger' && (
            <DocumentComputerLedgerTab
              transactions={transactions}
              onAddNew={(kind) => openTxModal(kind)}
              onEdit={(tx) => (isHouseholdTx(tx) ? openHouseholdModal(tx) : openTxModal(tx.kind, tx))}
              onDelete={(id) => {
                setTransactions((prev) => prev.filter((t) => t.id !== id));
                showToast('লেনদেন মুছে ফেলা হয়েছে।');
              }}
            />
          )}

          {activeTab === 'inventory' && (
            <DocumentComputerInventoryTab
              todayStr={todayStr}
              inventory={inventory}
              purchases={purchases}
              salesInvoices={salesInvoices}
              bakiRecords={bakiRecords}
              invoiceShopSettings={invoiceShopSettings}
              soldProductIds={soldProductIds}
              topSellerReminders={topSellerReminders}
              onAddProduct={() => openProductModal()}
              onEditProduct={(item) => openProductModal(item)}
              onDeleteProduct={(id) => {
                const target = inventory.find((i) => i.id === id);
                const check = canDeleteInventoryItem(target, transactions, bakiRecords);
                if (!check.ok) {
                  showToast(
                    check.error || 'বিক্রয় হওয়া পণ্য ডিলিট করা যাবে না।',
                    'error'
                  );
                  return;
                }
                setInventory((prev) => prev.filter((i) => i.id !== id));
                showToast('পণ্য মুছে ফেলা হয়েছে।');
              }}
              onRestockProduct={handleRestockProduct}
              onSellProduct={openSellModal}
              onPromoteProduct={handlePromoteInventoryProduct}
              onSavePurchase={handleSavePurchase}
              onPayPurchaseDue={handlePayPurchaseDue}
              onDeletePurchase={handleDeletePurchase}
              onSaveSalesInvoice={handleSaveSalesInvoice}
              onPaySalesInvoiceDue={handlePaySalesInvoiceDue}
              onDeleteSalesInvoice={handleDeleteSalesInvoice}
              onUpdateInvoicePrintPrefs={handleUpdateInvoicePrintPrefs}
              onUpdateInvoiceShopSettings={(next) => {
                setInvoiceShopSettings(next);
                showToast('দোকানের ইনভয়েস তথ্য সংরক্ষিত হয়েছে।');
              }}
            />
          )}

          {activeTab === 'baki_loan' && (
            <DocumentComputerBakiLoanTab
              todayStr={todayStr}
              bakiRecords={bakiRecords}
              inventory={inventory}
              loans={loans}
              selectedCustomerId={selectedCustomerId}
              onSelectCustomer={setSelectedCustomerId}
              onOpenCreateCustomer={() => setBakiModalOpen(true)}
              onUpdateCustomer={handleUpdateCustomer}
              onDeleteCustomer={handleDeleteCustomer}
              onAddCustomerEntry={handleAddCustomerEntry}
              onUpdateCustomerEntry={handleUpdateCustomerEntry}
              onDeleteCustomerEntry={handleDeleteCustomerEntry}
              onAddLoan={() => setLoanModalOpen(true)}
              onRepayLoan={handleRepayLoan}
              onUpdateLoanDueDate={handleUpdateLoanDueDate}
              onDeleteLoan={(id) => {
                setLoans((prev) => prev.filter((l) => l.id !== id));
                showToast('লোন রেকর্ড মুছে ফেলা হয়েছে।');
              }}
            />
          )}

          {activeTab === 'customers' && (
            <DocumentComputerCustomersTab
              todayStr={todayStr}
              customers={unifiedCustomers}
              inventory={inventory}
              shopSettings={invoiceShopSettings}
              promoLogs={promoLogs}
              initialSubView={customersSubView}
              preselectedProductId={promoteProductId}
              printSyncState={printSyncState}
              onSyncPrintCustomers={() => handleSyncPrintCustomers(false)}
              onSavePrintSyncToken={handleConnectPrintSyncToken}
              onDismissPrintCustomer={handleDismissPrintCustomer}
              onClearPreselectedProduct={() => setPromoteProductId(null)}
              onSaveCustomer={handleSaveManualCustomer}
              onBulkAddCustomers={handleBulkAddCustomers}
              onDeleteCustomer={handleDeleteManualCustomer}
              onToggleOptOut={handleToggleCustomerOptOut}
              onLogCampaign={handleLogPromoCampaign}
              onDeleteCampaignLog={handleDeletePromoCampaignLog}
              onShowToast={(text, type) => showToast(text, type)}
            />
          )}

          {activeTab === 'savings' && (
            <DocumentComputerSavingsTab
              savings={savings}
              savingsFunds={savingsFunds}
              onAddSavings={(action, defaultFundName) => openSavingsModal(action, defaultFundName)}
              onCreateFund={handleCreateSavingsFund}
              onDeleteFund={handleDeleteSavingsFund}
              onDeleteSavings={(id) => {
                setSavings((prev) => prev.filter((s) => s.id !== id));
                showToast('সঞ্চয় রেকর্ড মুছে ফেলা হয়েছে।');
              }}
            />
          )}

          {activeTab === 'household' && (
            <DocumentComputerHouseholdTab
              todayStr={todayStr}
              transactions={transactions}
              onAddHousehold={() => openHouseholdModal()}
              onEditHousehold={(tx) => openHouseholdModal(tx)}
              onDeleteHousehold={handleDeleteHousehold}
            />
          )}

          {activeTab === 'loss' && (
            <DocumentComputerLossTab
              todayStr={todayStr}
              losses={losses}
              onAddLoss={() => openLossModal()}
              onEditLoss={(item) => openLossModal(item)}
              onDeleteLoss={(id) => {
                setLosses((prev) => prev.filter((l) => l.id !== id));
                showToast('আর্থিক ক্ষতির এন্ট্রি মুছে ফেলা হয়েছে।');
              }}
            />
          )}

          {activeTab === 'reports' && (
            <DocumentComputerReportsTab
              todayStr={todayStr}
              transactions={transactions}
              bakiRecords={bakiRecords}
              loans={loans}
              savings={savings}
              losses={losses}
              inventory={inventory}
              onRestockProduct={handleRestockProduct}
            />
          )}

          {activeTab === 'tools' && (
            <DocumentComputerToolsTab
              todayStr={todayStr}
              tools={tools}
              transactions={transactions}
              onOpenAddTool={handleOpenAddTool}
              onQuickToolIncome={(toolName) => openTxModal('tools_income', undefined, toolName)}
              onDeleteTool={handleDeleteTool}
            />
          )}
        </Suspense>
      </main>

      {/* Mobile Fixed Bottom Navigation (Thumb Zone <= 64px height) */}
      <nav
        aria-label="মোবাইল ন্যাভিগেশন"
        className="fixed right-0 bottom-0 left-0 z-30 flex h-16 items-center overflow-x-auto border-t border-slate-200 bg-white/95 px-1 backdrop-blur-md md:hidden print:hidden"
      >
        {navItems.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'customers') setCustomersSubView('list');
                setActiveTab(tab.id);
              }}
              className={`flex min-w-[60px] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold transition-colors ${
                isActive ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-full px-0.5">{tab.mobileLabel || tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* 1) Transaction Modal (Income / Expense / Tools) */}
      {txModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingTxId ? 'লেনদেন এডিট করুন' : 'নতুন সার্ভিস / রিচার্জ / টুলস / খরচ'}
              </h3>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                aria-label="মডাল বন্ধ করুন"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTx} className="mt-4 space-y-4">
              <div>
                <label htmlFor="tx-kind" className="block text-xs font-semibold text-slate-700">
                  লেনদেনের ধরন
                </label>
                <select
                  id="tx-kind"
                  value={txForm.kind}
                  onChange={(e) => {
                    const nextKind = e.target.value as DocumentComputerTxKind;
                    setTxForm((prev) => {
                      const wasAutoTitle =
                        !prev.title.trim() ||
                        RECHARGE_COMMISSION_TYPES.includes(prev.title.trim() as RechargeCommissionType) ||
                        SHOP_SERVICE_TYPES.includes(prev.title.trim() as ShopServiceType);
                      return {
                        ...prev,
                        kind: nextKind,
                        inventoryId: '',
                        title:
                          nextKind === 'recharge_income' && wasAutoTitle
                            ? prev.commissionType
                            : nextKind === 'service_income' && wasAutoTitle
                              ? prev.serviceType
                              : wasAutoTitle
                                ? ''
                                : prev.title,
                      };
                    });
                  }}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                >
                  {editingTxId && txForm.kind === 'income' && (
                    <option value="income">পণ্য বিক্রি (+)</option>
                  )}
                  <option value="service_income">দোকানের সার্ভিস হতে আয় (+)</option>
                  <option value="recharge_income">রিচার্জ ও কমিশন আয় (+)</option>
                  <option value="expense">দৈনিক খরচ (-)</option>
                  <option value="tools_income">টুলস থেকে আয় (+)</option>
                  <option value="tools_expense">টুলস ক্রেডিট / খরচ (-)</option>
                </select>
              </div>

              {!editingTxId && txForm.kind === 'income' && inventory.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label htmlFor="tx-inv" className="block text-xs font-semibold text-slate-700">
                      স্টক থেকে বিক্রি (ঐচ্ছিক)
                    </label>
                    <select
                      id="tx-inv"
                      value={txForm.inventoryId}
                      onChange={(e) => {
                        const id = e.target.value;
                        const item = inventory.find((i) => i.id === id);
                        const qty = Math.max(1, Math.floor(Number(txForm.quantity) || 1));
                        setTxForm((prev) => ({
                          ...prev,
                          inventoryId: id,
                          title: item ? `${item.name} বিক্রি (${qty} পিস)` : prev.title,
                          amount: item ? String(item.sellingPrice * qty) : prev.amount,
                        }));
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                    >
                      <option value="">সাধারণ আয় (স্টক নয়)</option>
                      {inventory.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} (স্টক: {i.stock})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="tx-qty" className="block text-xs font-semibold text-slate-700">
                      পরিমাণ
                    </label>
                    <input
                      id="tx-qty"
                      type="number"
                      min={1}
                      disabled={!txForm.inventoryId}
                      value={txForm.quantity}
                      onChange={(e) => {
                        const qty = Math.max(1, Math.floor(Number(e.target.value) || 1));
                        const item = inventory.find((i) => i.id === txForm.inventoryId);
                        setTxForm((prev) => ({
                          ...prev,
                          quantity: e.target.value,
                          title: item ? `${item.name} বিক্রি (${qty} পিস)` : prev.title,
                          amount: item ? String(item.sellingPrice * qty) : prev.amount,
                        }));
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums disabled:opacity-50"
                    />
                  </div>
                </div>
              )}

              {txForm.kind === 'service_income' && (
                <div>
                  <label htmlFor="tx-service-type" className="block text-xs font-semibold text-slate-700">
                    সার্ভিসের ধরন
                  </label>
                  <select
                    id="tx-service-type"
                    value={txForm.serviceType}
                    onChange={(e) => {
                      const nextService = e.target.value as ShopServiceType;
                      setTxForm((prev) => {
                        const wasAutoTitle =
                          !prev.title.trim() ||
                          SHOP_SERVICE_TYPES.includes(prev.title.trim() as ShopServiceType);
                        return {
                          ...prev,
                          serviceType: nextService,
                          title: wasAutoTitle ? nextService : prev.title,
                        };
                      });
                    }}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                  >
                    {SHOP_SERVICE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {txForm.kind === 'recharge_income' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="tx-comm-type" className="block text-xs font-semibold text-slate-700">
                      কমিশনের ধরন
                    </label>
                    <select
                      id="tx-comm-type"
                      value={txForm.commissionType}
                      onChange={(e) => {
                        const nextType = e.target.value as RechargeCommissionType;
                        setTxForm((prev) => {
                          const wasAutoTitle =
                            !prev.title.trim() ||
                            RECHARGE_COMMISSION_TYPES.includes(prev.title.trim() as RechargeCommissionType);
                          return {
                            ...prev,
                            commissionType: nextType,
                            title: wasAutoTitle ? nextType : prev.title,
                          };
                        });
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                    >
                      {RECHARGE_COMMISSION_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="tx-operator" className="block text-xs font-semibold text-slate-700">
                      অপারেটর
                    </label>
                    <select
                      id="tx-operator"
                      value={txForm.operatorName}
                      onChange={(e) =>
                        setTxForm((prev) => ({ ...prev, operatorName: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                    >
                      {MOBILE_OPERATORS.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {(txForm.kind === 'tools_income' || txForm.kind === 'tools_expense') && (
                <div>
                  <label htmlFor="tx-tool" className="block text-xs font-semibold text-slate-700">
                    টুলসের নাম
                  </label>
                  <select
                    id="tx-tool"
                    value={txForm.toolName}
                    onChange={(e) => setTxForm((prev) => ({ ...prev, toolName: e.target.value }))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                  >
                    {tools.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}


              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tx-amount" className="block text-xs font-semibold text-slate-700">
                    টাকার পরিমাণ (৳)
                  </label>
                  <AmountCalcInput
                    id="tx-amount"
                    required
                    min={1}
                    value={txForm.amount}
                    onValueChange={(val) => setTxForm((prev) => ({ ...prev, amount: val }))}
                    placeholder="0 বা 250+150"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="tx-date" className="block text-xs font-semibold text-slate-700">
                    তারিখ
                  </label>
                  <DateInputDMY
                    id="tx-date"
                    required
                    value={txForm.date}
                    onValueChange={(val) => setTxForm((prev) => ({ ...prev, date: val }))}
                    wrapperClassName="mt-1"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                  />
                </div>
              </div>

              {(txForm.kind === 'service_income' || txForm.kind === 'income' || txForm.kind === 'tools_income') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="tx-cust-name" className="block text-xs font-semibold text-slate-700">
                      কাস্টমারের নাম (ঐচ্ছিক)
                    </label>
                    <input
                      id="tx-cust-name"
                      type="text"
                      value={txForm.customerName}
                      onChange={(e) =>
                        setTxForm((prev) => ({ ...prev, customerName: e.target.value }))
                      }
                      placeholder="সার্ভিস কাস্টমার লিস্টের জন্য"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="tx-cust-phone" className="block text-xs font-semibold text-slate-700">
                      কাস্টমার মোবাইল (ঐচ্ছিক)
                    </label>
                    <input
                      id="tx-cust-phone"
                      type="tel"
                      value={txForm.customerPhone}
                      onChange={(e) =>
                        setTxForm((prev) => ({ ...prev, customerPhone: e.target.value }))
                      }
                      placeholder="017XXXXXXXX"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="tx-note" className="block text-xs font-semibold text-slate-700">
                  নোট (ঐচ্ছিক)
                </label>
                <input
                  id="tx-note"
                  type="text"
                  value={txForm.note}
                  onChange={(e) => setTxForm((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="অতিরিক্ত তথ্য..."
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setTxModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2) Inventory Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingProductId ? 'পণ্য এডিট করুন' : 'নতুন ইনভেন্টরি পণ্য'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="পণ্য মডাল বন্ধ করুন"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div>
                <label htmlFor="prod-name" className="block text-xs font-semibold text-slate-700">
                  পণ্যের নাম
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="যেমন: Type-C Fast Charger 33W"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="prod-cat" className="block text-xs font-semibold text-slate-700">
                  ক্যাটাগরি
                </label>
                <select
                  id="prod-cat"
                  value={productForm.category}
                  onChange={(e) =>
                    setProductForm((prev) => ({
                      ...prev,
                      category: e.target.value as InventoryCategory,
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                >
                  {INVENTORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-buy" className="block text-xs font-semibold text-slate-700">
                    ক্রয়মূল্য (৳)
                  </label>
                  <AmountCalcInput
                    id="prod-buy"
                    min={0}
                    required
                    value={productForm.purchasePrice}
                    onValueChange={(val) =>
                      setProductForm((prev) => ({ ...prev, purchasePrice: val }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prod-sell" className="block text-xs font-semibold text-slate-700">
                    বিক্রয়মূল্য (৳)
                  </label>
                  <AmountCalcInput
                    id="prod-sell"
                    min={1}
                    required
                    value={productForm.sellingPrice}
                    onValueChange={(val) =>
                      setProductForm((prev) => ({ ...prev, sellingPrice: val }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-stock" className="block text-xs font-semibold text-slate-700">
                    স্টক সংখ্যা
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min={0}
                    required
                    value={productForm.stock}
                    onChange={(e) => setProductForm((prev) => ({ ...prev, stock: e.target.value }))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prod-alert" className="block text-xs font-semibold text-slate-700">
                    লো-স্টক সতর্কতা
                  </label>
                  <input
                    id="prod-alert"
                    type="number"
                    min={0}
                    value={productForm.lowStockAlert}
                    onChange={(e) =>
                      setProductForm((prev) => ({ ...prev, lowStockAlert: e.target.value }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
              </div>

              {!editingProductId && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs font-semibold text-emerald-900">
                  <input
                    id="prod-promote-after"
                    type="checkbox"
                    checked={productForm.promoteAfterSave}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        promoteAfterSave: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-emerald-400 text-emerald-600"
                  />
                  <span>সংরক্ষণের পর কাস্টমারদের নতুন পণ্য জানান (প্রমোশন)</span>
                </label>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3) Quick Sell Modal (Cash or Baki from Inventory) */}
      {sellItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">পণ্য বিক্রি করুন</h3>
                <p className="text-xs text-slate-500">
                  {sellItem.name} · স্টক: {sellItem.stock} পিস
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSellItem(null)}
                aria-label="বিক্রি মডাল বন্ধ করুন"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSell} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sell-qty" className="block text-xs font-semibold text-slate-700">
                    বিক্রির পরিমাণ
                  </label>
                  <input
                    id="sell-qty"
                    type="number"
                    min={1}
                    max={sellItem.stock}
                    required
                    value={sellForm.quantity}
                    onChange={(e) => setSellForm((prev) => ({ ...prev, quantity: e.target.value }))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="sell-price" className="block text-xs font-semibold text-slate-700">
                    প্রতি পিস দাম (৳)
                  </label>
                  <AmountCalcInput
                    id="sell-price"
                    min={1}
                    required
                    value={sellForm.unitPrice}
                    onValueChange={(val) => setSellForm((prev) => ({ ...prev, unitPrice: val }))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50 p-3 text-center">
                <p className="text-xs text-emerald-700">মোট বিল</p>
                <p className="text-xl font-bold text-emerald-800 tabular-nums">
                  ৳{' '}
                  {(
                    (Number(sellForm.quantity) || 0) * parseAmountValue(sellForm.unitPrice)
                  ).toLocaleString('en-US')}
                </p>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">পেমেন্ট ধরন</span>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSellForm((prev) => ({ ...prev, paymentMode: 'cash' }))}
                    className={`min-h-[42px] rounded-xl border text-sm font-semibold ${
                      sellForm.paymentMode === 'cash'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    নগদ (ক্যাশ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSellForm((prev) => ({ ...prev, paymentMode: 'baki' }))}
                    className={`min-h-[42px] rounded-xl border text-sm font-semibold ${
                      sellForm.paymentMode === 'baki'
                        ? 'border-amber-600 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    বাকি খাতায় লিখুন
                  </button>
                </div>
              </div>

              {sellForm.paymentMode === 'baki' ? (
                <div className="space-y-3">
                  {bakiRecords.length > 0 && (
                    <div>
                      <label
                        htmlFor="sell-cust-select"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        কাস্টমার বাছুন (অথবা নতুন লিখুন)
                      </label>
                      <select
                        id="sell-cust-select"
                        value={sellForm.customerId}
                        onChange={(e) => {
                          const cid = e.target.value;
                          const matched = bakiRecords.find((c) => c.id === cid);
                          setSellForm((prev) => ({
                            ...prev,
                            customerId: cid,
                            customerName: matched ? matched.customerName : '',
                            phone: matched ? matched.phone : '',
                          }));
                        }}
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                      >
                        <option value="">+ নতুন কাস্টমার লিখুন</option>
                        {bakiRecords.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.customerName}
                            {c.phone ? ` (${c.phone})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label htmlFor="sell-cust" className="block text-xs font-semibold text-slate-700">
                      কাস্টমারের নাম
                    </label>
                    <input
                      id="sell-cust"
                      type="text"
                      required={!sellForm.customerId}
                      disabled={Boolean(sellForm.customerId)}
                      value={sellForm.customerName}
                      onChange={(e) =>
                        setSellForm((prev) => ({ ...prev, customerName: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm disabled:opacity-70"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="sell-phone" className="block text-xs font-semibold text-slate-700">
                        মোবাইল নম্বর
                      </label>
                      <input
                        id="sell-phone"
                        type="tel"
                        disabled={Boolean(sellForm.customerId)}
                        value={sellForm.phone}
                        onChange={(e) => setSellForm((prev) => ({ ...prev, phone: e.target.value }))}
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm disabled:opacity-70"
                      />
                    </div>
                    <div>
                      <label htmlFor="sell-paid" className="block text-xs font-semibold text-slate-700">
                        অগ্রিম / আংশিক জমা (৳)
                      </label>
                      <AmountCalcInput
                        id="sell-paid"
                        min={0}
                        value={sellForm.paidNow}
                        onValueChange={(val) =>
                          setSellForm((prev) => ({ ...prev, paidNow: val }))
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                      />
                    </div>
                  </div>
                  {(() => {
                    const qtyVal = Math.max(0, Math.floor(Number(sellForm.quantity) || 0));
                    const totalBillVal = qtyVal * parseAmountValue(sellForm.unitPrice);
                    const totalProfitVal = Math.max(
                      0,
                      totalBillVal - sellItem.purchasePrice * qtyVal
                    );
                    const paidNowVal = Math.max(
                      0,
                      Math.min(totalBillVal, parseAmountValue(sellForm.paidNow))
                    );
                    const upfrontProfit =
                      totalBillVal > 0 && paidNowVal > 0
                        ? Math.round((paidNowVal / totalBillVal) * totalProfitVal)
                        : 0;
                    return (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 tabular-nums">
                        মোট লভ্যাংশ: ৳ {totalProfitVal.toLocaleString('en-US')} ·{' '}
                        {upfrontProfit > 0
                          ? `অগ্রিম জমার ৳ ${upfrontProfit.toLocaleString('en-US')} লভ্যাংশ এখন আয় হিসেবে যোগ হবে এবং বাকি টাকা আদায়ের সময় বাকি লভ্যাংশ যোগ হবে।`
                          : 'বাকি টাকা আদায়ের সময় আনুপাতিক লভ্যাংশ আয় হিসেবে যোগ হবে।'}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div>
                  <label htmlFor="sell-note" className="block text-xs font-semibold text-slate-700">
                    নোট (ঐচ্ছিক)
                  </label>
                  <input
                    id="sell-note"
                    type="text"
                    value={sellForm.note}
                    onChange={(e) => setSellForm((prev) => ({ ...prev, note: e.target.value }))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </div>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSellItem(null)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  বিক্রি নিশ্চিত করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4) Create Customer Modal (বাকি খাতা) */}
      {bakiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">নতুন কাস্টমার তৈরি করুন</h3>
              <button
                type="button"
                onClick={() => setBakiModalOpen(false)}
                aria-label="কাস্টমার মডাল বন্ধ করুন"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBaki} className="mt-4 space-y-4">
              <div>
                <label htmlFor="baki-name" className="block text-xs font-semibold text-slate-700">
                  কাস্টমারের নাম
                </label>
                <input
                  id="baki-name"
                  type="text"
                  required
                  value={bakiForm.customerName}
                  onChange={(e) => setBakiForm((prev) => ({ ...prev, customerName: e.target.value }))}
                  placeholder="যেমন: মোঃ রফিকুল ইসলাম"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="baki-phone" className="block text-xs font-semibold text-slate-700">
                    মোবাইল নম্বর (ঐচ্ছিক)
                  </label>
                  <input
                    id="baki-phone"
                    type="tel"
                    value={bakiForm.phone}
                    onChange={(e) => setBakiForm((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="017XXXXXXXX"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="baki-date" className="block text-xs font-semibold text-slate-700">
                    তারিখ
                  </label>
                  <DateInputDMY
                    id="baki-date"
                    required
                    value={bakiForm.date}
                    onValueChange={(val) => setBakiForm((prev) => ({ ...prev, date: val }))}
                    wrapperClassName="mt-1"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="baki-address" className="block text-xs font-semibold text-slate-700">
                    ঠিকানা (ঐচ্ছিক)
                  </label>
                  <input
                    id="baki-address"
                    type="text"
                    value={bakiForm.address}
                    onChange={(e) => setBakiForm((prev) => ({ ...prev, address: e.target.value }))}
                    placeholder="যেমন: চৌরাস্তা বাজার"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="baki-note" className="block text-xs font-semibold text-slate-700">
                    নোট (ঐচ্ছিক)
                  </label>
                  <input
                    id="baki-note"
                    type="text"
                    value={bakiForm.note}
                    onChange={(e) => setBakiForm((prev) => ({ ...prev, note: e.target.value }))}
                    placeholder="অতিরিক্ত তথ্য"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-600">
                  শুরুর লেনদেন থাকলে লিখুন (খালি রাখলেও কাস্টমার তৈরি হবে)
                </p>
                <div>
                  <label htmlFor="baki-desc" className="block text-xs font-semibold text-slate-700">
                    বিবরণ (ঐচ্ছিক)
                  </label>
                  <input
                    id="baki-desc"
                    type="text"
                    value={bakiForm.initialDueDescription}
                    onChange={(e) =>
                      setBakiForm((prev) => ({ ...prev, initialDueDescription: e.target.value }))
                    }
                    placeholder="যেমন: পূর্বের বাকি বা ডিসপ্লে বিল"
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="baki-total" className="block text-xs font-semibold text-slate-700">
                      শুরুর বাকি / দিলাম (৳)
                    </label>
                    <AmountCalcInput
                      id="baki-total"
                      min={0}
                      value={bakiForm.initialDueAmount}
                      onValueChange={(val) =>
                        setBakiForm((prev) => ({ ...prev, initialDueAmount: val }))
                      }
                      placeholder="0"
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="baki-paid" className="block text-xs font-semibold text-slate-700">
                      শুরুর জমা / পেলাম (৳)
                    </label>
                    <AmountCalcInput
                      id="baki-paid"
                      min={0}
                      value={bakiForm.initialPaidAmount}
                      onValueChange={(val) =>
                        setBakiForm((prev) => ({ ...prev, initialPaidAmount: val }))
                      }
                      placeholder="0"
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold tabular-nums"
                    />
                  </div>
                </div>

                {parseAmountValue(bakiForm.initialDueAmount) > 0 && (
                  <div className="space-y-2 border-t border-slate-200 pt-2.5">
                    <span className="block text-xs font-semibold text-slate-700">
                      শুরুর বাকির ধরন
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['service', 'সার্ভিস বাকি'],
                          ['product', 'পণ্য বাকি'],
                          ['general', 'সাধারণ বাকি'],
                        ] as const
                      ).map(([src, lbl]) => (
                        <button
                          key={src}
                          type="button"
                          onClick={() =>
                            setBakiForm((prev) => ({ ...prev, initialDueSource: src }))
                          }
                          className={`min-h-[34px] rounded-lg border px-2 text-xs font-semibold ${
                            bakiForm.initialDueSource === src
                              ? 'border-amber-600 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    {bakiForm.initialDueSource === 'service' && (
                      <div>
                        <label
                          htmlFor="baki-init-svc-type"
                          className="block text-[11px] font-semibold text-slate-700"
                        >
                          সার্ভিসের ধরন
                        </label>
                        <select
                          id="baki-init-svc-type"
                          value={bakiForm.initialServiceType}
                          onChange={(e) =>
                            setBakiForm((prev) => ({
                              ...prev,
                              initialServiceType: e.target.value as ShopServiceType,
                            }))
                          }
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                        >
                          {SHOP_SERVICE_TYPES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {bakiForm.initialDueSource === 'product' && (
                      <div>
                        <label
                          htmlFor="baki-init-profit"
                          className="block text-[11px] font-semibold text-slate-700"
                        >
                          পণ্যের লভ্যাংশ / লাভ (৳)
                        </label>
                        <AmountCalcInput
                          id="baki-init-profit"
                          min={0}
                          value={bakiForm.initialProductProfit}
                          onValueChange={(val) =>
                            setBakiForm((prev) => ({ ...prev, initialProductProfit: val }))
                          }
                          placeholder="যেমন: 300"
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-bold tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setBakiModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-amber-600 text-sm font-semibold text-white hover:bg-amber-500"
                >
                  কাস্টমার তৈরি করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5) Business Loan Modal */}
      {loanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">নতুন ব্যবসা লোন এন্ট্রি</h3>
              <button
                type="button"
                onClick={() => setLoanModalOpen(false)}
                aria-label="লোন মডাল বন্ধ করুন"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLoan} className="mt-4 space-y-4">
              <div>
                <label htmlFor="loan-name" className="block text-xs font-semibold text-slate-700">
                  দাতা / প্রতিষ্ঠানের নাম
                </label>
                <input
                  id="loan-name"
                  type="text"
                  required
                  value={loanForm.lenderName}
                  onChange={(e) => setLoanForm((prev) => ({ ...prev, lenderName: e.target.value }))}
                  placeholder="যেমন: ব্র্যাক / সিটি ব্যাংক / বড় ভাই"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="loan-type" className="block text-xs font-semibold text-slate-700">
                    লোনের উৎস
                  </label>
                  <select
                    id="loan-type"
                    value={loanForm.lenderType}
                    onChange={(e) =>
                      setLoanForm((prev) => ({
                        ...prev,
                        lenderType: e.target.value as LoanLenderType,
                      }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold"
                  >
                    <option value="ব্যাংক">ব্যাংক</option>
                    <option value="এনজিও / কিস্তি">এনজিও / কিস্তি</option>
                    <option value="ব্যক্তিগত / মহাজন">ব্যক্তিগত / মহাজন</option>
                    <option value="অন্যান্য">অন্যান্য</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="loan-inst" className="block text-xs font-semibold text-slate-700">
                    কিস্তির ধরন
                  </label>
                  <select
                    id="loan-inst"
                    value={loanForm.installmentType}
                    onChange={(e) =>
                      setLoanForm((prev) => ({
                        ...prev,
                        installmentType: e.target.value as LoanInstallmentType,
                      }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold"
                  >
                    <option value="দৈনিক">দৈনিক</option>
                    <option value="সাপ্তাহিক">সাপ্তাহিক</option>
                    <option value="মাসিক">মাসিক</option>
                    <option value="এককালীন">এককালীন</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="loan-prin" className="block text-xs font-semibold text-slate-700">
                    মূল লোন নেওয়া (৳)
                  </label>
                  <AmountCalcInput
                    id="loan-prin"
                    required
                    min={1}
                    value={loanForm.principalAmount}
                    onValueChange={(val) =>
                      setLoanForm((prev) => ({
                        ...prev,
                        principalAmount: val,
                        totalPayable: prev.totalPayable || val,
                      }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="loan-pay" className="block text-xs font-semibold text-slate-700">
                    মোট পরিশোধযোগ্য (৳)
                  </label>
                  <AmountCalcInput
                    id="loan-pay"
                    required
                    min={1}
                    value={loanForm.totalPayable}
                    onValueChange={(val) =>
                      setLoanForm((prev) => ({ ...prev, totalPayable: val }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="loan-date" className="block text-xs font-semibold text-slate-700">
                    লোন নেওয়ার তারিখ
                  </label>
                  <DateInputDMY
                    id="loan-date"
                    required
                    value={loanForm.startDate}
                    onValueChange={(val) => setLoanForm((prev) => ({ ...prev, startDate: val }))}
                    wrapperClassName="mt-1"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="loan-due-date"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    কিস্তি পরিশোধের তারিখ
                  </label>
                  <DateInputDMY
                    id="loan-due-date"
                    value={loanForm.installmentDueDate}
                    onValueChange={(val) =>
                      setLoanForm((prev) => ({ ...prev, installmentDueDate: val }))
                    }
                    placeholder="দিন-মাস-বছর (ঐচ্ছিক)"
                    wrapperClassName="mt-1"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="loan-note" className="block text-xs font-semibold text-slate-700">
                  নোট (ঐচ্ছিক)
                </label>
                <input
                  id="loan-note"
                  type="text"
                  value={loanForm.note}
                  onChange={(e) => setLoanForm((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="যেমন: প্রতি মাসের ৫ তারিখ কিস্তি..."
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setLoanModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  লোন সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6) Savings Deposit / Bring-to-Cash / Withdraw Modal */}
      {savingsModalOpen && (() => {
        const fundSummaries = calculateSavingsByFund(savings, savingsFunds);
        const selectedFundBalance =
          fundSummaries.find(
            (f) => f.fundName.toLowerCase() === savingsForm.fundName.trim().toLowerCase()
          )?.balance ?? 0;

        return (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-lg font-bold text-slate-900">
                  {savingsForm.action === 'deposit'
                    ? 'সঞ্চয় জমা (Savings Deposit)'
                    : savingsForm.action === 'to_cash'
                      ? 'সঞ্চয় থেকে ক্যাশে আনুন'
                      : 'সঞ্চয় উত্তোলন (ক্যাশে যাবে না)'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSavingsModalOpen(false)}
                  aria-label="সঞ্চয় মডাল বন্ধ করুন"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveSavings} className="mt-4 space-y-4">
                <div>
                  <span className="block text-xs font-semibold text-slate-700">ধরন</span>
                  <div className="mt-1 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setSavingsForm((prev) => ({ ...prev, action: 'deposit' }))}
                      className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold ${
                        savingsForm.action === 'deposit'
                          ? 'border-sky-600 bg-sky-50 text-sky-800'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      সঞ্চয় জমা
                    </button>
                    <button
                      type="button"
                      onClick={() => setSavingsForm((prev) => ({ ...prev, action: 'to_cash' }))}
                      className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold ${
                        savingsForm.action === 'to_cash'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      ক্যাশে আনুন
                    </button>
                    <button
                      type="button"
                      onClick={() => setSavingsForm((prev) => ({ ...prev, action: 'withdraw' }))}
                      className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold ${
                        savingsForm.action === 'withdraw'
                          ? 'border-amber-600 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      উত্তোলন
                    </button>
                  </div>
                  <p
                    className={`mt-2 rounded-xl px-3 py-2 text-xs font-medium ${
                      savingsForm.action === 'deposit'
                        ? 'bg-sky-50 text-sky-800'
                        : savingsForm.action === 'to_cash'
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {savingsForm.action === 'deposit'
                      ? 'সঞ্চয় জমা করলে হাতে থাকা ক্যাশ থেকে টাকা কমে সঞ্চয় খাতে জমা থাকবে।'
                      : savingsForm.action === 'to_cash'
                        ? 'সঞ্চয় খাত থেকে টাকা কমে হাতে থাকা ক্যাশে (Cash in Hand) যোগ হবে।'
                        : 'সঞ্চয় খাত থেকে টাকা উত্তোলন হবে, তবে হাতে থাকা ক্যাশে যোগ হবে না।'}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="sav-fund" className="block text-xs font-semibold text-slate-700">
                      সঞ্চয়ের খাত / ফান্ড নির্বাচন করুন
                    </label>
                    {savingsForm.action === 'deposit' && (
                      <button
                        type="button"
                        onClick={() =>
                          setSavingsForm((prev) => ({
                            ...prev,
                            isCreatingNewFund: !prev.isCreatingNewFund,
                            customFundName: '',
                          }))
                        }
                        className="text-xs font-semibold text-sky-700 hover:underline"
                      >
                        {savingsForm.isCreatingNewFund
                          ? 'বিদ্যমান খাত বাছুন'
                          : '+ নতুন খাত তৈরি করুন'}
                      </button>
                    )}
                  </div>

                  {savingsForm.isCreatingNewFund && savingsForm.action === 'deposit' ? (
                    <input
                      id="sav-fund"
                      type="text"
                      required
                      value={savingsForm.customFundName}
                      onChange={(e) =>
                        setSavingsForm((prev) => ({ ...prev, customFundName: e.target.value }))
                      }
                      placeholder="নতুন সঞ্চয় খাতের নাম লিখুন..."
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-sky-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-600"
                    />
                  ) : (
                    <select
                      id="sav-fund"
                      value={savingsForm.fundName}
                      onChange={(e) =>
                        setSavingsForm((prev) => ({ ...prev, fundName: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                    >
                      {fundSummaries.map((f) => (
                        <option key={f.id || f.fundName} value={f.fundName}>
                          {f.fundName} (ব্যালেন্স: ৳{f.balance.toLocaleString('en-US')})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <label htmlFor="sav-amt" className="block text-xs font-semibold text-slate-700">
                        টাকার পরিমাণ (৳)
                      </label>
                      {savingsForm.action !== 'deposit' && selectedFundBalance > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSavingsForm((prev) => ({
                              ...prev,
                              amount: String(selectedFundBalance),
                            }))
                          }
                          className="text-[11px] font-semibold text-emerald-700 hover:underline"
                        >
                          সব (৳{selectedFundBalance.toLocaleString('en-US')})
                        </button>
                      )}
                    </div>
                    <AmountCalcInput
                      id="sav-amt"
                      required
                      min={1}
                      value={savingsForm.amount}
                      onValueChange={(val) => setSavingsForm((prev) => ({ ...prev, amount: val }))}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="sav-date" className="block text-xs font-semibold text-slate-700">
                      তারিখ
                    </label>
                    <DateInputDMY
                      id="sav-date"
                      required
                      value={savingsForm.date}
                      onValueChange={(val) => setSavingsForm((prev) => ({ ...prev, date: val }))}
                      wrapperClassName="mt-1"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="sav-note" className="block text-xs font-semibold text-slate-700">
                    নোট (ঐচ্ছিক)
                  </label>
                  <input
                    id="sav-note"
                    type="text"
                    value={savingsForm.note}
                    onChange={(e) => setSavingsForm((prev) => ({ ...prev, note: e.target.value }))}
                    placeholder={
                      savingsForm.action === 'to_cash'
                        ? 'যেমন: জরুরি প্রয়োজনে ক্যাশে আনা হলো'
                        : 'যেমন: দৈনিক সঞ্চয় জমা'
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setSavingsModalOpen(false)}
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className={`min-h-[44px] flex-1 rounded-xl text-sm font-semibold text-white ${
                      savingsForm.action === 'to_cash'
                        ? 'bg-emerald-700 hover:bg-emerald-600'
                        : 'bg-sky-700 hover:bg-sky-600'
                    }`}
                  >
                    {savingsForm.action === 'to_cash' ? 'ক্যাশে যোগ করুন' : 'সংরক্ষণ করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* 7) Financial Loss Modal */}
      {lossModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingLossId ? 'আর্থিক ক্ষতি এডিট করুন' : 'নতুন আর্থিক ক্ষতি যোগ করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setLossModalOpen(false)}
                aria-label="আর্থিক ক্ষতি মডাল বন্ধ করুন"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLoss} className="mt-4 space-y-4">
              <div>
                <label htmlFor="loss-what" className="block text-xs font-semibold text-slate-700">
                  কি ক্ষতি হয়েছে
                </label>
                <input
                  id="loss-what"
                  type="text"
                  required
                  value={lossForm.whatLost}
                  onChange={(e) => setLossForm((prev) => ({ ...prev, whatLost: e.target.value }))}
                  placeholder="যেমন: ডিসপ্লে নষ্ট, ভুল নম্বরে রিচার্জ, চার্জার ক্ষতি"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="loss-reason" className="block text-xs font-semibold text-slate-700">
                  কেন ক্ষতি হলো তার কারণ
                </label>
                <textarea
                  id="loss-reason"
                  rows={3}
                  required
                  value={lossForm.reason}
                  onChange={(e) => setLossForm((prev) => ({ ...prev, reason: e.target.value }))}
                  placeholder="বিস্তারিত কারণ লিখুন (যেমন: ফিটিং করার সময় ভেঙে গেছে বা ভুল নাম্বারে টাকা গেছে)"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 outline-none focus:border-rose-500 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="loss-amount" className="block text-xs font-semibold text-slate-700">
                    ক্ষতির পরিমাণ (৳)
                  </label>
                  <AmountCalcInput
                    id="loss-amount"
                    required
                    min={1}
                    value={lossForm.amount}
                    onValueChange={(val) => setLossForm((prev) => ({ ...prev, amount: val }))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-rose-700 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="loss-date" className="block text-xs font-semibold text-slate-700">
                    তারিখ
                  </label>
                  <DateInputDMY
                    id="loss-date"
                    required
                    value={lossForm.date}
                    onValueChange={(val) => setLossForm((prev) => ({ ...prev, date: val }))}
                    wrapperClassName="mt-1"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setLossModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-rose-600 text-sm font-semibold text-white hover:bg-rose-500"
                >
                  {editingLossId ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* 8) Add / Buy New Tool Modal */}
      {toolModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-950">নতুন টুলস ক্রয় / যোগ করুন</h3>
              <button
                type="button"
                onClick={() => setToolModalOpen(false)}
                aria-label="মডাল বন্ধ করুন"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTool} className="mt-4 space-y-4">
              <div>
                <label htmlFor="tool-name" className="block text-xs font-semibold text-slate-700">
                  টুলস বা সফটওয়্যারের নাম
                </label>
                <input
                  id="tool-name"
                  type="text"
                  required
                  value={toolForm.name}
                  onChange={(e) => setToolForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="যেমন: Miracle Box / UMT / DFT Pro / Hydra"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tool-cost" className="block text-xs font-semibold text-slate-700">
                    ক্রয় মূল্য / খরচ (৳)
                  </label>
                  <AmountCalcInput
                    id="tool-cost"
                    required
                    min={0}
                    value={toolForm.purchaseCost}
                    onValueChange={(val) => setToolForm((prev) => ({ ...prev, purchaseCost: val }))}
                    placeholder="0"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="tool-date" className="block text-xs font-semibold text-slate-700">
                    ক্রয়ের তারিখ
                  </label>
                  <DateInputDMY
                    id="tool-date"
                    required
                    value={toolForm.purchaseDate}
                    onValueChange={(val) => setToolForm((prev) => ({ ...prev, purchaseDate: val }))}
                    wrapperClassName="mt-1"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tool-note" className="block text-xs font-semibold text-slate-700">
                  নোট / বিবরণ (ঐচ্ছিক)
                </label>
                <input
                  id="tool-note"
                  type="text"
                  value={toolForm.note}
                  onChange={(e) => setToolForm((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="যেমন: লাইসেন্স মেয়াদ ১ বছর বা অ্যাক্টিভেশন কোড"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                />
              </div>

              <div className="flex items-center gap-2 rounded-xl bg-emerald-50/70 p-3 border border-emerald-200">
                <input
                  type="checkbox"
                  id="record-expense-chk"
                  checked={toolForm.recordExpense}
                  onChange={(e) => setToolForm((prev) => ({ ...prev, recordExpense: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <label htmlFor="record-expense-chk" className="text-xs font-semibold text-emerald-900 cursor-pointer">
                  এই ক্রয়ের খরচটি স্বয়ংক্রিয়ভাবে দৈনিক খরচ / টুলস খরচ খাতায় এন্ট্রি করুন
                </label>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setToolModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  টুলস সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Household Expense Modal (সংসার খরচ) */}
      {householdModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingHouseholdId ? 'সংসার খরচ এডিট করুন' : 'নতুন সংসার খরচ যোগ করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setHouseholdModalOpen(false)}
                aria-label="সংসার খরচ মডাল বন্ধ করুন"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHousehold} className="mt-4 space-y-4">
              <div>
                <label htmlFor="hh-cat" className="block text-xs font-semibold text-slate-700">
                  খরচের খাত
                </label>
                <select
                  id="hh-cat"
                  value={householdForm.householdCategory}
                  onChange={(e) =>
                    setHouseholdForm((prev) => ({ ...prev, householdCategory: e.target.value }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                >
                  {HOUSEHOLD_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="hh-amount" className="block text-xs font-semibold text-slate-700">
                    টাকার পরিমাণ (৳)
                  </label>
                  <AmountCalcInput
                    id="hh-amount"
                    required
                    min={1}
                    value={householdForm.amount}
                    onValueChange={(val) => setHouseholdForm((prev) => ({ ...prev, amount: val }))}
                    placeholder="0 বা 250+150"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="hh-date" className="block text-xs font-semibold text-slate-700">
                    তারিখ
                  </label>
                  <DateInputDMY
                    id="hh-date"
                    required
                    value={householdForm.date}
                    onValueChange={(val) => setHouseholdForm((prev) => ({ ...prev, date: val }))}
                    wrapperClassName="mt-1"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="hh-note" className="block text-xs font-semibold text-slate-700">
                  বিবরণ / নোট (ঐচ্ছিক)
                </label>
                <input
                  id="hh-note"
                  type="text"
                  value={householdForm.note}
                  onChange={(e) => setHouseholdForm((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="যেমন: মাছ, সবজি বা গ্যাস বিল..."
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setHouseholdModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-rose-600 text-sm font-semibold text-white hover:bg-rose-500"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <StockReminderCenter
        open={reminderOpen}
        reminders={topSellerReminders}
        soundEnabled={soundEnabled}
        browserNotifStatus={browserNotifStatus}
        onClose={() => setReminderOpen(false)}
        onRestockProduct={handleRestockProduct}
        onNavigateTab={(tab) => setActiveTab(tab)}
        onEnableBrowserNotif={handleEnableBrowserNotif}
        onToggleSound={handleToggleSound}
      />
    </div>
  );
}
