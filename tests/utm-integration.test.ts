import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { MongoClient, ObjectId, Db } from "mongodb";
import { getDashboardData, getLeadDetail, getFilterFacets } from "@/lib/queryBuilder";
import { generateLeadsCsv } from "@/lib/csvExporter";

const TEST_URI = process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017";
const TEST_DB_NAME = "test_k2wfinance_utm_fixtures";

describe("UTM Attribution End-to-End Integration Tests", () => {
  let client: MongoClient | null = null;
  let db: Db | null = null;
  let isLocalMongoAvailable = false;

  beforeAll(async () => {
    try {
      client = new MongoClient(TEST_URI, { serverSelectionTimeoutMS: 2000 });
      await client.connect();
      db = client.db(TEST_DB_NAME);
      isLocalMongoAvailable = true;

      // Ensure clean state before tests
      await db.collection("leads").deleteMany({});
      await db.collection("enquiries").deleteMany({});
      await db.collection("campaign_touchpoints").deleteMany({});

      // Setup Synthetic Fixtures
      // Lead 1: Multi-touch lead (Vikram Malhotra)
      // Old enquiry: Organic/Direct on 2026-11-20
      // Latest enquiry: Attributed via Google Ads (cpc) on 2026-11-23
      const lead1Id = new ObjectId();
      const lead1EnquiryOldId = new ObjectId();
      const lead1EnquiryLatestId = new ObjectId();

      await db.collection("leads").insertOne({
        _id: lead1Id,
        phone: "9876543210",
        name: "Vikram Malhotra",
        email: "vikram@example.com",
        firstSeenAt: new Date("2026-11-20T10:00:00.000Z"),
        lastActiveAt: new Date("2026-11-23T04:30:00.000Z"),
        totalEnquiries: 2,
      });

      await db.collection("enquiries").insertMany([
        {
          _id: lead1EnquiryOldId,
          leadId: lead1Id,
          idempotencyKey: "idem-lead1-old",
          payloadFingerprint: "fp-lead1-old",
          name: "Vikram Malhotra",
          phone: "9876543210",
          email: "vikram@example.com",
          interest: "Your own home",
          consent: true,
          status: "received",
          createdAt: new Date("2026-11-20T10:00:00.000Z"),
        },
        {
          _id: lead1EnquiryLatestId,
          leadId: lead1Id,
          idempotencyKey: "idem-lead1-latest",
          payloadFingerprint: "fp-lead1-latest",
          name: "Vikram M. (Updated)",
          phone: "9876543210",
          email: "vikram.work@example.com",
          interest: "Grow your wealth",
          consent: true,
          status: "received",
          createdAt: new Date("2026-11-23T04:30:00.000Z"),
        },
      ]);

      await db.collection("campaign_touchpoints").insertOne({
        _id: new ObjectId(),
        leadId: lead1Id,
        enquiryId: lead1EnquiryLatestId,
        utm_source: "google",
        utm_medium: "cpc",
        utm_campaign: "wealth_2026",
        utm_content: "text_ad_headline_1",
        utm_term: "mutual fund investments",
        gclid: "Cj0KCQiA_test_gclid_12345",
        landingPath: "/",
        createdAt: new Date("2026-11-23T04:30:00.000Z"),
      });

      // Lead 2: Single-touch lead (Neha Sharma) - Attributed via Meta Ads (paid_social)
      const lead2Id = new ObjectId();
      const lead2EnquiryId = new ObjectId();

      await db.collection("leads").insertOne({
        _id: lead2Id,
        phone: "9123456789",
        name: "Neha Sharma",
        email: "neha@example.com",
        firstSeenAt: new Date("2026-11-23T04:00:00.000Z"),
        lastActiveAt: new Date("2026-11-23T04:00:00.000Z"),
        totalEnquiries: 1,
      });

      await db.collection("enquiries").insertOne({
        _id: lead2EnquiryId,
        leadId: lead2Id,
        idempotencyKey: "idem-lead2",
        payloadFingerprint: "fp-lead2",
        name: "Neha Sharma",
        phone: "9123456789",
        email: "neha@example.com",
        interest: "Retirement",
        consent: true,
        status: "received",
        createdAt: new Date("2026-11-23T04:00:00.000Z"),
      });

      await db.collection("campaign_touchpoints").insertOne({
        _id: new ObjectId(),
        leadId: lead2Id,
        enquiryId: lead2EnquiryId,
        utm_source: "meta",
        utm_medium: "paid_social",
        utm_campaign: "retirement_growth",
        utm_content: "video_story_creative",
        fbclid: "fb_click_token_987654",
        landingPath: "/plans",
        createdAt: new Date("2026-11-23T04:00:00.000Z"),
      });

      // Lead 3: Single-touch lead (Amit Patel) - Pure Direct / Organic
      const lead3Id = new ObjectId();
      const lead3EnquiryId = new ObjectId();

      await db.collection("leads").insertOne({
        _id: lead3Id,
        phone: "9988776655",
        name: "Amit Patel",
        email: "amit@example.com",
        firstSeenAt: new Date("2026-11-23T03:30:00.000Z"),
        lastActiveAt: new Date("2026-11-23T03:30:00.000Z"),
        totalEnquiries: 1,
      });

      await db.collection("enquiries").insertOne({
        _id: lead3EnquiryId,
        leadId: lead3Id,
        idempotencyKey: "idem-lead3",
        payloadFingerprint: "fp-lead3",
        name: "Amit Patel",
        phone: "9988776655",
        email: "amit@example.com",
        interest: "Education & family",
        consent: true,
        status: "received",
        createdAt: new Date("2026-11-23T03:30:00.000Z"),
      });
      // No campaign_touchpoint for Amit (Direct)
    } catch {
      isLocalMongoAvailable = false;
    }
  });

  afterAll(async () => {
    if (client && db) {
      await db.dropDatabase();
      await client.close();
    }
  });

  it("reconciles summary metrics perfectly (Attributed + Direct === Matching Enquiries)", async () => {
    if (!isLocalMongoAvailable || !db) {
      console.warn("Skipping integration test: Isolated test MongoDB not available");
      return;
    }

    const result = await getDashboardData(db, {
      range: "custom",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      sort: "newest",
      page: 1,
      limit: 25,
      attributionType: "all",
    });

    expect(result.summary.matchingContacts).toBe(3);
    expect(result.summary.matchingEnquiries).toBe(4);
    expect(result.summary.attributedEnquiries).toBe(2);
    expect(result.summary.directEnquiries).toBe(2);
    // Strict mathematical reconciliation assertion
    expect(result.summary.attributedEnquiries + result.summary.directEnquiries).toBe(
      result.summary.matchingEnquiries
    );
  });

  it("attributes multi-touch lead from latest matching enquiry", async () => {
    if (!isLocalMongoAvailable || !db) return;

    const result = await getDashboardData(db, {
      range: "custom",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      sort: "newest",
      page: 1,
      limit: 25,
      attributionType: "all",
    });

    // Vikram should be attributed because his latest enquiry on 2026-11-23 has a Google touchpoint
    const vikram = result.leads.find((l) => l.phone === "9876543210");
    expect(vikram).toBeDefined();
    expect(vikram?.isAttributed).toBe(true);
    expect(vikram?.latestMatchingEnquiry.interest).toBe("Grow your wealth");
    expect(vikram?.latestMatchingTouchpoint?.utm_source).toBe("google");
    expect(vikram?.latestMatchingTouchpoint?.utm_medium).toBe("cpc");
    expect(vikram?.latestMatchingTouchpoint?.utm_campaign).toBe("wealth_2026");
    expect(vikram?.latestMatchingTouchpoint?.gclid).toBe("Cj0KCQiA_test_gclid_12345");
  });

  it("extracts dynamic UTM filter facets from campaign_touchpoints", async () => {
    if (!isLocalMongoAvailable || !db) return;

    const facets = await getFilterFacets(
      db,
      new Date("2026-11-01T00:00:00.000Z"),
      new Date("2026-11-30T23:59:59.999Z")
    );

    expect(facets.sources).toContain("google");
    expect(facets.sources).toContain("meta");
    expect(facets.mediums).toContain("cpc");
    expect(facets.mediums).toContain("paid_social");
    expect(facets.campaigns).toContain("wealth_2026");
    expect(facets.campaigns).toContain("retirement_growth");
  });

  it("filters accurately by utm_source", async () => {
    if (!isLocalMongoAvailable || !db) return;

    const result = await getDashboardData(db, {
      range: "custom",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      sort: "newest",
      page: 1,
      limit: 25,
      attributionType: "all",
      utm_source: "google",
    });

    expect(result.leads.length).toBe(1);
    expect(result.leads[0].phone).toBe("9876543210");
    expect(result.leads[0].latestMatchingTouchpoint?.utm_source).toBe("google");
  });

  it("filters accurately by attributionType (attributed vs direct)", async () => {
    if (!isLocalMongoAvailable || !db) return;

    // Filter attributed only
    const attributedResult = await getDashboardData(db, {
      range: "custom",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      sort: "newest",
      page: 1,
      limit: 25,
      attributionType: "attributed",
    });
    expect(attributedResult.leads.length).toBe(2);
    expect(attributedResult.leads.every((l) => l.isAttributed)).toBe(true);

    // Filter direct only across Nov 1 - Nov 30:
    // Amit has a direct enquiry, and Vikram has an old direct enquiry on Nov 20
    const directMonthResult = await getDashboardData(db, {
      range: "custom",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      sort: "newest",
      page: 1,
      limit: 25,
      attributionType: "direct",
    });
    expect(directMonthResult.leads.length).toBe(2);
    expect(directMonthResult.leads.every((l) => !l.isAttributed)).toBe(true);

    // Filter direct only on 2026-11-23:
    // Only Amit submitted a direct enquiry on Nov 23 (Vikram's Nov 23 enquiry was attributed)
    const directNov23Result = await getDashboardData(db, {
      range: "custom",
      startDate: "2026-11-23",
      endDate: "2026-11-24",
      sort: "newest",
      page: 1,
      limit: 25,
      attributionType: "direct",
    });
    expect(directNov23Result.leads.length).toBe(1);
    expect(directNov23Result.leads[0].phone).toBe("9988776655");
    expect(directNov23Result.leads[0].isAttributed).toBe(false);
  });

  it("returns full chronological enquiry history and touchpoints in lead drawer query", async () => {
    if (!isLocalMongoAvailable || !db) return;

    const lead1 = await db.collection("leads").findOne({ phone: "9876543210" });
    expect(lead1).toBeDefined();

    const detail = await getLeadDetail(db, lead1!._id.toString());
    expect(detail).not.toBeNull();
    expect(detail?.contact.phone).toBe("9876543210");
    expect(detail?.history.length).toBe(2);

    // Newest enquiry first
    expect(detail?.history[0].enquiry.interest).toBe("Grow your wealth");
    expect(detail?.history[0].touchpoint?.utm_source).toBe("google");
    expect(detail?.history[0].touchpoint?.gclid).toBe("Cj0KCQiA_test_gclid_12345");

    // Old enquiry second, with null touchpoint
    expect(detail?.history[1].enquiry.interest).toBe("Your own home");
    expect(detail?.history[1].touchpoint).toBeNull();
  });

  it("exports rectangular CSV with all attribution fields accurately aligned", async () => {
    if (!isLocalMongoAvailable || !db) return;

    const result = await getDashboardData(db, {
      range: "custom",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      sort: "newest",
      page: 1,
      limit: 25,
      attributionType: "all",
    });

    const csv = generateLeadsCsv(result.leads);
    expect(csv.startsWith("\uFEFF")).toBe(true);

    const rows = csv.replace("\uFEFF", "").split("\r\n");
    expect(rows.length).toBe(4); // Header + 3 leads

    const header = rows[0];
    expect(header).toContain("Attribution Status");
    expect(header).toContain("UTM Source");
    expect(header).toContain("UTM Medium");
    expect(header).toContain("UTM Campaign");
    expect(header).toContain("Google Click ID (gclid)");
    expect(header).toContain("Meta Click ID (fbclid)");

    // Vikram row has google attribution and gclid
    const vikramRow = rows.find((r) => r.includes("9876543210"));
    expect(vikramRow).toBeDefined();
    expect(vikramRow).toContain('"Attributed"');
    expect(vikramRow).toContain('"google"');
    expect(vikramRow).toContain('"cpc"');
    expect(vikramRow).toContain('"wealth_2026"');
    expect(vikramRow).toContain('"Cj0KCQiA_test_gclid_12345"');

    // Neha row has meta attribution and fbclid
    const nehaRow = rows.find((r) => r.includes("9123456789"));
    expect(nehaRow).toBeDefined();
    expect(nehaRow).toContain('"Attributed"');
    expect(nehaRow).toContain('"meta"');
    expect(nehaRow).toContain('"paid_social"');
    expect(nehaRow).toContain('"retirement_growth"');
    expect(nehaRow).toContain('"fb_click_token_987654"');

    // Amit row has direct attribution and empty UTMs
    const amitRow = rows.find((r) => r.includes("9988776655"));
    expect(amitRow).toBeDefined();
    expect(amitRow).toContain('"Direct"');

    // Verify rectangular consistency across all rows
    const headerCols = header.split('","').length;
    rows.forEach((r) => {
      expect(r.split('","').length).toBe(headerCols);
    });
  });
});
