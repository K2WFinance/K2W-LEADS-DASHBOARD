import { describe, it, expect } from "vitest";
import {
  isValidDateString,
  getIstStartOfDay,
  getIstStartOfNextDay,
  getDateRangeBounds,
  formatIstDateTime,
  offsetDateString,
} from "@/lib/timezone";

describe("Timezone and Calendar Calculations (Asia/Kolkata)", () => {
  it("validates genuine calendar dates in YYYY-MM-DD format", () => {
    expect(isValidDateString("2026-11-23")).toBe(true);
    expect(isValidDateString("2024-02-29")).toBe(true); // Leap year
    expect(isValidDateString("2026-02-28")).toBe(true);
  });

  it("rejects impossible calendar dates", () => {
    expect(isValidDateString("2026-02-29")).toBe(false); // Non-leap year Feb 29
    expect(isValidDateString("2026-02-30")).toBe(false);
    expect(isValidDateString("2026-04-31")).toBe(false); // April has 30 days
    expect(isValidDateString("2026-13-01")).toBe(false);
    expect(isValidDateString("invalid-date")).toBe(false);
    expect(isValidDateString("")).toBe(false);
    expect(isValidDateString("2026-1-1")).toBe(false); // Non-padded
    expect(isValidDateString(null as any)).toBe(false);
  });

  it("computes exact IST midnight in UTC", () => {
    // 2026-11-23 00:00:00 IST is 2026-11-22 18:30:00 UTC
    const start = getIstStartOfDay("2026-11-23");
    expect(start.toISOString()).toBe("2026-11-22T18:30:00.000Z");

    // Next day start is 2026-11-23 18:30:00 UTC
    const nextDay = getIstStartOfNextDay("2026-11-23");
    expect(nextDay.toISOString()).toBe("2026-11-23T18:30:00.000Z");
  });

  it("offsets date strings accurately across month boundaries", () => {
    expect(offsetDateString("2026-11-23", -1)).toBe("2026-11-22");
    expect(offsetDateString("2026-11-01", -1)).toBe("2026-10-31");
    expect(offsetDateString("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("computes exact 7 calendar days boundary for Last 7 Days", () => {
    const fixedNow = new Date("2026-11-23T04:00:00.000Z"); // 09:30 AM IST on 2026-11-23
    const bounds = getDateRangeBounds("7days", undefined, undefined, fixedNow);

    expect(bounds.label).toBe("Last 7 Days");
    expect(bounds.startDateStr).toBe("2026-11-17"); // 6 days prior + today = 7 days
    expect(bounds.endDateStr).toBe("2026-11-23");
    // Starts at 2026-11-17 00:00:00 IST (2026-11-16 18:30:00 UTC)
    expect(bounds.start?.toISOString()).toBe("2026-11-16T18:30:00.000Z");
    // Ends at 2026-11-24 00:00:00 IST (2026-11-23 18:30:00 UTC)
    expect(bounds.end?.toISOString()).toBe("2026-11-23T18:30:00.000Z");
  });

  it("validates custom range boundaries", () => {
    const bounds = getDateRangeBounds("custom", "2026-11-01", "2026-11-10");
    expect(bounds.startDateStr).toBe("2026-11-01");
    expect(bounds.endDateStr).toBe("2026-11-10");
    expect(bounds.start?.toISOString()).toBe("2026-10-31T18:30:00.000Z");
    expect(bounds.end?.toISOString()).toBe("2026-11-10T18:30:00.000Z"); // Exclusive start of Nov 11 IST
  });

  it("formats Date objects into readable Asia/Kolkata timestamps", () => {
    const utcDate = new Date("2026-11-23T03:30:00.000Z"); // 09:00 AM IST
    const formatted = formatIstDateTime(utcDate);
    expect(formatted).toContain("23");
    expect(formatted).toContain("Nov");
    expect(formatted).toContain("2026");
    expect(formatted).toContain("09:00");
  });
});
