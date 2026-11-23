"use client";

import React, { useState, useEffect } from "react";
import { FilterFacets } from "@/types/dashboard";
import styles from "./FilterBar.module.css";

interface FilterBarProps {
  search: string;
  onSearchChange: (search: string) => void;
  interest: string;
  onInterestChange: (interest: string) => void;
  attributionType: "all" | "attributed" | "direct";
  onAttributionTypeChange: (type: "all" | "attributed" | "direct") => void;
  utm_source: string;
  onUtmSourceChange: (source: string) => void;
  utm_medium: string;
  onUtmMediumChange: (medium: string) => void;
  utm_campaign: string;
  onUtmCampaignChange: (campaign: string) => void;
  sort: "newest" | "oldest";
  onSortChange: (sort: "newest" | "oldest") => void;
  onClearFilters: () => void;
  hasActiveFilters: boolean;
  facets: FilterFacets | null;
}

export default function FilterBar({
  search,
  onSearchChange,
  interest,
  onInterestChange,
  attributionType,
  onAttributionTypeChange,
  utm_source,
  onUtmSourceChange,
  utm_medium,
  onUtmMediumChange,
  utm_campaign,
  onUtmCampaignChange,
  sort,
  onSortChange,
  onClearFilters,
  hasActiveFilters,
  facets,
}: FilterBarProps) {
  // Local input state for 300ms debouncing
  const [localSearch, setLocalSearch] = useState(search);
  const [prevSearch, setPrevSearch] = useState(search);

  // Sync state during render when prop changes (React 19 recommended pattern)
  if (prevSearch !== search) {
    setPrevSearch(search);
    setLocalSearch(search);
  }

  useEffect(() => {
    const handler = setTimeout(() => {
      if (localSearch !== search) {
        onSearchChange(localSearch);
      }
    }, 300);

    return () => clearTimeout(handler);
  }, [localSearch, search, onSearchChange]);

  return (
    <section className={styles.container} aria-label="Search and filter controls">
      {/* Debounced Search Row */}
      <div className={styles.searchRow}>
        <div className={styles.searchInputWrapper}>
          <svg
            className={styles.searchIcon}
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search contacts and submissions by name, phone, or email..."
            className={styles.searchInput}
            aria-label="Search leads"
          />
        </div>
      </div>

      {/* Structured Filters Grid */}
      <div className={styles.filtersGrid}>
        {/* Goal Interest */}
        <div className={styles.filterGroup}>
          <label htmlFor="filter-interest" className={styles.filterLabel}>
            Goal Interest
          </label>
          <select
            id="filter-interest"
            value={interest}
            onChange={(e) => onInterestChange(e.target.value)}
            className={styles.select}
          >
            <option value="">All Goals ({facets?.interests.length || 16})</option>
            {facets?.interests.map((goal) => (
              <option key={goal} value={goal}>
                {goal}
              </option>
            ))}
          </select>
        </div>

        {/* Attribution Type */}
        <div className={styles.filterGroup}>
          <label htmlFor="filter-attribution" className={styles.filterLabel}>
            Attribution
          </label>
          <select
            id="filter-attribution"
            value={attributionType}
            onChange={(e) =>
              onAttributionTypeChange(e.target.value as "all" | "attributed" | "direct")
            }
            className={styles.select}
          >
            <option value="all">All Traffic</option>
            <option value="attributed">Attributed Only</option>
            <option value="direct">Direct Only</option>
          </select>
        </div>

        {/* UTM Source */}
        <div className={styles.filterGroup}>
          <label htmlFor="filter-utm-source" className={styles.filterLabel}>
            UTM Source
          </label>
          <select
            id="filter-utm-source"
            value={utm_source}
            onChange={(e) => onUtmSourceChange(e.target.value)}
            className={styles.select}
          >
            <option value="">All Sources</option>
            {facets?.sources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
        </div>

        {/* UTM Medium */}
        <div className={styles.filterGroup}>
          <label htmlFor="filter-utm-medium" className={styles.filterLabel}>
            UTM Medium
          </label>
          <select
            id="filter-utm-medium"
            value={utm_medium}
            onChange={(e) => onUtmMediumChange(e.target.value)}
            className={styles.select}
          >
            <option value="">All Mediums</option>
            {facets?.mediums.map((med) => (
              <option key={med} value={med}>
                {med}
              </option>
            ))}
          </select>
        </div>

        {/* Sort */}
        <div className={styles.filterGroup}>
          <label htmlFor="filter-sort" className={styles.filterLabel}>
            Sort Order
          </label>
          <select
            id="filter-sort"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as "newest" | "oldest")}
            className={styles.select}
          >
            <option value="newest">Newest Activity</option>
            <option value="oldest">Oldest Activity</option>
          </select>
        </div>

        {/* Clear Filters */}
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} style={{ visibility: "hidden" }}>
            Action
          </label>
          <button
            type="button"
            onClick={onClearFilters}
            disabled={!hasActiveFilters}
            className={styles.clearButton}
          >
            Clear Filters
          </button>
        </div>
      </div>
    </section>
  );
}
