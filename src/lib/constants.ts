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
