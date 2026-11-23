import { describe, it, expect } from "vitest";
import { LeadsQuerySchema, LeadDetailParamsSchema } from "@/lib/validators";
import { escapeRegex, hasMeaningfulAttribution } from "@/lib/queryBuilder";

describe("Validation and Query Helpers", () => {
  it("validates and parses valid query parameters", () => {
    const parsed = LeadsQuerySchema.safeParse({
      range: "today",
      search: "Vikram",
      sort: "newest",
      page: "2",
      limit: "50",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.range).toBe("today");
      expect(parsed.data.search).toBe("Vikram");
      expect(parsed.data.page).toBe(2);
      expect(parsed.data.limit).toBe(50);
    }
  });

  it("rejects unknown query parameters strictly", () => {
    const parsed = LeadsQuerySchema.safeParse({
      range: "today",
      unauthorizedParam: "malicious_payload",
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects invalid pagination values", () => {
    expect(LeadsQuerySchema.safeParse({ page: "0" }).success).toBe(false);
    expect(LeadsQuerySchema.safeParse({ page: "-5" }).success).toBe(false);
    expect(LeadsQuerySchema.safeParse({ page: "1abc" }).success).toBe(false);
    expect(LeadsQuerySchema.safeParse({ limit: "75" }).success).toBe(false); // Only 10, 25, 50, 100
  });

  it("rejects invalid custom date ranges", () => {
    // Missing dates
    expect(LeadsQuerySchema.safeParse({ range: "custom" }).success).toBe(false);
    // Inverted dates
    expect(
      LeadsQuerySchema.safeParse({
        range: "custom",
        startDate: "2026-11-25",
        endDate: "2026-11-20",
      }).success
    ).toBe(false);
    // Impossible calendar date
    expect(
      LeadsQuerySchema.safeParse({
        range: "custom",
        startDate: "2026-02-30",
        endDate: "2026-03-05",
      }).success
    ).toBe(false);
  });

  it("validates LeadDetailParamsSchema with strict 24-hex ObjectId check", () => {
    expect(
      LeadDetailParamsSchema.safeParse({ id: "654321098765432109876543" }).success
    ).toBe(true);
    expect(
      LeadDetailParamsSchema.safeParse({ id: "invalid-id" }).success
    ).toBe(false);
    expect(
      LeadDetailParamsSchema.safeParse({ id: "654321098765432109876543", extra: "bad" }).success
    ).toBe(false);
  });

  it("escapes regex special characters safely to prevent ReDoS", () => {
    const raw = "John.Doe+Test* [Company] (Finance)";
    const escaped = escapeRegex(raw);
    expect(escaped).not.toContain(".*");
    const reg = new RegExp(escaped, "i");
    expect(reg.test("John.Doe+Test* [Company] (Finance)")).toBe(true);
    expect(reg.test("JohnXDoeXTestX Company Finance")).toBe(false);
  });

  it("correctly identifies meaningful attribution including click-IDs", () => {
    expect(hasMeaningfulAttribution({ utm_source: "google" })).toBe(true);
    expect(hasMeaningfulAttribution({ gclid: "test_click_id" })).toBe(true);
    expect(hasMeaningfulAttribution({ fbclid: "test_fb_id" })).toBe(true);
    expect(hasMeaningfulAttribution({ utm_source: "   " })).toBe(false);
    expect(hasMeaningfulAttribution({ utm_source: "" })).toBe(false);
    expect(hasMeaningfulAttribution(null)).toBe(false);
    expect(hasMeaningfulAttribution({})).toBe(false);
  });
});
