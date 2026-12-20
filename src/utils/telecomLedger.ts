import { getCurrentTime12h } from './dateFormatter';

export type InventoryCategory =
  | 'এক্সেসরিজ'
  | 'সিম কার্ড'
  | 'মোবাইল ও গ্যাজেট'
  | 'সার্ভিস পার্টস'
  | 'অন্যান্য';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  purchasePrice: number;
  sellingPrice: number;
  stock: number;
  lowStockAlert: number;
  soldCount?: number;
  updatedAt: number;
}

export type TelecomTxKind =
  | 'income'
  | 'expense'
  | 'tools_income'
  | 'tools_expense'
  | 'recharge_income'
  | 'service_income';

export type RechargeCommissionType =
  | 'অফার বিক্রয়ের কমিশন'
  | 'কোম্পানি থেকে প্রাপ্ত কমিশন'
  | 'সিম বিক্রয়ের কমিশন'
  | 'সাধারণ রিচার্জ কমিশন';

export type ShopServiceType =
  | 'ফটোকপি'
  | 'ডকুমেন্ট প্রিন্ট'
  | 'ছবি'
  | 'অনলাইন আবেদন'
  | 'মোবাইল সার্ভিস'
  | 'অন্যান্য সার্ভিস';

export interface TelecomTx {
  id: string;
  kind: TelecomTxKind;
  title: string;
  category: string;
  amount: number;
  sellingPrice?: number;
  person?: 'Tanvir' | 'Salma';
  isHousehold?: boolean;
  householdCategory?: string;
  quantity?: number;
  unitCost?: number;
  inventoryId?: string;
  toolName?: string;
  commissionType?: RechargeCommissionType;
  operatorName?: string;
  serviceType?: ShopServiceType;
  date: string; // YYYY-MM-DD
  time?: string;
  note?: string;
  createdAt: number;
}

export const HOUSEHOLD_CATEGORIES = [
  'বাজার খরচ',
  'বাসা ভাড়া',
  'ইউটিলিটি বিল',
  'চিকিৎসা ও ওষুধ',
  'শিক্ষা ও সন্তানের খরচ',
  'যাতায়াত',
  'ব্যক্তিগত ও পোশাক',
  'সংসারের অন্যান্য',
] as const;

export function isHouseholdTx(
  tx: Pick<TelecomTx, 'isHousehold' | 'category'>
): boolean {
  return Boolean(tx.isHousehold) || tx.category === 'সংসার খরচ';
}

export interface BakiPayment {
  id: string;
  amount: number;
  date: string;
  time?: string;
  note?: string;
}

export type BakiTxType = 'due' | 'payment';

export interface BakiLedgerEntry {
  id: string;
  type: BakiTxType; // 'due' = বাকি / দিলাম (+), 'payment' = জমা / পেলাম (-)
  amount: number;
  date: string; // YYYY-MM-DD
  time?: string;
  description: string;
  inventoryId?: string;
  note?: string;
  createdAt: number;
}

export interface BakiRecord {
  id: string;
  customerName: string;
  phone: string;
  address?: string;
  description: string;
  totalAmount: number;
  paidAmount: number;
  inventoryId?: string;
  dueDate?: string;
  date: string;
  payments: BakiPayment[];
  entries?: BakiLedgerEntry[];
  createdAt: number;
}

export type LoanLenderType = 'ব্যাংক' | 'এনজিও / কিস্তি' | 'ব্যক্তিগত / মহাজন' | 'অন্যান্য';
export type LoanInstallmentType = 'দৈনিক' | 'সাপ্তাহিক' | 'মাসিক' | 'এককালীন';

export interface LoanRepayment {
  id: string;
  installmentNumber?: number;
  amount: number;
  date: string;
  time?: string;
  note?: string;
  createdAt?: number;
}

export interface LoanRecord {
  id: string;
  lenderName: string;
  lenderType: LoanLenderType;
  principalAmount: number;
  totalPayable: number;
  paidAmount: number;
  installmentType: LoanInstallmentType;
  startDate: string;
  time?: string;
  installmentDueDate?: string;
  note?: string;
  repayments: LoanRepayment[];
  createdAt: number;
}

export type SavingsAction = 'deposit' | 'withdraw' | 'to_cash';

export interface SavingsFundItem {
  id: string;
  name: string;
  createdAt: number;
}

export interface SavingsRecord {
  id: string;
  fundId?: string;
  fundName: string;
  action: SavingsAction;
  amount: number;
  date: string;
  time?: string;
  note?: string;
  createdAt: number;
}

export interface LossRecord {
  id: string;
  whatLost: string;
  reason: string;
  amount: number;
  date: string;
  time?: string;
  createdAt: number;
}

export interface TelecomSummary {
  dailyIncome: number;
  toolsIncome: number;
  toolsExpense: number;
  toolsNetProfit: number;
  rechargeIncome: number;
  rechargeOfferCommission: number;
  rechargeCompanyCommission: number;
  rechargeSimCommission: number;
  rechargeRegularCommission: number;
  serviceIncome: number;
  servicePhotocopy: number;
  servicePrint: number;
  servicePhoto: number;
  serviceOnlineApp: number;
  serviceMobileService: number;
  serviceOther: number;
  totalSalesAndToolsIncome: number;
  dailyExpense: number;
  householdExpense: number;
  totalBusinessExpense: number;
  inventoryCostValue: number;
  inventoryRetailValue: number;
  inventoryItemCount: number;
  lowStockCount: number;
  totalBakiBilled: number;
  totalBakiCollected: number;
  totalBakiRemaining: number;
  totalLoanTaken: number;
  totalLoanPayable: number;
  totalLoanRepaid: number;
  totalLoanRemaining: number;
  totalSavingsDeposited: number;
  totalSavingsWithdrawn: number;
  totalSavingsBroughtToCash: number;
  netSavingsBalance: number;
  totalLoss: number;
  lossCount: number;
  cashInHand: number;
  operatingProfit: number;
}

export interface SavingsFundSummary {
  id?: string;
  fundName: string;
  deposited: number;
  withdrawn: number;
  broughtToCash: number;
  balance: number;
}

export const INVENTORY_CATEGORIES: InventoryCategory[] = [
  'এক্সেসরিজ',
  'সিম কার্ড',
  'মোবাইল ও গ্যাজেট',
  'সার্ভিস পার্টস',
  'অন্যান্য',
];

export const RECHARGE_COMMISSION_TYPES: RechargeCommissionType[] = [
  'অফার বিক্রয়ের কমিশন',
  'কোম্পানি থেকে প্রাপ্ত কমিশন',
  'সিম বিক্রয়ের কমিশন',
  'সাধারণ রিচার্জ কমিশন',
];

export const TELECOM_OPERATORS = [
  'গ্রামীণফোন (GP)',
  'রবি (Robi)',
  'এয়ারটেল (Airtel)',
  'বাংলালিংক (BL)',
  'টেলিটক (Teletalk)',
  'সকল অপারেটর',
];

export const SHOP_SERVICE_TYPES: ShopServiceType[] = [
  'ফটোকপি',
  'ডকুমেন্ট প্রিন্ট',
  'ছবি',
  'অনলাইন আবেদন',
  'মোবাইল সার্ভিস',
  'অন্যান্য সার্ভিস',
];

export const DEFAULT_TOOL_NAMES = [
  'UnlockTool',
  'Chimera Tool',
  'Borneo Schematic',
  'EFT Pro',
  'সার্ভার / আইফোন সার্ভিস',
  'সফটওয়্যার ও ফ্ল্যাশিং',
];

export const DEFAULT_SAVINGS_FUNDS = [
  'দোকান সেভিংস ফান্ড',
  'ব্যাংক ডিপিএস',
  'জরুরি ব্যবসা তহবিল',
  'স্টক বৃদ্ধির সঞ্চয়',
];

export function createSeedSavingsFunds(): SavingsFundItem[] {
  const now = Date.now();
  return DEFAULT_SAVINGS_FUNDS.map((name, idx) => ({
    id: `sf-${idx + 1}`,
    name,
    createdAt: now - (DEFAULT_SAVINGS_FUNDS.length - idx) * 1000,
  }));
}

export function createSeedInventory(_todayStr: string): InventoryItem[] {
  const now = Date.now();
  return [
    {
      id: 'inv-1',
      name: 'Type-C ফাস্ট চার্জার 33W',
      category: 'এক্সেসরিজ',
      purchasePrice: 280,
      sellingPrice: 450,
      stock: 14,
      lowStockAlert: 5,
      updatedAt: now - 3600000,
    },
    {
      id: 'inv-2',
      name: 'অরিজিনাল নেকব্যান্ড হেডফোন',
      category: 'এক্সেসরিজ',
      purchasePrice: 520,
      sellingPrice: 850,
      stock: 8,
      lowStockAlert: 3,
      updatedAt: now - 7200000,
    },
    {
      id: 'inv-3',
      name: 'মোবাইল ডিসপ্লে ও গ্লাস প্রটেক্টর',
      category: 'সার্ভিস পার্টস',
      purchasePrice: 700,
      sellingPrice: 1200,
      stock: 4,
      lowStockAlert: 5,
      updatedAt: now - 10800000,
    },
    {
      id: 'inv-4',
      name: 'নতুন প্রিপেইড সিম কার্ড প্যাক',
      category: 'সিম কার্ড',
      purchasePrice: 150,
      sellingPrice: 250,
      stock: 20,
      lowStockAlert: 5,
      updatedAt: now - 14400000,
    },
  ];
}

