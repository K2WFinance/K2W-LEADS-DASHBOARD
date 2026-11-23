import { Db, ObjectId, Filter } from "mongodb";
import { ALLOWED_ATTRIBUTION_KEYS, ALLOWED_INTERESTS, MAX_CSV_EXPORT_LIMIT } from "./constants";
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
 * Type guard for genuine non-empty string values.
 */
export function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

/**
 * Checks if a campaign touchpoint document contains meaningful attribution
 * (including click-ID only records such as gclid or fbclid).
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
 * Executes the main lead queries using bounded aggregation and indexed lookups.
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
  const enquiryDateFilter: Filter<IEnquiryDoc> = {};
  if (dateBounds.start && dateBounds.end) {
    enquiryDateFilter.createdAt = {
      $gte: dateBounds.start,
      $lt: dateBounds.end,
    };
  }

  // 2. Goal Interest Filter
  if (isNonEmptyString(params.interest)) {
    enquiryDateFilter.interest = params.interest.trim();
  }

  // 3. Attribution Touchpoint Filtering (Same-touchpoint match requirement)
  let matchingEnquiryIdsForAttribution: ObjectId[] | null = null;
  const hasTouchpointFilter =
    isNonEmptyString(params.utm_source) ||
    isNonEmptyString(params.utm_medium) ||
    isNonEmptyString(params.utm_campaign) ||
    params.attributionType === "attributed" ||
    params.attributionType === "direct";

  if (hasTouchpointFilter) {
    const touchpointMatch: Record<string, unknown> = {};

    if (dateBounds.start && dateBounds.end) {
      touchpointMatch.createdAt = {
        $gte: dateBounds.start,
        $lt: dateBounds.end,
      };
    }

    if (isNonEmptyString(params.utm_source)) {
      touchpointMatch.utm_source = {
        $regex: new RegExp(`^${escapeRegex(params.utm_source.trim())}$`, "i"),
      };
    }
    if (isNonEmptyString(params.utm_medium)) {
      touchpointMatch.utm_medium = {
        $regex: new RegExp(`^${escapeRegex(params.utm_medium.trim())}$`, "i"),
      };
    }
    if (isNonEmptyString(params.utm_campaign)) {
      touchpointMatch.utm_campaign = {
        $regex: new RegExp(`^${escapeRegex(params.utm_campaign.trim())}$`, "i"),
      };
    }

    if (params.attributionType === "direct") {
      // Direct enquiries have no touchpoint or no non-empty attribution
      const attributedTouchpoints = await db
        .collection<ICampaignTouchpointDoc>("campaign_touchpoints")
        .find(
          {
            $or: ALLOWED_ATTRIBUTION_KEYS.map((k) => ({
              [k]: { $type: "string", $gt: "" },
            })),
          },
          { projection: { enquiryId: 1 } }
        )
        .toArray();
      const excludedEnquiryIds = attributedTouchpoints.map((t) => t.enquiryId);
      enquiryDateFilter._id = { $nin: excludedEnquiryIds };
    } else {
      // "attributed" or specific utm filters
      if (params.attributionType === "attributed" && !params.utm_source && !params.utm_medium && !params.utm_campaign) {
        touchpointMatch.$or = ALLOWED_ATTRIBUTION_KEYS.map((k) => ({
          [k]: { $type: "string", $gt: "" },
        }));
      }

      const matchingTouchpoints = await db
        .collection<ICampaignTouchpointDoc>("campaign_touchpoints")
        .find(touchpointMatch, { projection: { enquiryId: 1 } })
        .toArray();

      matchingEnquiryIdsForAttribution = matchingTouchpoints.map((t) => t.enquiryId);
      enquiryDateFilter._id = { $in: matchingEnquiryIdsForAttribution };
    }
  }

  // 4. Search filter across first-contact AND matching enquiry details
  let searchLeadIds: ObjectId[] | null = null;
  if (isNonEmptyString(params.search)) {
    const searchClean = params.search.trim();
    const searchReg = new RegExp(escapeRegex(searchClean), "i");

    // A. Match on enquiries collection
    const matchingEnquiriesFromSearch = await db
      .collection<IEnquiryDoc>("enquiries")
      .find(
        {
          $or: [
            { name: { $type: "string", $regex: searchReg } },
            { phone: { $type: "string", $regex: searchReg } },
            { email: { $type: "string", $regex: searchReg } },
          ],
        },
        { projection: { leadId: 1 } }
      )
      .toArray();

    // B. Match on leads collection
    const matchingLeadsFromSearch = await db
      .collection<ILeadDoc>("leads")
      .find(
        {
          $or: [
            { name: { $type: "string", $regex: searchReg } },
            { phone: { $type: "string", $regex: searchReg } },
            { email: { $type: "string", $regex: searchReg } },
          ],
        },
        { projection: { _id: 1 } }
      )
      .toArray();

    const leadIdSet = new Set<string>();
    matchingEnquiriesFromSearch.forEach((e) => leadIdSet.add(e.leadId.toString()));
    matchingLeadsFromSearch.forEach((l) => leadIdSet.add(l._id.toString()));

    searchLeadIds = Array.from(leadIdSet).map((id) => new ObjectId(id));

    // Constrain enquiry query to these lead IDs
    enquiryDateFilter.leadId = { $in: searchLeadIds };
  }

  // 5. Query matching enquiries
  const matchingEnquiries = await db
    .collection<IEnquiryDoc>("enquiries")
    .find(enquiryDateFilter, {
      projection: {
        _id: 1,
        leadId: 1,
        name: 1,
        phone: 1,
        email: 1,
        interest: 1,
        status: 1,
        createdAt: 1,
      },
    })
    .sort({ createdAt: params.sort === "oldest" ? 1 : -1, _id: 1 })
    .toArray();

  const totalMatchingEnquiries = matchingEnquiries.length;

  if (totalMatchingEnquiries === 0) {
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

  // 6. Fetch linked touchpoints for all matching enquiries to compute attribution and metrics
  const matchingEnquiryIds = matchingEnquiries.map((e) => e._id);
  const touchpoints = await db
    .collection<ICampaignTouchpointDoc>("campaign_touchpoints")
    .find(
      { enquiryId: { $in: matchingEnquiryIds } },
      {
        projection: {
          _id: 1,
          leadId: 1,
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

  const touchpointByEnquiryId = new Map<string, ICampaignTouchpointDoc>();
  touchpoints.forEach((tp) => {
    touchpointByEnquiryId.set(tp.enquiryId.toString(), tp);
  });

  // Calculate Attribution Metrics (Guaranteed Reconciliation)
  let attributedEnquiriesCount = 0;
  matchingEnquiries.forEach((enq) => {
    const tp = touchpointByEnquiryId.get(enq._id.toString());
    if (hasMeaningfulAttribution(tp)) {
      attributedEnquiriesCount++;
    }
  });
  const directEnquiriesCount = totalMatchingEnquiries - attributedEnquiriesCount;

  // 7. Group matching enquiries by leadId to populate 1 row per contact
  // Contacts are ordered by the timestamp of their latest matching enquiry
  const leadGroupingMap = new Map<
    string,
    {
      leadId: ObjectId;
      latestEnquiry: IEnquiryDoc;
      matchingCount: number;
    }
  >();

  // matchingEnquiries are already sorted by createdAt
  for (const enq of matchingEnquiries) {
    const leadKey = enq.leadId.toString();
    const existing = leadGroupingMap.get(leadKey);
    if (!existing) {
      leadGroupingMap.set(leadKey, {
        leadId: enq.leadId,
        latestEnquiry: enq,
        matchingCount: 1,
      });
    } else {
      existing.matchingCount += 1;
      // If sorting is newest first, the first one encountered is already latest
      // If sorting is oldest, the last one encountered is latest for display
      if (params.sort === "newest" && enq.createdAt > existing.latestEnquiry.createdAt) {
        existing.latestEnquiry = enq;
      } else if (params.sort === "oldest" && enq.createdAt > existing.latestEnquiry.createdAt) {
        existing.latestEnquiry = enq;
      }
    }
  }

  const groupedContacts = Array.from(leadGroupingMap.values());
  // Sort contacts by latest matching enquiry timestamp with deterministic _id tie-breaker
  groupedContacts.sort((a, b) => {
    const timeDiff =
      params.sort === "oldest"
        ? a.latestEnquiry.createdAt.getTime() - b.latestEnquiry.createdAt.getTime()
        : b.latestEnquiry.createdAt.getTime() - a.latestEnquiry.createdAt.getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.leadId.toString().localeCompare(b.leadId.toString());
  });

  const totalMatchingContacts = groupedContacts.length;

  // 8. Apply Pagination
  const skip = (params.page - 1) * params.limit;
  const paginatedContacts = groupedContacts.slice(skip, skip + params.limit);

  // 9. Fetch Contact (leads) documents for the paginated slice
  const paginatedLeadIds = paginatedContacts.map((c) => c.leadId);
  const leadsDocs = await db
    .collection<ILeadDoc>("leads")
    .find(
      { _id: { $in: paginatedLeadIds } },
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
    )
    .toArray();

  const leadsDocMap = new Map<string, ILeadDoc>();
  leadsDocs.forEach((doc) => leadsDocMap.set(doc._id.toString(), doc));

  // 10. Transform into LeadListItem DTOs
  const leads: LeadListItem[] = paginatedContacts.map((contact) => {
    const leadDoc = leadsDocMap.get(contact.leadId.toString());
    const enq = contact.latestEnquiry;
    const tp = touchpointByEnquiryId.get(enq._id.toString());
    const isAttributed = hasMeaningfulAttribution(tp);

    return {
      _id: contact.leadId.toString(),
      phone: leadDoc?.phone || enq.phone || "",
      firstSeenName: leadDoc?.name || enq.name || "",
      firstSeenEmail: leadDoc?.email || enq.email || "",
      firstSeenAt: leadDoc?.firstSeenAt ? leadDoc.firstSeenAt.toISOString() : enq.createdAt.toISOString(),
      lastActiveAt: leadDoc?.lastActiveAt ? leadDoc.lastActiveAt.toISOString() : enq.createdAt.toISOString(),
      totalEnquiries: leadDoc?.totalEnquiries || 1,
      matchingEnquiriesCount: contact.matchingCount,
      latestMatchingEnquiry: {
        id: enq._id.toString(),
        name: enq.name,
        email: enq.email,
        interest: enq.interest,
        status: enq.status,
        createdAt: enq.createdAt.toISOString(),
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

  const facets = await getFilterFacets(db, dateBounds.start, dateBounds.end);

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
 * Bounded facets query with limit 50 on distinct dynamic campaign strings.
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

  const [sources, mediums, campaigns] = await Promise.all([
    getTopValues(db, "campaign_touchpoints", "utm_source", dateMatch, 50),
    getTopValues(db, "campaign_touchpoints", "utm_medium", dateMatch, 50),
    getTopValues(db, "campaign_touchpoints", "utm_campaign", dateMatch, 50),
  ]);

  return {
    interests: [...ALLOWED_INTERESTS],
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
  try {
    const results = await db
      .collection(collectionName)
      .aggregate([
        {
          $match: {
            ...dateMatch,
            [field]: { $type: "string", $gt: "" },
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
  } catch {
    return [];
  }
}

/**
 * Fetches single lead details with paginated enquiry and touchpoint history.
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
          name: 1,
          phone: 1,
          email: 1,
          interest: 1,
          status: 1,
          createdAt: 1,
        },
      }
    )
    .sort({ createdAt: -1 })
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
        name: enq.name,
        phone: enq.phone,
        email: enq.email,
        interest: enq.interest,
        status: enq.status,
        createdAt: enq.createdAt.toISOString(),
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
            createdAt: tp.createdAt.toISOString(),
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
      firstSeenAt: contact.firstSeenAt.toISOString(),
      lastActiveAt: contact.lastActiveAt.toISOString(),
      totalEnquiries: contact.totalEnquiries,
    },
    history,
    totalEnquiries,
    page,
    totalPages: Math.max(1, Math.ceil(totalEnquiries / limit)),
  };
}
