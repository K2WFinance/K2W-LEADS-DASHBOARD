import { describe, it, expect } from "vitest";
import { escapeCsvCell, generateLeadsCsv } from "@/lib/csvExporter";
import { LeadListItem } from "@/types/dashboard";

describe("CSV Export and Formula Injection Defense (CWE-1236)", () => {
  it("quotes standard text and doubles internal quotes", () => {
    expect(escapeCsvCell("John Doe")).toBe('"John Doe"');
    expect(escapeCsvCell('John "The Rock" Doe')).toBe('"John ""The Rock"" Doe"');
    expect(escapeCsvCell(null)).toBe('""');
    expect(escapeCsvCell(undefined)).toBe('""');
    expect(escapeCsvCell(123)).toBe('"123"');
  });

  it("neutralizes dangerous formula characters at start of string", () => {
    expect(escapeCsvCell("=SUM(A1:A10)")).toBe("\"'=SUM(A1:A10)\"");
    expect(escapeCsvCell("+12345")).toBe("\"'+12345\"");
    expect(escapeCsvCell("-250")).toBe("\"'-250\"");
    expect(escapeCsvCell("@hyperlink")).toBe("\"'@hyperlink\"");
    expect(escapeCsvCell("%total")).toBe("\"'%total\"");
    expect(escapeCsvCell("|pipe")).toBe("\"'|pipe\"");
  });

  it("neutralizes formula characters preceded by whitespace, tabs, or control chars", () => {
    expect(escapeCsvCell("   =1+1")).toBe("\"'   =1+1\"");
    expect(escapeCsvCell("\t@cmd")).toBe("\"'\t@cmd\"");
    expect(escapeCsvCell("\r=calc")).toBe("\"'\r=calc\"");
    expect(escapeCsvCell("  \t  +calc")).toBe("\"'  \t  +calc\"");
  });

  it("neutralizes formula characters on subsequent lines of multi-line cells", () => {
    const multiline = "Line 1\n=cmd|' /C calc'!A0";
    const escaped = escapeCsvCell(multiline);
    expect(escaped).toContain("Line 1\n'=cmd");
  });

  it("generates rectangular CSV with strictly consistent column counts", () => {
    const mockLeads: LeadListItem[] = [
      {
        _id: "654321098765432109876543",
        phone: "9876543210",
        firstSeenName: "Rajesh Kumar",
        firstSeenEmail: "rajesh@example.com",
        firstSeenAt: "2026-11-20T10:00:00.000Z",
        lastActiveAt: "2026-11-23T05:00:00.000Z",
        totalEnquiries: 2,
        matchingEnquiriesCount: 1,
        latestMatchingEnquiry: {
          id: "654321098765432109876544",
          name: "Rajesh Kumar",
          email: "rajesh@example.com",
          interest: "Grow your wealth",
          status: "received",
          createdAt: "2026-11-23T05:00:00.000Z",
        },
        latestMatchingTouchpoint: {
          utm_source: "google",
          utm_medium: "cpc",
          utm_campaign: "wealth_creation",
          gclid: "test_gclid_123",
        },
        isAttributed: true,
      },
      {
        _id: "654321098765432109876545",
        phone: "9123456780",
        firstSeenName: "Pooja Sharma",
        firstSeenEmail: "pooja@example.com",
        firstSeenAt: "2026-11-21T10:00:00.000Z",
        lastActiveAt: "2026-11-21T10:00:00.000Z",
        totalEnquiries: 1,
        matchingEnquiriesCount: 1,
        latestMatchingEnquiry: {
          id: "654321098765432109876546",
          name: "Pooja Sharma",
          email: "pooja@example.com",
          interest: "Your own home",
          status: "received",
          createdAt: "2026-11-21T10:00:00.000Z",
        },
        latestMatchingTouchpoint: null,
        isAttributed: false,
      },
    ];

    const csv = generateLeadsCsv(mockLeads);

    // Starts with UTF-8 BOM
    expect(csv.startsWith("\uFEFF")).toBe(true);

    const lines = csv.replace("\uFEFF", "").split("\r\n");
    expect(lines.length).toBe(3); // Header + 2 data rows

    // Count columns in header
    const headerCols = lines[0].split('","').length;
    const row1Cols = lines[1].split('","').length;
    const row2Cols = lines[2].split('","').length;

    // Strict rectangular structure verification
    expect(row1Cols).toBe(headerCols);
    expect(row2Cols).toBe(headerCols);
  });
});
