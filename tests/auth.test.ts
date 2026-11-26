import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import {
  timingSafeCompare,
  verifyCredentials,
  signSessionToken,
  verifySessionToken,
  verifySameOrigin,
  checkLoginRateLimit,
  recordFailedLogin,
  resetLoginLimiter,
  extractClientIp,
  _resetAllRateLimits,
  SESSION_COOKIE_NAME,
  SESSION_ALGORITHM,
} from "@/lib/auth";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as sessionGet } from "@/app/api/auth/session/route";

const VALID_SECRET = "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
const VALID_USER = "admin_user";
const VALID_PASS = "SuperSecurePassword123!";

describe("Authentication & Session Security Suite", () => {
  const envBackup = { ...process.env };

  beforeEach(() => {
    process.env.DASHBOARD_USERNAME = VALID_USER;
    process.env.DASHBOARD_PASSWORD = VALID_PASS;
    process.env.DASHBOARD_SESSION_SECRET = VALID_SECRET;
    _resetAllRateLimits();
  });

  afterEach(() => {
    process.env = { ...envBackup };
    _resetAllRateLimits();
  });

  describe("1. Timing-Safe Digest Comparison (Condition 2)", () => {
    it("returns true for identical strings", () => {
      expect(timingSafeCompare("secret123", "secret123")).toBe(true);
      expect(timingSafeCompare(VALID_PASS, VALID_PASS)).toBe(true);
    });

    it("returns false without throwing for strings of different lengths", () => {
      expect(timingSafeCompare("short", "much_longer_string_here")).toBe(false);
      expect(timingSafeCompare("", "password")).toBe(false);
    });

    it("returns false for strings of identical length but different content", () => {
      expect(timingSafeCompare("passwordA", "passwordB")).toBe(false);
    });

    it("returns false safely for non-string inputs", () => {
      expect(timingSafeCompare(null as unknown as string, "pass")).toBe(false);
      expect(timingSafeCompare(undefined as unknown as string, "pass")).toBe(false);
      expect(timingSafeCompare("pass", 12345 as unknown as string)).toBe(false);
    });
  });

  describe("2. Credential Verification & Fail-Closed Behavior (Condition 2 & 5)", () => {
    it("accepts correct username and password", () => {
      expect(verifyCredentials(VALID_USER, VALID_PASS)).toBe(true);
    });

    it("rejects incorrect username or password", () => {
      expect(verifyCredentials("wrong_user", VALID_PASS)).toBe(false);
      expect(verifyCredentials(VALID_USER, "WrongPassword")).toBe(false);
      expect(verifyCredentials("wrong", "wrong")).toBe(false);
    });

    it("fails closed when DASHBOARD_USERNAME is missing", () => {
      delete process.env.DASHBOARD_USERNAME;
      expect(verifyCredentials(VALID_USER, VALID_PASS)).toBe(false);
    });

    it("fails closed when DASHBOARD_PASSWORD is missing", () => {
      delete process.env.DASHBOARD_PASSWORD;
      expect(verifyCredentials(VALID_USER, VALID_PASS)).toBe(false);
    });

    it("fails closed on blank or whitespace-only inputs", () => {
      expect(verifyCredentials("", "")).toBe(false);
      expect(verifyCredentials("   ", "   ")).toBe(false);
      expect(verifyCredentials(null, undefined)).toBe(false);
    });
  });

  describe("3. Session Token Sign & Verification (Condition 1)", () => {
    it("signs and verifies a valid 8-hour session token using jose HS256", async () => {
      const token = await signSessionToken(VALID_USER);
      expect(typeof token).toBe("string");
      expect(token.length).toBeGreaterThan(20);

      const res = await verifySessionToken(token);
      expect(res.valid).toBe(true);
      expect(res.username).toBe(VALID_USER);
    });

    it("fails closed when DASHBOARD_SESSION_SECRET is missing", async () => {
      const validSignedToken = await signSessionToken(VALID_USER);
      delete process.env.DASHBOARD_SESSION_SECRET;

      await expect(signSessionToken(VALID_USER)).rejects.toThrow("DASHBOARD_SESSION_SECRET is not configured");

      const res = await verifySessionToken(validSignedToken);
      expect(res.valid).toBe(false);
      expect(res.error).toContain("configuration missing");
    });

    it("rejects a token signed with an untrusted key", async () => {
      const otherKey = new TextEncoder().encode("wrong_secret_key_wrong_secret_key_wrong_secret_key_123");
      const untrustedToken = await new SignJWT({ username: VALID_USER })
        .setProtectedHeader({ alg: SESSION_ALGORITHM })
        .setSubject(VALID_USER)
        .setIssuedAt()
        .setExpirationTime("8h")
        .sign(otherKey);

      const res = await verifySessionToken(untrustedToken);
      expect(res.valid).toBe(false);
      expect(res.error).toContain("Invalid session token signature");
    });

    it("rejects an expired token", async () => {
      const key = new TextEncoder().encode(VALID_SECRET);
      const pastTime = Math.floor(Date.now() / 1000) - 3600; // 1 hour ago
      const expiredToken = await new SignJWT({ username: VALID_USER })
        .setProtectedHeader({ alg: SESSION_ALGORITHM })
        .setSubject(VALID_USER)
        .setIssuedAt(pastTime - 7200)
        .setExpirationTime(pastTime)
        .sign(key);

      const res = await verifySessionToken(expiredToken);
      expect(res.valid).toBe(false);
      expect(res.error).toContain("expired");
    });

    it("rejects token exceeding the eight-hour maximum lifetime", async () => {
      const key = new TextEncoder().encode(VALID_SECRET);
      const now = Math.floor(Date.now() / 1000);
      const nineHoursToken = await new SignJWT({ username: VALID_USER })
        .setProtectedHeader({ alg: SESSION_ALGORITHM })
        .setSubject(VALID_USER)
        .setIssuedAt(now)
        .setExpirationTime(now + 9 * 3600) // 9 hours
        .sign(key);

      const res = await verifySessionToken(nineHoursToken);
      expect(res.valid).toBe(false);
      expect(res.error).toContain("exceeds maximum allowed limit");
    });

    it("rejects token when username does not match configured administrator", async () => {
      const key = new TextEncoder().encode(VALID_SECRET);
      const now = Math.floor(Date.now() / 1000);
      const mismatchToken = await new SignJWT({ username: "different_admin" })
        .setProtectedHeader({ alg: SESSION_ALGORITHM })
        .setSubject("different_admin")
        .setIssuedAt(now)
        .setExpirationTime(now + 3600)
        .sign(key);

      const res = await verifySessionToken(mismatchToken);
      expect(res.valid).toBe(false);
      expect(res.error).toContain("mismatch");
    });

    it("safely handles completely malformed tokens without throwing", async () => {
      expect((await verifySessionToken("not-a-jwt")).valid).toBe(false);
      expect((await verifySessionToken("")).valid).toBe(false);
      expect((await verifySessionToken(null)).valid).toBe(false);
      expect((await verifySessionToken("header.payload.signature.extra")).valid).toBe(false);
    });
  });

  describe("4. Same-Origin Verification (Condition 3)", () => {
    it("accepts request where Origin matches request URL origin", () => {
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { origin: "http://localhost:3000" },
      });
      expect(verifySameOrigin(req)).toBe(true);
    });

    it("accepts request where Referer matches origin", () => {
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { referer: "http://localhost:3000/login" },
      });
      expect(verifySameOrigin(req)).toBe(true);
    });

    it("rejects cross-origin request from an untrusted origin", () => {
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { origin: "http://evil-attacker.com" },
      });
      expect(verifySameOrigin(req)).toBe(false);
    });

    it("rejects requests missing both Origin and Referer headers", () => {
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
      });
      expect(verifySameOrigin(req)).toBe(false);
    });
  });

  describe("5. In-Memory Login Limiter (Condition 4)", () => {
    it("extracts client IP correctly from X-Forwarded-For", () => {
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        headers: { "x-forwarded-for": "203.0.113.195, 70.41.3.18" },
      });
      expect(extractClientIp(req)).toBe("203.0.113.195");
    });

    it("locks out an IP after 5 failed login attempts and resets upon success", () => {
      const testIp = "192.0.2.1";

      for (let i = 1; i <= 4; i++) {
        recordFailedLogin(testIp);
        expect(checkLoginRateLimit(testIp).limited).toBe(false);
      }

      // 5th failed attempt triggers lockout
      recordFailedLogin(testIp);
      const blockedStatus = checkLoginRateLimit(testIp);
      expect(blockedStatus.limited).toBe(true);
      expect(blockedStatus.retryAfterSeconds).toBeGreaterThan(0);

      // Reset limiter restores access
      resetLoginLimiter(testIp);
      expect(checkLoginRateLimit(testIp).limited).toBe(false);
    });
  });

  describe("6. Login & Logout API Routes End-to-End", () => {
    it("rejects cross-origin POST requests to /api/auth/login with HTTP 403", async () => {
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://malicious-site.com",
          "content-type": "application/json",
        },
        body: JSON.stringify({ username: VALID_USER, password: VALID_PASS }),
      });

      const res = await loginPost(req);
      expect(res.status).toBe(403);
      expect(res.headers.get("Cache-Control")).toBe("no-store, private");
      const body = await res.json();
      expect(body.error).toContain("Cross-origin");
    });

    it("rejects invalid credentials with HTTP 401 and generic error", async () => {
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ username: VALID_USER, password: "wrong_password" }),
      });

      const res = await loginPost(req);
      expect(res.status).toBe(401);
      expect(res.headers.get("Cache-Control")).toBe("no-store, private");
      const body = await res.json();
      expect(body.error).toBe("Invalid username or password.");
    });

    it("successfully logs in and sets HttpOnly session cookie on valid credentials", async () => {
      const req = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ username: VALID_USER, password: VALID_PASS }),
      });

      const res = await loginPost(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("no-store, private");
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.redirectUrl).toBe("/");

      const setCookie = res.headers.get("set-cookie");
      expect(setCookie).toBeDefined();
      expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
      expect(setCookie).toContain("HttpOnly");
      expect(setCookie?.toLowerCase()).toContain("samesite=lax");
    });

    it("blocks brute force attacks with HTTP 429 after 5 failed attempts", async () => {
      const clientIp = "198.51.100.42";

      for (let i = 1; i <= 5; i++) {
        const req = new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            "content-type": "application/json",
            "x-forwarded-for": clientIp,
          },
          body: JSON.stringify({ username: VALID_USER, password: "incorrect" }),
        });
        await loginPost(req);
      }

      // 6th attempt is blocked
      const blockedReq = new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          "x-forwarded-for": clientIp,
        },
        body: JSON.stringify({ username: VALID_USER, password: VALID_PASS }),
      });

      const res = await loginPost(blockedReq);
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBeDefined();
    });

    it("clears session cookie on POST /api/auth/logout", async () => {
      const req = new NextRequest("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
        },
      });

      const res = await logoutPost(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("no-store, private");

      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.redirectUrl).toBe("/login");

      const setCookie = res.headers.get("set-cookie");
      expect(setCookie).toBeDefined();
      expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=;`);
      expect(setCookie).toContain("Max-Age=0");
    });

    it("verifies /api/auth/session status with valid and absent sessions", async () => {
      // Absent session
      const reqUnauth = new NextRequest("http://localhost:3000/api/auth/session");
      const resUnauth = await sessionGet(reqUnauth);
      expect(resUnauth.status).toBe(401);
      const bodyUnauth = await resUnauth.json();
      expect(bodyUnauth.authenticated).toBe(false);

      // Authenticated session
      const token = await signSessionToken(VALID_USER);
      const reqAuth = new NextRequest("http://localhost:3000/api/auth/session", {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${token}`,
        },
      });
      const resAuth = await sessionGet(reqAuth);
      expect(resAuth.status).toBe(200);
      const bodyAuth = await resAuth.json();
      expect(bodyAuth.authenticated).toBe(true);
      expect(bodyAuth.username).toBe(VALID_USER);
    });
  });
});
