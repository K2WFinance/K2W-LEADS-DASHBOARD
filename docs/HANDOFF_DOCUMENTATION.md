# K2WFINANCE Lead Dashboard — Client Handoff Documentation

## 1. Project & Repository Boundaries
- **Project Folder:** `/Users/Ishant/Downloads/Dev-Clapingo/K2WFinance Lead Dashboard`
- **Git Feature Branch:** `feat/consultation-v2-schema`
- **Base Branch:** `main`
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

### 1. `leads` Collection (Phone-Grouped Contacts)
- `_id`: ObjectId
- `phone`: String (Unique 10-digit Indian phone number)
- `name`: String (First seen contact name)
- `email`: String (First seen email)
- `firstSeenAt`: Date
- `lastActiveAt`: Date
- `totalEnquiries`: Number

### 2. `enquiries` Collection (Consultation Submissions — V2 Schema)
- `_id`: ObjectId
- `schemaVersion`: Number (Set to `2` for new submissions; absent on legacy records)
- `leadId`: ObjectId (Linked to `leads._id`)
- `name`: String (Exact submitted name for this submission)
- `phone`: String
- `email`: String
- `interest`: String (One of 16 allowlisted financial goals)
- `consultationType`: String ("Quick call" | "Savings plan consultation" | "Financial roadmap consultancy")
- `contactMethod`: String ("Phone call" | "WhatsApp" | "Video call" | historical "In person")
- `callTimePreference`: String ("No preference" | "Morning 9–12" | "Afternoon 12–4" | "Evening 4–8")
- `preferredLanguage`: String ("English" | "Hindi" | "Kannada" | "Other")
- `city`: String (Optional text, max 80 chars, omitted if blank)
- `savingsRange`: String (Optional: "Under ₹5,000" | "₹5,000–15,000" | "₹15,000–50,000" | "₹50,000+" | "Prefer not to say")
- `consent`: Boolean (True if agreed)
- `status`: String ("received")
- `createdAt`: Date

### 3. `campaign_touchpoints` (Attribution Records)
- `_id`: ObjectId
- `leadId`: ObjectId
- `enquiryId`: ObjectId (Strict 1-to-1 link to `enquiries._id`)
- Approved attribution fields: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `gclid`, `fbclid`
- `landingPath`: String
- `createdAt`: Date

### 4. Backward Compatibility Rules
- **"Not recorded":** Genuinely missing historical preferences (V1) or missing required fields.
- **"Not provided":** Optional information absent from V2 submissions (`city`, `savingsRange`).
- **"In person":** Displayed faithfully as a historical recorded value with a distinct `Legacy` tag.
- **"Prefer not to say":** Displayed faithfully as a valid recorded choice.
- **Consent:** Displayed as "Agreed" strictly when `consent === true`; "Not agreed" when `false`; "Not recorded" when missing.

---

## 6. Query, Filter & Attribution Semantics
- **Bounded MongoDB Aggregation:** Filtering, grouping, metrics, sorting, and pagination execute entirely within MongoDB aggregation pipelines (`$match`, `$lookup`, `$group`, `$facet`). No unbounded record lists or preliminary `limit(500)` truncations exist in application memory.
- **Business Timezone:** `Asia/Kolkata` (IST, UTC+05:30) applied consistently across date controls, metrics, filters, drawer timelines, and exports.
- **Date Presets:**
  - *Today:* `00:00:00.000` IST today to `00:00:00.000` IST tomorrow.
  - *Last 7 Days:* Exactly 7 full calendar days (today minus 6 days through end of today).
  - *Custom Range:* Strict `YYYY-MM-DD` validation, rejecting impossible or inverted dates.
- **Same-Enquiry Matching:** Date window, financial goal, consultation type, contact method, call time, language, city, and savings range filters apply to the **same enquiry document**.
- **Same-Touchpoint Matching:** Combined UTM source, medium, and campaign filters match the same touchpoint linked to that matching enquiry.
- **Contradictory Query Rejection:** Combining `attributionType: "direct"` with UTM campaign parameters is disqualified at both schema validation and query builder levels.
- **Contact Grouping & Representative Sorting Semantics:**
  - Main table displays 1 row per phone-grouped contact (`leads`).
  - Contact identity displays original first-seen name, phone, email, and timestamp.
  - The representative enquiry for a contact is **always its latest matching enquiry** within the filter window.
  - Sorting by "Newest" vs "Oldest" orders the representative contacts by `latestMatchingEnquiry.createdAt` descending vs ascending with deterministic `_id` tie-breakers, without altering each contact's representative enquiry.
  - If enquiry submitted name differs from the first contact, a "Shared phone" indicator is displayed.
