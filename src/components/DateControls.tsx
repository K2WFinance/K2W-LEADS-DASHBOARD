"use client";

import React, { useState } from "react";
import { DateRangePreset } from "@/lib/constants";
import { isValidDateString } from "@/lib/timezone";
import styles from "./DateControls.module.css";

interface DateControlsProps {
  range: DateRangePreset;
  startDate?: string;
  endDate?: string;
  onRangeChange: (range: DateRangePreset, start?: string, end?: string) => void;
}

export default function DateControls({
  range,
  startDate,
  endDate,
  onRangeChange,
}: DateControlsProps) {
  const [customStart, setCustomStart] = useState(startDate || "");
  const [customEnd, setCustomEnd] = useState(endDate || "");
  const [dateError, setDateError] = useState<string | null>(null);

  const handlePresetClick = (preset: DateRangePreset) => {
    setDateError(null);
    if (preset !== "custom") {
      onRangeChange(preset);
    } else {
      onRangeChange("custom", customStart, customEnd);
    }
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    setDateError(null);

    if (!customStart || !customEnd) {
      setDateError("Both start and end dates are required.");
      return;
    }

    if (!isValidDateString(customStart) || !isValidDateString(customEnd)) {
      setDateError("Please enter valid calendar dates in YYYY-MM-DD format.");
      return;
    }

    if (customStart > customEnd) {
      setDateError("Start date cannot be after end date.");
      return;
    }

    onRangeChange("custom", customStart, customEnd);
  };

  return (
    <div className={styles.container}>
      <div className={styles.buttonGroup} role="group" aria-label="Date range presets">
        <button
          type="button"
          onClick={() => handlePresetClick("today")}
          className={`${styles.tabButton} ${range === "today" ? styles.active : ""}`}
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => handlePresetClick("7days")}
          className={`${styles.tabButton} ${range === "7days" ? styles.active : ""}`}
        >
          Last 7 Days
        </button>
        <button
          type="button"
          onClick={() => handlePresetClick("custom")}
          className={`${styles.tabButton} ${range === "custom" ? styles.active : ""}`}
        >
          Custom Range
        </button>
      </div>

      {range === "custom" && (
        <form onSubmit={handleApplyCustom} className={styles.customDateGroup} noValidate>
          <div className={styles.dateInputGroup}>
            <label htmlFor="custom-start-date" className={styles.dateLabel}>
              From:
            </label>
            <input
              id="custom-start-date"
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className={styles.dateInput}
              required
            />
          </div>

          <div className={styles.dateInputGroup}>
            <label htmlFor="custom-end-date" className={styles.dateLabel}>
              To:
            </label>
            <input
              id="custom-end-date"
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className={styles.dateInput}
              required
            />
          </div>

          <button type="submit" className={styles.applyButton}>
            Apply
          </button>
        </form>
      )}

      {dateError && (
        <p className={styles.errorText} role="alert">
          {dateError}
        </p>
      )}
    </div>
  );
}
