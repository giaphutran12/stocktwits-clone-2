/**
 * /api/stocks/[symbol]/sentiment - Community Sentiment Analysis
 *
 * GET: Fetch aggregated sentiment data for posts mentioning this ticker
 *
 * Query params:
 * - period: "24h" | "7d" | "30d" (default: "24h")
 *
 * Response:
 * {
 *   symbol: "AAPL",
 *   period: "24h",
 *   total: 47,
 *   breakdown: { bullish: { count, percentage }, bearish: {...}, neutral: {...} },
 *   aiSummary: { summary, keyThemes, sentimentStrength, confidence },
 *   qualityPostCount: 32,
 *   updatedAt: "2024-01-15T10:30:00Z"
 * }
 */

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { analyzeCommunitySentiment } from "@/lib/anthropic";
import { THIRTY_DAYS_MS } from "@/lib/refresh-policy";

// Required for Anthropic SDK (can't run on Edge runtime)
export const runtime = "nodejs";

// Valid time periods
type TimePeriod = "24h" | "7d" | "30d";
const VALID_PERIODS: TimePeriod[] = ["24h", "7d", "30d"];

/**
 * Calculate the cutoff date based on period
 */
function getDateCutoff(period: TimePeriod): Date {
  const now = new Date();
  switch (period) {
    case "24h":
      return new Date(now.getTime() - 24 * 60 * 60 * 1000);
    case "7d":
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    case "30d":
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params;
    const upperSymbol = symbol.toUpperCase();

    // Parse and validate period query param
    const searchParams = req.nextUrl.searchParams;
    const periodParam = searchParams.get("period") || "24h";
    const period: TimePeriod = VALID_PERIODS.includes(periodParam as TimePeriod)
      ? (periodParam as TimePeriod)
      : "24h";

    // Check for refresh=true, but only allow a refresh when the cache is 30+ days old
    const forceRefresh = searchParams.get("refresh") === "true";

    // Step 1: Check cache first
    let cached = await db.communitySentimentCache.findUnique({
      where: {
        symbol_period: { symbol: upperSymbol, period }
      },
    });

    // Step 2: Determine if cache is fresh (less than 30 days old)
    const thirtyDaysAgo = new Date(Date.now() - THIRTY_DAYS_MS);
    const isCacheFresh = cached && cached.lastUpdated > thirtyDaysAgo;

    // Step 3: If cache is fresh, return it
    if (isCacheFresh && cached) {
      if (forceRefresh) {
        console.log(
          `[Community Sentiment API] Refresh blocked by 30-day cooldown for ${upperSymbol} (${period})`
        );
      }

      console.log(`[Community Sentiment API] Cache hit for ${upperSymbol} (${period})`);

      return NextResponse.json({
        symbol: upperSymbol,
        period,
        total: cached.total,
        breakdown: {
          bullish: { count: cached.bullishCount, percentage: cached.bullishPercent },
          bearish: { count: cached.bearishCount, percentage: cached.bearishPercent },
          neutral: { count: cached.neutralCount, percentage: cached.neutralPercent },
        },
        aiSummary: cached.summary ? {
          summary: cached.summary,
          keyThemes: cached.keyThemes,
          sentimentStrength: cached.sentimentStrength,
          confidence: cached.confidence,
        } : null,
        qualityPostCount: cached.qualityPostCount,
        updatedAt: cached.lastUpdated.toISOString(),
      });
    }

    // Step 4: Cache is stale or missing - recalculate
    console.log(`[Community Sentiment API] Cache miss/stale for ${upperSymbol} (${period}), recalculating`);

    const cutoffDate = getDateCutoff(period);

    // Check if there are new posts since last cache update (for "no new posts" detection)
    const latestPost = await db.post.findFirst({
      where: {
        tickers: { some: { symbol: upperSymbol } },
        createdAt: { gte: cutoffDate },
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });

    const hasNewPosts = !cached || (latestPost && latestPost.createdAt > cached.lastUpdated);

    // Count posts by sentiment for this ticker within the time period
    const sentimentCounts = await db.post.groupBy({
      by: ["sentiment"],
      _count: { sentiment: true },
      where: {
        tickers: { some: { symbol: upperSymbol } },
        createdAt: { gte: cutoffDate },
      },
    });

    // Calculate totals and percentages
    const total = sentimentCounts.reduce((sum, s) => sum + s._count.sentiment, 0);

    const breakdown = {
      bullish: { count: 0, percentage: 0 },
      bearish: { count: 0, percentage: 0 },
      neutral: { count: 0, percentage: 0 },
    };

    sentimentCounts.forEach((item) => {
      const key = item.sentiment.toLowerCase() as keyof typeof breakdown;
      breakdown[key] = {
        count: item._count.sentiment,
        percentage: total > 0 ? Math.round((item._count.sentiment / total) * 100) : 0,
      };
    });

    // Fetch quality posts for AI analysis (qualityScore > 0.4)
    let aiSummary = null;
    let qualityPostCount = 0;

    if (total >= 3) {
      const qualityPosts = await db.post.findMany({
        where: {
          tickers: { some: { symbol: upperSymbol } },
          createdAt: { gte: cutoffDate },
          qualityScore: { gt: 0.4 },
        },
        orderBy: { qualityScore: "desc" },
        take: 10,
        select: {
          content: true,
          sentiment: true,
          qualityScore: true,
        },
      });

      qualityPostCount = qualityPosts.length;

      // Only call AI if we have at least 3 quality posts
      if (qualityPostCount >= 3) {
        aiSummary = await analyzeCommunitySentiment(
          upperSymbol,
          period,
          qualityPosts.map((p) => ({
            content: p.content,
            sentiment: p.sentiment,
            qualityScore: p.qualityScore,
          })),
          {
            bullish: breakdown.bullish.percentage,
            bearish: breakdown.bearish.percentage,
            neutral: breakdown.neutral.percentage,
          }
        );
      }
    }

    // Step 5: Upsert cache with fresh data
    // NOTE: Only update AI fields if analysis succeeded (preserves old data when PAUSE_ALL is true)
    cached = await db.communitySentimentCache.upsert({
      where: {
        symbol_period: { symbol: upperSymbol, period }
      },
      create: {
        symbol: upperSymbol,
        period,
        total,
        bullishCount: breakdown.bullish.count,
        bullishPercent: breakdown.bullish.percentage,
        bearishCount: breakdown.bearish.count,
        bearishPercent: breakdown.bearish.percentage,
        neutralCount: breakdown.neutral.count,
        neutralPercent: breakdown.neutral.percentage,
        qualityPostCount,
        summary: aiSummary?.summary ?? null,
        keyThemes: aiSummary?.keyThemes ?? undefined,
        sentimentStrength: aiSummary?.sentimentStrength ?? null,
        confidence: aiSummary?.confidence ?? null,
      },
      update: {
        total,
        bullishCount: breakdown.bullish.count,
        bullishPercent: breakdown.bullish.percentage,
        bearishCount: breakdown.bearish.count,
        bearishPercent: breakdown.bearish.percentage,
        neutralCount: breakdown.neutral.count,
        neutralPercent: breakdown.neutral.percentage,
        qualityPostCount,
        // Only update AI fields if analysis succeeded (don't overwrite with nulls)
        ...(aiSummary?.summary ? {
          summary: aiSummary.summary,
          keyThemes: aiSummary.keyThemes,
          sentimentStrength: aiSummary.sentimentStrength,
          confidence: aiSummary.confidence,
        } : {}),
      },
    });

    // Step 6: Return aggregated data
    // Use cached AI data if fresh analysis returned null (preserves old analysis when PAUSE_ALL=true)
    const finalAiSummary = aiSummary?.summary ? aiSummary : (cached.summary ? {
      summary: cached.summary,
      keyThemes: cached.keyThemes,
      sentimentStrength: cached.sentimentStrength,
      confidence: cached.confidence,
    } : null);

    return NextResponse.json({
      symbol: upperSymbol,
      period,
      total,
      breakdown,
      aiSummary: finalAiSummary,
      qualityPostCount,
      updatedAt: cached.lastUpdated.toISOString(),
      // Flag for frontend to show "no new posts" toast
      hasNewPosts,
    });
  } catch (error) {
    console.error("Error fetching community sentiment:", error);
    return NextResponse.json(
      { error: "Failed to fetch community sentiment" },
      { status: 500 }
    );
  }
}
