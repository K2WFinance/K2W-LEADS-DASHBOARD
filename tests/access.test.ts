import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { verifyAccess } from "@/lib/access";
import { GET as getLeads } from "@/app/api/leads/route";
import { GET as getLeadDetail } from "@/app/api/leads/[id]/route";
import { GET as exportLeads } from "@/app/api/leads/export/route";

describe("Centralized Access Gate & Database Error Behavior", () => {
  it("allows direct access per explicit administrative policy", () => {
    const req = new NextRequest("http://localhost:3000/api/leads?range=today");
    const result = verifyAccess(req);
    expect(result.allowed).toBe(true);
    expect(result.errorResponse).toBeUndefined();
  });

  it("returns honest 500 database error on /api/leads when MONGODB_URI is absent, never fake 200", async () => {
    const req = new NextRequest("http://localhost:3000/api/leads?range=today");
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

  it("returns honest 500 database error on /api/leads/[id] when MONGODB_URI is absent", async () => {
    const req = new NextRequest("http://localhost:3000/api/leads/654321098765432109876543");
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

  it("returns honest 500 database error on /api/leads/export when MONGODB_URI is absent", async () => {
    const req = new NextRequest("http://localhost:3000/api/leads/export?range=today");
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
