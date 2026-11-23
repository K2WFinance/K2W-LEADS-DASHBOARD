import { ObjectId } from "mongodb";
import { DateRangePreset, PageLimit, GoalInterest } from "@/lib/constants";

// 1. Raw Database Document Interfaces
export interface ILeadDoc {
  _id: ObjectId;
  phone: string;
  name: string;
  email: string;
  firstSeenAt: Date;
  lastActiveAt: Date;
  totalEnquiries: number;
}

export interface IEnquiryDoc {
  _id: ObjectId;
  leadId: ObjectId;
  idempotencyKey?: string;
  payloadFingerprint?: string;
  name: string;
  phone: string;
  email: string;
  interest: GoalInterest | string;
  consent: boolean;
  status: string;
  createdAt: Date;
}

export interface ICampaignTouchpointDoc {
  _id: ObjectId;
  leadId: ObjectId;
  enquiryId: ObjectId;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  gclid?: string;
  fbclid?: string;
  landingPath?: string;
  createdAt: Date;
}

// 2. Transformed DTOs for Client & APIs
export interface LeadListItem {
  _id: string;
  phone: string;
  firstSeenName: string;
  firstSeenEmail: string;
  firstSeenAt: string;
  lastActiveAt: string;
  totalEnquiries: number;
  matchingEnquiriesCount: number;
  latestMatchingEnquiry: {
    id: string;
    name: string;
    email: string;
    interest: string;
    status: string;
    createdAt: string;
  };
  latestMatchingTouchpoint?: {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_content?: string;
    utm_term?: string;
    gclid?: string;
    fbclid?: string;
  } | null;
  isAttributed: boolean;
}

export interface SummaryMetrics {
  matchingContacts: number;
  matchingEnquiries: number;
  attributedEnquiries: number;
  directEnquiries: number;
}

export interface FilterFacets {
  interests: string[];
  sources: string[];
  mediums: string[];
  campaigns: string[];
}

export interface LeadsQueryParams {
  range: DateRangePreset;
  startDate?: string;
  endDate?: string;
  search?: string;
  interest?: string;
  attributionType?: "all" | "attributed" | "direct";
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  sort: "newest" | "oldest";
  page: number;
  limit: number;
}

export interface LeadsApiResponse {
  success: boolean;
  data?: {
    leads: LeadListItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    summary: SummaryMetrics;
    facets: FilterFacets;
    serverTimeIST: string;
  };
  error?: string;
}

export interface LeadDetailItem {
  contact: {
    _id: string;
    phone: string;
    name: string;
    email: string;
    firstSeenAt: string;
    lastActiveAt: string;
    totalEnquiries: number;
  };
  history: Array<{
    enquiry: {
      _id: string;
      name: string;
      phone: string;
      email: string;
      interest: string;
      status: string;
      createdAt: string;
    };
    touchpoint?: {
      utm_source?: string;
      utm_medium?: string;
      utm_campaign?: string;
      utm_content?: string;
      utm_term?: string;
      gclid?: string;
      fbclid?: string;
      landingPath?: string;
      createdAt: string;
    } | null;
  }>;
  totalEnquiries: number;
  page: number;
  totalPages: number;
}

export interface LeadDetailApiResponse {
  success: boolean;
  data?: LeadDetailItem;
  error?: string;
}
