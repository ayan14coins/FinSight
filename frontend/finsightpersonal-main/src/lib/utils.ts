import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format a numeric amount with a currency symbol.
 * Uses `Intl.NumberFormat` for locale-aware grouping and decimals.
 *
 * @param amount  - Numeric value (can be negative)
 * @param symbol  - Currency symbol string, e.g. '₹', '$', '€', '£'
 * @param decimals - Number of decimal places (default 0)
 */
export function formatAmount(amount: number, symbol: string, decimals = 0): string {
  const formatted = Math.abs(amount).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${symbol}${formatted}`;
}
