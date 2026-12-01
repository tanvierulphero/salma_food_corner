import React, { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateDMY, parseDateInputToYMD } from '../utils/dateFormatter';

interface DateInputDMYProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange'
  > {
  value: string; // Canonical YYYY-MM-DD or ''
  onValueChange: (nextYmd: string) => void;
  wrapperClassName?: string;
}

export const DateInputDMY: React.FC<DateInputDMYProps> = ({
  id,
  value,
  onValueChange,
  required,
  min,
  max,
  placeholder,
  className = '',
  wrapperClassName = '',
  onBlur,
  onFocus,
  onKeyDown,
  ...rest
}) => {
  const [draft, setDraft] = useState(() => formatDateDMY(value));
  const isFocusedRef = useRef(false);
  const pickerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isFocusedRef.current || parseDateInputToYMD(draft) !== value) {
      setDraft(formatDateDMY(value));
    }
  }, [value, draft]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);
    e.target.setCustomValidity('');

    if (!raw.trim() && !required) {
      onValueChange('');
      return;
    }

    const parsed = parseDateInputToYMD(raw);
    if (parsed) {
      onValueChange(parsed);
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = false;
    const trimmed = draft.trim();
    if (!trimmed && !required) {
      onValueChange('');
      setDraft('');
      e.target.setCustomValidity('');
      onBlur?.(e);
      return;
    }

    const parsed = parseDateInputToYMD(trimmed);
    if (parsed) {
      onValueChange(parsed);
      setDraft(formatDateDMY(parsed));
      e.target.setCustomValidity('');
    } else {
      setDraft(formatDateDMY(value));
      e.target.setCustomValidity('');
    }
    onBlur?.(e);
  };

  const handlePickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextYmd = e.target.value;
    if (nextYmd) {
      onValueChange(nextYmd);
      setDraft(formatDateDMY(nextYmd));
    } else if (!required) {
      onValueChange('');
      setDraft('');
    }
  };

  const openNativePicker = () => {
    try {
      const el = pickerRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
      el?.showPicker?.();
    } catch {
      // Browsers without showPicker handle native click directly
    }
  };

  return (
    <div className={`relative flex items-center ${wrapperClassName}`}>
      <input
        {...rest}
        id={id}
        type="text"
        inputMode="numeric"
        required={required}
        value={draft}
        onFocus={(e) => {
          isFocusedRef.current = true;
          onFocus?.(e);
        }}
        onChange={handleTextChange}
        onBlur={handleBlur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const parsed = parseDateInputToYMD(draft);
            if (parsed) {
              onValueChange(parsed);
              setDraft(formatDateDMY(parsed));
            }
          }
          onKeyDown?.(e);
        }}
        placeholder={placeholder ?? 'দিন-মাস-বছর (01-12-2026)'}
        title="দিন-মাস-বছর (যেমন: 01-12-2026)"
        className={`${className} pr-10 font-mono tabular-nums`}
      />
      <div className="absolute inset-y-0 right-0 flex w-10 items-center justify-center">
        <Calendar className="pointer-events-none h-4 w-4 text-slate-400" aria-hidden="true" />
        <input
          ref={pickerRef}
          type="date"
          min={min}
          max={max}
          value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''}
          onChange={handlePickerChange}
          onClick={openNativePicker}
          aria-label="ক্যালেন্ডার থেকে তারিখ বাছাই করুন"
          tabIndex={-1}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
    </div>
  );
};
