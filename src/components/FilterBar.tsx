"use client";

import React, { useState, useEffect } from "react";
import { FilterFacets } from "@/types/dashboard";
import { NOT_RECORDED_SENTINEL } from "@/lib/constants";
import styles from "./FilterBar.module.css";

interface FilterBarProps {
  search: string;
  onSearchChange: (search: string) => void;
  interest: string;
  onInterestChange: (interest: string) => void;
  consultationType: string;
  onConsultationTypeChange: (type: string) => void;
  contactMethod: string;
  onContactMethodChange: (method: string) => void;
  attributionType: "all" | "attributed" | "direct";
  onAttributionTypeChange: (type: "all" | "attributed" | "direct") => void;
  callTimePreference: string;
  onCallTimePreferenceChange: (time: string) => void;
  preferredLanguage: string;
  onPreferredLanguageChange: (lang: string) => void;
  city: string;
  onCityChange: (city: string) => void;
  savingsRange: string;
  onSavingsRangeChange: (range: string) => void;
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
  consultationType,
  onConsultationTypeChange,
  contactMethod,
  onContactMethodChange,
  attributionType,
  onAttributionTypeChange,
  callTimePreference,
  onCallTimePreferenceChange,
  preferredLanguage,
  onPreferredLanguageChange,
  city,
  onCityChange,
  savingsRange,
  onSavingsRangeChange,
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
  // Local search state for 300ms debouncing
  const [localSearch, setLocalSearch] = useState(search);
  const [prevSearch, setPrevSearch] = useState(search);

  // Collapsible advanced filters state
  const [showAdvanced, setShowAdvanced] = useState(false);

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

  // Calculate active advanced filters count
  const activeAdvancedCount = [
    callTimePreference,
    preferredLanguage,
    city,
    savingsRange,
    utm_source,
    utm_medium,
    utm_campaign,
  ].filter(Boolean).length;

  return (
    <section className={styles.container} aria-label="Search and filter controls">
      {/* Search and Quick Action Toolbar */}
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

        {/* Toggle Advanced Filters Button */}
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          className={`${styles.advancedToggle} ${
            showAdvanced || activeAdvancedCount > 0 ? styles.advancedToggleActive : ""
          }`}
          aria-expanded={showAdvanced}
          aria-controls="advanced-filters-panel"
        >
          <span>{showAdvanced ? "Hide Advanced" : "Advanced Filters"}</span>
          {activeAdvancedCount > 0 && (
            <span className={styles.filterBadge}>{activeAdvancedCount}</span>
          )}
        </button>

        {/* Clear Filters Button */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className={styles.clearButton}
            aria-label="Clear all applied filters"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Primary Structured Filters Grid */}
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
            <option value={NOT_RECORDED_SENTINEL}>Not recorded</option>
          </select>
        </div>

        {/* Consultation Type */}
        <div className={styles.filterGroup}>
          <label htmlFor="filter-consultation-type" className={styles.filterLabel}>
            Consultation Type
          </label>
          <select
            id="filter-consultation-type"
            value={consultationType}
            onChange={(e) => onConsultationTypeChange(e.target.value)}
            className={styles.select}
          >
            <option value="">All Types</option>
            {facets?.consultationTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
            <option value={NOT_RECORDED_SENTINEL}>Not recorded (Legacy)</option>
          </select>
        </div>

        {/* Contact Method */}
        <div className={styles.filterGroup}>
          <label htmlFor="filter-contact-method" className={styles.filterLabel}>
            Contact Method
          </label>
          <select
            id="filter-contact-method"
            value={contactMethod}
            onChange={(e) => onContactMethodChange(e.target.value)}
            className={styles.select}
          >
            <option value="">All Methods</option>
            {facets?.contactMethods.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
            <option value={NOT_RECORDED_SENTINEL}>Not recorded (Legacy)</option>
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

        {/* Sort Direction */}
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
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>
      </div>

      {/* Collapsible Advanced Filters Section */}
      {showAdvanced && (
        <div
          id="advanced-filters-panel"
          className={styles.advancedPanel}
          role="region"
          aria-label="Advanced Filters"
        >
          <div className={styles.advancedGrid}>
            {/* Preferred Language */}
            <div className={styles.filterGroup}>
              <label htmlFor="filter-language" className={styles.filterLabel}>
                Preferred Language
              </label>
              <select
                id="filter-language"
                value={preferredLanguage}
                onChange={(e) => onPreferredLanguageChange(e.target.value)}
                className={styles.select}
              >
                <option value="">All Languages</option>
                {facets?.languages.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
                <option value={NOT_RECORDED_SENTINEL}>Not recorded</option>
              </select>
            </div>

            {/* Monthly Savings Range */}
            <div className={styles.filterGroup}>
              <label htmlFor="filter-savings-range" className={styles.filterLabel}>
                Monthly Savings Range
              </label>
              <select
                id="filter-savings-range"
                value={savingsRange}
                onChange={(e) => onSavingsRangeChange(e.target.value)}
                className={styles.select}
              >
                <option value="">All Ranges</option>
                {facets?.savingsRanges.map((range) => (
                  <option key={range} value={range}>
                    {range}
                  </option>
                ))}
                <option value={NOT_RECORDED_SENTINEL}>Not recorded / Not provided</option>
              </select>
            </div>

            {/* Best Time to Call */}
            <div className={styles.filterGroup}>
              <label htmlFor="filter-call-time" className={styles.filterLabel}>
                Best Time to Call
              </label>
              <select
                id="filter-call-time"
                value={callTimePreference}
                onChange={(e) => onCallTimePreferenceChange(e.target.value)}
                className={styles.select}
              >
                <option value="">All Time Slots</option>
                {facets?.callTimePreferences.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
                <option value={NOT_RECORDED_SENTINEL}>Not recorded</option>
              </select>
            </div>

            {/* City (Bounded Dynamic Facet + Preserved Selected Value) */}
            <div className={styles.filterGroup}>
              <label htmlFor="filter-city" className={styles.filterLabel}>
                City
              </label>
              <select
                id="filter-city"
                value={city}
                onChange={(e) => onCityChange(e.target.value)}
                className={styles.select}
              >
                <option value="">All Cities</option>
                {city &&
                  city !== NOT_RECORDED_SENTINEL &&
                  !facets?.cities.includes(city) && (
                    <option value={city}>{city} (Selected)</option>
                  )}
                {facets?.cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value={NOT_RECORDED_SENTINEL}>Not recorded / Not provided</option>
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
                {utm_source && !facets?.sources.includes(utm_source) && (
                  <option value={utm_source}>{utm_source} (Selected)</option>
                )}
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
                {utm_medium && !facets?.mediums.includes(utm_medium) && (
                  <option value={utm_medium}>{utm_medium} (Selected)</option>
                )}
                {facets?.mediums.map((med) => (
                  <option key={med} value={med}>
                    {med}
                  </option>
                ))}
              </select>
            </div>

            {/* UTM Campaign */}
            <div className={styles.filterGroup}>
              <label htmlFor="filter-utm-campaign" className={styles.filterLabel}>
                UTM Campaign
              </label>
              <select
                id="filter-utm-campaign"
                value={utm_campaign}
                onChange={(e) => onUtmCampaignChange(e.target.value)}
                className={styles.select}
              >
                <option value="">All Campaigns</option>
                {utm_campaign && !facets?.campaigns.includes(utm_campaign) && (
                  <option value={utm_campaign}>{utm_campaign} (Selected)</option>
                )}
                {facets?.campaigns.map((camp) => (
                  <option key={camp} value={camp}>
                    {camp}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
