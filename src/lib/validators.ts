import { z } from "zod";
import {
  ALLOWED_INTERESTS,
  ALLOWED_CONSULTATION_TYPES,
  ALL_DISPLAYABLE_CONTACT_METHODS,
  ALLOWED_CALL_TIME_PREFERENCES,
  ALLOWED_PREFERRED_LANGUAGES,
  ALLOWED_SAVINGS_RANGES,
  NOT_RECORDED_SENTINEL,
  PAGE_LIMIT_OPTIONS,
  PageLimit,
} from "./constants";
import { isValidDateString } from "./timezone";

export const LeadsQuerySchema = z
  .object({
    range: z.enum(["today", "7days", "custom"]).default("today"),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    search: z.string().max(100).optional(),
    interest: z
      .string()
      .max(100)
      .refine(
        (val) =>
          ALLOWED_INTERESTS.includes(val as any) ||
          val === NOT_RECORDED_SENTINEL ||
          val === "",
        {
          message: "Invalid goal interest filter",
        }
      )
      .optional(),
    consultationType: z
      .string()
      .max(80)
      .refine(
        (val) =>
          ALLOWED_CONSULTATION_TYPES.includes(val as any) ||
          val === NOT_RECORDED_SENTINEL ||
          val === "",
        {
          message: "Invalid consultation type filter",
        }
      )
      .optional(),
    contactMethod: z
      .string()
      .max(80)
      .refine(
        (val) =>
          ALL_DISPLAYABLE_CONTACT_METHODS.includes(val as any) ||
          val === NOT_RECORDED_SENTINEL ||
          val === "",
        {
          message: "Invalid contact method filter",
        }
      )
      .optional(),
    callTimePreference: z
      .string()
      .max(80)
      .refine(
        (val) =>
          ALLOWED_CALL_TIME_PREFERENCES.includes(val as any) ||
          val === NOT_RECORDED_SENTINEL ||
          val === "",
        {
          message: "Invalid call time preference filter",
        }
      )
      .optional(),
    preferredLanguage: z
      .string()
      .max(80)
      .refine(
        (val) =>
          ALLOWED_PREFERRED_LANGUAGES.includes(val as any) ||
          val === NOT_RECORDED_SENTINEL ||
          val === "",
        {
          message: "Invalid preferred language filter",
        }
      )
      .optional(),
    city: z.string().max(80).optional(),
    savingsRange: z
      .string()
      .max(80)
      .refine(
        (val) =>
          ALLOWED_SAVINGS_RANGES.includes(val as any) ||
          val === NOT_RECORDED_SENTINEL ||
          val === "",
        {
          message: "Invalid savings range filter",
        }
      )
      .optional(),
    attributionType: z.enum(["all", "attributed", "direct"]).default("all").optional(),
    utm_source: z.string().max(100).optional(),
    utm_medium: z.string().max(100).optional(),
    utm_campaign: z.string().max(100).optional(),
    sort: z.enum(["newest", "oldest"]).default("newest"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .refine((val) => PAGE_LIMIT_OPTIONS.includes(val as PageLimit) || val === 1000, {
        message: "Limit must be 10, 25, 50, 100, or 1000",
      })
      .default(25),
  })
  .strict()
  .refine(
    (data) => {
      const isDirect = data.attributionType === "direct";
      const hasUtm =
        (typeof data.utm_source === "string" && data.utm_source.trim().length > 0) ||
        (typeof data.utm_medium === "string" && data.utm_medium.trim().length > 0) ||
        (typeof data.utm_campaign === "string" && data.utm_campaign.trim().length > 0);
      if (isDirect && hasUtm) {
        return false;
      }
      return true;
    },
    {
      message: "Direct attribution cannot be combined with UTM campaign filters",
      path: ["attributionType"],
    }
  )
  .refine(
    (data) => {
      if (data.range === "custom") {
        if (!data.startDate || !data.endDate) return false;
        if (!isValidDateString(data.startDate) || !isValidDateString(data.endDate)) return false;
        return data.startDate <= data.endDate;
      }
      return true;
    },
    {
      message: "Custom date range requires valid YYYY-MM-DD startDate <= endDate",
      path: ["startDate"],
    }
  );

export const LeadDetailParamsSchema = z
  .object({
    id: z
      .string()
      .regex(/^[0-9a-fA-F]{24}$/, "Invalid Lead ID format")
      .length(24),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
