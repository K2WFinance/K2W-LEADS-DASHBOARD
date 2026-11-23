# K2WFINANCE Lead Dashboard — Client Handoff Documentation

## 1. Project & Repository Boundaries
- **Project Folder:** `/Users/Ishant/Downloads/Dev-Clapingo/K2WFinance Lead Dashboard`
- **Git Branch:** `feat/k2wfinance-lead-dashboard`
- **Git State:** Clean independent repository (isolated from landing site and other client projects).
- **Hosting Platform Target:** Vercel (Independent dashboard hosting project).
- **Root Configuration:** `vercel.json` committed with:
  ```json
  {
    "framework": "nextjs"
  }
  ```
- **SEO & Indexing:** Configured with `<meta name="robots" content="noindex, nofollow, nocache" />` on the root layout.

---

## 2. Framework & Dependency Versions
- **Node.js LTS:** `v24.15.0`
- **npm:** `11.12.1`
- **Next.js:** `16.4.6` (App Router, Turbopack, React automatic runtime)
- **React & React DOM:** `^19.0.0`
- **Official Database Driver:** `mongodb` `^7.9.1` (server-only, read-only)
- **Validation Engine:** `zod` `^3.24.2`
- **Test Framework:** `vitest` `^3.0.7`

---

## 3. Environment Variable Configuration (Names Only)
Configured in `.env.local` for local development (strictly ignored by `.gitignore` via `.env*`). Configure separately in Vercel Preview and Production environment settings:

| Variable Name | Scope | Description |
|---|---|---|
| `MONGODB_URI` | Server-only Secret | Connection URI (Supplied privately by administrator). |
| `MONGODB_DB_NAME` | Server-only Non-secret | Target database name: `k2wfinance_preview` or `k2wfinance_production`. |

> **Security Note:** Secrets are never committed, logged, or exposed in client bundles.

---

## 4. Access Decision & Security Notice
- **Access Policy:** Explicit Temporary Direct Access (Per Administrator Decision).
- **CRITICAL SECURITY DISCLOSURE:**
  > Anyone who can reach this dashboard URL can access its lead data, detail endpoints, and CSV export. It is NOT private or protected. The `<meta name="robots" content="noindex, nofollow" />` tag is NOT an access control mechanism.
- **Server & Database Security:**
  - MongoDB credentials remain strictly server-only.
  - All database operations are strictly read-only (zero writes, updates, deletes, or index creation).
- **Centralized Access Architecture:**
  - All data access routes (`/api/leads`, `/api/leads/[id]`, `/api/leads/export`) and server pages route their access verification through [`src/lib/access.ts`](file:///Users/Ishant/Downloads/Dev-Clapingo/K2WFinance%20Lead%20Dashboard/src/lib/access.ts).
  - When an authentication scheme (e.g. Basic Auth, SSO, or secure session cookies) is ready to be enabled, it can be enforced in that single centralized function without modifying individual route handlers.

---

## 5. Verified Database Schema & Collections
The dashboard operates in **strictly read-only mode** against the following collections:

1. **`leads` (Phone-Grouped Contacts):**
   - `_id`: ObjectId
   - `phone`: String (Unique 10-digit Indian phone number)
   - `name`: String (First seen contact name)
   - `email`: String (First seen email)
   - `firstSeenAt`: Date
   - `lastActiveAt`: Date
   - `totalEnquiries`: Number
2. **`enquiries` (Consultation Submissions):**
   - `_id`: ObjectId
   - `leadId`: ObjectId (Linked to `leads._id`)
   - `name`: String (Exact submitted name for this submission)
   - `phone`: String
   - `email`: String
   - `interest`: String (One of 16 allowlisted financial goals)
   - `status`: String ("received")
   - `createdAt`: Date
3. **`campaign_touchpoints` (Attribution Records):**
   - `_id`: ObjectId
   - `leadId`: ObjectId
   - `enquiryId`: ObjectId (Strict 1-to-1 link to `enquiries._id`)
   - Approved attribution fields: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `gclid`, `fbclid`
   - `landingPath`: String
   - `createdAt`: Date
4. **Excluded Collections & Fields:**
   - `rate_limits` collection, `RATE_LIMIT_SECRET`, `idempotencyKey`, and `payloadFingerprint` are strictly excluded from queries, projections, exports, and the UI.

---

## 6. Query, Filter & Attribution Semantics
- **Business Timezone:** `Asia/Kolkata` (IST, UTC+05:30) applied consistently across date controls, metrics, filters, drawer timelines, and exports.
- **Date Presets:**
  - *Today:* `00:00:00.000` IST today to `00:00:00.000` IST tomorrow.
  - *Last 7 Days:* Exactly 7 full calendar days (today minus 6 days through end of today).
  - *Custom Range:* Strict `YYYY-MM-DD` validation, rejecting impossible or inverted dates.
- **Contact Grouping & Row Population:**
  - Main table displays 1 row per phone-grouped contact (`leads`).
  - Contact identity displays original first-seen name, phone, email, and timestamp.
  - Latest matching submission displays the latest enquiry satisfying active filters within the selected date window. If enquiry name differs from the first contact, a "Shared phone" indicator is displayed.
  - Row attribution comes strictly from the campaign touchpoint linked to that contact's latest matching enquiry.
- **Attribution Definition:** An enquiry is attributed if it contains at least one non-empty allowlisted field or click-ID (`gclid` / `fbclid`). Otherwise, it is direct.
- **Reconciliation Guarantee:**
  $$\text{Attributed Enquiries} + \text{Direct Enquiries} = \text{Total Matching Enquiries}$$
- **Search Semantics:** Matches across both first-contact details (`leads.name`, `leads.phone`, `leads.email`) and matching enquiry details (`enquiries.name`, `enquiries.email`).

---

## 7. CSV Export Protection & Parity
- **Rectangular Format:** Strictly rectangular with a single consistent column header row.
- **1,000-Row Cap:** Capped at 1,000 rows. Truncation is reported via response headers (`X-Export-Capped: true`) and a visible UI notice banner.
- **Formula Injection Mitigation (CWE-1236):** Prepends single quote (`'`) to any cell value starting with `=`, `+`, `-`, `@`, `%`, or `|`, even after leading whitespace, tabs, carriage returns, or embedded newlines.
- **Encoding:** Prepends UTF-8 Byte Order Mark (`\uFEFF`) for clean Excel rendering of special characters.

---

## 8. Verification & Test Summary
- **Test Suite (`npm run test`):** 26 tests passing across 5 test suites (`access`, `timezone`, `csv`, `validators`, `synthetic-db-guard`).
- **Lint Check (`npm run lint`):** Zero warnings or errors (`eslint .`).
- **TypeScript Check (`npx tsc --noEmit`):** Zero errors.
- **Production Build (`npm run build`):** Compiled successfully in Next.js 16.4.6 with Turbopack.
- **Responsive Layout Verification:** Verified on Chrome at 375px, 390px, 414px, 768px, and 1280px widths:
  $$\text{scrollWidth} \le \text{clientWidth}$$
  No page-level horizontal overflow exists.

---

## 9. Pending Production Setup
1. Provide valid read-only `MONGODB_URI` in `.env.local` (local) and Vercel Project Settings (Preview/Production).
2. For custom subdomain (e.g. `leads.k2wfinance.com`), add domain in Vercel and create corresponding CNAME record pointing to `cname.vercel-dns.com` without modifying root/www records.
