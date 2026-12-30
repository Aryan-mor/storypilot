const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;

/** A whole number written with Persian digits. */
export const toPersianDigits = (value: number): string =>
  String(value).replaceAll(/\d/gu, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
