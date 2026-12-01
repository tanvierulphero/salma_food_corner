import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMathExpression,
  formatCalculatedAmount,
  hasMathOperator,
  normalizeMathInput,
  parseAmountValue,
} from './mathInput';

test('normalizeMathInput handles Bengali numerals, operators, commas, and whitespace', () => {
  assert.equal(normalizeMathInput('৫০০ + ২৫০ × ২'), '500+250*2');
  assert.equal(normalizeMathInput('১,০০০ ÷ ৪ − ৫০'), '1000/4-50');
});

test('hasMathOperator detects multi-term arithmetic expressions vs plain numbers', () => {
  assert.equal(hasMathOperator('500'), false);
  assert.equal(hasMathOperator('500.50'), false);
  assert.equal(hasMathOperator('-50'), false);
  assert.equal(hasMathOperator('500+250'), true);
  assert.equal(hasMathOperator('120*5'), true);
  assert.equal(hasMathOperator('৫০০+১০০'), true);
});

test('evaluateMathExpression calculates arithmetic with precedence and parentheses', () => {
  assert.equal(evaluateMathExpression('500+250'), 750);
  assert.equal(evaluateMathExpression('1000-250+50'), 800);
  assert.equal(evaluateMathExpression('100+50*2'), 200);
  assert.equal(evaluateMathExpression('(100+50)*2'), 300);
  assert.equal(evaluateMathExpression('1000/4'), 250);
  assert.equal(evaluateMathExpression('0.1+0.2'), 0.3);
  assert.equal(evaluateMathExpression('12.5*3'), 37.5);
  assert.equal(evaluateMathExpression('৫০০+২৫০×২'), 1000);
  assert.equal(evaluateMathExpression('১০০০÷৪'), 250);
});

test('evaluateMathExpression rejects incomplete, invalid, or divide-by-zero inputs', () => {
  assert.equal(evaluateMathExpression(''), null);
  assert.equal(evaluateMathExpression('500+'), null);
  assert.equal(evaluateMathExpression('10/0'), null);
  assert.equal(evaluateMathExpression('(100+50'), null);
  assert.equal(evaluateMathExpression('500abc'), null);
});

test('parseAmountValue and formatCalculatedAmount return clean numbers', () => {
  assert.equal(parseAmountValue('250+150'), 400);
  assert.equal(parseAmountValue('invalid'), 0);
  assert.equal(parseAmountValue('500+'), 0);
  assert.equal(parseAmountValue(320), 320);
  assert.equal(formatCalculatedAmount(0.1 + 0.2), '0.3');
});
