import { Db, ObjectId, Filter } from "mongodb";
import {
  ALLOWED_ATTRIBUTION_KEYS,
  ALLOWED_INTERESTS,
  ALLOWED_CONSULTATION_TYPES,
  ALLOWED_CONTACT_METHODS,
  ALL_DISPLAYABLE_CONTACT_METHODS,
  ALLOWED_CALL_TIME_PREFERENCES,
  ALLOWED_PREFERRED_LANGUAGES,
  ALLOWED_SAVINGS_RANGES,
  NOT_RECORDED_SENTINEL,
} from "./constants";
import { getDateRangeBounds } from "./timezone";
import {
  LeadsQueryParams,
  LeadListItem,
  SummaryMetrics,
  FilterFacets,
  LeadDetailItem,
  ILeadDoc,
  IEnquiryDoc,
  ICampaignTouchpointDoc,
} from "@/types/dashboard";

/**
 * Escapes regex special characters to prevent regex injection attacks.
 */
export function escapeRegex(text: string): string {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
}

/**
 * Type guard for genuine non-empty and non-whitespace string values.
 */
export function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

/**
 * Checks if a campaign touchpoint document contains meaningful attribution
 * (including click-ID only records such as gclid or fbclid).
 * Strict: whitespace-only strings do NOT qualify as meaningful attribution.
 */
export function hasMeaningfulAttribution(
  doc: Partial<ICampaignTouchpointDoc> | null | undefined
): boolean {
  if (!doc) return false;
  for (const key of ALLOWED_ATTRIBUTION_KEYS) {
    const val = doc[key as keyof ICampaignTouchpointDoc];
    if (isNonEmptyString(val)) {
      return true;
    }
  }
  return false;
}

/**
 * Applies a strict same-enquiry field filter on the enquiries query.
 * Handles NOT_RECORDED_SENTINEL explicitly ($in [null, ""]) without
 * querying the literal display string. Case-insensitively matches free-text fields like city.
 */
function applyEnquiryFieldFilter(
  filterObj: Record<string, unknown>,
  fieldName: keyof IEnquiryDoc,
  paramVal: string | undefined
) {
  if (!isNonEmptyString(paramVal)) return;
  const trimmed = paramVal.trim();
  if (trimmed === NOT_RECORDED_SENTINEL) {
    filterObj[fieldName] = { $in: [null, ""] };
  } else if (fieldName === "city") {
    filterObj[fieldName] = {
      $regex: new RegExp(`^${escapeRegex(trimmed)}$`, "i"),
    };
  } else {
    filterObj[fieldName] = trimmed;
  }
}

/**
 * Executes the main lead queries using bounded MongoDB aggregation pipelines.
 * Enforces same-enquiry filter matching across date, goals, consultation preferences,
 * and touchpoint attribution. All filtering, grouping, metrics, sorting, and pagination
 * run entirely in MongoDB without unbounded in-memory arrays.
 */
