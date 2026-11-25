import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { MongoClient, ObjectId, Db } from "mongodb";
import { LeadsQuerySchema } from "@/lib/validators";
import {
  formatConsultationType,
  formatContactMethod,
  formatCallTimePreference,
  formatPreferredLanguage,
  formatCity,
  formatSavingsRange,
  formatConsentStatus,
} from "@/lib/consultationFormatters";
import {
  getDashboardData,
  getLeadDetail,
  getFilterFacets,
  hasMeaningfulAttribution,
} from "@/lib/queryBuilder";
import { generateLeadsCsv, escapeCsvCell } from "@/lib/csvExporter";
import { NOT_RECORDED_SENTINEL } from "@/lib/constants";

describe("Consultation V2 Schema & Backward Compatibility Suite", () => {
  describe("1. Schema Validation (LeadsQuerySchema)", () => {
    it("validates approved V2 consultation filter query parameters", () => {
      const parsed = LeadsQuerySchema.safeParse({
        range: "today",
        consultationType: "Quick call",
        contactMethod: "Phone call",
        callTimePreference: "Morning 9–12",
        preferredLanguage: "Hindi",
        city: "Bengaluru",
        savingsRange: "₹15,000–50,000",
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.consultationType).toBe("Quick call");
        expect(parsed.data.contactMethod).toBe("Phone call");
        expect(parsed.data.callTimePreference).toBe("Morning 9–12");
        expect(parsed.data.preferredLanguage).toBe("Hindi");
        expect(parsed.data.city).toBe("Bengaluru");
        expect(parsed.data.savingsRange).toBe("₹15,000–50,000");
      }
    });

    it("accepts historical 'In person' for contactMethod filter", () => {
      const parsed = LeadsQuerySchema.safeParse({
        contactMethod: "In person",
      });
      expect(parsed.success).toBe(true);
    });

    it("accepts NOT_RECORDED_SENTINEL across all preference filters", () => {
      const parsed = LeadsQuerySchema.safeParse({
        consultationType: NOT_RECORDED_SENTINEL,
        contactMethod: NOT_RECORDED_SENTINEL,
        callTimePreference: NOT_RECORDED_SENTINEL,
        preferredLanguage: NOT_RECORDED_SENTINEL,
        city: NOT_RECORDED_SENTINEL,
        savingsRange: NOT_RECORDED_SENTINEL,
      });
      expect(parsed.success).toBe(true);
    });

    it("rejects unapproved enum values strictly", () => {
      expect(
        LeadsQuerySchema.safeParse({ consultationType: "Invalid Call Type" }).success
      ).toBe(false);
      expect(
        LeadsQuerySchema.safeParse({ contactMethod: "Telepathy" }).success
      ).toBe(false);
      expect(
        LeadsQuerySchema.safeParse({ preferredLanguage: "French" }).success
      ).toBe(false);
      expect(
        LeadsQuerySchema.safeParse({ savingsRange: "Over 1 Crore" }).success
      ).toBe(false);
    });

    it("rejects contradictory queries: direct attribution combined with UTM parameters", () => {
      const parsedWithSource = LeadsQuerySchema.safeParse({
        attributionType: "direct",
        utm_source: "google",
      });
      expect(parsedWithSource.success).toBe(false);

      const parsedWithMedium = LeadsQuerySchema.safeParse({
        attributionType: "direct",
        utm_medium: "cpc",
      });
      expect(parsedWithMedium.success).toBe(false);

      const parsedWithCampaign = LeadsQuerySchema.safeParse({
        attributionType: "direct",
        utm_campaign: "brand_campaign",
      });
      expect(parsedWithCampaign.success).toBe(false);
    });

    it("rejects unknown query parameters strictly (no parameter pollution)", () => {
      const parsed = LeadsQuerySchema.safeParse({
        range: "today",
        unauthorizedParam: "DROP TABLE",
      });
      expect(parsed.success).toBe(false);
    });
  });

  describe("2. Consultation Formatting & Fallback Rules", () => {
    it("formats consultationType with 'Not recorded' fallback", () => {
      expect(formatConsultationType("Savings plan consultation")).toBe(
        "Savings plan consultation"
      );
      expect(formatConsultationType(null)).toBe("Not recorded");
      expect(formatConsultationType(undefined)).toBe("Not recorded");
      expect(formatConsultationType("")).toBe("Not recorded");
    });

    it("formats contactMethod and detects legacy 'In person'", () => {
      expect(formatContactMethod("WhatsApp")).toEqual({
        text: "WhatsApp",
        isLegacy: false,
      });
      expect(formatContactMethod("In person")).toEqual({
        text: "In person",
        isLegacy: true,
      });
      expect(formatContactMethod(null)).toEqual({
        text: "Not recorded",
        isLegacy: false,
      });
    });

    it("formats callTimePreference and preferredLanguage safely", () => {
      expect(formatCallTimePreference("Afternoon 12–4")).toBe("Afternoon 12–4");
      expect(formatCallTimePreference(null)).toBe("Not recorded");
      expect(formatPreferredLanguage("Kannada")).toBe("Kannada");
      expect(formatPreferredLanguage(undefined)).toBe("Not recorded");
    });

    it("distinguishes 'Not provided' (V2 optional) vs 'Not recorded' (V1 legacy) for city and savingsRange", () => {
      // V2 missing optional field
      expect(formatCity(null, 2)).toBe("Not provided");
      expect(formatSavingsRange(null, 2)).toBe("Not provided");

      // V1 legacy missing field
      expect(formatCity(null, undefined)).toBe("Not recorded");
      expect(formatSavingsRange(null, undefined)).toBe("Not recorded");

      // Stored value present
      expect(formatCity("Mumbai", 2)).toBe("Mumbai");
      expect(formatSavingsRange("Prefer not to say", 2)).toBe("Prefer not to say");
    });

    it("formats contact consent strictly (Agreed only when true)", () => {
      expect(formatConsentStatus(true)).toBe("Agreed");
      expect(formatConsentStatus(false)).toBe("Not agreed");
      expect(formatConsentStatus(null)).toBe("Not recorded");
      expect(formatConsentStatus(undefined)).toBe("Not recorded");
    });
  });

  describe("3. Meaningful Attribution Predicate & Defense", () => {
    it("identifies meaningful attribution for standard UTM parameters", () => {
      expect(hasMeaningfulAttribution({ utm_source: "google" })).toBe(true);
      expect(hasMeaningfulAttribution({ utm_medium: "cpc" })).toBe(true);
      expect(hasMeaningfulAttribution({ utm_campaign: "winter2026" })).toBe(true);
    });

    it("identifies meaningful attribution for click-ID only touchpoints", () => {
      expect(hasMeaningfulAttribution({ gclid: "google_click_123" })).toBe(true);
      expect(hasMeaningfulAttribution({ fbclid: "meta_click_456" })).toBe(true);
    });

    it("disqualifies whitespace-only strings from attribution", () => {
      expect(hasMeaningfulAttribution({ utm_source: "   " })).toBe(false);
      expect(hasMeaningfulAttribution({ utm_medium: "\t\n  " })).toBe(false);
      expect(hasMeaningfulAttribution({ gclid: " " })).toBe(false);
    });

    it("returns false for null, empty, or undefined touchpoint documents", () => {
      expect(hasMeaningfulAttribution(null)).toBe(false);
      expect(hasMeaningfulAttribution(undefined)).toBe(false);
      expect(hasMeaningfulAttribution({})).toBe(false);
      expect(hasMeaningfulAttribution({ utm_source: "" })).toBe(false);
    });
  });

  describe("4. Database Error Propagation (No Swallowing)", () => {
    it("propagates database errors in getFilterFacets rather than swallowing to empty arrays", async () => {
      const mockDb = {
        collection: () => ({
          countDocuments: () =>
            Promise.reject(new Error("MongoNetworkError: connection failed")),
          aggregate: () => ({
            toArray: () =>
              Promise.reject(new Error("MongoNetworkError: aggregation failed")),
          }),
        }),
      } as unknown as Db;

      await expect(
        getFilterFacets(mockDb, null, null)
      ).rejects.toThrow("MongoNetworkError: connection failed");
    });
  });

  describe("5. CSV Export Parity & Formula Defense", () => {
    it("generates rectangular CSV with exactly 29 columns", () => {
      const csv = generateLeadsCsv([
        {
          _id: "673f1234567890abcdef1234",
          phone: "9876543210",
          firstSeenName: "Priya Rao",
          firstSeenEmail: "priya@example.com",
          firstSeenAt: "2026-11-20T10:00:00.000Z",
          lastActiveAt: "2026-11-25T12:00:00.000Z",
          totalEnquiries: 1,
          matchingEnquiriesCount: 1,
          latestMatchingEnquiry: {
            id: "673f1234567890abcdef1235",
            schemaVersion: 2,
            name: "Priya Rao",
            phone: "9876543210",
            email: "priya@example.com",
            interest: "Retirement",
            consultationType: "Savings plan consultation",
            contactMethod: "WhatsApp",
            callTimePreference: "Morning 9–12",
            preferredLanguage: "Kannada",
            city: "Bengaluru",
            savingsRange: "₹15,000–50,000",
            consent: true,
            status: "received",
            createdAt: "2026-11-25T12:00:00.000Z",
          },
          latestMatchingTouchpoint: null,
          isAttributed: false,
        },
      ]);

      expect(csv.startsWith("\uFEFF")).toBe(true);
      const rows = csv.replace("\uFEFF", "").split("\r\n");
      expect(rows.length).toBe(2);
      const headerCols = rows[0].split('","').length;
      const dataCols = rows[1].split('","').length;

      expect(headerCols).toBe(29);
      expect(dataCols).toBe(headerCols);

      expect(rows[0]).toContain("Latest Consultation Type");
      expect(rows[0]).toContain("Latest Contact Method");
      expect(rows[0]).toContain("Latest Call Time Preference");
      expect(rows[0]).toContain("Latest Preferred Language");
      expect(rows[0]).toContain("Latest City");
      expect(rows[0]).toContain("Latest Savings Range");
      expect(rows[0]).toContain("Latest Contact Consent");

      expect(rows[1]).toContain('"Savings plan consultation"');
      expect(rows[1]).toContain('"WhatsApp"');
      expect(rows[1]).toContain('"Morning 9–12"');
      expect(rows[1]).toContain('"Kannada"');
      expect(rows[1]).toContain('"Bengaluru"');
      expect(rows[1]).toContain('"₹15,000–50,000"');
      expect(rows[1]).toContain('"Agreed"');
    });

    it("defends against formula injection triggers in CSV cells (CWE-1236)", () => {
      expect(escapeCsvCell("=SUM(A1:A10)")).toBe(`"'=SUM(A1:A10)"`);
      expect(escapeCsvCell("+12345")).toBe(`"'+12345"`);
      expect(escapeCsvCell("-250")).toBe(`"'-250"`);
      expect(escapeCsvCell("@cmd")).toBe(`"'@cmd"`);
      expect(escapeCsvCell("%total")).toBe(`"'%total"`);
      expect(escapeCsvCell("|calc")).toBe(`"'|calc"`);
      expect(escapeCsvCell("  =cmd")).toBe(`"'  =cmd"`);
      expect(escapeCsvCell("\t+cmd")).toBe(`"'\t+cmd"`);
    });
  });

  // 6. Explicitly opt-in live database integration tests
  // When TEST_MONGODB_URI is not set, Vitest reports this suite as skipped (honest status).
  // When TEST_MONGODB_URI is set, failures in connection, setup, or assertions FAIL the test suite.
  const hasTestUri = Boolean(process.env.TEST_MONGODB_URI);

  describe.skipIf(!hasTestUri)("6. Opt-In Live Synthetic Database Integration Tests", () => {
    let client: MongoClient | null = null;
    let db: Db | null = null;
    let uniqueDbName = "";

    beforeAll(async () => {
      const uri = process.env.TEST_MONGODB_URI!;
      const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      uniqueDbName = `test_k2w_v2_${runId}`;

      // Reject application Preview or Production database names
      const forbiddenDatabases = [
        "k2wfinance_preview",
        "k2wfinance_production",
        "k2wfinance",
        "admin",
        "local",
        "config",
      ];
      if (forbiddenDatabases.includes(uniqueDbName.toLowerCase())) {
        throw new Error(`Safety Violation: Forbidden test database name "${uniqueDbName}"`);
      }

      // Connect without swallowing errors
      client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
      await client.connect();
      db = client.db(uniqueDbName);

      // --- Seed Fixtures ---
      // Contact Alpha: Multi-enquiry lead
      // Enquiry 1: Nov 15 (Older, V1, "Retirement")
      // Enquiry 2: Nov 22 (Latest, V2, "Your own home", "Savings plan consultation", "WhatsApp")
      const leadAlphaId = new ObjectId();
      const enq1Id = new ObjectId();
      const enq2Id = new ObjectId();

      await db.collection("leads").insertOne({
        _id: leadAlphaId,
        phone: "9100000001",
        name: "Alpha First",
        email: "alpha@example.com",
        firstSeenAt: new Date("2026-11-15T10:00:00Z"),
        lastActiveAt: new Date("2026-11-22T10:00:00Z"),
        totalEnquiries: 2,
      });

      await db.collection("enquiries").insertMany([
        {
          _id: enq1Id,
          leadId: leadAlphaId,
          name: "Alpha First",
          phone: "9100000001",
          email: "alpha@example.com",
          interest: "Retirement",
          createdAt: new Date("2026-11-15T10:00:00Z"),
        },
        {
          _id: enq2Id,
          schemaVersion: 2,
          leadId: leadAlphaId,
          name: "Alpha Latest",
          phone: "9100000001",
          email: "alpha.latest@example.com",
          interest: "Your own home",
          consultationType: "Savings plan consultation",
          contactMethod: "WhatsApp",
          callTimePreference: "Morning 9–12",
          preferredLanguage: "Kannada",
          city: "Bengaluru",
          savingsRange: "₹15,000–50,000",
          consent: true,
          status: "received",
          createdAt: new Date("2026-11-22T10:00:00Z"),
        },
      ]);

      await db.collection("campaign_touchpoints").insertOne({
        _id: new ObjectId(),
        leadId: leadAlphaId,
        enquiryId: enq2Id,
        utm_source: "google",
        utm_medium: "cpc",
        utm_campaign: "wealth_campaign_2026",
        createdAt: new Date("2026-11-22T10:00:00Z"),
      });

      // Contact Beta: Single enquiry, intermediate date (Nov 18)
      const leadBetaId = new ObjectId();
      const enq3Id = new ObjectId();

      await db.collection("leads").insertOne({
        _id: leadBetaId,
        phone: "9100000002",
        name: "Beta User",
        email: "beta@example.com",
        firstSeenAt: new Date("2026-11-18T10:00:00Z"),
        lastActiveAt: new Date("2026-11-18T10:00:00Z"),
        totalEnquiries: 1,
      });

      await db.collection("enquiries").insertOne({
        _id: enq3Id,
        schemaVersion: 2,
        leadId: leadBetaId,
        name: "Beta User",
        phone: "9100000002",
        email: "beta@example.com",
        interest: "Emergency fund",
        consultationType: "Quick call",
        contactMethod: "Phone call",
        callTimePreference: "No preference",
        preferredLanguage: "English",
        consent: false,
        status: "received",
        createdAt: new Date("2026-11-18T10:00:00Z"),
      });

      // Contact Gamma: Touchpoint with whitespace-only attribution
      const leadGammaId = new ObjectId();
      const enq4Id = new ObjectId();

      await db.collection("leads").insertOne({
        _id: leadGammaId,
        phone: "9100000003",
        name: "Gamma User",
        email: "gamma@example.com",
        firstSeenAt: new Date("2026-11-20T10:00:00Z"),
        lastActiveAt: new Date("2026-11-20T10:00:00Z"),
        totalEnquiries: 1,
      });

      await db.collection("enquiries").insertOne({
        _id: enq4Id,
        schemaVersion: 2,
        leadId: leadGammaId,
        name: "Gamma User",
        phone: "9100000003",
        email: "gamma@example.com",
        interest: "Fixed deposits",
        consultationType: "Quick call",
        contactMethod: "Phone call",
        createdAt: new Date("2026-11-20T10:00:00Z"),
      });

      await db.collection("campaign_touchpoints").insertOne({
        _id: new ObjectId(),
        leadId: leadGammaId,
        enquiryId: enq4Id,
        utm_source: "   ", // Whitespace only! Must be disqualified.
        utm_medium: "\t ",
        createdAt: new Date("2026-11-20T10:00:00Z"),
      });

      // Contact Delta: Touchpoint with Click-ID only (gclid)
      const leadDeltaId = new ObjectId();
      const enq5Id = new ObjectId();

      await db.collection("leads").insertOne({
        _id: leadDeltaId,
        phone: "9100000004",
        name: "Delta User",
        email: "delta@example.com",
        firstSeenAt: new Date("2026-11-21T10:00:00Z"),
        lastActiveAt: new Date("2026-11-21T10:00:00Z"),
        totalEnquiries: 1,
      });

      await db.collection("enquiries").insertOne({
        _id: enq5Id,
        schemaVersion: 2,
        leadId: leadDeltaId,
        name: "Delta User",
        phone: "9100000004",
        email: "delta@example.com",
        interest: "Grow your wealth",
        consultationType: "Comprehensive review",
        contactMethod: "WhatsApp",
        createdAt: new Date("2026-11-21T10:00:00Z"),
      });

      await db.collection("campaign_touchpoints").insertOne({
        _id: new ObjectId(),
        leadId: leadDeltaId,
        enquiryId: enq5Id,
        gclid: "click_id_delta_999",
        createdAt: new Date("2026-11-21T10:00:00Z"),
      });

      // Contact Epsilon: Historical "In person" contactMethod
      const leadEpsilonId = new ObjectId();
      const enq6Id = new ObjectId();

      await db.collection("leads").insertOne({
        _id: leadEpsilonId,
        phone: "9100000005",
        name: "Epsilon User",
        email: "epsilon@example.com",
        firstSeenAt: new Date("2026-11-19T10:00:00Z"),
        lastActiveAt: new Date("2026-11-19T10:00:00Z"),
        totalEnquiries: 1,
      });

      await db.collection("enquiries").insertOne({
        _id: enq6Id,
        leadId: leadEpsilonId,
        name: "Epsilon User",
        phone: "9100000005",
        email: "epsilon@example.com",
        interest: "Your own home",
        contactMethod: "In person",
        savingsRange: "Prefer not to say",
        createdAt: new Date("2026-11-19T10:00:00Z"),
      });
    });

    afterAll(async () => {
      if (client && db) {
        // Clean up ONLY the isolated unique test database created by this run
        await db.dropDatabase();
        await client.close();
      }
    });

    it("verifies sorting semantics: representative enquiry is ALWAYS the latest matching enquiry", async () => {
      // Query newest first
      const newestRes = await getDashboardData(db!, {
        range: "custom",
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        sort: "newest",
        page: 1,
        limit: 25,
      });

      // Alpha's latest enquiry is Nov 22; Beta's latest enquiry is Nov 18
      const alphaRowNewest = newestRes.leads.find((l) => l.phone === "9100000001");
      expect(alphaRowNewest).toBeDefined();
      expect(alphaRowNewest?.latestMatchingEnquiry.interest).toBe("Your own home");
      expect(alphaRowNewest?.latestMatchingEnquiry.consultationType).toBe(
        "Savings plan consultation"
      );

      // Query oldest first
      const oldestRes = await getDashboardData(db!, {
        range: "custom",
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        sort: "oldest",
        page: 1,
        limit: 25,
      });

      // Contact ordering must reverse:
      // In newest: Alpha (Nov 22) is first, Beta (Nov 18) is last
      // In oldest: Beta (Nov 18) is first, Alpha (Nov 22) is last
      const newestPhones = newestRes.leads.map((l) => l.phone);
      const oldestPhones = oldestRes.leads.map((l) => l.phone);
      expect(newestPhones.indexOf("9100000001")).toBeLessThan(
        newestPhones.indexOf("9100000002")
      );
      expect(oldestPhones.indexOf("9100000002")).toBeLessThan(
        oldestPhones.indexOf("9100000001")
      );

      // CRITICAL: Alpha's representative enquiry in "oldest" must STILL be its latest matching enquiry!
      const alphaRowOldest = oldestRes.leads.find((l) => l.phone === "9100000001");
      expect(alphaRowOldest?.latestMatchingEnquiry.interest).toBe("Your own home");
      expect(alphaRowOldest?.latestMatchingEnquiry.consultationType).toBe(
        "Savings plan consultation"
      );
    });

    it("reconciles summary metrics and handles whitespace-only attribution strictly", async () => {
      const res = await getDashboardData(db!, {
        range: "custom",
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        sort: "newest",
        page: 1,
        limit: 25,
      });

      // 5 contacts, 6 total enquiries (Alpha has 2, others have 1 each)
      expect(res.summary.matchingContacts).toBe(5);
      expect(res.summary.matchingEnquiries).toBe(6);

      // Attributed enquiries:
      // Alpha: enq2 has google/cpc -> attributed (1)
      // Delta: enq5 has gclid -> attributed (1)
      // Gamma: enq4 has whitespace-only -> DIRECT (not attributed)
      // Beta: enq3 has no touchpoint -> DIRECT
      // Epsilon: enq6 has no touchpoint -> DIRECT
      // Alpha enq1: no touchpoint -> DIRECT
      // Total attributed: 2, Total direct: 4
      expect(res.summary.attributedEnquiries).toBe(2);
      expect(res.summary.directEnquiries).toBe(4);
      expect(res.summary.attributedEnquiries + res.summary.directEnquiries).toBe(
        res.summary.matchingEnquiries
      );

      // Verify Gamma row has isAttributed = false
      const gammaRow = res.leads.find((l) => l.phone === "9100000003");
      expect(gammaRow?.isAttributed).toBe(false);

      // Verify Delta row has isAttributed = true
      const deltaRow = res.leads.find((l) => l.phone === "9100000004");
      expect(deltaRow?.isAttributed).toBe(true);
    });

    it("filters accurately by consultationType and sentinel", async () => {
      // By specific consultationType
      const resType = await getDashboardData(db!, {
        range: "custom",
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        sort: "newest",
        page: 1,
        limit: 25,
        consultationType: "Savings plan consultation",
      });
      expect(resType.leads.length).toBe(1);
      expect(resType.leads[0].phone).toBe("9100000001");

      // By NOT_RECORDED_SENTINEL (matches Epsilon and Alpha's enquiry 1)
      const resSentinel = await getDashboardData(db!, {
        range: "custom",
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        sort: "newest",
        page: 1,
        limit: 25,
        consultationType: NOT_RECORDED_SENTINEL,
      });
      const sentinelPhones = resSentinel.leads.map((l) => l.phone);
      expect(sentinelPhones).toContain("9100000005"); // Epsilon has no consultationType
    });

    it("extracts dynamic facet values including historical 'In person'", async () => {
      const facets = await getFilterFacets(
        db!,
        new Date("2026-11-01T00:00:00.000Z"),
        new Date("2026-11-30T23:59:59.999Z")
      );

      expect(facets.cities).toContain("Bengaluru");
      expect(facets.sources).toContain("google");
      expect(facets.contactMethods).toContain("In person");
    });

    it("returns complete lead details via getLeadDetail", async () => {
      const alphaContact = await db!
        .collection("leads")
        .findOne({ phone: "9100000001" });
      expect(alphaContact).toBeDefined();

      const detail = await getLeadDetail(db!, alphaContact!._id.toString());
      expect(detail).not.toBeNull();
      expect(detail?.history.length).toBe(2);

      // Latest enquiry is first in detail history
      const latestEnq = detail?.history[0].enquiry;
      expect(latestEnq?.schemaVersion).toBe(2);
      expect(latestEnq?.consultationType).toBe("Savings plan consultation");
      expect(latestEnq?.contactMethod).toBe("WhatsApp");
      expect(latestEnq?.callTimePreference).toBe("Morning 9–12");
      expect(latestEnq?.preferredLanguage).toBe("Kannada");
      expect(latestEnq?.city).toBe("Bengaluru");
      expect(latestEnq?.savingsRange).toBe("₹15,000–50,000");
      expect(latestEnq?.consent).toBe(true);

      const latestTp = detail?.history[0].touchpoint;
      expect(latestTp?.utm_source).toBe("google");
      expect(latestTp?.utm_campaign).toBe("wealth_campaign_2026");
    });

    it("performs search across >500 records without arbitrary truncation", async () => {
      // Seed 520 dummy enquiries to prove server-side search does NOT truncate at limit(500)
      const dummyLeads = [];
      const dummyEnquiries = [];
      const baseDate = new Date("2026-11-02T10:00:00Z");

      for (let i = 1; i <= 520; i++) {
        const dLeadId = new ObjectId();
        const isTarget = i === 515;
        const name = isTarget ? "NeedleSearchTarget" : `DummyUser_${i}`;
        const phone = `800000${String(i).padStart(4, "0")}`;

        dummyLeads.push({
          _id: dLeadId,
          phone,
          name,
          email: `${phone}@example.com`,
          firstSeenAt: baseDate,
          lastActiveAt: baseDate,
          totalEnquiries: 1,
        });

        dummyEnquiries.push({
          _id: new ObjectId(),
          leadId: dLeadId,
          name,
          phone,
          email: `${phone}@example.com`,
          interest: "Retirement",
          createdAt: baseDate,
        });
      }

      await db!.collection("leads").insertMany(dummyLeads);
      await db!.collection("enquiries").insertMany(dummyEnquiries);

      // Search for the 515th record
      const searchRes = await getDashboardData(db!, {
        range: "custom",
        startDate: "2026-11-01",
        endDate: "2026-11-30",
        search: "NeedleSearchTarget",
        sort: "newest",
        page: 1,
        limit: 25,
      });

      expect(searchRes.leads.length).toBe(1);
      expect(searchRes.leads[0].phone).toBe("8000000515");
      expect(searchRes.leads[0].firstSeenName).toBe("NeedleSearchTarget");
    });
  });
});
