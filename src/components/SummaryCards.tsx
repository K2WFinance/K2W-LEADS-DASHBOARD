"use client";

import React from "react";
import { SummaryMetrics } from "@/types/dashboard";
import styles from "./SummaryCards.module.css";

interface SummaryCardsProps {
  summary: SummaryMetrics | null;
  isLoading: boolean;
}

export default function SummaryCards({ summary, isLoading }: SummaryCardsProps) {
  return (
    <section aria-label="Key Performance Indicators">
      <div className={styles.grid}>
        <div className={styles.card}>
          <span className={styles.label}>Matching Contacts</span>
          {isLoading && !summary ? (
            <div className={styles.skeletonValue} aria-hidden="true" />
          ) : (
            <span className={styles.value}>
              {(summary?.matchingContacts || 0).toLocaleString()}
            </span>
          )}
          <span className={styles.description}>
            Distinct phone-grouped leads
          </span>
        </div>

        <div className={styles.card}>
          <span className={styles.label}>Matching Enquiries</span>
          {isLoading && !summary ? (
            <div className={styles.skeletonValue} aria-hidden="true" />
          ) : (
            <span className={styles.value}>
              {(summary?.matchingEnquiries || 0).toLocaleString()}
            </span>
          )}
          <span className={styles.description}>
            Consultation requests in range
          </span>
        </div>

        <div className={styles.card}>
          <span className={styles.label}>Attributed Enquiries</span>
          {isLoading && !summary ? (
            <div className={styles.skeletonValue} aria-hidden="true" />
          ) : (
            <span className={styles.value} style={{ color: "var(--blue)" }}>
              {(summary?.attributedEnquiries || 0).toLocaleString()}
            </span>
          )}
          <span className={styles.description}>
            With UTM or advertising click-ID
          </span>
        </div>

        <div className={styles.card}>
          <span className={styles.label}>Direct Enquiries</span>
          {isLoading && !summary ? (
            <div className={styles.skeletonValue} aria-hidden="true" />
          ) : (
            <span className={styles.value}>
              {(summary?.directEnquiries || 0).toLocaleString()}
            </span>
          )}
          <span className={styles.description}>
            Direct visits without attribution
          </span>
        </div>

        <div className={styles.reconcileNote}>
          Reconciliation: Attributed ({(summary?.attributedEnquiries || 0)}) + Direct ({(summary?.directEnquiries || 0)}) = Total Matching Enquiries ({(summary?.matchingEnquiries || 0)})
        </div>
      </div>
    </section>
  );
}
