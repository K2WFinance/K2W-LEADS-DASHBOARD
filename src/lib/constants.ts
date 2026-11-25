export const TIMEZONE = "Asia/Kolkata";

export const ALLOWED_INTERESTS = [
  "Gifts on special days",
  "Start your own business",
  "Pay off your loans",
  "Emergency fund",
  "Education & family",
  "Your own home",
  "A new vehicle",
  "Grow your wealth",
  "Travel & personal dreams",
  "Enjoy peace of mind",
  "Monthly expenses",
  "Retirement",
  "Fixed deposits",
  "Recurring deposits",
  "Monthly income plans",
  "I need help deciding",
] as const;

export type GoalInterest = (typeof ALLOWED_INTERESTS)[number];

export const ALLOWED_CONSULTATION_TYPES = [
  "Quick call",
  "Savings plan consultation",
  "Financial roadmap consultancy",
] as const;

export type ConsultationType = (typeof ALLOWED_CONSULTATION_TYPES)[number];

export const ALLOWED_CONTACT_METHODS = [
  "Phone call",
  "WhatsApp",
  "Video call",
] as const;

export type ContactMethod = (typeof ALLOWED_CONTACT_METHODS)[number];

// Historical contact method allowed for read/filter display, but not for new submissions
export const HISTORICAL_CONTACT_METHODS = ["In person"] as const;
export const ALL_DISPLAYABLE_CONTACT_METHODS = [
  ...ALLOWED_CONTACT_METHODS,
  ...HISTORICAL_CONTACT_METHODS,
] as const;

export const ALLOWED_CALL_TIME_PREFERENCES = [
  "No preference",
  "Morning 9–12",
  "Afternoon 12–4",
  "Evening 4–8",
] as const;

export type CallTimePreference = (typeof ALLOWED_CALL_TIME_PREFERENCES)[number];

export const ALLOWED_PREFERRED_LANGUAGES = [
  "English",
  "Hindi",
  "Kannada",
  "Other",
] as const;

export type PreferredLanguage = (typeof ALLOWED_PREFERRED_LANGUAGES)[number];

export const ALLOWED_SAVINGS_RANGES = [
  "Under ₹5,000",
  "₹5,000–15,000",
  "₹15,000–50,000",
  "₹50,000+",
  "Prefer not to say",
] as const;

export type SavingsRange = (typeof ALLOWED_SAVINGS_RANGES)[number];

// Sentinel value used in filter dropdowns for missing/legacy fields
// Never queried literally as a business value; handled explicitly in query builder
export const NOT_RECORDED_SENTINEL = "__NOT_RECORDED__";

export const ALLOWED_ATTRIBUTION_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "gclid",
  "fbclid",
] as const;

export type AllowedAttributionKey = (typeof ALLOWED_ATTRIBUTION_KEYS)[number];

export const PAGE_LIMIT_OPTIONS = [10, 25, 50, 100] as const;
export type PageLimit = (typeof PAGE_LIMIT_OPTIONS)[number];
export const DEFAULT_PAGE_LIMIT: PageLimit = 25;

export const MAX_CSV_EXPORT_LIMIT = 1000;

export type DateRangePreset = "today" | "7days" | "custom";
