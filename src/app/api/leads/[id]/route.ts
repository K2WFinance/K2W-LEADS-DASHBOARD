import { NextRequest, NextResponse } from "next/server";
import { verifyAccess } from "@/lib/access";
import { getMongoDb } from "@/lib/mongodb";
import { LeadDetailParamsSchema } from "@/lib/validators";
import { getLeadDetail } from "@/lib/queryBuilder";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  // 1. Centralized Access Verification Gate
  const access = await verifyAccess(req);
  if (!access.allowed && access.errorResponse) {
    return access.errorResponse;
  }

  // 2. Validate route params and pagination query
  const resolvedParams = await context.params;
  const url = new URL(req.url);
  const rawQuery = {
    id: resolvedParams.id,
    page: url.searchParams.get("page") || "1",
    limit: url.searchParams.get("limit") || "20",
  };

  const validationResult = LeadDetailParamsSchema.safeParse(rawQuery);
  if (!validationResult.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid lead ID or pagination parameters.",
        details: validationResult.error.flatten(),
      },
      {
        status: 400,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  const { id, page, limit } = validationResult.data;

  // 3. Connect to Database
  let db;
  try {
    db = await getMongoDb();
  } catch (dbErr) {
    console.error("Database connection failure in /api/leads/[id]:", dbErr instanceof Error ? dbErr.message : "Unknown");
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

  // 4. Fetch Contact Details and Linked Enquiry History
  try {
    const detail = await getLeadDetail(db, id, page, limit);
    if (!detail) {
      return NextResponse.json(
        {
          success: false,
          error: "Lead not found.",
        },
        {
          status: 404,
          headers: { "Cache-Control": "no-store, private" },
        }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: detail,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  } catch (err) {
    console.error("Error retrieving lead details:", err instanceof Error ? err.message : "Unknown");
    return NextResponse.json(
      {
        success: false,
        error: "An unexpected error occurred while retrieving lead details.",
      },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }
}
