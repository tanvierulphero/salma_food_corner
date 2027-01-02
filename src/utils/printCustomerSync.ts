import type { IncomingPrintCustomerRaw } from './documentComputerCustomers';

export const PRINT_CUSTOMERS_API_URL =
  'https://localmarket247.top/print/sms_verify.php?action=print_customers';
export const PRINT_TOKEN_SAVE_URL = 'https://localmarket247.top/print/sms_verify.php';

export type PrintCustomersFetchResult =
  | {
      ok: true;
      customers: IncomingPrintCustomerRaw[];
      tokenSaved: boolean;
      tokenName?: string;
    }
  | {
      ok: false;
      needsToken: boolean;
      error: string;
    };

export async function fetchPrintPortalCustomers(): Promise<PrintCustomersFetchResult> {
  try {
    const res = await fetch(PRINT_CUSTOMERS_API_URL, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'X-Requested-With': 'DocumentComputerApp',
      },
    });
    const data = await res.json().catch(() => null);

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        needsToken: true,
        error:
          data?.error ||
          'প্রিন্ট প্যানেল থেকে কাস্টমার আনতে একবার API টোকেন সেভ করুন।',
      };
    }

    if (!res.ok || !data || !data.ok || !Array.isArray(data.customers)) {
      return {
        ok: false,
        needsToken: false,
        error:
          data?.error ||
          'প্রিন্ট প্যানেল থেকে কাস্টমার তালিকা পাওয়া যায়নি। sms_verify.php আপডেট আছে কি না দেখুন।',
      };
    }

    return {
      ok: true,
      customers: data.customers as IncomingPrintCustomerRaw[],
      tokenSaved: Boolean(data.token_saved),
      tokenName: typeof data.token_name === 'string' ? data.token_name : undefined,
    };
  } catch {
    return {
      ok: false,
      needsToken: false,
      error: 'প্রিন্ট সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ দেখুন।',
    };
  }
}

export async function savePrintSyncTokenAndFetch(
  rawToken: string
): Promise<PrintCustomersFetchResult> {
  const token = rawToken.trim();
  if (!token) {
    return {
      ok: false,
      needsToken: true,
      error: 'print.php থেকে কপি করা API টোকেন বসান।',
    };
  }

  try {
    const saveRes = await fetch(PRINT_TOKEN_SAVE_URL, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'DocumentComputerApp',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'save_token' }),
    });
    const saveData = await saveRes.json().catch(() => null);
    if (!saveRes.ok || !saveData || !saveData.ok) {
      return {
        ok: false,
        needsToken: true,
        error: saveData?.error || 'টোকেনটি সঠিক নয়। print.php থেকে সক্রিয় টোকেন দিন।',
      };
    }

    return await fetchPrintPortalCustomers();
  } catch {
    return {
      ok: false,
      needsToken: false,
      error: 'প্রিন্ট সার্ভারে সংযোগ করা যায়নি।',
    };
  }
}
