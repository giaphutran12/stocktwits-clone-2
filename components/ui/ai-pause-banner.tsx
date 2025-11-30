"use client";

import { useState, useEffect } from "react";
import { AlertCircle, X } from "lucide-react";

const STORAGE_KEY = "ai-pause-banner-dismissed";

/**
 * AI Pause Banner
 *
 * Displays a dismissible amber banner when AI features are paused.
 * Fetches status from /api/config/status and stores dismiss state in localStorage.
 * Re-appears on page refresh (localStorage is cleared on new session).
 */
export function AIPauseBanner() {
  const [isPaused, setIsPaused] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Check if banner was dismissed in this session
  useEffect(() => {
    const dismissed = sessionStorage.getItem(STORAGE_KEY) === "true";
    setIsDismissed(dismissed);
  }, []);

  // Fetch pause status from API
  useEffect(() => {
    async function checkStatus() {
      try {
        const response = await fetch("/api/config/status");
        if (response.ok) {
          const data = await response.json();
          setIsPaused(data.pauseAll);
        }
      } catch (error) {
        console.error("[AIPauseBanner] Failed to fetch status:", error);
      } finally {
        setIsLoading(false);
      }
    }

    checkStatus();
  }, []);

  // Handle dismiss
  const handleDismiss = () => {
    setIsDismissed(true);
    sessionStorage.setItem(STORAGE_KEY, "true");
  };

  // Don't render if loading, not paused, or dismissed
  if (isLoading || !isPaused || isDismissed) {
    return null;
  }

  return (
    <div className="bg-amber-500/10 border-b border-amber-500/20">
      <div className="container mx-auto px-4 py-2.5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <p className="text-sm">
              <span className="font-medium">AI features are temporarily paused</span>
              <span className="hidden sm:inline"> to reduce costs. Cached analysis is still available.</span>
            </p>
          </div>
          <button
            onClick={handleDismiss}
            className="p-1 rounded-md text-amber-700 hover:bg-amber-500/20 dark:text-amber-400 transition-colors"
            aria-label="Dismiss banner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
