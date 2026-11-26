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
| `DASHBOARD_USERNAME` | Server-only Secret | Administrator username for dashboard access. |
| `DASHBOARD_PASSWORD` | Server-only Secret | Administrator password for dashboard access. |
| `DASHBOARD_SESSION_SECRET` | Server-only Secret | High-entropy 256-bit secret used to sign session JWTs (HS256). |

> **Security Note:** Credentials and secrets are never committed, logged, or exposed in client bundles (`NEXT_PUBLIC_` is never used for authentication).

---

## 4. Access Control & Session Security Architecture
- **Access Policy:** Authenticated Single-User Session Access.
- **Server-Side Authentication Gate:**
  - Login page at `/login` provides a clean, responsive interface matching the K2WFINANCE theme.
  - Credential verification runs strictly server-side using fixed-length SHA-256 digests evaluated with `crypto.timingSafeEqual`, preventing timing attacks without throwing on unequal input lengths.
  - Missing authentication settings (`DASHBOARD_USERNAME`, `DASHBOARD_PASSWORD`, or `DASHBOARD_SESSION_SECRET`) fail closed on all environments (local, preview, production).
- **Session Token Specifications (`jose`):**
  - Signed via HMAC SHA-256 (`HS256`) using `DASHBOARD_SESSION_SECRET`.
  - Claims: `{ sub: username, username: username, iat: number, exp: number }`.
  - Maximum Lifetime: Exactly 8 hours (28,800 seconds); tokens exceeding this window are rejected.
  - Stored in an `HttpOnly`, `Secure` (in production HTTPS), `SameSite=Lax`, `Path=/` cookie named `k2w_session`.
  - Client-side storage (`localStorage`, `sessionStorage`) is strictly forbidden.
- **Session Revocation & Credential Rotation Semantics:**
  - *Logout:* Clears the current browser's `k2w_session` cookie (`Max-Age=0`, `Expires=1970-01-01`).
  - *Token Invalidation:* Because JWT sessions are cryptographically signed and stateless, logging out clears the local browser cookie but does not individually revoke a copied token. Global invalidation of active sessions requires rotating `DASHBOARD_SESSION_SECRET` and redeploying the application. Changing `DASHBOARD_USERNAME` or `DASHBOARD_PASSWORD` should always be accompanied by rotating `DASHBOARD_SESSION_SECRET`.
- **Browser Protection & Same-Origin Verification:**
  - Both `/api/auth/login` and `/api/auth/logout` enforce strict same-origin checks on browser POST requests, rejecting requests with missing or mismatched `Origin`/`Referer` headers with HTTP 403.
  - All credential, auth, and data API responses are served with `Cache-Control: no-store, private` to prevent sensitive caching.
- **Login Attempt Limiter:**
  - In-memory sliding-window limiter blocks client IPs after 5 failed login attempts within 15 minutes, returning HTTP 429 Too Many Requests with a `Retry-After` header.
  - *Architectural Notice:* This limiter is strictly in-memory and per-instance; it resets upon server restart or redeployment and does not provide distributed protection across multiple serverless instances. For distributed protection, external shared storage (such as Upstash Redis or Vercel KV) is required.
- **Protected Surface Area (Defense in Depth):**
  - **Dashboard Page (`/`):** Server Component checks session cookie; unauthenticated visitors are redirected to `/login`.
  - **Lead List API (`/api/leads`):** Returns HTTP 401 Unauthorized for unauthenticated requests.
  - **Lead Detail API (`/api/leads/[id]`):** Returns HTTP 401 Unauthorized for unauthenticated requests.
  - **CSV Export API (`/api/leads/export`):** Returns HTTP 401 Unauthorized for unauthenticated requests.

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
  - All test suites passing (`auth`, `access`, `consultation-v2`, `utm-integration`, `timezone`, `csv`, `validators`, `synthetic-db-guard`).
  - Unit tests verify timing-safe digest comparison, credential checking, `jose` HS256 signing and verification, 8-hour maximum lifetime enforcement, safe failure on malformed tokens, same-origin validation, in-memory rate limiting, and fail-closed security.
  - Live database integration tests verify bounded MongoDB aggregation pipelines when `TEST_MONGODB_URI` is provided, and report cleanly as skipped when omitted.
- **Lint Check (`npm run lint`):** Zero warnings or errors (`eslint .`).
- **TypeScript Check (`npx tsc --noEmit`):** Zero errors.
- **Production Build (`npm run build`):** Compiled successfully in Next.js 16.4.6 with Turbopack.
- **Responsive Layout Verification:** Verified on Chrome across 375px, 390px, 414px, 768px, and 1440px viewports on both the login page and the authenticated dashboard (collapsed and expanded filters):
  $$\text{scrollWidth} \le \text{clientWidth}$$
  No page-level horizontal overflow exists.
- **Console Errors:** 0 browser console errors captured.
- **Screenshots Captured:**
  - `docs/screenshots/dashboard-login.png`
  - `docs/screenshots/dashboard-desktop-1440.png`
  - `docs/screenshots/dashboard-advanced-filters.png`
  - `docs/screenshots/dashboard-tablet-768.png`
  - `docs/screenshots/dashboard-mobile-375.png`

---

## 9. Administrator Setup Instructions
1. **Local Development (`.env.local`):**
   - Enter your chosen administrator username and password privately:
     ```env
     DASHBOARD_USERNAME=<your_chosen_username>
     DASHBOARD_PASSWORD=<your_chosen_password>
     ```
   - `DASHBOARD_SESSION_SECRET` has been securely generated (256-bit random hex). Keep it intact.
2. **Hosted Deployment (Vercel Preview & Production):**
   - Add the following server-only environment variables in the Vercel Project Settings:
     - `DASHBOARD_USERNAME`
     - `DASHBOARD_PASSWORD`
     - `DASHBOARD_SESSION_SECRET` (Use a securely generated 256-bit random string)
     - `MONGODB_URI`
     - `MONGODB_DB_NAME` (`k2wfinance_preview` for preview, `k2wfinance_production` for production)
3. **Session Invalidation:**
   - Whenever `DASHBOARD_USERNAME` or `DASHBOARD_PASSWORD` is updated, rotate `DASHBOARD_SESSION_SECRET` and redeploy to invalidate any active sessions.
4. **Custom Subdomain:**
   - To link a custom subdomain (e.g. `leads.k2wfinance.com`), add the domain in Vercel and create a CNAME record pointing to `cname.vercel-dns.com` without modifying root/www records.
