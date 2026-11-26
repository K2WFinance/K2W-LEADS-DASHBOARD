import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { NextRequest } from "next/server";

export const SESSION_COOKIE_NAME = "k2w_session";
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60; // 8 hours in seconds (28,800s)
export const SESSION_ALGORITHM = "HS256";

/**
 * Compares two strings in constant time by hashing both with SHA-256 first.
 * Condition 2: Uses fixed-length 32-byte digests to prevent length leakage and
 * guarantees that unequal-length strings are never passed directly to timingSafeEqual.
 */
export function timingSafeCompare(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Returns the secret key for HMAC SHA-256 session signing.
 * Returns null if DASHBOARD_SESSION_SECRET is not configured (fail closed).
 */
function getSessionKey(): Uint8Array | null {
  const secret = process.env.DASHBOARD_SESSION_SECRET;
  if (!secret || typeof secret !== "string" || secret.trim().length === 0) {
    return null;
  }
  return new TextEncoder().encode(secret.trim());
}

/**
 * Validates configured administrator credentials against submitted values.
 * Condition 5: Missing authentication configuration fails closed (returns false).
 */
export function verifyCredentials(username: unknown, password: unknown): boolean {
  const expectedUsername = process.env.DASHBOARD_USERNAME;
  const expectedPassword = process.env.DASHBOARD_PASSWORD;

  if (
    !expectedUsername ||
    !expectedPassword ||
    typeof username !== "string" ||
    typeof password !== "string" ||
    username.trim().length === 0 ||
    password.length === 0
  ) {
    return false;
  }

  const usernameMatches = timingSafeCompare(username.trim(), expectedUsername.trim());
  const passwordMatches = timingSafeCompare(password, expectedPassword);

  return usernameMatches && passwordMatches;
}

/**
 * Signs a new session JWT using jose and HS256 with an exact 8-hour expiration.
 * Condition 1: Restricted to HS256, issued-at, expiry, and 8-hour maximum lifetime.
 */
export async function signSessionToken(username: string): Promise<string> {
  const key = getSessionKey();
  if (!key) {
    throw new Error("Cannot sign session: DASHBOARD_SESSION_SECRET is not configured");
  }

  const now = Math.floor(Date.now() / 1000);
  const exp = now + SESSION_MAX_AGE_SECONDS;

  return new SignJWT({ username })
    .setProtectedHeader({ alg: SESSION_ALGORITHM })
    .setSubject(username)
    .setIssuedAt(now)
    .setExpirationTime(exp)
    .sign(key);
}

export interface SessionVerificationResult {
  valid: boolean;
  username?: string;
  error?: string;
}

/**
 * Verifies a session JWT using jose.
 * Condition 1:
 * - Restricts verification strictly to HS256.
 * - Verifies the configured username matches the subject and payload.
 * - Requires valid issued-at and expiry claims.
 * - Enforces the 8-hour maximum lifetime.
 * - Malformed tokens fail safely without unhandled exceptions.
 */
export async function verifySessionToken(token: unknown): Promise<SessionVerificationResult> {
  if (typeof token !== "string" || token.trim().length === 0) {
    return { valid: false, error: "Missing session token" };
  }

  const key = getSessionKey();
  const configuredUsername = process.env.DASHBOARD_USERNAME;

  // Condition 5: Fail closed if secrets or username are not configured
  if (!key || !configuredUsername || configuredUsername.trim().length === 0) {
    return { valid: false, error: "Server authentication configuration missing" };
  }

  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: [SESSION_ALGORITHM],
    });

    const now = Math.floor(Date.now() / 1000);

    // Require valid iat and exp claims
    if (typeof payload.iat !== "number" || typeof payload.exp !== "number") {
      return { valid: false, error: "Token missing valid timestamp claims" };
    }

    // Expiry must be in the future (allowing 60s clock skew)
    if (payload.exp < now - 60) {
      return { valid: false, error: "Session token expired" };
    }

    // Issued-at must not be in the future (allowing 60s clock skew)
    if (payload.iat > now + 60) {
      return { valid: false, error: "Token issued in the future" };
    }

    // Expiry must be strictly greater than issued-at
    if (payload.exp <= payload.iat) {
      return { valid: false, error: "Invalid expiry relative to issue time" };
    }

    // Enforce 8-hour maximum lifetime
    const lifetime = payload.exp - payload.iat;
    if (lifetime > SESSION_MAX_AGE_SECONDS + 60) {
      return { valid: false, error: "Session lifetime exceeds maximum allowed limit" };
    }

    // Verify configured username matches subject and payload
    const subMatches =
      typeof payload.sub === "string" &&
      timingSafeCompare(payload.sub, configuredUsername.trim());
    const userMatches =
      typeof payload.username === "string" &&
      timingSafeCompare(payload.username, configuredUsername.trim());

    if (!subMatches || !userMatches) {
      return { valid: false, error: "Session username mismatch" };
    }

    return { valid: true, username: configuredUsername.trim() };
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "ERR_JWT_EXPIRED"
    ) {
      return { valid: false, error: "Session token expired" };
    }
    // Malformed, tampered, or invalid signatures fail safely
    return { valid: false, error: "Invalid session token signature or structure" };
  }
}

