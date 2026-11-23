import { TIMEZONE } from "./constants";

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000; // +05:30 in milliseconds

/**
 * Validates whether a string is a strictly valid YYYY-MM-DD calendar date.
 * Rejects impossible dates like 2026-02-30 or 2026-13-01.
 */
export function isValidDateString(dateStr: string): boolean {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }

  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);

  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  // Verify against JavaScript Date UTC parsing to catch invalid calendar days
  const d = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Gets the current date string (YYYY-MM-DD) in Asia/Kolkata timezone.
 */
export function getCurrentIstDateString(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

function parseDateParts(dateStr: string): [number, number, number] {
  const [y, m, d] = dateStr.split("-").map((n) => parseInt(n, 10));
  return [y, m, d];
}

/**
 * Converts a YYYY-MM-DD date string to UTC Date representing 00:00:00.000 in IST.
 */
export function getIstStartOfDay(dateStr: string): Date {
  const [year, month, day] = parseDateParts(dateStr);
  const utcMidnight = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  return new Date(utcMidnight - IST_OFFSET_MS);
}

/**
 * Converts a YYYY-MM-DD date string to UTC Date representing 00:00:00.000 IST of the NEXT calendar day (exclusive boundary).
 */
export function getIstStartOfNextDay(dateStr: string): Date {
  const [year, month, day] = parseDateParts(dateStr);
  const utcMidnightNextDay = Date.UTC(year, month - 1, day + 1, 0, 0, 0, 0);
  return new Date(utcMidnightNextDay - IST_OFFSET_MS);
}

/**
 * Adds or subtracts days from a YYYY-MM-DD date string in IST.
 */
export function offsetDateString(dateStr: string, offsetDays: number): string {
  const [year, month, day] = parseDateParts(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day + offsetDays, 0, 0, 0, 0));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dayOut = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dayOut}`;
}

export interface DateRangeBounds {
  start: Date | null;
  end: Date | null;
  label: string;
  startDateStr?: string;
  endDateStr?: string;
}

/**
 * Calculates strict UTC query boundaries for a given date preset or custom range in Asia/Kolkata.
 * Always uses inclusive start and exclusive next-day start as end boundary.
 */
export function getDateRangeBounds(
  range: "today" | "7days" | "custom",
  customStartDate?: string,
  customEndDate?: string,
  referenceNow: Date = new Date()
): DateRangeBounds {
  const todayStr = getCurrentIstDateString(referenceNow);

  if (range === "today") {
    return {
      start: getIstStartOfDay(todayStr),
      end: getIstStartOfNextDay(todayStr),
      label: "Today",
      startDateStr: todayStr,
      endDateStr: todayStr,
    };
  }

  if (range === "7days") {
    const sevenDaysAgoStr = offsetDateString(todayStr, -6); // 6 days prior + today = 7 calendar days
    return {
      start: getIstStartOfDay(sevenDaysAgoStr),
      end: getIstStartOfNextDay(todayStr),
      label: "Last 7 Days",
      startDateStr: sevenDaysAgoStr,
      endDateStr: todayStr,
    };
  }

  if (range === "custom") {
    if (
      customStartDate &&
      customEndDate &&
      isValidDateString(customStartDate) &&
      isValidDateString(customEndDate) &&
      customStartDate <= customEndDate
    ) {
      return {
        start: getIstStartOfDay(customStartDate),
        end: getIstStartOfNextDay(customEndDate),
        label: `${customStartDate} to ${customEndDate}`,
        startDateStr: customStartDate,
        endDateStr: customEndDate,
      };
    }
  }

  // Fallback to today if custom range parameters are invalid
  return {
    start: getIstStartOfDay(todayStr),
    end: getIstStartOfNextDay(todayStr),
    label: "Today",
    startDateStr: todayStr,
    endDateStr: todayStr,
  };
}

/**
 * Formats a Date object or ISO string into a human-readable Asia/Kolkata date-time string.
 */
export function formatIstDateTime(dateInput: Date | string | number): string {
  const d = typeof dateInput === "string" || typeof dateInput === "number" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return "Invalid Date";

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}
