"use client";

import React, { useState } from "react";
import { PageLimit, PAGE_LIMIT_OPTIONS, MAX_CSV_EXPORT_LIMIT } from "@/lib/constants";
import styles from "./PaginationAndExport.module.css";

interface PaginationAndExportProps {
  page: number;
  limit: PageLimit;
  total: number;
  totalPages: number;
  onPageChange: (newPage: number) => void;
  onLimitChange: (newLimit: PageLimit) => void;
  exportUrl: string;
}

export default function PaginationAndExport({
  page,
  limit,
  total,
  totalPages,
  onPageChange,
  onLimitChange,
  exportUrl,
}: PaginationAndExportProps) {
  const [isExporting, setIsExporting] = useState(false);
  const isCapped = total > MAX_CSV_EXPORT_LIMIT;

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const res = await fetch(exportUrl);
      if (!res.ok) throw new Error("Failed to export leads");

      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition");
      let filename = "k2wfinance-leads-export.csv";
      if (disposition && disposition.includes("filename=")) {
        const matches = /filename="([^"]+)"/.exec(disposition);
        if (matches && matches[1]) {
          filename = matches[1];
        }
      }

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      alert("Failed to export CSV. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className={styles.container}>
      {/* Rows per page selector & Total Count */}
      <div className={styles.leftGroup}>
        <label htmlFor="pagination-limit-select" className={styles.limitLabel}>
          Rows per page:
        </label>
        <select
          id="pagination-limit-select"
          value={limit}
          onChange={(e) => onLimitChange(Number(e.target.value) as PageLimit)}
          className={styles.limitSelect}
        >
          {PAGE_LIMIT_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <span className={styles.totalText}>
          Total {total.toLocaleString()} {total === 1 ? "contact" : "contacts"}
        </span>
      </div>

      {/* CSV Export & Page Nav */}
      <div className={styles.rightGroup}>
        <button
          type="button"
          onClick={handleExport}
          disabled={isExporting || total === 0}
          className={styles.exportButton}
          aria-label="Export filtered leads to CSV"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          {isExporting ? "Generating CSV..." : "Export CSV"}
        </button>

        <div className={styles.paginationControls} role="navigation" aria-label="Pagination">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            className={styles.navButton}
            aria-label="Previous Page"
          >
            Previous
          </button>
          <span className={styles.pageIndicator}>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            className={styles.navButton}
            aria-label="Next Page"
          >
            Next
          </button>
        </div>
      </div>

      {/* Explicit Truncation Notice */}
      {isCapped && (
        <div className={styles.cappedAlert} role="status">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>
            CSV Export is capped at {MAX_CSV_EXPORT_LIMIT.toLocaleString()} rows. Refine your filters or date range to export specific subsets.
          </span>
        </div>
      )}
    </div>
  );
}