/**
 * Returns standard cookie configuration for the session cookie.
 */
export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

/**
 * Condition 3: Applies same-origin checks to BOTH login and logout POST endpoints.
 * Inspects Origin and Referer headers. Rejects requests with missing or invalid origins.
 */
export function verifySameOrigin(req: NextRequest): boolean {
  const originHeader = req.headers.get("origin");
  const refererHeader = req.headers.get("referer");

  let candidateOrigin: string | null = null;
  if (originHeader && originHeader.trim().length > 0) {
    candidateOrigin = originHeader.trim();
  } else if (refererHeader && refererHeader.trim().length > 0) {
    try {
      candidateOrigin = new URL(refererHeader).origin;
    } catch {
      return false;
    }
  }

  // Reject missing origin/referer for browser-only POST requests
  if (!candidateOrigin) {
    return false;
  }

  const expectedOrigin = req.nextUrl.origin;
  const hostHeader = req.headers.get("host");

  if (candidateOrigin === expectedOrigin) {
    return true;
  }

  // Support reverse proxy / custom port mappings if host matches
  try {
    const candUrl = new URL(candidateOrigin);
    if (hostHeader && candUrl.host === hostHeader) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

/**
 * Condition 4: In-memory sliding-window login attempt limiter.
 *
 * ARCHITECTURAL NOTICE:
 * This rate limiter is strictly in-memory and per-instance. It resets on process restart
 * or redeployment and does NOT provide distributed brute-force protection across multiple
 * serverless function instances. For distributed protection, an external shared store
 * (e.g., Upstash Redis or Vercel KV) is required.
 */
interface RateLimitEntry {
  attempts: number;
  firstAttempt: number;
  blockedUntil: number;
}

const MAX_RATE_LIMIT_ENTRIES = 1000;
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15-minute sliding window
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15-minute lockout

const loginAttemptsStore = new Map<string, RateLimitEntry>();

/**
 * Extracts client IP from request headers.
 */
export function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first && first.length > 0) return first;
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp && realIp.trim().length > 0) {
    return realIp.trim();
  }
  return "127.0.0.1";
}

function pruneExpiredRateLimits(now: number): void {
  for (const [ip, entry] of loginAttemptsStore.entries()) {
    if (entry.blockedUntil > 0 && entry.blockedUntil <= now) {
      loginAttemptsStore.delete(ip);
    } else if (now - entry.firstAttempt > ATTEMPT_WINDOW_MS && entry.blockedUntil === 0) {
      loginAttemptsStore.delete(ip);
    }
  }
}

/**
 * Checks if the given client IP is currently rate-limited.
 */
export function checkLoginRateLimit(ip: string): { limited: boolean; retryAfterSeconds?: number } {
  const now = Date.now();
  pruneExpiredRateLimits(now);

  const entry = loginAttemptsStore.get(ip);
  if (!entry) {
    return { limited: false };
  }

  if (entry.blockedUntil > now) {
    const retryAfterSeconds = Math.ceil((entry.blockedUntil - now) / 1000);
    return { limited: true, retryAfterSeconds };
  }

  if (now - entry.firstAttempt > ATTEMPT_WINDOW_MS) {
    loginAttemptsStore.delete(ip);
    return { limited: false };
  }

  return { limited: false };
}

/**
 * Records a failed login attempt for the client IP.
 */
export function recordFailedLogin(ip: string): void {
  const now = Date.now();
  pruneExpiredRateLimits(now);

  // Bound memory usage: eject oldest entry if limit reached
  if (loginAttemptsStore.size >= MAX_RATE_LIMIT_ENTRIES && !loginAttemptsStore.has(ip)) {
    const oldestKey = loginAttemptsStore.keys().next().value;
    if (oldestKey) loginAttemptsStore.delete(oldestKey);
  }

  const entry = loginAttemptsStore.get(ip) || {
    attempts: 0,
    firstAttempt: now,
    blockedUntil: 0,
  };

  entry.attempts += 1;
  if (entry.attempts >= MAX_ATTEMPTS) {
    entry.blockedUntil = now + LOCKOUT_DURATION_MS;
  }

  loginAttemptsStore.set(ip, entry);
}

/**
 * Resets failed login attempts for the client IP upon successful login.
 */
export function resetLoginLimiter(ip: string): void {
  loginAttemptsStore.delete(ip);
}

/**
 * Test helper to clear limiter state between unit tests.
 */
export function _resetAllRateLimits(): void {
  loginAttemptsStore.clear();
}
