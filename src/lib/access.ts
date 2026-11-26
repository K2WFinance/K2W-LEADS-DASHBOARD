import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./auth";

export interface AccessResult {
  allowed: boolean;
  username?: string;
  errorResponse?: NextResponse;
}

/**
 * Centralized Dashboard Access Gate.
 *
 * Enforces server-side session authentication across all sensitive lead-data API endpoints.
 * Unauthenticated requests fail closed and receive HTTP 401 with no-store caching headers.
 */
export async function verifyAccess(req: NextRequest): Promise<AccessResult> {
  const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionCookie) {
    return {
      allowed: false,
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "Unauthorized: Active session required. Please log in at /login.",
        },
        {
          status: 401,
          headers: {
            "Cache-Control": "no-store, private",
          },
        }
      ),
    };
  }

  const session = await verifySessionToken(sessionCookie);
  if (!session.valid) {
    return {
      allowed: false,
      errorResponse: NextResponse.json(
        {
          success: false,
          error: "Unauthorized: Session invalid or expired. Please log in at /login.",
        },
        {
          status: 401,
          headers: {
            "Cache-Control": "no-store, private",
          },
        }
      ),
    };
  }

  return {
    allowed: true,
    username: session.username,
  };
}
