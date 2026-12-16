import React from 'react';
import {
  JALALI_MONTH_NAMES,
  getCurrentTehranJalaliYearMonth,
  isJalaliLeapYear,
  toEnglishDigits,
  toPersianDigits,
} from '../lib/jalali.ts';

interface JalaliDateInputProps {
  value: string;
  onChange: (nextJalali: string) => void;
  label?: string;
  required?: boolean;
  id?: string;
}

export const JalaliDateInput: React.FC<JalaliDateInputProps> = ({
  value,
  onChange,
  label,
  required,
  id,
}) => {
  const current = getCurrentTehranJalaliYearMonth();
  const normalized = toEnglishDigits(value || '').replace(/-/g, '/');
  const parts = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);

  const jy = parts ? Number(parts[1]) : current.year;
  const jm = parts ? Number(parts[2]) : current.month;
  const jd = parts ? Number(parts[3]) : current.day;

  const years = Array.from({ length: 6 }, (_, i) => current.year + i);
  const maxDay = jm <= 6 ? 31 : jm <= 11 ? 30 : isJalaliLeapYear(jy) ? 30 : 29;
  const days = Array.from({ length: maxDay }, (_, i) => i + 1);

  const emit = (ny: number, nm: number, nd: number) => {
    const clampedDay = Math.min(nd, nm <= 6 ? 31 : nm <= 11 ? 30 : isJalaliLeapYear(ny) ? 30 : 29);
    const pad = (n: number) => String(n).padStart(2, '0');
    onChange(`${ny}/${pad(nm)}/${pad(clampedDay)}`);
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-[#142620]">
          {label} {required && <span className="text-[#9B2C2C]">*</span>}
        </label>
      )}
      <div className="grid grid-cols-3 gap-2">
        <select
          id={id}
          aria-label="روز شمسی"
          value={parts ? jd : ''}
          onChange={(e) => emit(jy, jm, Number(e.target.value) || 1)}
          className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2.5 text-sm text-[#142620] focus:border-[#143D33] focus:outline-none tabular-nums"
        >
          <option value="" disabled>
            روز
          </option>
          {days.map((d) => (
            <option key={d} value={d}>
              {toPersianDigits(d)}
            </option>
          ))}
        </select>

        <select
          aria-label="ماه شمسی"
          value={parts ? jm : ''}
          onChange={(e) => emit(jy, Number(e.target.value) || 1, jd)}
          className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2.5 text-sm text-[#142620] focus:border-[#143D33] focus:outline-none"
        >
          <option value="" disabled>
            ماه
          </option>
          {JALALI_MONTH_NAMES.map((name, idx) => (
            <option key={name} value={idx + 1}>
              {name}
            </option>
          ))}
        </select>

        <select
          aria-label="سال شمسی"
          value={parts ? jy : ''}
          onChange={(e) => emit(Number(e.target.value) || current.year, jm, jd)}
          className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2.5 text-sm text-[#142620] focus:border-[#143D33] focus:outline-none tabular-nums"
        >
          <option value="" disabled>
            سال
          </option>
          {years.map((y) => (
            <option key={y} value={y}>
              {toPersianDigits(y)}
            </option>
          ))}
        </select>
      </div>
      {parts && (
        <p className="text-xs text-[#4E5E57] tabular-nums">
          تاریخ انتخاب‌شده: {toPersianDigits(normalized)} ({toPersianDigits(jd)} {JALALI_MONTH_NAMES[jm - 1]}{' '}
          {toPersianDigits(jy)})
        </p>
      )}
    </div>
  );
};