export async function getDashboardData(
  db: Db,
  params: LeadsQueryParams
): Promise<{
  leads: LeadListItem[];
  total: number;
  summary: SummaryMetrics;
  facets: FilterFacets;
}> {
  // 1. Calculate strict Asia/Kolkata date boundaries on enquiries.createdAt
  const dateBounds = getDateRangeBounds(params.range, params.startDate, params.endDate);

  // 2. Disqualify contradictory queries upfront (e.g. direct + UTM campaign parameters)
  const hasUtmFilter =
    isNonEmptyString(params.utm_source) ||
    isNonEmptyString(params.utm_medium) ||
    isNonEmptyString(params.utm_campaign);

  if (params.attributionType === "direct" && hasUtmFilter) {
    const facets = await getFilterFacets(db, dateBounds.start, dateBounds.end);
    return {
      leads: [],
      total: 0,
      summary: {
        matchingContacts: 0,
        matchingEnquiries: 0,
        attributedEnquiries: 0,
        directEnquiries: 0,
      },
      facets,
    };
  }

  // 3. Build initial $match stage for enquiries collection
  const enquiryMatch: Record<string, unknown> = {};
  if (dateBounds.start && dateBounds.end) {
    enquiryMatch.createdAt = {
      $gte: dateBounds.start,
      $lt: dateBounds.end,
    };
  }

  applyEnquiryFieldFilter(enquiryMatch, "interest", params.interest);
  applyEnquiryFieldFilter(enquiryMatch, "consultationType", params.consultationType);
  applyEnquiryFieldFilter(enquiryMatch, "contactMethod", params.contactMethod);
  applyEnquiryFieldFilter(enquiryMatch, "callTimePreference", params.callTimePreference);
  applyEnquiryFieldFilter(enquiryMatch, "preferredLanguage", params.preferredLanguage);
  applyEnquiryFieldFilter(enquiryMatch, "city", params.city);
  applyEnquiryFieldFilter(enquiryMatch, "savingsRange", params.savingsRange);

  // 4. Construct aggregation pipeline starting on enquiries
  const pipeline: any[] = [
    { $match: enquiryMatch },
    // Lookup associated contact from leads collection
    {
      $lookup: {
        from: "leads",
        localField: "leadId",
        foreignField: "_id",
        as: "contact",
      },
    },
    {
      $addFields: {
        contactDoc: { $arrayElemAt: ["$contact", 0] },
      },
    },
  ];

  // 5. Complete server-side search across first-contact and matching enquiry details (no truncation!)
  if (isNonEmptyString(params.search)) {
    const searchClean = params.search.trim();
    const searchReg = new RegExp(escapeRegex(searchClean), "i");
    pipeline.push({
      $match: {
        $or: [
          { name: { $regex: searchReg } },
          { phone: { $regex: searchReg } },
          { email: { $regex: searchReg } },
          { "contactDoc.name": { $regex: searchReg } },
          { "contactDoc.phone": { $regex: searchReg } },
          { "contactDoc.email": { $regex: searchReg } },
        ],
      },
    });
  }

  // 6. Lookup campaign touchpoint for this enquiry
  pipeline.push(
    {
      $lookup: {
        from: "campaign_touchpoints",
        localField: "_id",
        foreignField: "enquiryId",
        as: "touchpoint",
      },
    },
    {
      $addFields: {
        touchpointDoc: { $arrayElemAt: ["$touchpoint", 0] },
      },
    },
    {
      // Consistent meaningful attribution predicate: requires non-empty, non-whitespace string
      $addFields: {
        isAttributed: {
          $or: ALLOWED_ATTRIBUTION_KEYS.map((key) => ({
            $regexMatch: {
              input: { $ifNull: [`$touchpointDoc.${key}`, ""] },
              regex: "\\S",
            },
          })),
        },
      },
    }
  );

  // 7. Attribution & UTM Filtering (Strict same-touchpoint filtering)
  if (params.attributionType === "attributed") {
    pipeline.push({ $match: { isAttributed: true } });
  } else if (params.attributionType === "direct") {
    pipeline.push({ $match: { isAttributed: false } });
  }

  if (isNonEmptyString(params.utm_source)) {
    pipeline.push({
      $match: {
        "touchpointDoc.utm_source": {
          $regex: new RegExp(`^${escapeRegex(params.utm_source.trim())}$`, "i"),
        },
      },
    });
  }
  if (isNonEmptyString(params.utm_medium)) {
    pipeline.push({
      $match: {
        "touchpointDoc.utm_medium": {
          $regex: new RegExp(`^${escapeRegex(params.utm_medium.trim())}$`, "i"),
        },
      },
    });
  }
  if (isNonEmptyString(params.utm_campaign)) {
    pipeline.push({
      $match: {
        "touchpointDoc.utm_campaign": {
          $regex: new RegExp(`^${escapeRegex(params.utm_campaign.trim())}$`, "i"),
        },
      },
    });
  }

  // 8. Stream sort latest-first with deterministic _id tie-breaker
  // Ensures representative enquiry per contact is ALWAYS the latest matching enquiry
  pipeline.push({
    $sort: { createdAt: -1, _id: -1 },
  });

  // 9. Group by leadId (Phone-grouped contact)
  pipeline.push({
    $group: {
      _id: "$leadId",
      matchingEnquiriesCount: { $sum: 1 },
      attributedEnquiriesCount: {
        $sum: { $cond: ["$isAttributed", 1, 0] },
      },
      latestEnquiry: { $first: "$$ROOT" },
    },
  });

  // 10. Outer sort & pagination:
  // "Oldest" reverses the ordering of the representative contacts, keeping each contact's
  // representative enquiry as its latest matching one.
  const outerSort: Record<string, 1 | -1> =
    params.sort === "oldest"
      ? { "latestEnquiry.createdAt": 1, _id: 1 }
      : { "latestEnquiry.createdAt": -1, _id: -1 };

  const page = Math.max(1, params.page);
  const limit = Math.max(1, params.limit);
  const skip = (page - 1) * limit;

  pipeline.push({
    $facet: {
      metadata: [
        {
          $group: {
            _id: null,
            matchingContacts: { $sum: 1 },
            matchingEnquiries: { $sum: "$matchingEnquiriesCount" },
            attributedEnquiries: { $sum: "$attributedEnquiriesCount" },
          },
        },
      ],
      data: [{ $sort: outerSort }, { $skip: skip }, { $limit: limit }],
    },
  });

  // 11. Run bounded aggregation and facets query concurrently
  const [[aggregationResult], facets] = await Promise.all([
    db.collection("enquiries").aggregate(pipeline).toArray(),
    getFilterFacets(db, dateBounds.start, dateBounds.end),
  ]);

  const metadata = aggregationResult?.metadata?.[0];
  const totalMatchingContacts = metadata?.matchingContacts ?? 0;
  const totalMatchingEnquiries = metadata?.matchingEnquiries ?? 0;
  const attributedEnquiriesCount = metadata?.attributedEnquiries ?? 0;
  const directEnquiriesCount = totalMatchingEnquiries - attributedEnquiriesCount;

  const rawData: any[] = aggregationResult?.data ?? [];

  // 12. Assemble LeadListItem objects
  const leads: LeadListItem[] = rawData.map((item) => {
    const enq = item.latestEnquiry;
    const contactDoc = enq?.contactDoc;
    const tp = enq?.touchpointDoc;
    const isAttributed = Boolean(enq?.isAttributed);

    return {
      _id: item._id.toString(),
      phone: contactDoc?.phone || enq?.phone || "",
      firstSeenName: contactDoc?.name || enq?.name || "",
      firstSeenEmail: contactDoc?.email || enq?.email || "",
      firstSeenAt: contactDoc?.firstSeenAt
        ? new Date(contactDoc.firstSeenAt).toISOString()
        : enq?.createdAt
        ? new Date(enq.createdAt).toISOString()
        : new Date().toISOString(),
      lastActiveAt: contactDoc?.lastActiveAt
        ? new Date(contactDoc.lastActiveAt).toISOString()
        : enq?.createdAt
        ? new Date(enq.createdAt).toISOString()
        : new Date().toISOString(),
      totalEnquiries: contactDoc?.totalEnquiries || item.matchingEnquiriesCount || 1,
      matchingEnquiriesCount: item.matchingEnquiriesCount,
      latestMatchingEnquiry: {
        id: enq._id.toString(),
        schemaVersion:
          typeof enq.schemaVersion === "number" ? enq.schemaVersion : undefined,
        name: enq.name,
        phone: enq.phone,
        email: enq.email,
        interest: enq.interest,
        consultationType:
          typeof enq.consultationType === "string" ? enq.consultationType : null,
        contactMethod:
          typeof enq.contactMethod === "string" ? enq.contactMethod : null,
        callTimePreference:
          typeof enq.callTimePreference === "string"
            ? enq.callTimePreference
            : null,
        preferredLanguage:
          typeof enq.preferredLanguage === "string"
            ? enq.preferredLanguage
            : null,
        city: typeof enq.city === "string" ? enq.city : null,
        savingsRange:
          typeof enq.savingsRange === "string" ? enq.savingsRange : null,
        consent: typeof enq.consent === "boolean" ? enq.consent : undefined,
        status: enq.status,
        createdAt:
          enq.createdAt instanceof Date
            ? enq.createdAt.toISOString()
            : String(enq.createdAt),
      },
      latestMatchingTouchpoint: tp
        ? {
            utm_source: tp.utm_source,
            utm_medium: tp.utm_medium,
            utm_campaign: tp.utm_campaign,
            utm_content: tp.utm_content,
            utm_term: tp.utm_term,
            gclid: tp.gclid,
            fbclid: tp.fbclid,
          }
        : null,
      isAttributed,
    };
  });

  return {
    leads,
    total: totalMatchingContacts,
    summary: {
      matchingContacts: totalMatchingContacts,
      matchingEnquiries: totalMatchingEnquiries,
      attributedEnquiries: attributedEnquiriesCount,
      directEnquiries: directEnquiriesCount,
    },
    facets,
  };
}