export function createSeedTransactions(todayStr: string): TelecomTx[] {
  const now = Date.now();
  return [
    {
      id: 'tx-1',
      kind: 'income',
      title: 'Type-C ফাস্ট চার্জার বিক্রি (২ পিস)',
      category: 'পণ্য বিক্রি',
      amount: 900,
      quantity: 2,
      unitCost: 560,
      inventoryId: 'inv-1',
      date: todayStr,
      note: 'ক্যাশ পেমেন্ট',
      createdAt: now - 1800000,
    },
    {
      id: 'tx-5',
      kind: 'recharge_income',
      title: 'ড্রাইভ প্যাক ও অফার বিক্রি কমিশন',
      category: 'অফার বিক্রয়ের কমিশন',
      commissionType: 'অফার বিক্রয়ের কমিশন',
      operatorName: 'গ্রামীণফোন (GP)',
      amount: 450,
      date: todayStr,
      note: 'দৈনিক ড্রাইভ অফার কমিশন',
      createdAt: now - 2400000,
    },
    {
      id: 'tx-6',
      kind: 'recharge_income',
      title: 'সিম অ্যাক্টিভেশন ও বিক্রি কমিশন',
      category: 'সিম বিক্রয়ের কমিশন',
      commissionType: 'সিম বিক্রয়ের কমিশন',
      operatorName: 'রবি (Robi)',
      amount: 350,
      date: todayStr,
      note: 'নতুন সিম বিক্রি কমিশন',
      createdAt: now - 3000000,
    },
    {
      id: 'tx-2',
      kind: 'tools_income',
      title: 'FRP লক ও সফটওয়্যার আনলক সার্ভিস',
      category: 'টুলস সার্ভিস',
      toolName: 'UnlockTool',
      amount: 600,
      date: todayStr,
      note: 'Samsung A15 আনলক',
      createdAt: now - 3600000,
    },
    {
      id: 'tx-3',
      kind: 'expense',
      title: 'দোকানের চা-নাস্তা ও কুরিয়ার খরচ',
      category: 'দৈনিক খরচ',
      amount: 250,
      date: todayStr,
      note: 'মালামাল ডেলিভারি',
      createdAt: now - 5400000,
    },
    {
      id: 'tx-4',
      kind: 'tools_expense',
      title: 'UnlockTool সার্ভার ক্রেডিট রিনিউ',
      category: 'টুলস খরচ',
      toolName: 'UnlockTool',
      amount: 300,
      date: todayStr,
      note: 'মাসিক শেয়ার ক্রেডিট',
      createdAt: now - 7200000,
    },
  ];
}

export function createSeedBaki(todayStr: string): BakiRecord[] {
  return [
    {
      id: 'baki-1',
      customerName: 'মোঃ রফিকুল ইসলাম',
      phone: '01711223344',
      description: 'ডিসপ্লে পরিবর্তন ও গ্লাস',
      totalAmount: 1500,
      paidAmount: 500,
      date: todayStr,
      dueDate: todayStr,
      payments: [
        {
          id: 'bp-1',
          amount: 500,
          date: todayStr,
          note: 'অগ্রিম জমা',
        },
      ],
      createdAt: Date.now() - 86400000,
    },
  ];
}

export function createSeedLoans(todayStr: string): LoanRecord[] {
  return [
    {
      id: 'loan-1',
      lenderName: 'ব্যবসায়িক পুঁজি লোন',
      lenderType: 'ব্যক্তিগত / মহাজন',
      principalAmount: 20000,
      totalPayable: 20000,
      paidAmount: 5000,
      installmentType: 'মাসিক',
      startDate: todayStr,
      note: 'নতুন স্টক তোলার জন্য পুঁজি',
      repayments: [
        {
          id: 'lr-1',
          amount: 5000,
          date: todayStr,
          note: '১ম কিস্তি পরিশোধ',
        },
      ],
      createdAt: Date.now() - 86400000,
    },
  ];
}

export function createSeedSavings(todayStr: string): SavingsRecord[] {
  return [
    {
      id: 'sav-1',
      fundId: 'sf-1',
      fundName: 'দোকান সেভিংস ফান্ড',
      action: 'deposit',
      amount: 2000,
      date: todayStr,
      note: 'দৈনিক লাভ থেকে সঞ্চয় জমা',
      createdAt: Date.now() - 3600000,
    },
  ];
}

const DEMO_INVENTORY_SIGNATURES = new Map<string, string>([
  ['inv-1', 'Type-C ফাস্ট চার্জার 33W'],
  ['inv-2', 'অরিজিনাল নেকব্যান্ড হেডফোন'],
  ['inv-3', 'মোবাইল ডিসপ্লে ও গ্লাস প্রটেক্টর'],
  ['inv-4', 'নতুন প্রিপেইড সিম কার্ড প্যাক'],
]);

const DEMO_TX_SIGNATURES = new Map<string, string>([
  ['tx-1', 'Type-C ফাস্ট চার্জার বিক্রি (২ পিস)'],
  ['tx-2', 'FRP লক ও সফটওয়্যার আনলক সার্ভিস'],
  ['tx-3', 'দোকানের চা-নাস্তা ও কুরিয়ার খরচ'],
  ['tx-4', 'UnlockTool সার্ভার ক্রেডিট রিনিউ'],
  ['tx-5', 'ড্রাইভ প্যাক ও অফার বিক্রি কমিশন'],
  ['tx-6', 'সিম অ্যাক্টিভেশন ও বিক্রি কমিশন'],
]);

export function stripTelecomDemoData(params: {
  inventory: InventoryItem[];
  transactions: TelecomTx[];
  bakiRecords: BakiRecord[];
  loans: LoanRecord[];
  savings: SavingsRecord[];
}): {
  inventory: InventoryItem[];
  transactions: TelecomTx[];
  bakiRecords: BakiRecord[];
  loans: LoanRecord[];
  savings: SavingsRecord[];
  changed: boolean;
} {
  const inventory = params.inventory.filter(
    (item) => DEMO_INVENTORY_SIGNATURES.get(item.id) !== item.name
  );
  const transactions = params.transactions.filter(
    (tx) => DEMO_TX_SIGNATURES.get(tx.id) !== tx.title
  );
  const bakiRecords = params.bakiRecords.filter(
    (b) => !(b.id === 'baki-1' && b.customerName === 'মোঃ রফিকুল ইসলাম')
  );
  const loans = params.loans.filter(
    (l) => !(l.id === 'loan-1' && l.lenderName === 'ব্যবসায়িক পুঁজি লোন')
  );
  const savings = params.savings.filter(
    (s) => !(s.id === 'sav-1' && s.fundName === 'দোকান সেভিংস ফান্ড' && s.amount === 2000)
  );

  const changed =
    inventory.length !== params.inventory.length ||
    transactions.length !== params.transactions.length ||
    bakiRecords.length !== params.bakiRecords.length ||
    loans.length !== params.loans.length ||
    savings.length !== params.savings.length;

  return { inventory, transactions, bakiRecords, loans, savings, changed };
}

