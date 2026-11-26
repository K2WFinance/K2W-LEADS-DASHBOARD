import { NextRequest, NextResponse } from "next/server";
import { verifyAccess } from "@/lib/access";
import { getMongoDb } from "@/lib/mongodb";
import { LeadsQuerySchema } from "@/lib/validators";
import { getDashboardData } from "@/lib/queryBuilder";
import { generateLeadsCsv } from "@/lib/csvExporter";
import { getCurrentIstDateString } from "@/lib/timezone";
import { MAX_CSV_EXPORT_LIMIT } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  // 1. Centralized Access Verification Gate
  const access = await verifyAccess(req);
  if (!access.allowed && access.errorResponse) {
    return access.errorResponse;
  }

  // 2. Parse and Validate Query Parameters
  const url = new URL(req.url);
  const rawParams = Object.fromEntries(url.searchParams.entries());

  const validationResult = LeadsQuerySchema.safeParse(rawParams);
  if (!validationResult.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid export query parameters.",
        details: validationResult.error.flatten(),
      },
      {
        status: 400,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  const params = validationResult.data;

  // 3. Connect to Database
  let db;
  try {
    db = await getMongoDb();
  } catch (dbErr) {
    console.error("Database connection failure in /api/leads/export:", dbErr instanceof Error ? dbErr.message : "Unknown");
    return NextResponse.json(
      {
        success: false,
        error: "Unable to connect to lead database.",
      },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  // 4. Query leads up to the strict 1,000-row cap with identical filters and sorting
  try {
    const { leads, total } = await getDashboardData(db, {
      ...params,
      limit: MAX_CSV_EXPORT_LIMIT,
      page: 1,
    });

    const isCapped = total > MAX_CSV_EXPORT_LIMIT;
    const csvContent = generateLeadsCsv(leads);
    const todayStr = getCurrentIstDateString();

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="k2wfinance-leads-${todayStr}.csv"`,
        "X-Total-Count": String(total),
        "X-Export-Capped": isCapped ? "true" : "false",
        "X-Export-Count": String(leads.length),
        "Cache-Control": "no-store, private",
      },
    });
  } catch (err) {
    console.error("CSV generation error:", err instanceof Error ? err.message : "Unknown");
    return NextResponse.json(
      {
        success: false,
        error: "An unexpected error occurred while generating CSV export.",
      },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }
}