- **Attribution Definition:** An enquiry is attributed if it contains at least one non-empty, non-whitespace allowlisted field or click-ID (`gclid` / `fbclid`). Whitespace-only values strictly do NOT qualify as attributed.
- **Reconciliation Guarantee:**
  $$\text{Attributed Enquiries} + \text{Direct Enquiries} = \text{Total Matching Enquiries}$$
- **Complete Server-Side Search:** Server-side aggregation search across first-contact details (`leads.name`, `leads.phone`, `leads.email`) and matching enquiry details (`enquiries.name`, `enquiries.phone`, `enquiries.email`) without 500-item truncation.
- **Honest Database Error Propagation:** Facets and dashboard queries do not swallow database network or query failures into empty fallback arrays.

---

## 7. CSV Export Protection & Parity
- **Rectangular Format:** Strictly rectangular with a single consistent 29-column header row.
- **Columns Exported:**
  1. `Row #`
  2. `Contact Phone`
  3. `Contact Name (First Seen)`
  4. `Contact Email (First Seen)`
  5. `First Seen Date (IST)`
  6. `Last Active Date (IST)`
  7. `Total Enquiries (All Time)`
  8. `Matching Enquiries in Filter`
  9. `Latest Submission Name`
  10. `Latest Submission Phone`
  11. `Latest Submission Email`
  12. `Latest Goal Interest`
  13. `Latest Consultation Type`
  14. `Latest Contact Method`
  15. `Latest Call Time Preference`
  16. `Latest Preferred Language`
  17. `Latest City`
  18. `Latest Savings Range`
  19. `Latest Contact Consent`
  20. `Latest Enquiry Status`
  21. `Latest Enquiry Date (IST)`
  22. `Attribution Status`
  23. `Latest UTM Source`
  24. `Latest UTM Medium`
  25. `Latest UTM Campaign`
  26. `Latest UTM Content`
  27. `Latest UTM Term`
  28. `Latest Google Click ID (gclid)`
  29. `Latest Meta Click ID (fbclid)`
- **1,000-Row Cap:** Capped at 1,000 rows. Truncation is reported via response headers (`X-Export-Capped: true`) and a visible UI notice banner.
- **Formula Injection Mitigation (CWE-1236):** Prepends single quote (`'`) to any cell value starting with `=`, `+`, `-`, `@`, `%`, or `|`, even after leading whitespace, tabs, carriage returns, or embedded newlines.
- **Encoding:** Prepends UTF-8 Byte Order Mark (`\uFEFF`) for clean Excel rendering of special characters.

---

## 8. Verification & Test Summary
- **Test Suite (`npm run test`):**
  - Offline / Read-Only Suite: 51 tests passing, 6 live integration tests reported cleanly as skipped when `TEST_MONGODB_URI` is not configured.
  - Live Integration Suite (`TEST_MONGODB_URI=...`): 57 tests passing across all 7 test suites (`consultation-v2`, `utm-integration`, `access`, `timezone`, `csv`, `validators`, `synthetic-db-guard`).
  - Integration safety guard: Refuses Preview/Production database names, creates an isolated unique database per run (`test_k2w_v2_<runId>`), and drops only that run's database on teardown. Connection/setup failures fail the suite immediately with zero error swallowing.
- **Lint Check (`npm run lint`):** Zero warnings or errors (`eslint .`).
- **TypeScript Check (`npx tsc --noEmit`):** Zero errors.
- **Production Build (`npm run build`):** Compiled successfully in Next.js 16.4.6 with Turbopack.
- **Responsive Layout Verification:** Verified on Chrome across 375px, 390px, 414px, 768px, and 1440px viewports with both collapsed and expanded advanced filters:
  $$\text{scrollWidth} \le \text{clientWidth}$$
  No page-level horizontal overflow exists.
- **Console Errors:** 0 browser console errors captured.
- **Screenshots Captured:**
  - `docs/screenshots/dashboard-desktop-1440.png`
  - `docs/screenshots/dashboard-advanced-filters.png`
  - `docs/screenshots/dashboard-tablet-768.png`
  - `docs/screenshots/dashboard-mobile-375.png`

---

## 9. Pending Production Setup
1. Provide valid read-only `MONGODB_URI` in `.env.local` (local) and Vercel Project Settings (Preview/Production).
2. For custom subdomain (e.g. `leads.k2wfinance.com`), add domain in Vercel and create corresponding CNAME record pointing to `cname.vercel-dns.com` without modifying root/www records.
