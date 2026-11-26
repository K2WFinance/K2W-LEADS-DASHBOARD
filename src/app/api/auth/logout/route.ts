import { NextRequest, NextResponse } from "next/server";
import { verifySameOrigin, SESSION_COOKIE_NAME } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // Condition 3: Enforce same-origin check on browser logout POST
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { success: false, error: "Forbidden: Cross-origin requests are rejected." },
      {
        status: 403,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  // Create response clearing session cookie
  const res = NextResponse.json(
    {
      success: true,
      redirectUrl: "/login",
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store, private" },
    }
  );

  // Clear session cookie explicitly
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });

  return res;
}
