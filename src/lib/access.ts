import { NextRequest, NextResponse } from "next/server";

/**
 * Centralized Dashboard Access Gate.
 *
 * Current Policy: Explicit Temporary Direct Access.
 *
 * IMPORTANT SECURITY DISCLOSURE:
 * Per the administrator's explicit temporary access decision:
 * Anyone who can reach this dashboard URL can view lead data, enquiry timelines,
 * and export records to CSV. This dashboard is NOT private or protected.
 * Meta tag "noindex, nofollow" is present but is NOT an access control mechanism.
 *
 * MongoDB credentials and database operations remain strictly server-only and read-only.
 *
 * Architecture Note:
 * All data routes (/api/leads, /api/leads/[id], /api/leads/export) and server pages
 * route their access validation through this centralized function. When an authentication
 * scheme (such as SSO, Basic Auth, or secure session cookies) is approved for production,
 * it can be enforced here without modifying route handlers.
 */

export interface AccessResult {
  allowed: boolean;
  errorResponse?: NextResponse;
}

export function verifyAccess(req: NextRequest): AccessResult {
  // Current policy: Direct access permitted by explicit administrative decision
  return { allowed: true };
}
