import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { verifyAccess } from "@/lib/access";
import { signSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { GET as getLeads } from "@/app/api/leads/route";
import { GET as getLeadDetail } from "@/app/api/leads/[id]/route";
import { GET as exportLeads } from "@/app/api/leads/export/route";

const TEST_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const TEST_USER = "testadmin";

describe("Centralized Access Gate & Endpoint Protection", () => {
  let validToken: string;
  const originalSecret = process.env.DASHBOARD_SESSION_SECRET;
  const originalUser = process.env.DASHBOARD_USERNAME;

  beforeAll(async () => {
    process.env.DASHBOARD_SESSION_SECRET = TEST_SECRET;
    process.env.DASHBOARD_USERNAME = TEST_USER;
    validToken = await signSessionToken(TEST_USER);
  });

  afterAll(() => {
    if (originalSecret) process.env.DASHBOARD_SESSION_SECRET = originalSecret;
    else delete process.env.DASHBOARD_SESSION_SECRET;

    if (originalUser) process.env.DASHBOARD_USERNAME = originalUser;
    else delete process.env.DASHBOARD_USERNAME;
  });

  function createAuthenticatedRequest(url: string): NextRequest {
    return new NextRequest(url, {
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${validToken}`,
      },
    });
  }

  it("rejects unauthenticated requests to verifyAccess with HTTP 401", async () => {
    const req = new NextRequest("http://localhost:3000/api/leads?range=today");
    const result = await verifyAccess(req);

    expect(result.allowed).toBe(false);
    expect(result.errorResponse).toBeDefined();
    expect(result.errorResponse?.status).toBe(401);
    expect(result.errorResponse?.headers.get("Cache-Control")).toBe("no-store, private");

    const body = await result.errorResponse?.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain("Active session required");
  });

  it("grants access to verifyAccess when a valid session cookie is provided", async () => {
    const req = createAuthenticatedRequest("http://localhost:3000/api/leads?range=today");
    const result = await verifyAccess(req);

    expect(result.allowed).toBe(true);
    expect(result.username).toBe(TEST_USER);
    expect(result.errorResponse).toBeUndefined();
  });

  it("returns HTTP 401 on /api/leads when session is absent", async () => {
    const req = new NextRequest("http://localhost:3000/api/leads?range=today");
    const res = await getLeads(req);

    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("no-store, private");
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain("Active session required");
  });

  it("returns HTTP 401 on /api/leads/[id] when session is absent", async () => {
    const req = new NextRequest("http://localhost:3000/api/leads/654321098765432109876543");
    const res = await getLeadDetail(req, {
      params: Promise.resolve({ id: "654321098765432109876543" }),
    });

    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("no-store, private");
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain("Active session required");
  });

  it("returns HTTP 401 on /api/leads/export when session is absent", async () => {
    const req = new NextRequest("http://localhost:3000/api/leads/export?range=today");
    const res = await exportLeads(req);

    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("no-store, private");
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain("Active session required");
  });

  it("returns honest 500 database error on /api/leads when authenticated but MONGODB_URI is absent", async () => {
    const req = createAuthenticatedRequest("http://localhost:3000/api/leads?range=today");
    const prevUri = process.env.MONGODB_URI;
    delete process.env.MONGODB_URI;

    try {
      const res = await getLeads(req);
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.error).toContain("lead database");
    } finally {
      if (prevUri) process.env.MONGODB_URI = prevUri;
    }
  });

  it("returns honest 500 database error on /api/leads/[id] when authenticated but MONGODB_URI is absent", async () => {
    const req = createAuthenticatedRequest("http://localhost:3000/api/leads/654321098765432109876543");
    const prevUri = process.env.MONGODB_URI;
    delete process.env.MONGODB_URI;

    try {
      const res = await getLeadDetail(req, {
        params: Promise.resolve({ id: "654321098765432109876543" }),
      });
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.error).toContain("lead database");
    } finally {
      if (prevUri) process.env.MONGODB_URI = prevUri;
    }
  });

  it("returns honest 500 database error on /api/leads/export when authenticated but MONGODB_URI is absent", async () => {
    const req = createAuthenticatedRequest("http://localhost:3000/api/leads/export?range=today");
    const prevUri = process.env.MONGODB_URI;
    delete process.env.MONGODB_URI;

    try {
      const res = await exportLeads(req);
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.error).toContain("lead database");
    } finally {
      if (prevUri) process.env.MONGODB_URI = prevUri;
    }
  });
});
