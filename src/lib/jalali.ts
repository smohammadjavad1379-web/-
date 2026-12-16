/**
 * ابزارهای تاریخ شمسی (جلالی)، تبدیل دقیق شمسی به میلادی و قالب‌بندی زمان به منطقه زمانی Asia/Tehran
 */

export function toPersianDigits(input: string | number): string {
  const digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(input).replace(/\d/g, (d) => digits[Number(d)]);
}

export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function formatToman(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'نیازمند اعلام قیمت';
  }
  return `${new Intl.NumberFormat('fa-IR').format(Math.round(amount))} تومان`;
}

export function formatTehranDateTime(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatTehranDateOnly(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

/**
 * تبدیل تاریخ شمسی (YYYY/MM/DD) به تاریخ میلادی ISO با الگوریتم استاندارد کاظمی/بورکوفسکی
 */
export function jalaliToGregorian(jyInput: number, jmInput: number, jdInput: number): { gy: number; gm: number; gd: number } {
  const jy = jyInput - 979;
  const jm = jmInput - 1;
  const jd = jdInput - 1;

  let jDayNo = 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4);
  const jDaysInMonth = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29];
  for (let i = 0; i < jm; ++i) {
    jDayNo += jDaysInMonth[i];
  }
  jDayNo += jd;

  let gDayNo = jDayNo + 79;
  let gy = 1600 + 400 * Math.floor(gDayNo / 146097);
  gDayNo %= 146097;

  let leap = true;
  if (gDayNo >= 36525) {
    gDayNo--;
    gy += 100 * Math.floor(gDayNo / 36524);
    gDayNo %= 36524;
    if (gDayNo >= 365) {
      gDayNo++;
    } else {
      leap = false;
    }
  }

  gy += 4 * Math.floor(gDayNo / 1461);
  gDayNo %= 1461;

  if (gDayNo >= 366) {
    leap = false;
    gDayNo--;
    gy += Math.floor(gDayNo / 365);
    gDayNo %= 365;
  }

  const gDaysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (; gm < 12 && gDayNo >= gDaysInMonth[gm]; gm++) {
    gDayNo -= gDaysInMonth[gm];
  }

  return { gy, gm: gm + 1, gd: gDayNo + 1 };
}

export function isJalaliLeapYear(jy: number): boolean {
  const mod = ((jy - 474) % 2820 + 2820) % 2820 + 474;
  return (((mod + 38) * 682) % 2816) < 682;
}

export function parseJalaliDateString(raw: string): { jy: number; jm: number; jd: number; iso: string; normalized: string } | null {
  const cleaned = toEnglishDigits(raw.trim()).replace(/-/g, '/');
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(cleaned);
  if (!match) return null;

  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);

  if (jy < 1390 || jy > 1450 || jm < 1 || jm > 12 || jd < 1) return null;
  const maxDay = jm <= 6 ? 31 : jm <= 11 ? 30 : isJalaliLeapYear(jy) ? 30 : 29;
  if (jd > maxDay) return null;

  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  const pad = (n: number) => String(n).padStart(2, '0');
  const iso = `${gy}-${pad(gm)}-${pad(gd)}T12:00:00+03:30`;
  const normalized = `${jy}/${pad(jm)}/${pad(jd)}`;
  return { jy, jm, jd, iso, normalized };
}

export function daysUntilJalaliDate(jalaliStr: string): number | null {
  const parsed = parseJalaliDateString(jalaliStr);
  if (!parsed) return null;
  const target = new Date(parsed.iso).getTime();
  const now = Date.now();
  return Math.ceil((target - now) / 86_400_000);
}

export function getCurrentTehranJalaliYearMonth(): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-u-ca-persian', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date());
  const year = Number(parts.find((p) => p.type === 'year')?.value || '1405');
  const month = Number(parts.find((p) => p.type === 'month')?.value || '1');
  const day = Number(parts.find((p) => p.type === 'day')?.value || '1');
  return { year, month, day };
}

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];
