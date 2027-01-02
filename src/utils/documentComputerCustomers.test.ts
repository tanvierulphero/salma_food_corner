import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomersCsv,
  buildProductPromotionMessage,
  buildSmsGroupUri,
  buildUnifiedCustomerList,
  buildWhatsAppUrl,
  isValidBdMobile,
  mergeSyncedPrintCustomers,
  parseBulkCustomersInput,
  personalizePromoText,
  saveManualCustomer,
} from './documentComputerCustomers';
import { DEFAULT_INVOICE_SHOP_SETTINGS } from './documentComputerInvoice';
import type { BakiRecord } from './documentComputerLedger';
import type { SalesInvoiceRecord } from './documentComputerInvoice';

test('isValidBdMobile validates Bangladeshi 11-digit numbers including Bengali digits and +88', () => {
  assert.equal(isValidBdMobile('01712345678'), true);
  assert.equal(isValidBdMobile('+8801811223344'), true);
  assert.equal(isValidBdMobile('০১৭১১০০০০০০'), true);
  assert.equal(isValidBdMobile('01211000000'), false);
  assert.equal(isValidBdMobile('01712345'), false);
});

test('buildUnifiedCustomerList deduplicates and merges manual, invoice, and baki customers', () => {
  const manualCustomers = [
    {
      id: 'cust-1',
      name: 'মো. হাসান',
      phone: '01711000000',
      address: 'গাজীপুর',
      tags: ['VIP' as const],
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  const invoices: SalesInvoiceRecord[] = [
    {
      id: 'i1',
      invoiceNo: 'INV-001',
      customerName: 'হাসান',
      customerPhone: '+8801711000000',
      date: '2026-12-28',
      items: [],
      subtotal: 500,
      discount: 0,
      totalAmount: 500,
      totalCost: 300,
      totalProfit: 200,
      paidAmount: 500,
      dueAmount: 0,
      status: 'paid',
      payments: [],
      stockDeducted: false,
      incomeLogged: true,
      bakiSynced: false,
      createdAt: 10,
    },
    {
      id: 'i2',
      invoiceNo: 'INV-002',
      customerName: 'করিম মিয়া',
      customerPhone: '01822000000',
      customerAddress: 'জয়দেবপুর',
      date: '2026-12-30',
      items: [],
      subtotal: 300,
      discount: 0,
      totalAmount: 300,
      totalCost: 200,
      totalProfit: 100,
      paidAmount: 100,
      dueAmount: 200,
      status: 'partial',
      payments: [],
      stockDeducted: false,
      incomeLogged: true,
      bakiSynced: true,
      createdAt: 20,
    },
  ];
  const bakiRecords: BakiRecord[] = [
    {
      id: 'b1',
      customerName: 'করিম মিয়া',
      phone: '01822000000',
      description: 'বাকি',
      totalAmount: 200,
      paidAmount: 50,
      date: '2026-12-30',
      payments: [],
      createdAt: 25,
    },
    {
      id: 'b2',
      customerName: 'নামমাত্র ক্রেতা',
      phone: '',
      description: 'অগ্রিম',
      totalAmount: 100,
      paidAmount: 0,
      date: '2026-12-25',
      payments: [],
      createdAt: 5,
    },
  ];

  const unified = buildUnifiedCustomerList({
    manualCustomers,
    bakiRecords,
    salesInvoices: invoices,
  });

  assert.equal(unified.length, 3);
  const hasan = unified.find((u) => u.phone === '01711000000')!;
  assert.equal(hasan.name, 'মো. হাসান');
  assert.deepEqual(hasan.sources.sort(), ['invoice', 'manual']);
  assert.equal(hasan.totalSpent, 500);
  assert.deepEqual(hasan.tags, ['VIP']);

  const karim = unified.find((u) => u.phone === '01822000000')!;
  assert.equal(karim.bakiDue, 150);
  assert.equal(karim.invoiceCount, 1);
  assert.equal(karim.customerGroup, 'both');
  assert.equal(karim.isServiceCustomer, true);
  assert.equal(karim.isBakiCustomer, true);
  assert.deepEqual(karim.sources.sort(), ['baki', 'invoice']);

  assert.equal(hasan.customerGroup, 'service');
  assert.equal(hasan.isServiceCustomer, true);
  assert.equal(hasan.isBakiCustomer, false);

  const nameless = unified.find((u) => u.name === 'নামমাত্র ক্রেতা')!;
  assert.equal(nameless.customerGroup, 'baki');
  assert.equal(nameless.isServiceCustomer, false);
  assert.equal(nameless.isBakiCustomer, true);
});

test('separates service transaction customers from baki-only customers cleanly', () => {
  const unified = buildUnifiedCustomerList({
    manualCustomers: [
      {
        id: 'm-baki',
        name: 'বাকি মামুন',
        phone: '01722000000',
        customerType: 'baki',
        tags: ['বাকি কাস্টমার'],
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    bakiRecords: [
      {
        id: 'b-only',
        customerName: 'বাকি মামুন',
        phone: '01722000000',
        description: 'বাকি',
        totalAmount: 500,
        paidAmount: 100,
        date: '2027-01-01',
        payments: [],
        createdAt: 2,
      },
    ],
    salesInvoices: [],
    transactions: [
      {
        id: 'tx-srv-1',
        kind: 'service_income',
        title: 'ছবি',
        category: 'ছবি',
        amount: 100,
        serviceType: 'ছবি',
        customerName: 'সার্ভিস রনি',
        customerPhone: '01833000000',
        date: '2027-01-01',
        createdAt: 5,
      },
    ],
  });

  const mamun = unified.find((u) => u.phone === '01722000000')!;
  assert.equal(mamun.isBakiCustomer, true);
  assert.equal(mamun.isServiceCustomer, false);
  assert.equal(mamun.customerGroup, 'baki');

  const rony = unified.find((u) => u.phone === '01833000000')!;
  assert.equal(rony.isServiceCustomer, true);
  assert.equal(rony.isBakiCustomer, false);
  assert.equal(rony.customerGroup, 'service');
  assert.equal(rony.serviceCount, 1);
  assert.equal(rony.serviceSpent, 100);
});

test('mergeSyncedPrintCustomers and buildUnifiedCustomerList collect Print Portal customers cleanly without duplicates', () => {
  const firstSync = mergeSyncedPrintCustomers(
    [],
    [
      {
        name: 'রাশেদ মিয়া',
        phone: '+8801755000000',
        orderCount: 2,
        lastOrderDate: '2027-01-02',
        lastOrderNumber: 'PF270102AAA',
        note: 'রঙিন প্রিন্ট',
      },
      {
        name: 'সজীব',
        phone: '',
        orderCount: 1,
        lastOrderDate: '2027-01-01',
      },
      {
        name: 'বাদ পড়া',
        phone: '01999000000',
        orderCount: 1,
      },
    ],
    ['phone:01999000000'],
    1000
  );

  assert.equal(firstSync.addedCount, 2);
  assert.equal(firstSync.merged.length, 2);
  assert.equal(firstSync.merged[0].phone, '01755000000');

  const secondSync = mergeSyncedPrintCustomers(
    firstSync.merged,
    [
      {
        name: 'রাশেদ মিয়া',
        phone: '০১৭৫৫০০০০০০',
        orderCount: 3,
        lastOrderDate: '2027-01-03',
      },
    ],
    [],
    2000
  );
  assert.equal(secondSync.addedCount, 0);
  assert.equal(secondSync.updatedCount, 1);
  assert.equal(secondSync.merged.find((c) => c.phone === '01755000000')?.orderCount, 3);

  const unified = buildUnifiedCustomerList({
    manualCustomers: [
      {
        id: 'm1',
        name: 'মো. রাশেদ',
        phone: '01755000000',
        tags: ['নিয়মিত'],
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    bakiRecords: [],
    salesInvoices: [],
    printCustomers: secondSync.merged,
  });

  assert.equal(unified.length, 2);
  const rashed = unified.find((u) => u.phone === '01755000000')!;
  assert.equal(rashed.name, 'মো. রাশেদ');
  assert.equal(rashed.printCount, 3);
  assert.equal(rashed.isServiceCustomer, true);
  assert.equal(rashed.isBakiCustomer, false);
  assert.deepEqual(rashed.sources.sort(), ['manual', 'print']);

  const sajib = unified.find((u) => u.name === 'সজীব')!;
  assert.equal(sajib.printCount, 1);
  assert.equal(sajib.hasValidPhone, false);
  assert.equal(sajib.isServiceCustomer, true);
  assert.deepEqual(sajib.sources, ['print']);
});

test('saveManualCustomer prevents invalid BD phone and duplicate numbers', () => {
  const res1 = saveManualCustomer([], {
    name: 'রহিম',
    phone: '1234',
    now: 1,
  });
  assert.equal(res1.ok, false);

  const res2 = saveManualCustomer([], {
    name: 'রহিম',
    phone: '+8801712345678',
    customerType: 'baki',
    tags: ['বাকি কাস্টমার'],
    now: 2,
  });
  assert.equal(res2.ok, true);
  assert.equal(res2.customer!.phone, '01712345678');
  assert.equal(res2.customer!.customerType, 'baki');

  const dup = saveManualCustomer(res2.updatedList, {
    name: 'অন্য নাম',
    phone: '01712345678',
    now: 3,
  });
  assert.equal(dup.ok, false);
});

test('parseBulkCustomersInput parses named lines and comma-separated phone lists without duplicates', () => {
  const existing = buildUnifiedCustomerList({
    manualCustomers: [
      {
        id: 'c1',
        name: 'আগে থেকেই',
        phone: '01711111111',
        tags: ['নিয়মিত'],
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    bakiRecords: [],
    salesInvoices: [],
  });

  const parsed = parseBulkCustomersInput(
    [
      '01711111111',
      'সজীব আহমেদ, 01811223344, চান্দনা',
      '01911223344, 01611223344',
      'অবৈধ লাইন নম্বর ছাড়া',
    ].join('\n'),
    existing,
    ['নিয়মিত'],
    100,
    'baki'
  );

  assert.equal(parsed.newCustomers.length, 3);
  assert.equal(parsed.newCustomers[0].name, 'সজীব আহমেদ');
  assert.equal(parsed.newCustomers[0].address, 'চান্দনা');
  assert.equal(parsed.newCustomers[0].customerType, 'baki');
  assert.equal(parsed.newCustomers[1].phone, '01911223344');
  assert.equal(parsed.skippedExistingCount, 1);
  assert.equal(parsed.invalidLinesCount, 1);
});

test('promotion message composer, WhatsApp URL, SMS URI, and CSV export work cleanly', () => {
  const msg = buildProductPromotionMessage({
    product: {
      name: 'Type-C Fast Charger',
      sellingPrice: 450,
      category: 'এক্সেসরিজ',
    },
    offerNote: 'সীমিত সময়ের জন্য ১০% ছাড়!',
    shopSettings: {
      ...DEFAULT_INVOICE_SHOP_SETTINGS,
      shopName: 'ডকুমেন্ট কম্পিউটার',
      phone: '01700000000',
    },
  });
  assert.ok(msg.includes('Type-C Fast Charger'));
  assert.ok(msg.includes('৳450'));
  assert.ok(msg.includes('{name}'));

  const personalized = personalizePromoText(
    msg,
    { name: 'কামাল', phone: '01712345678' },
    DEFAULT_INVOICE_SHOP_SETTINGS
  );
  assert.ok(personalized.includes('কামাল'));

  const waUrl = buildWhatsAppUrl('01712345678', personalized);
  assert.ok(waUrl?.startsWith('https://wa.me/8801712345678?text='));

  const smsUri = buildSmsGroupUri(['01712345678', '01812345678', 'bad'], 'Hello');
  assert.equal(smsUri, 'sms:01712345678,01812345678?body=Hello');

  const csv = buildCustomersCsv([
    {
      key: 'phone:01712345678',
      name: 'কামাল, হাসান',
      phone: '01712345678',
      address: 'গাজীপুর',
      customerGroup: 'service',
      isServiceCustomer: true,
      isBakiCustomer: false,
      tags: ['VIP'],
      optedOut: false,
      sources: ['manual', 'invoice', 'print'],
      serviceCount: 0,
      serviceSpent: 0,
      printCount: 2,
      invoiceCount: 2,
      totalSpent: 900,
      bakiDue: 0,
      hasValidPhone: true,
    },
  ]);
  assert.ok(csv.includes('"কামাল, হাসান"'));
  assert.ok(csv.includes('সার্ভিসের কাস্টমার'));
  assert.ok(csv.includes('অনলাইন প্রিন্ট'));
  assert.ok(csv.includes('01712345678'));
});
