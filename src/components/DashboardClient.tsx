"use client";

import React, { useState, useEffect, useRef } from "react";
import Header from "./Header";
import DateControls from "./DateControls";
import SummaryCards from "./SummaryCards";
import FilterBar from "./FilterBar";
import LeadTable from "./LeadTable";
import PaginationAndExport from "./PaginationAndExport";
import LeadDrawer from "./LeadDrawer";
import { DateRangePreset, PageLimit, DEFAULT_PAGE_LIMIT } from "@/lib/constants";
import {
  LeadListItem,
  SummaryMetrics,
  FilterFacets,
  LeadsApiResponse,
} from "@/types/dashboard";
import { formatIstDateTime } from "@/lib/timezone";
import styles from "./DashboardClient.module.css";

export default function DashboardClient() {
  // 1. Date filter state
  const [range, setRange] = useState<DateRangePreset>("today");
  const [startDate, setStartDate] = useState<string | undefined>(undefined);
  const [endDate, setEndDate] = useState<string | undefined>(undefined);

  // 2. Structured filter states
  const [search, setSearch] = useState("");
  const [interest, setInterest] = useState("");
  const [attributionType, setAttributionType] = useState<"all" | "attributed" | "direct">("all");
  const [utm_source, setUtmSource] = useState("");
  const [utm_medium, setUtmMedium] = useState("");
  const [utm_campaign, setUtmCampaign] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");

  // 3. Pagination state
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState<PageLimit>(DEFAULT_PAGE_LIMIT);

  // 4. Data states
  const [leads, setLeads] = useState<LeadListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<SummaryMetrics | null>(null);
  const [facets, setFacets] = useState<FilterFacets | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  // 5. Loading and status states
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [staleWarning, setStaleWarning] = useState<string | null>(null);

  // 6. Lead Detail Drawer state
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  // 7. Manual refresh trigger counter
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Sync loading state during render when query parameters change (React 19 pattern)
  const [prevQueryKey, setPrevQueryKey] = useState("");
  const currentQueryKey = `${range}|${startDate}|${endDate}|${search}|${interest}|${attributionType}|${utm_source}|${utm_medium}|${utm_campaign}|${sort}|${page}|${limit}|${refreshTrigger}`;

  if (prevQueryKey !== currentQueryKey) {
    setPrevQueryKey(currentQueryKey);
    setIsLoading(true);
    setStaleWarning(null);
  }

  // Ref to track lastUpdated without making it a fetch dependency (prevents fetch-effect loops)
  const lastUpdatedRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Canonical React 19 data fetching effect
  useEffect(() => {
    let ignore = false;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    async function loadData() {
      try {
        const queryParams = new URLSearchParams();
        queryParams.set("range", range);
        if (range === "custom" && startDate && endDate) {
          queryParams.set("startDate", startDate);
          queryParams.set("endDate", endDate);
        }
        if (search.trim()) queryParams.set("search", search.trim());
        if (interest) queryParams.set("interest", interest);
        if (attributionType !== "all") queryParams.set("attributionType", attributionType);
        if (utm_source) queryParams.set("utm_source", utm_source);
        if (utm_medium) queryParams.set("utm_medium", utm_medium);
        if (utm_campaign) queryParams.set("utm_campaign", utm_campaign);
        queryParams.set("sort", sort);
        queryParams.set("page", String(page));
        queryParams.set("limit", String(limit));

        const res = await fetch(`/api/leads?${queryParams.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });

        const json: LeadsApiResponse = await res.json();

        if (ignore) return;

        if (!res.ok || !json.success || !json.data) {
          throw new Error(json.error || "Failed to retrieve leads from server");
        }

        setLeads(json.data.leads);
        setTotal(json.data.total);
        setSummary(json.data.summary);
        setFacets(json.data.facets);
        setErrorMessage(null);

        const nowFormatted = formatIstDateTime(new Date());
        setLastUpdated(nowFormatted);
        lastUpdatedRef.current = nowFormatted;
      } catch (err: unknown) {
        if (ignore) return;
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
        if (lastUpdatedRef.current) {
          setStaleWarning(`Failed to refresh latest leads: ${msg}. Showing previously loaded results.`);
        } else {
          setErrorMessage(msg);
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void loadData();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [
    range,
    startDate,
    endDate,
    search,
    interest,
    attributionType,
    utm_source,
    utm_medium,
    utm_campaign,
    sort,
    page,
    limit,
    refreshTrigger,
  ]);

  // Handlers for Date Range changes
  const handleRangeChange = (
    newRange: DateRangePreset,
    start?: string,
    end?: string
  ) => {
    setRange(newRange);
    setStartDate(start);
    setEndDate(end);
    setPage(1);
  };

  const handleSearchChange = (newSearch: string) => {
    setSearch(newSearch);
    setPage(1);
  };

  const handleInterestChange = (newInterest: string) => {
    setInterest(newInterest);
    setPage(1);
  };

  const handleAttributionTypeChange = (newType: "all" | "attributed" | "direct") => {
    setAttributionType(newType);
    setPage(1);
  };

  const handleUtmSourceChange = (newSource: string) => {
    setUtmSource(newSource);
    setPage(1);
  };

  const handleUtmMediumChange = (newMedium: string) => {
    setUtmMedium(newMedium);
    setPage(1);
  };

  const handleUtmCampaignChange = (newCampaign: string) => {
    setUtmCampaign(newCampaign);
    setPage(1);
  };

  const handleSortChange = (newSort: "newest" | "oldest") => {
    setSort(newSort);
    setPage(1);
  };

  const handleClearFilters = () => {
    setSearch("");
    setInterest("");
    setAttributionType("all");
    setUtmSource("");
    setUtmMedium("");
    setUtmCampaign("");
    setSort("newest");
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    search.trim() ||
      interest ||
      attributionType !== "all" ||
      utm_source ||
      utm_medium ||
      utm_campaign ||
      sort !== "newest"
  );

  const buildExportUrl = () => {
    const params = new URLSearchParams();
    params.set("range", range);
    if (range === "custom" && startDate && endDate) {
      params.set("startDate", startDate);
      params.set("endDate", endDate);
    }
    if (search.trim()) params.set("search", search.trim());
    if (interest) params.set("interest", interest);
    if (attributionType !== "all") params.set("attributionType", attributionType);
    if (utm_source) params.set("utm_source", utm_source);
    if (utm_medium) params.set("utm_medium", utm_medium);
    if (utm_campaign) params.set("utm_campaign", utm_campaign);
    params.set("sort", sort);
    return `/api/leads/export?${params.toString()}`;
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="dashboard-container">
      {/* 1. Branded Header, Refresh, and Last Updated */}
      <Header
        lastUpdated={lastUpdated}
        onRefresh={() => setRefreshTrigger((c) => c + 1)}
        isLoading={isLoading}
      />

      {/* 2. Stale Data Notice */}
      {staleWarning && (
        <div className={styles.staleBanner} role="alert">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span>{staleWarning}</span>
        </div>
      )}

      {/* 3. Critical Error State */}
      {errorMessage && !lastUpdated && (
        <div className={styles.errorBanner} role="alert">
          <p>
            <strong>Error loading dashboard:</strong> {errorMessage}
          </p>
        </div>
      )}

      {/* 4. Time-Period Controls */}
      <DateControls
        range={range}
        startDate={startDate}
        endDate={endDate}
        onRangeChange={handleRangeChange}
      />

      {/* 5. Summary KPI Cards */}
      <SummaryCards summary={summary} isLoading={isLoading} />

      {/* 6. Search and Filters */}
      <FilterBar
        search={search}
        onSearchChange={handleSearchChange}
        interest={interest}
        onInterestChange={handleInterestChange}
        attributionType={attributionType}
        onAttributionTypeChange={handleAttributionTypeChange}
        utm_source={utm_source}
        onUtmSourceChange={handleUtmSourceChange}
        utm_medium={utm_medium}
        onUtmMediumChange={handleUtmMediumChange}
        utm_campaign={utm_campaign}
        onUtmCampaignChange={handleUtmCampaignChange}
        sort={sort}
        onSortChange={handleSortChange}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        facets={facets}
      />

      {/* 7. Compact Lead Table */}
      <LeadTable
        leads={leads}
        isLoading={isLoading}
        page={page}
        limit={limit}
        onSelectLead={(id) => setSelectedLeadId(id)}
        selectedLeadId={selectedLeadId}
      />

      {/* 8. Pagination and CSV Export */}
      <PaginationAndExport
        page={page}
        limit={limit}
        total={total}
        totalPages={totalPages}
        onPageChange={(p) => setPage(p)}
        onLimitChange={(l) => {
          setLimit(l);
          setPage(1);
        }}
        exportUrl={buildExportUrl()}
      />

      {/* 9. Accessible Lead Detail Drawer */}
      <LeadDrawer
        leadId={selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
      />
    </div>
  );
}
