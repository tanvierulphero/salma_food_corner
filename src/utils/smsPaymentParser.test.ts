import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMfsSmsMessage } from './smsPaymentParser';

test('parses bKash received money SMS', () => {
  const res = parseMfsSmsMessage(
    'You have received Tk 500.00 from 01712345678. Ref 1. Fee Tk 0.00. Balance Tk 1,200.50. TrxID 9AB3CDEF12 at 27/12/2026 10:30',
    'bKash'
  );
  assert.deepEqual(res, {
    ok: true,
    method: 'bkash',
    trxId: '9AB3CDEF12',
    amount: 500,
    senderPhone: '01712345678',
  });
});

test('parses bKash Cash In SMS with comma amount', () => {
  const res = parseMfsSmsMessage(
    'Cash In Tk 1,250.50 from 01812345678 successful. Fee Tk 0.00. Balance Tk 5,000.00. TrxID bgk8912345 at 27/12/2026 14:12.'
  );
  assert.deepEqual(res, {
    ok: true,
    method: 'bkash',
    trxId: 'BGK8912345',
    amount: 1250.5,
    senderPhone: '01812345678',
  });
});

test('parses Nagad Money Received SMS', () => {
  const res = parseMfsSmsMessage(
    'Money Received. Amount: Tk 1,200.00 Sender: 01912345678 Ref: PF123 TxnID: 73XY9Z8W Balance: Tk 3,000.00',
    'NAGAD'
  );
  assert.deepEqual(res, {
    ok: true,
    method: 'nagad',
    trxId: '73XY9Z8W',
    amount: 1200,
    senderPhone: '01912345678',
  });
});

test('parses Rocket received SMS', () => {
  const res = parseMfsSmsMessage(
    'Tk 350.00 received from A/C:017123456789. Fee:Tk 0.00. Balance:Tk 1,500.00. TxnId:4512345678 Date:27-Dec-26',
    '16216'
  );
  assert.deepEqual(res, {
    ok: true,
    method: 'rocket',
    trxId: '4512345678',
    amount: 350,
    senderPhone: '017123456789',
  });
});

test('rejects outgoing Cash Out SMS', () => {
  const res = parseMfsSmsMessage(
    'Cash Out Tk 500.00 to 01712345678 successful. Fee Tk 9.25. TrxID OUT1234567',
    'bKash'
  );
  assert.equal(res.ok, false);
});

test('rejects outgoing Send Money SMS', () => {
  const res = parseMfsSmsMessage(
    'Send Money Tk 200.00 to 01712345678 successful. Fee Tk 0.00. TrxID SND1234567',
    'bKash'
  );
  assert.equal(res.ok, false);
});

test('rejects non-payment SMS text', () => {
  const res = parseMfsSmsMessage('Your OTP code is 492013. Do not share with anyone.');
  assert.equal(res.ok, false);
});