export function calculateTelecomSummary(params: {
  inventory: InventoryItem[];
  transactions: TelecomTx[];
  bakiRecords: BakiRecord[];
  loans: LoanRecord[];
  savings: SavingsRecord[];
  losses?: LossRecord[];
  dateFilter?: string;
  monthFilter?: string;
}): TelecomSummary {
  const {
    inventory,
    transactions,
    bakiRecords,
    loans,
    savings,
    losses = [],
    dateFilter,
    monthFilter,
  } = params;

  const scopedTxs = dateFilter
    ? transactions.filter((t) => t.date === dateFilter)
    : monthFilter
      ? transactions.filter((t) => (t.date || '').startsWith(monthFilter))
      : transactions;

  let dailyIncome = 0;
  let toolsIncome = 0;
  let toolsExpense = 0;
  let dailyExpense = 0;
  let householdExpense = 0;
  let rechargeIncome = 0;
  let rechargeOfferCommission = 0;
  let rechargeCompanyCommission = 0;
  let rechargeSimCommission = 0;
  let rechargeRegularCommission = 0;
  let serviceIncome = 0;
  let servicePhotocopy = 0;
  let servicePrint = 0;
  let servicePhoto = 0;
  let serviceOnlineApp = 0;
  let serviceMobileService = 0;
  let serviceOther = 0;

  for (const tx of scopedTxs) {
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (tx.kind === 'income') {
      dailyIncome += amt;
    } else if (tx.kind === 'tools_income') {
      toolsIncome += amt;
    } else if (tx.kind === 'tools_expense') {
      toolsExpense += amt;
    } else if (tx.kind === 'expense') {
      if (isHouseholdTx(tx)) {
        householdExpense += amt;
      } else {
        dailyExpense += amt;
      }
    } else if (tx.kind === 'recharge_income') {
      rechargeIncome += amt;
      if (tx.commissionType === 'অফার বিক্রয়ের কমিশন') {
        rechargeOfferCommission += amt;
      } else if (tx.commissionType === 'কোম্পানি থেকে প্রাপ্ত কমিশন') {
        rechargeCompanyCommission += amt;
      } else if (tx.commissionType === 'সিম বিক্রয়ের কমিশন') {
        rechargeSimCommission += amt;
      } else {
        rechargeRegularCommission += amt;
      }
    } else if (tx.kind === 'service_income') {
      serviceIncome += amt;
      if (tx.serviceType === 'ফটোকপি') {
        servicePhotocopy += amt;
      } else if (tx.serviceType === 'ডকুমেন্ট প্রিন্ট') {
        servicePrint += amt;
      } else if (tx.serviceType === 'ছবি') {
        servicePhoto += amt;
      } else if (tx.serviceType === 'অনলাইন আবেদন') {
        serviceOnlineApp += amt;
      } else if (tx.serviceType === 'মোবাইল সার্ভিস') {
        serviceMobileService += amt;
      } else {
        serviceOther += amt;
      }
    }
  }

  let allTimeIncome = 0;
  let allTimeToolsIncome = 0;
  let allTimeRechargeIncome = 0;
  let allTimeServiceIncome = 0;
  let allTimeToolsExpense = 0;
  let allTimeExpense = 0;
  let allTimeCashIncomeAdditions = 0;

  for (const tx of transactions) {
    const amt = Math.max(0, Number(tx.amount) || 0);
    const cashAdd = Math.max(0, Number(tx.sellingPrice ?? tx.amount) || 0);
    if (tx.kind === 'income') allTimeIncome += amt;
    else if (tx.kind === 'tools_income') allTimeToolsIncome += amt;
    else if (tx.kind === 'recharge_income') allTimeRechargeIncome += amt;
    else if (tx.kind === 'service_income') allTimeServiceIncome += amt;
    else if (tx.kind === 'tools_expense') allTimeToolsExpense += amt;
    else if (tx.kind === 'expense') allTimeExpense += amt;

    if (
      tx.kind === 'income' ||
      tx.kind === 'tools_income' ||
      tx.kind === 'recharge_income' ||
      tx.kind === 'service_income'
    ) {
      allTimeCashIncomeAdditions += cashAdd;
    }
  }

  let inventoryCostValue = 0;
  let inventoryRetailValue = 0;
  let lowStockCount = 0;
  for (const item of inventory) {
    const stock = Math.max(0, Number(item.stock) || 0);
    inventoryCostValue += stock * (Number(item.purchasePrice) || 0);
    inventoryRetailValue += stock * (Number(item.sellingPrice) || 0);
    if (stock <= (Number(item.lowStockAlert) || 0)) {
      lowStockCount += 1;
    }
  }

  let totalBakiBilled = 0;
  let totalBakiCollected = 0;
  let totalBakiRemaining = 0;
  for (const b of bakiRecords) {
    const total = Math.max(0, Number(b.totalAmount) || 0);
    const paid = Math.max(0, Number(b.paidAmount) || 0);
    totalBakiBilled += total;
    totalBakiCollected += paid;
    totalBakiRemaining += Math.max(0, total - paid);
  }

  let totalLoanTaken = 0;
  let totalLoanPayable = 0;
  let totalLoanRepaid = 0;
  for (const l of loans) {
    totalLoanTaken += Math.max(0, Number(l.principalAmount) || 0);
    totalLoanPayable += Math.max(0, Number(l.totalPayable) || 0);
    totalLoanRepaid += Math.max(0, Number(l.paidAmount) || 0);
  }
  const totalLoanRemaining = Math.max(0, totalLoanPayable - totalLoanRepaid);

  let totalSavingsDeposited = 0;
  let totalSavingsWithdrawn = 0;
  let totalSavingsBroughtToCash = 0;
  for (const s of savings) {
    const amt = Math.max(0, Number(s.amount) || 0);
    if (s.action === 'deposit') {
      totalSavingsDeposited += amt;
    } else if (s.action === 'to_cash') {
      totalSavingsWithdrawn += amt;
      totalSavingsBroughtToCash += amt;
    } else {
      totalSavingsWithdrawn += amt;
    }
  }
  const netSavingsBalance = totalSavingsDeposited - totalSavingsWithdrawn;

  // Real Cash-in-Hand across all operations, shop services, recharge commissions, baki recovery, loans, and explicit savings-to-cash transfers
  const cashInflows =
    allTimeCashIncomeAdditions +
    totalBakiCollected +
    totalLoanTaken +
    totalSavingsBroughtToCash;

  const cashOutflows =
    allTimeExpense +
    allTimeToolsExpense +
    totalLoanRepaid +
    totalSavingsDeposited;

  const cashInHand = cashInflows - cashOutflows;

  const totalSalesAndToolsIncome =
    dailyIncome + toolsIncome + rechargeIncome + serviceIncome;
  const totalBusinessExpense = dailyExpense + toolsExpense;
  const toolsNetProfit = toolsIncome - toolsExpense;
  const operatingProfit = totalSalesAndToolsIncome - totalBusinessExpense;

  const scopedLosses = dateFilter
    ? losses.filter((l) => l.date === dateFilter)
    : monthFilter
      ? losses.filter((l) => (l.date || '').startsWith(monthFilter))
      : losses;
  let totalLoss = 0;
  for (const l of scopedLosses) {
    totalLoss += Math.max(0, Number(l.amount) || 0);
  }

  return {
    dailyIncome,
    toolsIncome,
    toolsExpense,
    toolsNetProfit,
    rechargeIncome,
    rechargeOfferCommission,
    rechargeCompanyCommission,
    rechargeSimCommission,
    rechargeRegularCommission,
    serviceIncome,
    servicePhotocopy,
    servicePrint,
    servicePhoto,
    serviceOnlineApp,
    serviceMobileService,
    serviceOther,
    totalSalesAndToolsIncome,
    dailyExpense,
    householdExpense,
    totalBusinessExpense,
    inventoryCostValue,
    inventoryRetailValue,
    inventoryItemCount: inventory.length,
    lowStockCount,
    totalBakiBilled,
    totalBakiCollected,
    totalBakiRemaining,
    totalLoanTaken,
    totalLoanPayable,
    totalLoanRepaid,
    totalLoanRemaining,
    totalSavingsDeposited,
    totalSavingsWithdrawn,
    totalSavingsBroughtToCash,
    netSavingsBalance,
    totalLoss,
    lossCount: scopedLosses.length,
    cashInHand,
    operatingProfit,
  };
}

export function calculateLossSummary(
  losses: LossRecord[],
  todayStr?: string
): {
  totalLoss: number;
  todayLoss: number;
  thisMonthLoss: number;
  lossCount: number;
} {
  const monthPrefix = todayStr && todayStr.length >= 7 ? todayStr.slice(0, 7) : '';
  let totalLoss = 0;
  let todayLoss = 0;
  let thisMonthLoss = 0;

  for (const item of losses) {
    const amt = Math.max(0, Number(item.amount) || 0);
    totalLoss += amt;
    if (todayStr && item.date === todayStr) {
      todayLoss += amt;
    }
    if (monthPrefix && (item.date || '').startsWith(monthPrefix)) {
      thisMonthLoss += amt;
    }
  }

  return {
    totalLoss,
    todayLoss,
    thisMonthLoss,
    lossCount: losses.length,
  };
}

