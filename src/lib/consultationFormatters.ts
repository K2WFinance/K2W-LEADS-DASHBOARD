/**
 * Formatting and fallback helpers for K2WFINANCE consultation fields.
 * Adheres strictly to backward compatibility rules:
 * - "Not recorded": genuinely missing historical preferences (V1) or missing required fields.
 * - "Not provided": optional information absent from V2 submissions.
 * - "In person": displayed faithfully as historical recorded value with Legacy badge.
 * - "Prefer not to say": preserved faithfully as an actual recorded choice.
 * - Consent: "Agreed" strictly when consent === true; "Not agreed" when false; "Not recorded" when missing.
 */

export function formatConsultationType(
  val: string | null | undefined,
  _schemaVersion?: number
): string {
  if (typeof val === "string" && val.trim().length > 0) {
    return val.trim();
  }
  return "Not recorded";
}

export function formatContactMethod(
  val: string | null | undefined,
  _schemaVersion?: number
): { text: string; isLegacy: boolean } {
  if (typeof val === "string" && val.trim().length > 0) {
    const trimmed = val.trim();
    if (trimmed === "In person") {
      return { text: "In person", isLegacy: true };
    }
    return { text: trimmed, isLegacy: false };
  }
  return { text: "Not recorded", isLegacy: false };
}

export function formatCallTimePreference(
  val: string | null | undefined,
  _schemaVersion?: number
): string {
  if (typeof val === "string" && val.trim().length > 0) {
    return val.trim();
  }
  return "Not recorded";
}

export function formatPreferredLanguage(
  val: string | null | undefined,
  _schemaVersion?: number
): string {
  if (typeof val === "string" && val.trim().length > 0) {
    return val.trim();
  }
  return "Not recorded";
}

export function formatCity(
  val: string | null | undefined,
  schemaVersion?: number
): string {
  if (typeof val === "string" && val.trim().length > 0) {
    return val.trim();
  }
  // Optional field in V2: absent means not provided by user
  if (schemaVersion === 2) {
    return "Not provided";
  }
  // Historical V1 record: city field did not exist
  return "Not recorded";
}

export function formatSavingsRange(
  val: string | null | undefined,
  schemaVersion?: number
): string {
  if (typeof val === "string" && val.trim().length > 0) {
    return val.trim();
  }
  // Optional field in V2: absent means not provided by user
  if (schemaVersion === 2) {
    return "Not provided";
  }
  // Historical V1 record: savings range did not exist
  return "Not recorded";
}

export function formatConsentStatus(
  consent: boolean | null | undefined
): string {
  if (consent === true) {
    return "Agreed";
  }
  if (consent === false) {
    return "Not agreed";
  }
  return "Not recorded";
}
