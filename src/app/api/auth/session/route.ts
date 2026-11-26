import { NextRequest, NextResponse } from "next/server";
import { verifyAccess } from "@/lib/access";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const access = await verifyAccess(req);

  if (!access.allowed) {
    return NextResponse.json(
      { authenticated: false },
      {
        status: 401,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      username: access.username,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store, private" },
    }
  );
}
