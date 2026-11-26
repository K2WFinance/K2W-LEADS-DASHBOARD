"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      router.push(data.redirectUrl || "/login");
      router.refresh();
    } catch {
      router.push("/login");
      router.refresh();
    }
  };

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
          disabled={isLoading || isLoggingOut}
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
          Authenticated
        </span>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className={styles.logoutButton}
          aria-label="Log out of dashboard"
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
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          {isLoggingOut ? "Exiting..." : "Logout"}
        </button>
      </div>
    </header>
  );
}
