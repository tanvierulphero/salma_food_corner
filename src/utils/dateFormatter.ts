/**
 * Salma Food Corner - Date Formatting Utility
 * Enforces universal "দিন>মাস>বছর" (Day-Month-Year: DD-MM-YYYY) format across the entire application.
 */

export function formatDateDMY(dateInput?: string | Date | null): string {
  if (!dateInput) return '';
  const str = typeof dateInput === 'string' ? dateInput.trim() : dateInput.toISOString();
  if (!str) return '';

  // Match YYYY-MM-DD or YYYY/MM/DD with optional trailing time e.g. "2026-11-07" or "2026-11-07 10:34 AM" or "2026-11-07T10:34:00"
  const ymdMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    const rest = ymdMatch[4];
    if (rest && rest.startsWith('T')) {
      return `${day}-${month}-${year}`;
    }
    return `${day}-${month}-${year}${rest}`;
  }

  // If already DD-MM-YYYY or DD/MM/YYYY, normalize to DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(.*)$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    const rest = dmyMatch[4];
    return `${day}-${month}-${year}${rest}`;
  }

  // Fallback to JS Date parse
  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}-${month}-${year}`;
    }
  } catch {
    // Return original string
  }

  return str;
}

/**
 * Returns today's date formatted as DD-MM-YYYY
 */
export function getTodayDMY(): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Converts a YYYY-MM string to MM-YYYY (মাস-বছর) for display.
 */
export function formatMonthMY(ym?: string | null): string {
  if (!ym) return '';
  const match = ym.trim().match(/^(\d{4})[-/](\d{1,2})$/);
  if (!match) return ym;
  return `${match[2].padStart(2, '0')}-${match[1]}`;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Parses user-entered "দিন-মাস-বছর" (DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY)
 * or canonical ISO (YYYY-MM-DD) into canonical YYYY-MM-DD storage format.
 */
export function parseDateInputToYMD(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY
  const dmy = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  // Also accept YYYY-MM-DD / YYYY/MM/DD
  const ymd = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return null;
}

/**
 * Formats a Date, epoch ms timestamp, or existing time string into clean 12-hour format (e.g. "06:05 PM").
 */
export function formatTime12h(input?: Date | number | string | null): string {
  if (input === null || input === undefined || input === '') return '';
  if (typeof input === 'string') {
    return input.trim();
  }
  const dateObj = input instanceof Date ? input : new Date(input);
  if (isNaN(dateObj.getTime())) return '';
  return dateObj.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Returns the current local time formatted in 12-hour format (e.g. "06:05 PM").
 */
export function getCurrentTime12h(): string {
  return formatTime12h(new Date());
}

/**
 * Resolves display time from an explicit `time` string or a real epoch `createdAt` (>= 1e11 ms).
 */
export function resolveTxTime(time?: string | null, createdAt?: number | null): string {
  if (typeof time === 'string' && time.trim()) {
    return time.trim();
  }
  if (typeof createdAt === 'number' && Number.isFinite(createdAt) && createdAt > 100_000_000_000) {
    return formatTime12h(createdAt);
  }
  return '';
}


