"use client";

import React, { useEffect, useState, useRef } from "react";
import { LeadDetailItem } from "@/types/dashboard";
import { formatIstDateTime } from "@/lib/timezone";
import {
  formatConsultationType,
  formatContactMethod,
  formatCallTimePreference,
  formatPreferredLanguage,
  formatCity,
  formatSavingsRange,
  formatConsentStatus,
} from "@/lib/consultationFormatters";
import styles from "./LeadDrawer.module.css";

interface LeadDrawerProps {
  leadId: string | null;
  onClose: () => void;
}

export default function LeadDrawer({ leadId, onClose }: LeadDrawerProps) {
  const [detail, setDetail] = useState<LeadDetailItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prevLeadId, setPrevLeadId] = useState(leadId);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Sync state during render when leadId changes
  if (prevLeadId !== leadId) {
    setPrevLeadId(leadId);
    if (leadId) {
      setIsLoading(true);
      setErrorMessage(null);
    } else {
      setDetail(null);
    }
  }

  // 1. Fetch details with AbortController on leadId change
  useEffect(() => {
    if (!leadId) {
      return;
    }

    const controller = new AbortController();
    let isSubscribed = true;

    fetch(`/api/leads/${leadId}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Failed to load lead details");
        }
        if (isSubscribed) {
          setDetail(json.data);
        }
      })
      .catch((err) => {
        if (err.name !== "AbortError" && isSubscribed) {
          setErrorMessage(err.message || "Unable to retrieve details");
        }
      })
      .finally(() => {
        if (isSubscribed) {
          setIsLoading(false);
        }
      });

    return () => {
      isSubscribed = false;
      controller.abort();
    };
  }, [leadId]);

  // 2. Keyboard accessibility (Escape key closes) & Scroll Lock
  useEffect(() => {
    if (!leadId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    // Initial focus on close button
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [leadId, onClose]);

  if (!leadId) return null;

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Lead Details and History"
    >
      <div className={styles.drawer} ref={drawerRef}>
        <div className={styles.header}>
          <div className={styles.titleArea}>
            <h2 className={styles.title}>Contact &amp; Enquiry Details</h2>
            <p className={styles.subtitle}>
              Full timeline of consultation requests and attribution touchpoints
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className={styles.closeButton}
            aria-label="Close details drawer"
          >
            ✕
          </button>
        </div>

        {isLoading && (
          <div className={styles.loadingState}>
            <p>Loading consultation history...</p>
          </div>
        )}

        {errorMessage && (
          <div className={styles.errorState} role="alert">
            <p>{errorMessage}</p>
          </div>
        )}

        {!isLoading && !errorMessage && detail && (
          <div className={styles.content}>
            {/* Contact Information Overview */}
            <section className={styles.contactOverview} aria-label="First Contact Overview">
              <div className={styles.overviewGrid}>
                <div className={styles.dataItem}>
                  <span className={styles.itemLabel}>First Seen Name</span>
                  <span className={styles.itemValue}>
                    {detail.contact.name || "Not provided"}
                  </span>
                </div>

                <div className={styles.dataItem}>
                  <span className={styles.itemLabel}>Phone (Grouping Key)</span>
                  <span className={styles.itemValue}>{detail.contact.phone}</span>
                </div>

                <div className={styles.dataItem}>
                  <span className={styles.itemLabel}>First Seen Email</span>
                  <span className={styles.itemValue}>
                    {detail.contact.email || "Not provided"}
                  </span>
                </div>

                <div className={styles.dataItem}>
                  <span className={styles.itemLabel}>Total Submissions</span>
                  <span className={styles.itemValue}>
                    {detail.contact.totalEnquiries} all-time
                  </span>
                </div>

                <div className={styles.dataItem}>
                  <span className={styles.itemLabel}>First Seen Date</span>
                  <span className={styles.itemValue}>
                    {formatIstDateTime(detail.contact.firstSeenAt)}
                  </span>
                </div>

                <div className={styles.dataItem}>
                  <span className={styles.itemLabel}>Last Activity</span>
                  <span className={styles.itemValue}>
                    {formatIstDateTime(detail.contact.lastActiveAt)}
                  </span>
                </div>
              </div>
            </section>

            {/* Submissions & Campaign Touchpoints Timeline */}
            <section aria-label="Enquiry Submission History">
              <h3 className={styles.sectionHeading}>
                Enquiry History ({detail.history.length})
              </h3>
              <div className={styles.timeline}>
                {detail.history.map((item) => {
                  const ver = item.enquiry.schemaVersion;
                  const methodInfo = formatContactMethod(item.enquiry.contactMethod, ver);

                  return (
                    <div key={item.enquiry._id} className={styles.timelineCard}>
                      <div className={styles.cardHeader}>
                        <div className={styles.headerBadges}>
                          <span className={styles.interestBadge}>
                            {item.enquiry.interest}
                          </span>
                          {ver === 2 ? (
                            <span className={styles.versionBadgeV2}>v2</span>
                          ) : (
                            <span className={styles.versionBadgeLegacy}>Legacy</span>
                          )}
                        </div>
                        <span className={styles.timeBadge}>
                          {formatIstDateTime(item.enquiry.createdAt)}
                        </span>
                      </div>

                      {/* Consultation Submission Attributes Grid */}
                      <div className={styles.submissionDetails}>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Submission Name:</span>
                          <span className={styles.fieldValue}>
                            {item.enquiry.name || "Not provided"}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Phone:</span>
                          <span className={styles.fieldValue}>
                            {item.enquiry.phone || detail.contact.phone}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Email:</span>
                          <span className={styles.fieldValue}>
                            {item.enquiry.email || "Not provided"}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Consultation Type:</span>
                          <span className={styles.fieldValue}>
                            {formatConsultationType(item.enquiry.consultationType, ver)}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Contact Method:</span>
                          <span className={styles.fieldValue}>
                            {methodInfo.text}
                            {methodInfo.isLegacy && (
                              <span className={styles.legacyInlineBadge}>Legacy</span>
                            )}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Best Time to Call:</span>
                          <span className={styles.fieldValue}>
                            {formatCallTimePreference(item.enquiry.callTimePreference, ver)}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Preferred Language:</span>
                          <span className={styles.fieldValue}>
                            {formatPreferredLanguage(item.enquiry.preferredLanguage, ver)}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>City:</span>
                          <span className={styles.fieldValue}>
                            {formatCity(item.enquiry.city, ver)}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Monthly Savings Range:</span>
                          <span className={styles.fieldValue}>
                            {formatSavingsRange(item.enquiry.savingsRange, ver)}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Contact Consent:</span>
                          <span
                            className={`${styles.fieldValue} ${
                              item.enquiry.consent === true
                                ? styles.consentAgreed
                                : styles.consentOther
                            }`}
                          >
                            {formatConsentStatus(item.enquiry.consent)}
                          </span>
                        </div>
                        <div className={styles.detailRow}>
                          <span className={styles.fieldLabel}>Status:</span>
                          <span className={styles.fieldValue}>
                            {item.enquiry.status || "received"}
                          </span>
                        </div>
                      </div>

                      {/* Linked Campaign Touchpoint */}
                      {item.touchpoint ? (
                        <div className={styles.touchpointBox}>
                          <div className={styles.touchpointTitle}>
                            Attribution Touchpoint
                          </div>
                          <div className={styles.utmList}>
                            {item.touchpoint.utm_source && (
                              <div>
                                <span className={styles.utmKey}>Source: </span>
                                {item.touchpoint.utm_source}
                              </div>
                            )}
                            {item.touchpoint.utm_medium && (
                              <div>
                                <span className={styles.utmKey}>Medium: </span>
                                {item.touchpoint.utm_medium}
                              </div>
                            )}
                            {item.touchpoint.utm_campaign && (
                              <div>
                                <span className={styles.utmKey}>Campaign: </span>
                                {item.touchpoint.utm_campaign}
                              </div>
                            )}
                            {item.touchpoint.utm_content && (
                              <div>
                                <span className={styles.utmKey}>Content: </span>
                                {item.touchpoint.utm_content}
                              </div>
                            )}
                            {item.touchpoint.utm_term && (
                              <div>
                                <span className={styles.utmKey}>Term: </span>
                                {item.touchpoint.utm_term}
                              </div>
                            )}
                            {item.touchpoint.gclid && (
                              <div>
                                <span className={styles.utmKey}>Google Click ID: </span>
                                {item.touchpoint.gclid}
                              </div>
                            )}
                            {item.touchpoint.fbclid && (
                              <div>
                                <span className={styles.utmKey}>Meta Click ID: </span>
                                {item.touchpoint.fbclid}
                              </div>
                            )}
                            {item.touchpoint.landingPath && (
                              <div>
                                <span className={styles.utmKey}>Landing Path: </span>
                                {item.touchpoint.landingPath}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className={styles.touchpointBox}>
                          <span style={{ color: "var(--muted)", fontSize: "11px" }}>
                            No attribution touchpoint linked (Direct / Organic Traffic)
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