export function validateLossInput(input: {
  whatLost: string;
  reason: string;
  amount: number;
  date: string;
}): { ok: boolean; error?: string } {
  if (!input.whatLost.trim()) {
    return { ok: false, error: 'কি ক্ষতি হয়েছে তা লিখুন।' };
  }
  if (!input.reason.trim()) {
    return { ok: false, error: 'কেন ক্ষতি হলো তার কারণ লিখুন।' };
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { ok: false, error: 'টাকার অংকে সঠিক ক্ষতির পরিমাণ দিন।' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) {
    return { ok: false, error: 'সঠিক তারিখ নির্বাচন করুন।' };
  }
  return { ok: true };
}

export function calculateSavingsByFund(
  savings: SavingsRecord[],
  funds: SavingsFundItem[] = []
): SavingsFundSummary[] {
  const map = new Map<string, SavingsFundSummary>();

  for (const f of funds) {
    const name = f.name.trim();
    if (!name) continue;
    map.set(name, {
      id: f.id,
      fundName: name,
      deposited: 0,
      withdrawn: 0,
      broughtToCash: 0,
      balance: 0,
    });
  }

  for (const s of savings) {
    const name = (s.fundName || 'সাধারণ সঞ্চয়').trim();
    const existing = map.get(name) || {
      id: s.fundId,
      fundName: name,
      deposited: 0,
      withdrawn: 0,
      broughtToCash: 0,
      balance: 0,
    };
    const amt = Math.max(0, Number(s.amount) || 0);
    if (s.action === 'deposit') {
      existing.deposited += amt;
    } else if (s.action === 'to_cash') {
      existing.withdrawn += amt;
      existing.broughtToCash += amt;
    } else {
      existing.withdrawn += amt;
    }
    existing.balance = existing.deposited - existing.withdrawn;
    map.set(name, existing);
  }

  return Array.from(map.values());
}

export function deductInventoryStock(
  inventory: InventoryItem[],
  inventoryId: string,
  qty: number
): { ok: boolean; updatedInventory: InventoryItem[]; item?: InventoryItem; error?: string } {
  const target = inventory.find((i) => i.id === inventoryId);
  if (!target) {
    return { ok: false, updatedInventory: inventory, error: 'পণ্যটি খুঁজে পাওয়া যায়নি।' };
  }
  const cleanQty = Math.floor(Number(qty) || 0);
  if (cleanQty <= 0) {
    return { ok: false, updatedInventory: inventory, error: 'সঠিক পরিমাণ (কমপক্ষে ১) দিন।' };
  }
  if (target.stock < cleanQty) {
    return {
      ok: false,
      updatedInventory: inventory,
      error: `পর্যাপ্ত স্টক নেই (বর্তমান স্টক: ${target.stock})।`,
    };
  }
  const updatedInventory = inventory.map((i) =>
    i.id === inventoryId
      ? {
          ...i,
          stock: i.stock - cleanQty,
          soldCount: (i.soldCount || 0) + cleanQty,
          updatedAt: Date.now(),
        }
      : i
  );
  return { ok: true, updatedInventory, item: target };
}

export function hasInventoryItemSales(
  item: InventoryItem,
  transactions: TelecomTx[],
  bakiRecords: BakiRecord[]
): boolean {
  if ((item.soldCount || 0) > 0) return true;
  if (transactions.some((tx) => tx.kind === 'income' && tx.inventoryId === item.id)) {
    return true;
  }
  if (
    bakiRecords.some(
      (b) =>
        b.inventoryId === item.id ||
        (Array.isArray(b.entries) && b.entries.some((e) => e.inventoryId === item.id))
    )
  ) {
    return true;
  }
  return false;
}

export function canDeleteInventoryItem(
  item: InventoryItem | undefined,
  transactions: TelecomTx[],
  bakiRecords: BakiRecord[]
): { ok: boolean; error?: string } {
  if (!item) {
    return { ok: false, error: 'পণ্যটি খুঁজে পাওয়া যায়নি।' };
  }
  if (hasInventoryItemSales(item, transactions, bakiRecords)) {
    return {
      ok: false,
      error: 'এই পণ্যটি ইতিমধ্যে বিক্রি হয়েছে, তাই কোনোভাবেই ডিলিট করা যাবে না।',
    };
  }
  return { ok: true };
}

export function getCustomerBakiEntries(record: BakiRecord): BakiLedgerEntry[] {
  if (Array.isArray(record.entries)) {
    return record.entries;
  }
  const synthesized: BakiLedgerEntry[] = [];
  const total = Math.max(0, Number(record.totalAmount) || 0);
  const paid = Math.max(0, Number(record.paidAmount) || 0);
  const baseCreated = Number(record.createdAt) || Date.now();
  if (total > 0) {
    synthesized.push({
      id: `${record.id}-due-init`,
      type: 'due',
      amount: total,
      date: record.date,
      description: record.description || 'পূর্ববর্তী বাকি',
      inventoryId: record.inventoryId,
      createdAt: baseCreated,
    });
  }
  if (Array.isArray(record.payments) && record.payments.length > 0) {
    record.payments.forEach((p, idx) => {
      const amt = Math.max(0, Number(p.amount) || 0);
      if (amt > 0) {
        synthesized.push({
          id: p.id || `${record.id}-pay-${idx}`,
          type: 'payment',
          amount: amt,
          date: p.date || record.date,
          description: p.note?.trim() || 'জমা / আদায়',
          note: p.note,
          createdAt: baseCreated + idx + 1,
        });
      }
    });
  } else if (paid > 0) {
    synthesized.push({
      id: `${record.id}-pay-init`,
      type: 'payment',
      amount: paid,
      date: record.date,
      description: 'পূর্ববর্তী জমা',
      createdAt: baseCreated + 1,
    });
  }
  return synthesized;
}

function recomputeCustomerBakiRecord(
  customer: BakiRecord,
  entries: BakiLedgerEntry[]
): BakiRecord {
  let totalAmount = 0;
  let paidAmount = 0;
  const payments: BakiPayment[] = [];
  let latestDate = customer.date;

  for (const e of entries) {
    const amt = Math.max(0, Number(e.amount) || 0);
    if (e.date && (!latestDate || e.date > latestDate)) {
      latestDate = e.date;
    }
    if (e.type === 'due') {
      totalAmount += amt;
    } else {
      paidAmount += amt;
      payments.push({
        id: e.id,
        amount: amt,
        date: e.date,
        note: e.description || e.note || 'জমা',
      });
    }
  }

  return {
    ...customer,
    totalAmount,
    paidAmount,
    date: latestDate || customer.date,
    payments,
    entries,
  };
}

export function normalizeCustomerBakiRecords(records: BakiRecord[]): BakiRecord[] {
  const byKey = new Map<string, BakiRecord>();
  const orderedKeys: string[] = [];

  for (const rec of records) {
    const entries = getCustomerBakiEntries(rec);
    const normalizedPhone = (rec.phone || '').replace(/\D/g, '');
    const normalizedName = (rec.customerName || '').trim().toLowerCase();
    const matchKey = !Array.isArray(rec.entries)
      ? normalizedPhone
        ? `p:${normalizedPhone}`
        : `n:${normalizedName}`
      : `id:${rec.id}`;

    const existing = byKey.get(matchKey);
    if (existing) {
      const mergedEntries = [...getCustomerBakiEntries(existing), ...entries];
      byKey.set(matchKey, recomputeCustomerBakiRecord(existing, mergedEntries));
    } else {
      byKey.set(matchKey, recomputeCustomerBakiRecord(rec, entries));
      orderedKeys.push(matchKey);
    }
  }

  return orderedKeys.map((k) => byKey.get(k)!);
}

export type BakiCustomerStatusFilter = 'all' | 'due' | 'settled';

export function filterBakiCustomers(
  records: BakiRecord[],
  query: string,
  statusFilter: BakiCustomerStatusFilter = 'all'
): BakiRecord[] {
  const q = query.trim().toLowerCase();
  const digitsQuery = q.replace(/\D/g, '');

  return records.filter((r) => {
    const remaining = r.totalAmount - r.paidAmount;
    if (statusFilter === 'due' && remaining <= 0) return false;
    if (statusFilter === 'settled' && remaining > 0) return false;
    if (!q) return true;

    const phone = (r.phone || '').toLowerCase();
    const phoneDigits = phone.replace(/\D/g, '');
    if (
      r.customerName.toLowerCase().includes(q) ||
      phone.includes(q) ||
      (digitsQuery.length >= 2 && phoneDigits.includes(digitsQuery)) ||
      (r.address || '').toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q)
    ) {
      return true;
    }

    if (Array.isArray(r.entries)) {
      return r.entries.some(
        (e) =>
          (e.description || '').toLowerCase().includes(q) ||
          (e.note || '').toLowerCase().includes(q)
      );
    }

    return false;
  });
}

export function createBakiCustomer(
  records: BakiRecord[],
  input: {
    customerName: string;
    phone?: string;
    address?: string;
    date: string;
    note?: string;
    initialDueAmount?: number;
    initialDueDescription?: string;
    initialPaidAmount?: number;
  }
): { ok: boolean; updatedRecords: BakiRecord[]; customer?: BakiRecord; error?: string } {
  const cleanName = (input.customerName || '').trim();
  const cleanPhone = (input.phone || '').trim();
  const cleanAddress = (input.address || '').trim();
  const cleanNote = (input.note || '').trim();

  if (!cleanName) {
    return { ok: false, updatedRecords: records, error: 'কাস্টমারের নাম লিখুন।' };
  }

  const normPhone = cleanPhone.replace(/\D/g, '');
  const duplicate = records.find((r) => {
    const rPhone = (r.phone || '').replace(/\D/g, '');
    if (normPhone && rPhone && normPhone === rPhone) return true;
    return r.customerName.trim().toLowerCase() === cleanName.toLowerCase();
  });

  if (duplicate) {
    return {
      ok: false,
      updatedRecords: records,
      error: `"${duplicate.customerName}" নামে কাস্টমার ইতিমধ্যে তৈরি আছে।`,
    };
  }

  const now = Date.now();
  const id = `cust-${now}-${Math.floor(Math.random() * 1000)}`;
  const entries: BakiLedgerEntry[] = [];
  const initDue = Math.max(0, Number(input.initialDueAmount) || 0);
  const initPaid = Math.max(0, Number(input.initialPaidAmount) || 0);

  if (initDue > 0) {
    entries.push({
      id: `be-${now}-1`,
      type: 'due',
      amount: initDue,
      date: input.date,
      description: (input.initialDueDescription || '').trim() || 'শুরুর বাকি / দিলাম',
      note: cleanNote || undefined,
      createdAt: now,
    });
  }
  if (initPaid > 0) {
    entries.push({
      id: `be-${now}-2`,
      type: 'payment',
      amount: initPaid,
      date: input.date,
      description: 'প্রাথমিক জমা / পেলাম',
      createdAt: now + 1,
    });
  }

  const baseCustomer: BakiRecord = {
    id,
    customerName: cleanName,
    phone: cleanPhone,
    address: cleanAddress || undefined,
    description: cleanNote,
    totalAmount: 0,
    paidAmount: 0,
    date: input.date,
    payments: [],
    entries: [],
    createdAt: now,
  };

  const customer = recomputeCustomerBakiRecord(baseCustomer, entries);
  return {
    ok: true,
    updatedRecords: [customer, ...records],
    customer,
  };
}

export function updateBakiCustomerProfile(
  records: BakiRecord[],
  customerId: string,
  input: {
    customerName: string;
    phone?: string;
    address?: string;
    description?: string;
  }
): { ok: boolean; updatedRecords: BakiRecord[]; error?: string } {
  const cleanName = (input.customerName || '').trim();
  if (!cleanName) {
    return { ok: false, updatedRecords: records, error: 'কাস্টমারের নাম খালি রাখা যাবে না।' };
  }
  const target = records.find((r) => r.id === customerId);
  if (!target) {
    return { ok: false, updatedRecords: records, error: 'কাস্টমার খুঁজে পাওয়া যায়নি।' };
  }
  const cleanPhone = (input.phone || '').trim();
  const normPhone = cleanPhone.replace(/\D/g, '');
  const duplicate = records.find((r) => {
    if (r.id === customerId) return false;
    const rPhone = (r.phone || '').replace(/\D/g, '');
    if (normPhone && rPhone && normPhone === rPhone) return true;
    return r.customerName.trim().toLowerCase() === cleanName.toLowerCase();
  });
  if (duplicate) {
    return {
      ok: false,
      updatedRecords: records,
      error: `"${duplicate.customerName}" নামে আরেকজন কাস্টমার রয়েছে।`,
    };
  }

  const updatedRecords = records.map((r) =>
    r.id === customerId
      ? {
          ...r,
          customerName: cleanName,
          phone: cleanPhone,
          address: (input.address || '').trim() || undefined,
          description: (input.description || '').trim(),
        }
      : r
  );
  return { ok: true, updatedRecords };
}

