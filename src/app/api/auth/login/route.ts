import { NextRequest, NextResponse } from "next/server";
import {
  verifySameOrigin,
  extractClientIp,
  checkLoginRateLimit,
  recordFailedLogin,
  resetLoginLimiter,
  verifyCredentials,
  signSessionToken,
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
} from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // Condition 3: Enforce same-origin checks on browser login POST
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { success: false, error: "Forbidden: Cross-origin requests are rejected." },
      {
        status: 403,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  // Condition 4: In-memory login attempt limiter per client IP
  const clientIp = extractClientIp(req);
  const rateLimit = checkLoginRateLimit(clientIp);

  if (rateLimit.limited) {
    return NextResponse.json(
      {
        success: false,
        error: `Too many failed login attempts. Please try again in ${rateLimit.retryAfterSeconds} seconds.`,
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store, private",
          "Retry-After": String(rateLimit.retryAfterSeconds || 60),
        },
      }
    );
  }

  // Safely parse JSON body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request payload format." },
      {
        status: 400,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { success: false, error: "Invalid request body." },
      {
        status: 400,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  const { username, password } = body as { username?: unknown; password?: unknown };

  // Condition 2 & 5: Verify credentials using timing-safe comparison; missing config fails closed
  const credentialsValid = verifyCredentials(username, password);

  if (!credentialsValid) {
    recordFailedLogin(clientIp);
    return NextResponse.json(
      { success: false, error: "Invalid username or password." },
      {
        status: 401,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }

  // Reset limiter on successful credential match
  resetLoginLimiter(clientIp);

  try {
    // Condition 1: Sign 8-hour session token using jose HS256
    const token = await signSessionToken(String(username).trim());

    const res = NextResponse.json(
      {
        success: true,
        redirectUrl: "/",
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, private" },
      }
    );

    // Set HttpOnly, Secure (on production HTTPS), SameSite=Lax cookie
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());

    return res;
  } catch (signErr) {
    console.error("Session signing error in /api/auth/login:", signErr instanceof Error ? signErr.message : "Unknown");
    return NextResponse.json(
      { success: false, error: "Authentication system error. Please try again later." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }
}