/**
 * Bounded facets query with limit 50 on distinct dynamic strings (cities, UTM tags).
 * Condition 3: Includes "In person" in contactMethods if historical records contain it.
 * Condition 8: Does NOT swallow database errors into empty arrays; allows honest failure.
 */
export async function getFilterFacets(
  db: Db,
  startDate: Date | null,
  endDate: Date | null
): Promise<FilterFacets> {
  const dateMatch: Record<string, unknown> = {};
  if (startDate && endDate) {
    dateMatch.createdAt = { $gte: startDate, $lt: endDate };
  }

  // Check if historical "In person" records exist (unswallowed count)
  const inPersonCount = await db
    .collection("enquiries")
    .countDocuments({ contactMethod: "In person" });
  const hasHistoricalInPerson = inPersonCount > 0;

  const [cities, sources, mediums, campaigns] = await Promise.all([
    getTopValues(db, "enquiries", "city", dateMatch, 50),
    getTopValues(db, "campaign_touchpoints", "utm_source", dateMatch, 50),
    getTopValues(db, "campaign_touchpoints", "utm_medium", dateMatch, 50),
    getTopValues(db, "campaign_touchpoints", "utm_campaign", dateMatch, 50),
  ]);

  const contactMethods = hasHistoricalInPerson
    ? [...ALL_DISPLAYABLE_CONTACT_METHODS]
    : [...ALLOWED_CONTACT_METHODS];

  return {
    interests: [...ALLOWED_INTERESTS],
    consultationTypes: [...ALLOWED_CONSULTATION_TYPES],
    contactMethods,
    callTimePreferences: [...ALLOWED_CALL_TIME_PREFERENCES],
    languages: [...ALLOWED_PREFERRED_LANGUAGES],
    savingsRanges: [...ALLOWED_SAVINGS_RANGES],
    cities,
    sources,
    mediums,
    campaigns,
  };
}

