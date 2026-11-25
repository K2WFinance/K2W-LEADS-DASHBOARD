"use client";

import React from "react";
import { LeadListItem } from "@/types/dashboard";
import { formatIstDateTime } from "@/lib/timezone";
import {
  formatConsultationType,
  formatContactMethod,
} from "@/lib/consultationFormatters";
import styles from "./LeadTable.module.css";

interface LeadTableProps {
  leads: LeadListItem[];
  isLoading: boolean;
  page: number;
  limit: number;
  onSelectLead: (leadId: string) => void;
  selectedLeadId: string | null;
}

export default function LeadTable({
  leads,
  isLoading,
  page,
  limit,
  onSelectLead,
  selectedLeadId,
}: LeadTableProps) {
  if (isLoading && leads.length === 0) {
    return (
      <div className={styles.tableContainer}>
        <div className={styles.tableScrollWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.th}>Row</th>
                <th className={styles.th}>Contact (First Seen)</th>
                <th className={styles.th}>Latest Matching Submission</th>
                <th className={styles.th}>Attribution</th>
                <th className={styles.th}>Campaign Touchpoint</th>
                <th className={styles.th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={6} style={{ padding: "16px" }}>
                    <div className={styles.skeletonRow} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (leads.length === 0) {
    return (
      <div className={styles.tableContainer}>
        <div className={styles.emptyState}>
          <h2 className={styles.emptyTitle}>No matching lead records found</h2>
          <p className={styles.emptyText}>
            No enquiries matched the selected date window or active filter criteria. Try clearing filters or expanding the date range.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.tableContainer}>
      <div className={styles.tableScrollWrapper}>
        <table className={styles.table} aria-label="Lead and Attribution Data">
          <thead>
            <tr>
              <th className={styles.th} style={{ width: "50px" }}>#</th>
              <th className={styles.th}>Contact (First Seen)</th>
              <th className={styles.th}>Latest Matching Submission</th>
              <th className={styles.th}>Attribution</th>
              <th className={styles.th}>Campaign Touchpoint</th>
              <th className={styles.th} style={{ width: "110px" }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead, idx) => {
              const rowNum = (page - 1) * limit + idx + 1;
              const enq = lead.latestMatchingEnquiry;
              const tp = lead.latestMatchingTouchpoint;
              const ver = enq?.schemaVersion;

              const isDifferentName =
                enq &&
                lead.firstSeenName &&
                enq.name.trim().toLowerCase() !== lead.firstSeenName.trim().toLowerCase();

              const methodInfo = formatContactMethod(enq?.contactMethod, ver);

              return (
                <tr
                  key={lead._id}
                  className={styles.tr}
                  style={
                    selectedLeadId === lead._id
                      ? { backgroundColor: "var(--ice-subtle)" }
                      : undefined
                  }
                >
                  <td className={`${styles.td} ${styles.rowNum}`}>{rowNum}</td>

                  {/* First Contact Identity */}
                  <td className={styles.td}>
                    <div className={styles.contactInfo}>
                      <span className={styles.primaryName}>
                        {lead.firstSeenName || "Unknown Contact"}
                      </span>
                      <span className={styles.phone}>{lead.phone}</span>
                      <span className={styles.email}>
                        {lead.firstSeenEmail || "No email"}
                      </span>
                      <span className={styles.dateSub}>
                        First seen: {formatIstDateTime(lead.firstSeenAt)}
                      </span>
                    </div>
                  </td>

                  {/* Latest Matching Submission with V2 Badges */}
                  <td className={styles.td}>
                    <div className={styles.submissionInfo}>
                      <div className={styles.badgeRow}>
                        <span className={styles.goalBadge}>
                          {enq?.interest || "General Consultation"}
                        </span>
                        {enq?.consultationType && (
                          <span className={styles.typeBadge}>
                            {formatConsultationType(enq.consultationType, ver)}
                          </span>
                        )}
                        {enq?.contactMethod && (
                          <span className={styles.methodBadge}>
                            {methodInfo.text}
                            {methodInfo.isLegacy && (
                              <span className={styles.legacyTag}>Legacy</span>
                            )}
                          </span>
                        )}
                      </div>

                      {isDifferentName && (
                        <span className={styles.sharedNotice}>
                          Enquiry name: {enq.name}
                        </span>
                      )}
                      <span className={styles.dateSub}>
                        Submitted: {enq?.createdAt ? formatIstDateTime(enq.createdAt) : "Not available"}
                      </span>
                      <span className={styles.dateSub}>
                        Total submissions: {lead.totalEnquiries} ({lead.matchingEnquiriesCount} matching)
                      </span>
                    </div>
                  </td>

                  {/* Attribution Badge */}
                  <td className={styles.td}>
                    <span
                      className={`${styles.attributionBadge} ${
                        lead.isAttributed ? styles.attributed : styles.direct
                      }`}
                    >
                      {lead.isAttributed ? "Attributed" : "Direct"}
                    </span>
                  </td>

                  {/* Campaign Touchpoint Details */}
                  <td className={styles.td}>
                    {lead.isAttributed && tp ? (
                      <div className={styles.utmMeta}>
                        <span>
                          <span className={styles.utmKey}>Src:</span>{" "}
                          {tp.utm_source || "None"}
                        </span>
                        <span>
                          <span className={styles.utmKey}>Med:</span>{" "}
                          {tp.utm_medium || "None"}
                        </span>
                        <span>
                          <span className={styles.utmKey}>Camp:</span>{" "}
                          {tp.utm_campaign || "None"}
                        </span>
                        {tp.gclid && (
                          <span>
                            <span className={styles.utmKey}>gclid:</span> Yes
                          </span>
                        )}
                        {tp.fbclid && (
                          <span>
                            <span className={styles.utmKey}>fbclid:</span> Yes
                          </span>
                        )}
                      </div>
                    ) : (
                      <span style={{ color: "var(--muted)", fontSize: "12px" }}>
                        Organic / Direct Traffic
                      </span>
                    )}
                  </td>

                  {/* Action */}
                  <td className={styles.td}>
                    <button
                      type="button"
                      onClick={() => onSelectLead(lead._id)}
                      className={styles.actionButton}
                      aria-expanded={selectedLeadId === lead._id}
                      aria-label={`View history for ${lead.firstSeenName || lead.phone}`}
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