export function addCustomerBakiEntry(
  records: BakiRecord[],
  customerId: string,
  input: {
    type: BakiTxType;
    amount: number;
    date: string;
    description: string;
    note?: string;
    inventoryId?: string;
  }
): { ok: boolean; updatedRecords: BakiRecord[]; entry?: BakiLedgerEntry; error?: string } {
  const target = records.find((r) => r.id === customerId);
  if (!target) {
    return { ok: false, updatedRecords: records, error: 'কাস্টমার খুঁজে পাওয়া যায়নি।' };
  }
  const amt = Number(input.amount) || 0;
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, updatedRecords: records, error: 'টাকার সঠিক পরিমাণ লিখুন।' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) {
    return { ok: false, updatedRecords: records, error: 'সঠিক তারিখ নির্বাচন করুন।' };
  }

  const defaultDesc = input.type === 'due' ? 'বাকি / দিলাম' : 'নগদ জমা / পেলাম';
  const entry: BakiLedgerEntry = {
    id: `be-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type: input.type,
    amount: amt,
    date: input.date,
    time: getCurrentTime12h(),
    description: (input.description || '').trim() || defaultDesc,
    inventoryId: input.inventoryId,
    note: (input.note || '').trim() || undefined,
    createdAt: Date.now(),
  };

  const updatedRecords = records.map((r) => {
    if (r.id !== customerId) return r;
    const prevEntries = getCustomerBakiEntries(r);
    return recomputeCustomerBakiRecord(r, [entry, ...prevEntries]);
  });

  return { ok: true, updatedRecords, entry };
}

export function updateCustomerBakiEntry(
  records: BakiRecord[],
  customerId: string,
  entryId: string,
  input: {
    type: BakiTxType;
    amount: number;
    date: string;
    description: string;
    note?: string;
  }
): { ok: boolean; updatedRecords: BakiRecord[]; error?: string } {
  const target = records.find((r) => r.id === customerId);
  if (!target) {
    return { ok: false, updatedRecords: records, error: 'কাস্টমার খুঁজে পাওয়া যায়নি।' };
  }
  const amt = Number(input.amount) || 0;
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, updatedRecords: records, error: 'টাকার সঠিক পরিমাণ লিখুন।' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) {
    return { ok: false, updatedRecords: records, error: 'সঠিক তারিখ নির্বাচন করুন।' };
  }

  const prevEntries = getCustomerBakiEntries(target);
  if (!prevEntries.some((e) => e.id === entryId)) {
    return { ok: false, updatedRecords: records, error: 'লেনদেনটি খুঁজে পাওয়া যায়নি।' };
  }

  const nextEntries = prevEntries.map((e) =>
    e.id === entryId
      ? {
          ...e,
          type: input.type,
          amount: amt,
          date: input.date,
          description:
            (input.description || '').trim() ||
            (input.type === 'due' ? 'বাকি / দিলাম' : 'নগদ জমা / পেলাম'),
          note: (input.note || '').trim() || undefined,
        }
      : e
  );

  const updatedRecords = records.map((r) =>
    r.id === customerId ? recomputeCustomerBakiRecord(r, nextEntries) : r
  );
  return { ok: true, updatedRecords };
}

export function deleteCustomerBakiEntry(
  records: BakiRecord[],
  customerId: string,
  entryId: string
): { ok: boolean; updatedRecords: BakiRecord[]; error?: string } {
  const target = records.find((r) => r.id === customerId);
  if (!target) {
    return { ok: false, updatedRecords: records, error: 'কাস্টমার খুঁজে পাওয়া যায়নি।' };
  }
  const nextEntries = getCustomerBakiEntries(target).filter((e) => e.id !== entryId);
  const updatedRecords = records.map((r) =>
    r.id === customerId ? recomputeCustomerBakiRecord(r, nextEntries) : r
  );
  return { ok: true, updatedRecords };
}

export function recordBakiSaleForCustomer(
  records: BakiRecord[],
  params: {
    customerId?: string;
    customerName: string;
    phone?: string;
    productName: string;
    quantity: number;
    totalAmount: number;
    paidNow: number;
    inventoryId: string;
    date: string;
    note?: string;
  }
): { ok: boolean; updatedRecords: BakiRecord[]; customerId: string; error?: string } {
  const cleanName = (params.customerName || '').trim();
  const cleanPhone = (params.phone || '').trim();
  if (!params.customerId && !cleanName) {
    return {
      ok: false,
      updatedRecords: records,
      customerId: '',
      error: 'বাকি বিক্রির জন্য কাস্টমার নির্বাচন করুন বা নাম লিখুন।',
    };
  }
  const totalAmt = Math.max(0, Number(params.totalAmount) || 0);
  if (totalAmt <= 0) {
    return { ok: false, updatedRecords: records, customerId: '', error: 'সঠিক টাকার পরিমাণ দিন।' };
  }
  const paidAmt = Math.max(0, Math.min(totalAmt, Number(params.paidNow) || 0));

  const normPhone = cleanPhone.replace(/\D/g, '');
  let target = params.customerId
    ? records.find((r) => r.id === params.customerId)
    : records.find((r) => {
        const rPhone = (r.phone || '').replace(/\D/g, '');
        if (normPhone && rPhone && normPhone === rPhone) return true;
        return r.customerName.trim().toLowerCase() === cleanName.toLowerCase();
      });

  let workingRecords = records;
  if (!target) {
    const created = createBakiCustomer(records, {
      customerName: cleanName,
      phone: cleanPhone,
      date: params.date,
    });
    if (!created.ok || !created.customer) {
      return {
        ok: false,
        updatedRecords: records,
        customerId: '',
        error: created.error || 'কাস্টমার তৈরি করা যায়নি।',
      };
    }
    workingRecords = created.updatedRecords;
    target = created.customer;
  }

  const now = Date.now();
  const nowTime = getCurrentTime12h();
  const dueEntry: BakiLedgerEntry = {
    id: `be-${now}-due`,
    type: 'due',
    amount: totalAmt,
    date: params.date,
    time: nowTime,
    description: `${params.productName} (${params.quantity} পিস)`,
    inventoryId: params.inventoryId,
    note: (params.note || '').trim() || undefined,
    createdAt: now,
  };

  const newEntries: BakiLedgerEntry[] = [dueEntry];
  if (paidAmt > 0) {
    newEntries.unshift({
      id: `be-${now}-pay`,
      type: 'payment',
      amount: paidAmt,
      date: params.date,
      time: nowTime,
      description: `বিক্রির সময় আংশিক/অগ্রিম জমা (${params.productName})`,
      createdAt: now + 1,
    });
  }

  const updatedRecords = workingRecords.map((r) => {
    if (r.id !== target!.id) return r;
    const prevEntries = getCustomerBakiEntries(r);
    return recomputeCustomerBakiRecord(r, [...newEntries, ...prevEntries]);
  });

  return { ok: true, updatedRecords, customerId: target.id };
}

export function computeCustomerLedgerRows(
  customer: BakiRecord
): Array<BakiLedgerEntry & { runningBalance: number }> {
  const entries = [...getCustomerBakiEntries(customer)];
  entries.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    if (a.type !== b.type) return a.type === 'due' ? -1 : 1;
    return 0;
  });

  let balance = 0;
  const withBalance = entries.map((e) => {
    const amt = Math.max(0, Number(e.amount) || 0);
    balance += e.type === 'due' ? amt : -amt;
    return {
      ...e,
      runningBalance: balance,
    };
  });

  return withBalance.reverse();
}

export function applyBakiPayment(
  records: BakiRecord[],
  recordId: string,
  paymentAmount: number,
  date: string,
  note?: string
): { ok: boolean; updatedRecords: BakiRecord[]; error?: string } {
  const target = records.find((r) => r.id === recordId);
  if (!target) {
    return { ok: false, updatedRecords: records, error: 'বাকি রেকর্ড পাওয়া যায়নি।' };
  }
  const amt = Number(paymentAmount) || 0;
  if (amt <= 0) {
    return { ok: false, updatedRecords: records, error: 'সঠিক টাকার পরিমাণ লিখুন।' };
  }
  const remaining = Math.max(0, target.totalAmount - target.paidAmount);
  if (amt > remaining) {
    return {
      ok: false,
      updatedRecords: records,
      error: `বাকি টাকার (৳${remaining}) চেয়ে বেশি জমা দেওয়া যাবে না।`,
    };
  }
  const paymentTime = getCurrentTime12h();
  const payment: BakiPayment = {
    id: `bp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    amount: amt,
    date,
    time: paymentTime,
    note: note?.trim() || 'বাকি আদায়',
  };
  const updatedRecords = records.map((r) => {
    if (r.id !== recordId) return r;
    const nextPayments = [payment, ...(r.payments || [])];
    const nextEntries: BakiLedgerEntry[] = Array.isArray(r.entries)
      ? [
          {
            id: payment.id,
            type: 'payment',
            amount: amt,
            date,
            time: paymentTime,
            description: payment.note || 'বাকি আদায়',
            note: payment.note,
            createdAt: Date.now(),
          },
          ...r.entries,
        ]
      : r.entries!;
    return {
      ...r,
      paidAmount: r.paidAmount + amt,
      payments: nextPayments,
      ...(Array.isArray(r.entries) ? { entries: nextEntries } : {}),
    };
  });
  return { ok: true, updatedRecords };
}

