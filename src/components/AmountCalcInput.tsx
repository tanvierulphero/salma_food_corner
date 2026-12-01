import React from 'react';
import {
  evaluateMathExpression,
  formatCalculatedAmount,
  hasMathOperator,
  normalizeMathInput,
} from '../utils/mathInput';

interface AmountCalcInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string;
  onValueChange: (nextValue: string) => void;
  min?: number;
  max?: number;
  showCurrencySymbol?: boolean;
}

export const AmountCalcInput: React.FC<AmountCalcInputProps> = ({
  value,
  onValueChange,
  min,
  max,
  showCurrencySymbol = true,
  className = '',
  onBlur,
  onKeyDown,
  placeholder,
  ...rest
}) => {
  const isExpression = hasMathOperator(value);
  const evaluated = isExpression ? evaluateMathExpression(value) : null;

  const commitCalculation = () => {
    if (!value.trim()) return;
    const result = evaluateMathExpression(value);
    if (result !== null) {
      let clamped = result;
      if (typeof min === 'number' && clamped < min) clamped = min;
      if (typeof max === 'number' && clamped > max) clamped = max;
      const formatted = formatCalculatedAmount(clamped);
      if (formatted !== value) {
        onValueChange(formatted);
      }
    } else {
      const normalized = normalizeMathInput(value);
      if (/^-?\d*\.?\d+$/.test(normalized) && normalized !== value) {
        onValueChange(normalized);
      }
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // If user types '=' at the end (or anywhere), auto-calculate immediately
    if (raw.includes('=')) {
      const cleaned = raw.replace(/=/g, '');
      const result = evaluateMathExpression(cleaned);
      if (result !== null) {
        let clamped = result;
        if (typeof min === 'number' && clamped < min) clamped = min;
        if (typeof max === 'number' && clamped > max) clamped = max;
        onValueChange(formatCalculatedAmount(clamped));
        return;
      }
      onValueChange(cleaned);
      return;
    }
    onValueChange(raw);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && isExpression && evaluated !== null) {
      e.preventDefault();
      commitCalculation();
    }
    onKeyDown?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    commitCalculation();
    onBlur?.(e);
  };

  return (
    <div className="w-full">
      <input
        {...rest}
        type="text"
        inputMode="decimal"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        placeholder={placeholder ?? 'যেমন: 500 বা 250+150'}
        className={className}
      />
      {isExpression && (
        <p
          aria-live="polite"
          className={`mt-1 text-[11px] font-semibold tabular-nums ${
            evaluated !== null ? 'text-emerald-700' : 'text-amber-600'
          }`}
        >
          {evaluated !== null
            ? `= ${showCurrencySymbol ? '৳ ' : ''}${evaluated.toLocaleString('en-US')}`
            : 'হিসাব সম্পূর্ণ করুন (যেমন: 500+250)'}
        </p>
      )}
    </div>
  );
};
