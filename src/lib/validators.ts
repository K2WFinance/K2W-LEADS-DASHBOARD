import { z } from "zod";
import { ALLOWED_INTERESTS, PAGE_LIMIT_OPTIONS, PageLimit } from "./constants";
import { isValidDateString } from "./timezone";

export const LeadsQuerySchema = z
  .object({
    range: z.enum(["today", "7days", "custom"]).default("today"),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    search: z.string().max(100).optional(),
    interest: z
      .string()
      .refine((val) => ALLOWED_INTERESTS.includes(val as any) || val === "", {
        message: "Invalid goal interest filter",
      })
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
      .refine((val) => PAGE_LIMIT_OPTIONS.includes(val as PageLimit), {
        message: "Limit must be 10, 25, 50, or 100",
      })
      .default(25),
  })
  .strict()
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
