"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sparkles, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { formatCooldownRemaining, getCooldownRemainingMs, THIRTY_DAYS_MS } from "@/lib/refresh-policy";
import { SentimentDonutChart } from "@/components/stock/sentiment-donut-chart";

type Period = "24h" | "7d" | "30d";

type SentimentData = {
  symbol: string;
  period: string;
  total: number;
  breakdown: {
    bullish: { count: number; percentage: number };
    bearish: { count: number; percentage: number };
    neutral: { count: number; percentage: number };
  };
  aiSummary: {
    summary: string | null;
    keyThemes: string[];
    sentimentStrength: "strong" | "moderate" | "weak" | "mixed" | null;
    confidence: "high" | "medium" | "low" | null;
  } | null;
  qualityPostCount: number;
  updatedAt: string;
  hasNewPosts?: boolean; // Flag from API indicating if new posts exist since last update
};

interface CommunitySentimentProps {
  symbol: string;
}

const periods: { label: string; value: Period }[] = [
  { label: "24h", value: "24h" },
  { label: "7d", value: "7d" },
  { label: "30d", value: "30d" },
];

/**
 * Returns styling for sentiment strength badge
 */
function getSentimentStrengthConfig(strength: string | null) {
  if (!strength) return null;

  const configs: Record<string, { label: string; className: string }> = {
    strong: {
      label: "Strong Signal",
      className: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    },
    moderate: {
      label: "Moderate Signal",
      className: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    },
    weak: {
      label: "Weak Signal",
      className: "bg-gray-500/10 text-gray-600 border-gray-500/20",
    },
    mixed: {
      label: "Mixed Signal",
      className: "bg-orange-500/10 text-orange-600 border-orange-500/20",
    },
  };

  return configs[strength.toLowerCase()] || null;
}

export function CommunitySentiment({ symbol }: CommunitySentimentProps) {
  const [period, setPeriod] = useState<Period>("24h");
  const [data, setData] = useState<SentimentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dataRef = useRef<SentimentData | null>(null);
  const refreshCooldownRemaining = getCooldownRemainingMs(data?.updatedAt, THIRTY_DAYS_MS);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  // Fetch sentiment data
  const fetchData = useCallback(async (forceRefresh = false) => {
    const previousUpdatedAt = dataRef.current?.updatedAt;
    const cooldownRemainingMs = getCooldownRemainingMs(previousUpdatedAt, THIRTY_DAYS_MS);

    if (forceRefresh) {
      if (cooldownRemainingMs > 0) {
        toast.info("Sentiment data refreshes once every 30 days", {
          description: `Please wait ${formatCooldownRemaining(cooldownRemainingMs)} for fresh data`,
        });
        return;
      }

      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const url = `/api/stocks/${symbol}/sentiment?period=${period}${forceRefresh ? "&refresh=true" : ""}`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error("Failed to fetch sentiment data");
      }

      const result = await response.json();
      setData(result);

      // Show toast feedback on manual refresh
      if (forceRefresh) {
        if (previousUpdatedAt && result.updatedAt === previousUpdatedAt) {
          toast.info("Sentiment data refreshes once every 30 days", {
            description:
              cooldownRemainingMs > 0
                ? `Please wait ${formatCooldownRemaining(cooldownRemainingMs)} for fresh data`
                : "The latest cached sentiment is already in place.",
          });
        } else if (result.hasNewPosts === false) {
          toast.info("No new posts to analyze", {
            description: "Sentiment data is already up to date",
          });
        } else {
          toast.success("Sentiment data refreshed");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [symbol, period]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const sentimentStrengthConfig = data?.aiSummary?.sentimentStrength
    ? getSentimentStrengthConfig(data.aiSummary.sentimentStrength)
    : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Community Sentiment</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Time period toggle buttons + Refresh */}
        <div className="flex items-center justify-between">
          <div className="flex gap-1">
            {periods.map((p) => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value)}
                className={cn(
                  "px-3 py-1 text-sm rounded-md transition-colors",
                  period === p.value
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 hover:bg-gray-200 text-gray-700"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => fetchData(true)}
            disabled={refreshing || loading}
            title={
              refreshCooldownRemaining > 0
                ? `Refresh available in ${formatCooldownRemaining(refreshCooldownRemaining)}`
                : "Refresh sentiment data"
            }
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
          </Button>
        </div>

        {/* Content area */}
        {loading ? (
          <div className="h-[200px] flex items-center justify-center text-gray-500">
            Loading sentiment data...
          </div>
        ) : error ? (
          <div className="h-[200px] flex items-center justify-center text-red-500">
            {error}
          </div>
        ) : !data || data.total === 0 ? (
          <div className="h-[200px] flex items-center justify-center text-gray-500">
            No posts available for this period
          </div>
        ) : (
          <>
            {/* Sentiment Donut Chart */}
            <SentimentDonutChart
              data={data.breakdown}
              total={data.total}
            />

            {/* AI Insights Section */}
            {data.aiSummary && (
              <div className="bg-muted/50 rounded-lg p-4 space-y-3 border border-border/50">
                {/* AI Header */}
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-violet-500" />
                  <span className="text-sm font-medium text-muted-foreground">
                    AI Insights
                  </span>
                </div>

                {/* Summary */}
                {data.aiSummary.summary && (
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {data.aiSummary.summary}
                  </p>
                )}

                {/* Key Themes */}
                {data.aiSummary.keyThemes.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Key Themes:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {data.aiSummary.keyThemes.map((theme, index) => (
                        <Badge
                          key={index}
                          variant="outline"
                          className="text-xs bg-purple-500/10 text-purple-600 border-purple-500/20"
                        >
                          {theme}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Sentiment Strength Badge */}
                {sentimentStrengthConfig && (
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={cn("text-xs", sentimentStrengthConfig.className)}
                    >
                      {sentimentStrengthConfig.label}
                    </Badge>
                    {data.aiSummary.confidence && (
                      <span className="text-xs text-muted-foreground">
                        ({data.aiSummary.confidence} confidence)
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Footer */}
            <div className="text-xs text-muted-foreground text-center pt-2 border-t border-border/50">
              Based on {data.qualityPostCount} quality post
              {data.qualityPostCount !== 1 ? "s" : ""}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
