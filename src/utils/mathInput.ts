const BN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function normalizeMathInput(raw: string): string {
  let out = '';
  for (const ch of raw) {
    if (ch in BN_DIGITS) {
      out += BN_DIGITS[ch];
    } else if (ch === '×') {
      out += '*';
    } else if (ch === '÷') {
      out += '/';
    } else if (ch === '−') {
      out += '-';
    } else if (ch === ',' || /\s/.test(ch)) {
      continue;
    } else {
      out += ch;
    }
  }
  return out;
}

export function hasMathOperator(raw: string): boolean {
  const s = normalizeMathInput(raw);
  if (!s) return false;
  // Leading unary sign on a single number (e.g. "-50") is not a multi-term math expression.
  const withoutLeadingSign = s[0] === '+' || s[0] === '-' ? s.slice(1) : s;
  return /[+\-*/()]/.test(withoutLeadingSign);
}

export function evaluateMathExpression(raw: string): number | null {
  const expr = normalizeMathInput(raw);
  if (!expr) return null;

  // Allow only arithmetic characters
  if (!/^[0-9+\-*/().]+$/.test(expr)) return null;

  let pos = 0;

  const parseExpression = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;

    while (pos < expr.length && (expr[pos] === '+' || expr[pos] === '-')) {
      const op = expr[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;

    while (pos < expr.length && (expr[pos] === '*' || expr[pos] === '/')) {
      const op = expr[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/') {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  };

  const parseFactor = (): number | null => {
    if (pos >= expr.length) return null;

    if (expr[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (expr[pos] === '-') {
      pos++;
      const val = parseFactor();
      return val === null ? null : -val;
    }

    if (expr[pos] === '(') {
      pos++;
      const inner = parseExpression();
      if (inner === null || expr[pos] !== ')') return null;
      pos++;
      return inner;
    }

    // Parse number (e.g. "123", "12.5", ".5")
    const start = pos;
    let seenDigit = false;
    let seenDot = false;
    while (pos < expr.length) {
      const ch = expr[pos];
      if (ch >= '0' && ch <= '9') {
        seenDigit = true;
        pos++;
      } else if (ch === '.' && !seenDot) {
        seenDot = true;
        pos++;
      } else {
        break;
      }
    }
    if (!seenDigit) return null;
    const num = Number(expr.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  };

  const result = parseExpression();
  if (result === null || pos !== expr.length || !Number.isFinite(result)) {
    return null;
  }

  // Eliminate floating-point noise (e.g. 0.1 + 0.2 -> 0.3)
  return Math.round((result + Number.EPSILON) * 100) / 100;
}

export function formatCalculatedAmount(val: number): string {
  if (!Number.isFinite(val)) return '';
  const rounded = Math.round((val + Number.EPSILON) * 100) / 100;
  return String(rounded);
}

export function parseAmountValue(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (!raw) return 0;
  const evaluated = evaluateMathExpression(String(raw));
  return evaluated !== null && Number.isFinite(evaluated) ? evaluated : 0;
}
