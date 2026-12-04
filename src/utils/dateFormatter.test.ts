import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDateDMY,
  formatMonthMY,
  formatTime12h,
  getCurrentTime12h,
  parseDateInputToYMD,
  resolveTxTime,
} from './dateFormatter';

test('formatDateDMY enforces day-month-year display', () => {
  assert.equal(formatDateDMY('2026-12-01'), '01-12-2026');
  assert.equal(formatDateDMY('2026-01-09'), '09-01-2026');
  assert.equal(formatDateDMY('01/12/2026'), '01-12-2026');
  assert.equal(formatDateDMY('2026-12-01T10:30:00'), '01-12-2026');
  assert.equal(formatDateDMY(''), '');
});

test('parseDateInputToYMD parses DD-MM-YYYY, DD/MM/YYYY and validates calendar bounds', () => {
  assert.equal(parseDateInputToYMD('01-12-2026'), '2026-12-01');
  assert.equal(parseDateInputToYMD('5/2/2026'), '2026-02-05');
  assert.equal(parseDateInputToYMD('25.12.2026'), '2026-12-25');
  assert.equal(parseDateInputToYMD('2026-12-01'), '2026-12-01');

  // Invalid dates rejected
  assert.equal(parseDateInputToYMD('31-02-2026'), null);
  assert.equal(parseDateInputToYMD('01-13-2026'), null);
  assert.equal(parseDateInputToYMD('00-12-2026'), null);
  assert.equal(parseDateInputToYMD('not-a-date'), null);
});

test('formatMonthMY formats YYYY-MM into MM-YYYY', () => {
  assert.equal(formatMonthMY('2026-12'), '12-2026');
  assert.equal(formatMonthMY('2026-5'), '05-2026');
});

test('formatTime12h, getCurrentTime12h, and resolveTxTime handle explicit time and legacy epoch createdAt cleanly', () => {
  assert.match(getCurrentTime12h(), /^\d{2}:\d{2} (AM|PM)$/);
  assert.equal(formatTime12h(' 03:45 PM '), '03:45 PM');
  assert.equal(formatTime12h(null), '');
  assert.match(formatTime12h(1760000000000), /^\d{2}:\d{2} (AM|PM)$/);

  // Explicit time takes priority over createdAt
  assert.equal(resolveTxTime('09:15 AM', 1760000000000), '09:15 AM');

  // Real epoch timestamp (> 1e11) resolves to formatted time when explicit time missing
  assert.match(resolveTxTime(undefined, 1760000000000), /^\d{2}:\d{2} (AM|PM)$/);

  // Small synthetic test fixture IDs (<= 1e11) safely resolve to empty string
  assert.equal(resolveTxTime(undefined, 1), '');
  assert.equal(resolveTxTime('', 42), '');
});
