"use client";

import React from "react";
import Image from "next/image";
import styles from "./Header.module.css";

interface HeaderProps {
  lastUpdated: string | null;
  onRefresh: () => void;
  isLoading: boolean;
}

export default function Header({
  lastUpdated,
  onRefresh,
  isLoading,
}: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.brandGroup}>
        <Image
          src="/assets/k2wfinance-logo.png"
          alt="K2WFINANCE"
          width={150}
          height={48}
          className={styles.logo}
          priority
        />
        <div className={styles.divider} aria-hidden="true" />
        <div className={styles.titleArea}>
          <h1 className={styles.title}>Leads &amp; Attribution Dashboard</h1>
          <p className={styles.metaText}>
            {lastUpdated ? `Last updated: ${lastUpdated} (IST)` : "Not updated yet"}
          </p>
        </div>
      </div>

      <div className={styles.actionsGroup}>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className={styles.refreshButton}
          aria-label="Refresh lead data"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={isLoading ? styles.spinning : ""}
            aria-hidden="true"
          >
            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
          </svg>
          {isLoading ? "Refreshing..." : "Refresh"}
        </button>

        <span className={styles.statusIndicator}>
          <span className={styles.liveDot} aria-hidden="true" />
          Direct Access Active
        </span>
      </div>
    </header>
  );
}