export function getNextLoanInstallmentNumber(repayments?: LoanRepayment[]): number {
  const list = repayments || [];
  let maxExplicit = 0;
  for (const rp of list) {
    if (typeof rp.installmentNumber === 'number' && rp.installmentNumber > maxExplicit) {
      maxExplicit = rp.installmentNumber;
    }
  }
  return Math.max(list.length, maxExplicit) + 1;
}

export function getLoanRepaymentsWithSerial(
  repayments?: LoanRepayment[]
): Array<LoanRepayment & { serialNumber: number }> {
  const list = repayments || [];
  return list.map((rp, idx) => ({
    ...rp,
    serialNumber:
      typeof rp.installmentNumber === 'number' && rp.installmentNumber > 0
        ? rp.installmentNumber
        : list.length - idx,
  }));
}

export function applyLoanRepayment(
  loans: LoanRecord[],
  loanId: string,
  repayAmount: number,
  date: string,
  note?: string
): { ok: boolean; updatedLoans: LoanRecord[]; error?: string } {
  const target = loans.find((l) => l.id === loanId);
  if (!target) {
    return { ok: false, updatedLoans: loans, error: 'লোন রেকর্ড পাওয়া যায়নি।' };
  }
  const amt = Number(repayAmount) || 0;
  if (amt <= 0) {
    return { ok: false, updatedLoans: loans, error: 'সঠিক কিস্তির পরিমাণ লিখুন।' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
    return { ok: false, updatedLoans: loans, error: 'কিস্তি পরিশোধের সঠিক তারিখ দিন।' };
  }
  const remaining = Math.max(0, target.totalPayable - target.paidAmount);
  if (amt > remaining) {
    return {
      ok: false,
      updatedLoans: loans,
      error: `অবশিষ্ট লোনের (৳${remaining}) চেয়ে বেশি পরিশোধ করা যাবে না।`,
    };
  }
  const nextInstallmentNumber = getNextLoanInstallmentNumber(target.repayments);
  const repayment: LoanRepayment = {
    id: `lr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    installmentNumber: nextInstallmentNumber,
    amount: amt,
    date,
    time: getCurrentTime12h(),
    note: note?.trim() || `${nextInstallmentNumber}নং কিস্তি পরিশোধ`,
    createdAt: Date.now(),
  };
  const updatedLoans = loans.map((l) =>
    l.id === loanId
      ? {
          ...l,
          paidAmount: l.paidAmount + amt,
          repayments: [repayment, ...(l.repayments || [])],
        }
      : l
  );
  return { ok: true, updatedLoans };
}

export type TelecomReportPeriod = 'weekly' | 'monthly' | 'yearly';

export interface TelecomPeriodBreakdownRow {
  label: string;
  dateKey: string;
  income: number;
  expense: number;
  netProfit: number;
  savingsDeposit: number;
}

export interface TelecomPeriodReport {
  period: TelecomReportPeriod;
  rangeLabel: string;
  startDate: string;
  endDate: string;
  dailyIncome: number;
  serviceIncome: number;
  servicePhotocopy: number;
  servicePrint: number;
  servicePhoto: number;
  serviceOnlineApp: number;
  serviceMobileService: number;
  serviceOther: number;
  rechargeIncome: number;
  rechargeOfferCommission: number;
  rechargeCompanyCommission: number;
  rechargeSimCommission: number;
  rechargeRegularCommission: number;
  toolsIncome: number;
  totalIncome: number;
  dailyExpense: number;
  householdExpense: number;
  toolsExpense: number;
  totalExpense: number;
  netOperatingProfit: number;
  bakiBilledInPeriod: number;
  bakiCollectedInPeriod: number;
  loanTakenInPeriod: number;
  loanRepaidInPeriod: number;
  savingsDepositedInPeriod: number;
  savingsWithdrawnInPeriod: number;
  netSavingsInPeriod: number;
  totalLossInPeriod: number;
  lossCountInPeriod: number;
  transactionCount: number;
  periodTransactions: TelecomTx[];
  timelineRows: TelecomPeriodBreakdownRow[];
}

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

function parseYmdUtc(ymd: string): Date {
  const parts = (ymd || '').split('-').map(Number);
  const y = Number.isFinite(parts[0]) && parts[0] > 1900 ? parts[0] : 2026;
  const m = Number.isFinite(parts[1]) && parts[1] >= 1 && parts[1] <= 12 ? parts[1] : 1;
  const d = Number.isFinite(parts[2]) && parts[2] >= 1 && parts[2] <= 31 ? parts[2] : 1;
  return new Date(Date.UTC(y, m - 1, d));
}

function formatYmdUtc(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-');
  if (!y || !m || !d) return ymd;
  return `${d}-${m}-${y}`;
}

export function shiftYmd(ymd: string, deltaDays: number): string {
  const dt = parseYmdUtc(ymd);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatYmdUtc(dt);
}

export function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [yRaw, mRaw] = ym.split('-').map(Number);
  const y = Number.isFinite(yRaw) ? yRaw : 2026;
  const m = Number.isFinite(mRaw) ? mRaw : 1;
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function buildTelecomPeriodReport(params: {
  period: TelecomReportPeriod;
  anchorDate: string; // YYYY-MM-DD (week end date for weekly, any date in month/year for monthly/yearly)
  anchorMonth?: string; // YYYY-MM
  anchorYear?: string; // YYYY
  transactions: TelecomTx[];
  bakiRecords: BakiRecord[];
  loans: LoanRecord[];
  savings: SavingsRecord[];
  losses?: LossRecord[];
}): TelecomPeriodReport {
  const { period, anchorDate, transactions, bakiRecords, loans, savings, losses = [] } = params;
  const cleanAnchorDate = /^\d{4}-\d{2}-\d{2}$/.test(anchorDate)
    ? anchorDate
    : new Date().toISOString().split('T')[0];

  let startDate = cleanAnchorDate;
  let endDate = cleanAnchorDate;
  let rangeLabel = '';

  if (period === 'weekly') {
    endDate = cleanAnchorDate;
    startDate = shiftYmd(endDate, -6);
    rangeLabel = `${formatDisplayYmd(startDate)} হতে ${formatDisplayYmd(endDate)}`;
  } else if (period === 'monthly') {
    const ym =
      params.anchorMonth && /^\d{4}-\d{2}$/.test(params.anchorMonth)
        ? params.anchorMonth
        : cleanAnchorDate.slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    startDate = `${ym}-01`;
    endDate = `${ym}-${String(lastDay).padStart(2, '0')}`;
    rangeLabel = `${BN_MONTHS[(m || 1) - 1] || ym} ${y}`;
  } else {
    const yr =
      params.anchorYear && /^\d{4}$/.test(params.anchorYear)
        ? params.anchorYear
        : cleanAnchorDate.slice(0, 4);
    startDate = `${yr}-01-01`;
    endDate = `${yr}-12-31`;
    rangeLabel = `${yr} সাল (বার্ষিক)`;
  }

  const inRange = (d?: string) => Boolean(d && d >= startDate && d <= endDate);

  const periodTransactions = transactions
    .filter((tx) => inRange(tx.date))
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)));

  let dailyIncome = 0;
  let serviceIncome = 0;
  let servicePhotocopy = 0;
  let servicePrint = 0;
  let servicePhoto = 0;
  let serviceOnlineApp = 0;
  let serviceMobileService = 0;
  let serviceOther = 0;
  let rechargeIncome = 0;
  let rechargeOfferCommission = 0;
  let rechargeCompanyCommission = 0;
  let rechargeSimCommission = 0;
  let rechargeRegularCommission = 0;
  let toolsIncome = 0;
  let dailyExpense = 0;
  let householdExpense = 0;
  let toolsExpense = 0;

  for (const tx of periodTransactions) {
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (tx.kind === 'income') {
      dailyIncome += amt;
    } else if (tx.kind === 'tools_income') {
      toolsIncome += amt;
    } else if (tx.kind === 'tools_expense') {
      toolsExpense += amt;
    } else if (tx.kind === 'expense') {
      if (isHouseholdTx(tx)) {
        householdExpense += amt;
      } else {
        dailyExpense += amt;
      }
    } else if (tx.kind === 'recharge_income') {
      rechargeIncome += amt;
      if (tx.commissionType === 'অফার বিক্রয়ের কমিশন') rechargeOfferCommission += amt;
      else if (tx.commissionType === 'কোম্পানি থেকে প্রাপ্ত কমিশন') rechargeCompanyCommission += amt;
      else if (tx.commissionType === 'সিম বিক্রয়ের কমিশন') rechargeSimCommission += amt;
      else rechargeRegularCommission += amt;
    } else if (tx.kind === 'service_income') {
      serviceIncome += amt;
      if (tx.serviceType === 'ফটোকপি') servicePhotocopy += amt;
      else if (tx.serviceType === 'ডকুমেন্ট প্রিন্ট') servicePrint += amt;
      else if (tx.serviceType === 'ছবি') servicePhoto += amt;
      else if (tx.serviceType === 'অনলাইন আবেদন') serviceOnlineApp += amt;
      else if (tx.serviceType === 'মোবাইল সার্ভিস') serviceMobileService += amt;
      else serviceOther += amt;
    }
  }

  let bakiBilledInPeriod = 0;
  let bakiCollectedInPeriod = 0;
  for (const b of bakiRecords) {
    if (Array.isArray(b.entries)) {
      for (const e of b.entries) {
        if (!inRange(e.date)) continue;
        const amt = Math.max(0, Number(e.amount) || 0);
        if (e.type === 'due') {
          bakiBilledInPeriod += amt;
        } else {
          bakiCollectedInPeriod += amt;
        }
      }
    } else {
      if (inRange(b.date)) {
        bakiBilledInPeriod += Math.max(0, Number(b.totalAmount) || 0);
      }
      if (Array.isArray(b.payments) && b.payments.length > 0) {
        for (const p of b.payments) {
          if (inRange(p.date)) {
            bakiCollectedInPeriod += Math.max(0, Number(p.amount) || 0);
          }
        }
      } else if (inRange(b.date) && (Number(b.paidAmount) || 0) > 0) {
        bakiCollectedInPeriod += Math.max(0, Number(b.paidAmount) || 0);
      }
    }
  }

  let loanTakenInPeriod = 0;
  let loanRepaidInPeriod = 0;
  for (const l of loans) {
    if (inRange(l.startDate)) {
      loanTakenInPeriod += Math.max(0, Number(l.principalAmount) || 0);
    }
    if (Array.isArray(l.repayments) && l.repayments.length > 0) {
      for (const r of l.repayments) {
        if (inRange(r.date)) {
          loanRepaidInPeriod += Math.max(0, Number(r.amount) || 0);
        }
      }
    } else if (inRange(l.startDate) && (Number(l.paidAmount) || 0) > 0) {
      loanRepaidInPeriod += Math.max(0, Number(l.paidAmount) || 0);
    }
  }

  let savingsDepositedInPeriod = 0;
  let savingsWithdrawnInPeriod = 0;
  const periodSavings = savings.filter((s) => inRange(s.date));
  for (const s of periodSavings) {
    const amt = Math.max(0, Number(s.amount) || 0);
    if (s.action === 'deposit') savingsDepositedInPeriod += amt;
    else savingsWithdrawnInPeriod += amt;
  }

  const periodLosses = losses.filter((l) => inRange(l.date));
  let totalLossInPeriod = 0;
  for (const l of periodLosses) {
    totalLossInPeriod += Math.max(0, Number(l.amount) || 0);
  }

  const isPositiveKind = (k: TelecomTxKind) =>
    k === 'income' || k === 'tools_income' || k === 'recharge_income' || k === 'service_income';

  const timelineRows: TelecomPeriodBreakdownRow[] = [];

  if (period === 'weekly') {
    for (let i = 0; i < 7; i++) {
      const day = shiftYmd(startDate, i);
      let inc = 0;
      let exp = 0;
      let savDep = 0;
      for (const tx of periodTransactions) {
        if (tx.date !== day) continue;
        const amt = Math.max(0, Number(tx.amount) || 0);
        if (isPositiveKind(tx.kind)) inc += amt;
        else if (!isHouseholdTx(tx)) exp += amt;
      }
      for (const s of periodSavings) {
        if (s.date === day && s.action === 'deposit') {
          savDep += Math.max(0, Number(s.amount) || 0);
        }
      }
      timelineRows.push({
        label: formatDisplayYmd(day),
        dateKey: day,
        income: inc,
        expense: exp,
        netProfit: inc - exp,
        savingsDeposit: savDep,
      });
    }
  } else if (period === 'monthly') {
    const ym = startDate.slice(0, 7);
    const lastDay = Number(endDate.slice(8, 10));
    const weekRanges: Array<[number, number, string]> = [
      [1, 7, '১ম সপ্তাহ (১–৭)'],
      [8, 14, '২য় সপ্তাহ (৮–১৪)'],
      [15, 21, '৩য় সপ্তাহ (১৫–২১)'],
      [22, 28, '৪র্থ সপ্তাহ (২২–২৮)'],
    ];
    if (lastDay > 28) {
      weekRanges.push([29, lastDay, `৫ম সপ্তাহ (২৯–${lastDay})`]);
    }

    for (const [dStart, dEnd, label] of weekRanges) {
      const wStart = `${ym}-${String(dStart).padStart(2, '0')}`;
      const wEnd = `${ym}-${String(dEnd).padStart(2, '0')}`;
      let inc = 0;
      let exp = 0;
      let savDep = 0;
      for (const tx of periodTransactions) {
        if (tx.date < wStart || tx.date > wEnd) continue;
        const amt = Math.max(0, Number(tx.amount) || 0);
        if (isPositiveKind(tx.kind)) inc += amt;
        else if (!isHouseholdTx(tx)) exp += amt;
      }
      for (const s of periodSavings) {
        if (s.date >= wStart && s.date <= wEnd && s.action === 'deposit') {
          savDep += Math.max(0, Number(s.amount) || 0);
        }
      }
      timelineRows.push({
        label,
        dateKey: wStart,
        income: inc,
        expense: exp,
        netProfit: inc - exp,
        savingsDeposit: savDep,
      });
    }
  } else {
    const yr = startDate.slice(0, 4);
    for (let m = 1; m <= 12; m++) {
      const ym = `${yr}-${String(m).padStart(2, '0')}`;
      let inc = 0;
      let exp = 0;
      let savDep = 0;
      for (const tx of periodTransactions) {
        if (!tx.date.startsWith(ym)) continue;
        const amt = Math.max(0, Number(tx.amount) || 0);
        if (isPositiveKind(tx.kind)) inc += amt;
        else if (!isHouseholdTx(tx)) exp += amt;
      }
      for (const s of periodSavings) {
        if (s.date.startsWith(ym) && s.action === 'deposit') {
          savDep += Math.max(0, Number(s.amount) || 0);
        }
      }
      timelineRows.push({
        label: BN_MONTHS[m - 1],
        dateKey: ym,
        income: inc,
        expense: exp,
        netProfit: inc - exp,
        savingsDeposit: savDep,
      });
    }
  }

  const totalIncome = dailyIncome + serviceIncome + rechargeIncome + toolsIncome;
  const totalExpense = dailyExpense + toolsExpense;

  return {
    period,
    rangeLabel,
    startDate,
    endDate,
    dailyIncome,
    serviceIncome,
    servicePhotocopy,
    servicePrint,
    servicePhoto,
    serviceOnlineApp,
    serviceMobileService,
    serviceOther,
    rechargeIncome,
    rechargeOfferCommission,
    rechargeCompanyCommission,
    rechargeSimCommission,
    rechargeRegularCommission,
    toolsIncome,
    totalIncome,
    dailyExpense,
    householdExpense,
    toolsExpense,
    totalExpense,
    netOperatingProfit: totalIncome - totalExpense,
    bakiBilledInPeriod,
    bakiCollectedInPeriod,
    loanTakenInPeriod,
    loanRepaidInPeriod,
    savingsDepositedInPeriod,
    savingsWithdrawnInPeriod,
    netSavingsInPeriod: savingsDepositedInPeriod - savingsWithdrawnInPeriod,
    totalLossInPeriod,
    lossCountInPeriod: periodLosses.length,
    transactionCount: periodTransactions.length,
    periodTransactions,
    timelineRows,
  };
}

export function buildTelecomReportCsv(report: TelecomPeriodReport): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines: string[] = [
    ['তানভীর টেলিকম - আর্থিক রিপোর্ট', report.rangeLabel].map(esc).join(','),
    '',
    ['সারসংক্ষেপ', 'টাকা (BDT)'].map(esc).join(','),
    ['মোট আয়', report.totalIncome].map(esc).join(','),
    ['দৈনিক বিক্রি ও অন্যান্য আয়', report.dailyIncome].map(esc).join(','),
    ['দোকানের সার্ভিস হতে আয়', report.serviceIncome].map(esc).join(','),
    ['রিচার্জ ও কমিশন আয়', report.rechargeIncome].map(esc).join(','),
    ['টুলস ও সফটওয়্যার আয়', report.toolsIncome].map(esc).join(','),
    ['মোট ব্যবসা খরচ', report.totalExpense].map(esc).join(','),
    ['সংসার খরচ (তানভীর)', report.householdExpense].map(esc).join(','),
    ['নিট পরিচালন লাভ', report.netOperatingProfit].map(esc).join(','),
    ['নতুন বাকি', report.bakiBilledInPeriod].map(esc).join(','),
    ['বাকি আদায়', report.bakiCollectedInPeriod].map(esc).join(','),
    ['নতুন লোন', report.loanTakenInPeriod].map(esc).join(','),
    ['লোন পরিশোধ', report.loanRepaidInPeriod].map(esc).join(','),
    ['সঞ্চয় জমা', report.savingsDepositedInPeriod].map(esc).join(','),
    ['সঞ্চয় উত্তোলন', report.savingsWithdrawnInPeriod].map(esc).join(','),
    ['আর্থিক ক্ষতি', report.totalLossInPeriod].map(esc).join(','),
    '',
    ['সময়কাল বিভাজন', 'আয়', 'খরচ', 'নিট লাভ', 'সঞ্চয় জমা'].map(esc).join(','),
    ...report.timelineRows.map((row) =>
      [row.label, row.income, row.expense, row.netProfit, row.savingsDeposit].map(esc).join(',')
    ),
  ];
  return '\uFEFF' + lines.join('\n');
}

export interface TelecomToolItem {
  id: string;
  name: string;
  purchaseDate: string; // YYYY-MM-DD
  purchaseCost: number;
  note?: string;
  createdAt: number;
}

export const DEFAULT_TELECOM_TOOLS: TelecomToolItem[] = [
  { id: 'tool-1', name: 'UnlockTool', purchaseDate: '2026-01-01', purchaseCost: 3500, note: 'বার্ষিক লাইসেন্স', createdAt: 1 },
  { id: 'tool-2', name: 'Chimera Tool', purchaseDate: '2026-01-15', purchaseCost: 4500, note: 'স্যামসাং ও হুয়াওয়ে অ্যাক্টিভেশন', createdAt: 2 },
  { id: 'tool-3', name: 'Borneo Schematic', purchaseDate: '2026-02-01', purchaseCost: 2500, note: 'হার্ডওয়্যার সলিউশন', createdAt: 3 },
  { id: 'tool-4', name: 'EFT Pro', purchaseDate: '2026-02-10', purchaseCost: 1800, note: 'ফ্ল্যাশিং ও আনলকিং', createdAt: 4 },
  { id: 'tool-5', name: 'সার্ভার / আইফোন সার্ভিস', purchaseDate: '2026-03-01', purchaseCost: 0, note: 'অনলাইন সার্ভিস', createdAt: 5 },
  { id: 'tool-6', name: 'সফটওয়্যার ও ফ্ল্যাশিং', purchaseDate: '2026-03-05', purchaseCost: 0, note: 'সাধারণ টুলস', createdAt: 6 },
];

export function normalizeTelecomTools(saved?: TelecomToolItem[] | null): TelecomToolItem[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_TELECOM_TOOLS;
  }
  return saved;
}

export function addTelecomTool(
  tools: TelecomToolItem[],
  input: {
    name: string;
    purchaseDate: string;
    purchaseCost: number;
    note?: string;
  }
): { ok: boolean; updatedTools: TelecomToolItem[]; error?: string } {
  const cleanName = (input.name || '').trim();
  if (!cleanName) {
    return { ok: false, updatedTools: tools, error: 'টুলসের নাম লিখুন।' };
  }
  const exists = tools.some((t) => t.name.trim().toLowerCase() === cleanName.toLowerCase());
  if (exists) {
    return { ok: false, updatedTools: tools, error: `"${cleanName}" নামে টুলস ইতিমধ্যে রয়েছে।` };
  }
  const newItem: TelecomToolItem = {
    id: `tool-${Date.now()}`,
    name: cleanName,
    purchaseDate: input.purchaseDate || new Date().toISOString().split('T')[0],
    purchaseCost: Math.max(0, Number(input.purchaseCost) || 0),
    note: (input.note || '').trim(),
    createdAt: Date.now(),
  };
  return { ok: true, updatedTools: [newItem, ...tools] };
}

export function deleteTelecomTool(
  tools: TelecomToolItem[],
  id: string
): { ok: boolean; updatedTools: TelecomToolItem[]; error?: string } {
  if (tools.length <= 1) {
    return { ok: false, updatedTools: tools, error: 'কমপক্ষে একটি টুলস থাকা আবশ্যক।' };
  }
  const exists = tools.some((t) => t.id === id);
  if (!exists) {
    return { ok: false, updatedTools: tools, error: 'টুলসটি পাওয়া যায়নি।' };
  }
  return { ok: true, updatedTools: tools.filter((t) => t.id !== id) };
}

export type ToolProfitStatus = 'profit' | 'breakeven' | 'recovering' | 'no_cost';

export interface ToolPerformanceStats {
  toolId: string;
  purchaseCost: number;
  extraExpense: number;
  totalCost: number;
  totalIncome: number;
  incomeCount: number;
  netProfit: number;
  remainingToRecover: number;
  recoveryPercent: number;
  status: ToolProfitStatus;
}

export interface OverallToolsPerformance {
  perTool: Record<string, ToolPerformanceStats>;
  totalInvestment: number;
  totalExtraExpense: number;
  totalCost: number;
  totalIncome: number;
  netProfit: number;
  remainingToRecover: number;
  recoveryPercent: number;
  profitableCount: number;
  recoveredCount: number;
}

export function calculateToolPerformance(
  tools: TelecomToolItem[],
  transactions: TelecomTx[]
): OverallToolsPerformance {
  const perTool: Record<string, ToolPerformanceStats> = {};
  let totalInvestment = 0;
  let totalExtraExpense = 0;
  let totalCostAll = 0;
  let totalIncomeAll = 0;
  let profitableCount = 0;
  let recoveredCount = 0;

  for (const tool of tools) {
    const cleanToolName = tool.name.trim().toLowerCase();
    const purchaseCost = Math.max(0, Number(tool.purchaseCost) || 0);
    let totalIncome = 0;
    let incomeCount = 0;
    let extraExpense = 0;
    let matchedInitialPurchaseTx = false;

    for (const tx of transactions) {
      const txTool = (tx.toolName || '').trim().toLowerCase();
      if (!txTool || txTool !== cleanToolName) continue;
      const amt = Math.max(0, Number(tx.amount) || 0);

      if (tx.kind === 'tools_income') {
        totalIncome += amt;
        incomeCount += 1;
      } else if (tx.kind === 'tools_expense') {
        // Avoid double-counting initial purchaseCost if already auto-logged as "টুলস ক্রয়: <name>"
        if (
          !matchedInitialPurchaseTx &&
          purchaseCost > 0 &&
          tx.title.startsWith('টুলস ক্রয়:') &&
          Math.abs(amt - purchaseCost) < 0.01
        ) {
          matchedInitialPurchaseTx = true;
          continue;
        }
        extraExpense += amt;
      }
    }

    const totalCost = purchaseCost + extraExpense;
    const netProfit = totalIncome - totalCost;
    const remainingToRecover = Math.max(0, totalCost - totalIncome);
    const recoveryPercent =
      totalCost > 0
        ? Math.min(100, Math.round((totalIncome / totalCost) * 100))
        : totalIncome > 0
          ? 100
          : 0;

    let status: ToolProfitStatus = 'no_cost';
    if (totalIncome > totalCost) {
      status = 'profit';
      profitableCount += 1;
      recoveredCount += 1;
    } else if (totalCost > 0 && totalIncome === totalCost) {
      status = 'breakeven';
      recoveredCount += 1;
    } else if (totalCost > 0 && totalIncome < totalCost) {
      status = 'recovering';
    }

    perTool[tool.id] = {
      toolId: tool.id,
      purchaseCost,
      extraExpense,
      totalCost,
      totalIncome,
      incomeCount,
      netProfit,
      remainingToRecover,
      recoveryPercent,
      status,
    };

    totalInvestment += purchaseCost;
    totalExtraExpense += extraExpense;
    totalCostAll += totalCost;
    totalIncomeAll += totalIncome;
  }

  const overallNetProfit = totalIncomeAll - totalCostAll;
  const overallRemaining = Math.max(0, totalCostAll - totalIncomeAll);
  const overallRecoveryPercent =
    totalCostAll > 0
      ? Math.min(100, Math.round((totalIncomeAll / totalCostAll) * 100))
      : totalIncomeAll > 0
        ? 100
        : 0;

  return {
    perTool,
    totalInvestment,
    totalExtraExpense,
    totalCost: totalCostAll,
    totalIncome: totalIncomeAll,
    netProfit: overallNetProfit,
    remainingToRecover: overallRemaining,
    recoveryPercent: overallRecoveryPercent,
    profitableCount,
    recoveredCount,
  };
}

export function resolveTelecomTxTitle(input: {
  kind: TelecomTxKind;
  serviceType?: string;
  commissionType?: string;
  toolName?: string;
  note?: string;
  existingTitle?: string;
  inventoryItemName?: string;
  quantity?: number;
}): string {
  const noteText = input.note?.trim() || '';
  const existing = input.existingTitle?.trim() || '';
  if (input.kind === 'service_income') {
    return input.serviceType?.trim() || 'দোকানের সার্ভিস';
  }
  if (input.kind === 'recharge_income') {
    return input.commissionType?.trim() || 'রিচার্জ কমিশন';
  }
  if (input.kind === 'tools_income') {
    const tool = input.toolName?.trim();
    return tool ? `${tool} সার্ভিস` : 'টুলস সার্ভিস';
  }
  if (input.kind === 'tools_expense') {
    const tool = input.toolName?.trim();
    return tool ? `${tool} ক্রেডিট / খরচ` : 'টুলস খরচ';
  }
  if (input.kind === 'expense') {
    return noteText || existing || 'দৈনিক খরচ';
  }
  if (input.inventoryItemName?.trim()) {
    const qty = Math.max(1, Math.floor(Number(input.quantity) || 1));
    return `${input.inventoryItemName.trim()} বিক্রি (${qty} পিস)`;
  }
  return existing || noteText || 'দৈনিক আয়';
}

export interface HouseholdExpenseSummary {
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
}

export function calculateHouseholdSummary(
  transactions: TelecomTx[],
  todayStr: string
): HouseholdExpenseSummary {
  const cleanToday = /^\d{4}-\d{2}-\d{2}$/.test(todayStr)
    ? todayStr
    : new Date().toISOString().split('T')[0];
  const weekStart = shiftYmd(cleanToday, -6);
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

  for (const tx of transactions) {
    if (tx.kind !== 'expense' || !isHouseholdTx(tx)) continue;
    const amt = Math.max(0, Number(tx.amount) || 0);
    const d = tx.date || '';

    totalExpense += amt;
    totalCount += 1;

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
  };
}

export function filterHouseholdTransactions(
  transactions: TelecomTx[],
  searchQuery = '',
  categoryFilter = 'all'
): TelecomTx[] {
  const q = searchQuery.trim().toLowerCase();
  const cat = categoryFilter.trim();

  return transactions
    .filter((tx) => {
      if (tx.kind !== 'expense' || !isHouseholdTx(tx)) return false;
      if (cat && cat !== 'all' && (tx.householdCategory || 'সংসার খরচ') !== cat) {
        return false;
      }
      if (!q) return true;
      return (
        (tx.title || '').toLowerCase().includes(q) ||
        (tx.householdCategory || '').toLowerCase().includes(q) ||
        (tx.note || '').toLowerCase().includes(q) ||
        (tx.date || '').includes(q) ||
        formatDisplayYmd(tx.date || '').includes(q)
      );
    })
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)));
}

