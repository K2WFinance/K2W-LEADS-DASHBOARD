import { LeadListItem } from "@/types/dashboard";
import { formatIstDateTime } from "./timezone";
import {
  formatConsultationType,
  formatContactMethod,
  formatCallTimePreference,
  formatPreferredLanguage,
  formatCity,
  formatSavingsRange,
  formatConsentStatus,
} from "./consultationFormatters";

/**
 * Escapes cell content for RFC 4180 CSV compliance and defends against formula injection (CWE-1236).
 * Defends against leading dangerous triggers (=, +, -, @, %, |) even after whitespace,
 * control characters, tabs, or newlines, including multi-line cells.
 */
export function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) {
    return '""';
  }

  let str = String(val);

  // 1. Defend against leading whitespace/control characters followed by dangerous triggers
  const stripped = str.replace(/^[\s\x00-\x1F\x7F-\x9F]+/, "");
  if (/^[=+\-@%|\t\r]/.test(stripped)) {
    str = `'${str}`;
  } else {
    // 2. Defend against embedded newlines in non-formula-prefixed cells followed by dangerous triggers
    str = str.replace(/(\r\n|\n|\r)([\s\x00-\x1F]*)([=+\-@%|])/g, "$1$2'$3");
  }

  // 3. RFC 4180 quote escaping: double up any internal quotes
  const escapedQuotes = str.replace(/"/g, '""');

  return `"${escapedQuotes}"`;
}

/**
 * Generates rectangular RFC 4180 compliant CSV content with UTF-8 Byte Order Mark (BOM).
 * Strictly preserves a single consistent column header row for spreadsheet software parity.
 */
export function generateLeadsCsv(leads: LeadListItem[]): string {
  const headers = [
    "Row #",
    "Contact Phone",
    "Contact Name (First Seen)",
    "Contact Email (First Seen)",
    "First Seen Date (IST)",
    "Last Active Date (IST)",
    "Total Enquiries (All Time)",
    "Matching Enquiries in Filter",
    "Latest Submission Name",
    "Latest Submission Phone",
    "Latest Submission Email",
    "Latest Goal Interest",
    "Latest Consultation Type",
    "Latest Contact Method",
    "Latest Call Time Preference",
    "Latest Preferred Language",
    "Latest City",
    "Latest Savings Range",
    "Latest Contact Consent",
    "Latest Enquiry Status",
    "Latest Enquiry Date (IST)",
    "Attribution Status",
    "Latest UTM Source",
    "Latest UTM Medium",
    "Latest UTM Campaign",
    "Latest UTM Content",
    "Latest UTM Term",
    "Latest Google Click ID (gclid)",
    "Latest Meta Click ID (fbclid)",
  ];

  const rows: string[][] = leads.map((lead, index) => {
    const enq = lead.latestMatchingEnquiry;
    const tp = lead.latestMatchingTouchpoint;
    const ver = enq?.schemaVersion;

    const contactMethodFormatted = formatContactMethod(enq?.contactMethod, ver);
    const methodDisplay = contactMethodFormatted.isLegacy
      ? `${contactMethodFormatted.text} (Legacy)`
      : contactMethodFormatted.text;

    return [
      String(index + 1),
      lead.phone,
      lead.firstSeenName || "Not provided",
      lead.firstSeenEmail || "Not provided",
      formatIstDateTime(lead.firstSeenAt),
      formatIstDateTime(lead.lastActiveAt),
      String(lead.totalEnquiries),
      String(lead.matchingEnquiriesCount),
      enq?.name || "Not provided",
      enq?.phone || lead.phone,
      enq?.email || "Not provided",
      enq?.interest || "Not specified",
      formatConsultationType(enq?.consultationType, ver),
      methodDisplay,
      formatCallTimePreference(enq?.callTimePreference, ver),
      formatPreferredLanguage(enq?.preferredLanguage, ver),
      formatCity(enq?.city, ver),
      formatSavingsRange(enq?.savingsRange, ver),
      formatConsentStatus(enq?.consent),
      enq?.status || "received",
      enq?.createdAt ? formatIstDateTime(enq.createdAt) : "Not available",
      lead.isAttributed ? "Attributed" : "Direct",
      tp?.utm_source || "Direct / None",
      tp?.utm_medium || "Direct / None",
      tp?.utm_campaign || "Direct / None",
      tp?.utm_content || "",
      tp?.utm_term || "",
      tp?.gclid || "",
      tp?.fbclid || "",
    ];
  });

  const csvHeaderLine = headers.map(escapeCsvCell).join(",");
  const csvBodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));

  // Prepend UTF-8 BOM (\uFEFF) for Excel compatibility with special characters
  return `\uFEFF${[csvHeaderLine, ...csvBodyLines].join("\r\n")}`;
}
