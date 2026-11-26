import { NextRequest, NextResponse } from "next/server";
import { verifyAccess } from "@/lib/access";
import { getMongoDb } from "@/lib/mongodb";
import { LeadsQuerySchema } from "@/lib/validators";
import { getDashboardData } from "@/lib/queryBuilder";
import { getCurrentIstDateString } from "@/lib/timezone";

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
        error: "Invalid query parameters.",
        details: validationResult.error.flatten(),
      },
      {
        status: 400,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  const params = validationResult.data;

  // 3. Connect to Database (Server-only read-only instance)
  let db;
  try {
    db = await getMongoDb();
  } catch (dbErr) {
    console.error("Database connection failed in /api/leads:", dbErr instanceof Error ? dbErr.message : "Unknown");
    return NextResponse.json(
      {
        success: false,
        error: "Unable to connect to lead database. Please verify MONGODB_URI configuration.",
      },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  // 4. Execute Read-Only Bounded Query Pipeline
  try {
    const { leads, total, summary, facets } = await getDashboardData(db, params);
    const totalPages = Math.max(1, Math.ceil(total / params.limit));

    return NextResponse.json(
      {
        success: true,
        data: {
          leads,
          total,
          page: params.page,
          limit: params.limit,
          totalPages,
          summary,
          facets,
          serverTimeIST: getCurrentIstDateString(),
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  } catch (queryErr) {
    console.error("Query execution error in /api/leads:", queryErr instanceof Error ? queryErr.message : "Unknown");
    return NextResponse.json(
      {
        success: false,
        error: "An unexpected database error occurred while querying leads.",
      },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }
}