async function getTopValues(
  db: Db,
  collectionName: string,
  field: string,
  dateMatch: Record<string, unknown>,
  limit: number
): Promise<string[]> {
  const results = await db
    .collection(collectionName)
    .aggregate([
      {
        $match: {
          ...dateMatch,
          [field]: { $type: "string", $regex: /\S/ },
        },
      },
      {
        $group: {
          _id: `$${field}`,
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      { $limit: limit },
    ])
    .toArray();

  return results
    .map((r) => r._id)
    .filter((val): val is string => typeof val === "string" && val.trim().length > 0);
}

/**
 * Fetches single lead details with paginated enquiry and touchpoint history.
 * Preserves exact submitted name, phone, email, and consultation preferences
 * for each individual enquiry.
 */
export async function getLeadDetail(
  db: Db,
  leadIdStr: string,
  page: number = 1,
  limit: number = 20
): Promise<LeadDetailItem | null> {
  if (!/^[0-9a-fA-F]{24}$/.test(leadIdStr)) {
    return null;
  }

  const leadId = new ObjectId(leadIdStr);

  const contact = await db.collection<ILeadDoc>("leads").findOne(
    { _id: leadId },
    {
      projection: {
        _id: 1,
        phone: 1,
        name: 1,
        email: 1,
        firstSeenAt: 1,
        lastActiveAt: 1,
        totalEnquiries: 1,
      },
    }
  );

  if (!contact) {
    return null;
  }

  const totalEnquiries = await db
    .collection("enquiries")
    .countDocuments({ leadId });

  const skip = (page - 1) * limit;

  const enquiries = await db
    .collection<IEnquiryDoc>("enquiries")
    .find(
      { leadId },
      {
        projection: {
          _id: 1,
          schemaVersion: 1,
          name: 1,
          phone: 1,
          email: 1,
          interest: 1,
          consultationType: 1,
          contactMethod: 1,
          callTimePreference: 1,
          preferredLanguage: 1,
          city: 1,
          savingsRange: 1,
          consent: 1,
          status: 1,
          createdAt: 1,
        },
      }
    )
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit)
    .toArray();

  const enquiryIds = enquiries.map((e) => e._id);
  const touchpoints = await db
    .collection<ICampaignTouchpointDoc>("campaign_touchpoints")
    .find(
      { enquiryId: { $in: enquiryIds } },
      {
        projection: {
          _id: 1,
          enquiryId: 1,
          utm_source: 1,
          utm_medium: 1,
          utm_campaign: 1,
          utm_content: 1,
          utm_term: 1,
          gclid: 1,
          fbclid: 1,
          landingPath: 1,
          createdAt: 1,
        },
      }
    )
    .toArray();

  const tpByEnquiryId = new Map<string, ICampaignTouchpointDoc>();
  touchpoints.forEach((tp) => tpByEnquiryId.set(tp.enquiryId.toString(), tp));

  const history = enquiries.map((enq) => {
    const tp = tpByEnquiryId.get(enq._id.toString());
    return {
      enquiry: {
        _id: enq._id.toString(),
        schemaVersion:
          typeof enq.schemaVersion === "number" ? enq.schemaVersion : undefined,
        name: enq.name,
        phone: enq.phone,
        email: enq.email,
        interest: enq.interest,
        consultationType:
          typeof enq.consultationType === "string" ? enq.consultationType : null,
        contactMethod:
          typeof enq.contactMethod === "string" ? enq.contactMethod : null,
        callTimePreference:
          typeof enq.callTimePreference === "string"
            ? enq.callTimePreference
            : null,
        preferredLanguage:
          typeof enq.preferredLanguage === "string"
            ? enq.preferredLanguage
            : null,
        city: typeof enq.city === "string" ? enq.city : null,
        savingsRange:
          typeof enq.savingsRange === "string" ? enq.savingsRange : null,
        consent: typeof enq.consent === "boolean" ? enq.consent : undefined,
        status: enq.status,
        createdAt:
          enq.createdAt instanceof Date
            ? enq.createdAt.toISOString()
            : String(enq.createdAt),
      },
      touchpoint: tp
        ? {
            utm_source: tp.utm_source,
            utm_medium: tp.utm_medium,
            utm_campaign: tp.utm_campaign,
            utm_content: tp.utm_content,
            utm_term: tp.utm_term,
            gclid: tp.gclid,
            fbclid: tp.fbclid,
            landingPath: tp.landingPath,
            createdAt:
              tp.createdAt instanceof Date
                ? tp.createdAt.toISOString()
                : String(tp.createdAt),
          }
        : null,
    };
  });

  return {
    contact: {
      _id: contact._id.toString(),
      phone: contact.phone,
      name: contact.name,
      email: contact.email,
      firstSeenAt:
        contact.firstSeenAt instanceof Date
          ? contact.firstSeenAt.toISOString()
          : String(contact.firstSeenAt),
      lastActiveAt:
        contact.lastActiveAt instanceof Date
          ? contact.lastActiveAt.toISOString()
          : String(contact.lastActiveAt),
      totalEnquiries: contact.totalEnquiries,
    },
    history,
    totalEnquiries,
    page,
    totalPages: Math.max(1, Math.ceil(totalEnquiries / limit)),
  };
}
