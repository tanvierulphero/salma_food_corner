import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDateDMY, formatMonthMY, parseDateInputToYMD } from './dateFormatter';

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
