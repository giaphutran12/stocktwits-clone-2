import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCompanyNews, FinnhubConfigError, FinnhubAPIError } from "@/lib/finnhub";
import { analyzeNewsSentiment, AnthropicConfigError, AnthropicAPIError } from "@/lib/anthropic";
import { THIRTY_DAYS_MS } from "@/lib/refresh-policy";

// Required for Anthropic SDK (can't run on Edge runtime)
export const runtime = "nodejs";

/**
 * GET /api/stocks/[symbol]/news-sentiment
 *
 * Returns news sentiment analysis for a stock.
 *
 * Query params:
 * - refresh=true: Request a refresh when the cache is older than 30 days
 *
 * Response:
 * - available: boolean - Whether data exists for this stock
 * - breakdown: { bullish, bearish, neutral } percentages
 * - companyNewsScore: -1 to 1 overall score
 * - articleCount: Number of articles analyzed
 * - aiAnalysis: { summary, keyThemes, sentimentStrength, confidence }
 * - recentArticles: Array of latest headlines
 * - lastUpdated: ISO timestamp
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params;
    const upperSymbol = symbol.toUpperCase();
    const forceRefresh = req.nextUrl.searchParams.get("refresh") === "true";

    // 1. Check cache
    let cached = await db.newsSentimentCache.findUnique({
      where: { symbol: upperSymbol },
    });

    // 2. Determine if cache is fresh (less than 30 days old)
    const thirtyDaysAgo = new Date(Date.now() - THIRTY_DAYS_MS);
    const isCacheFresh = cached && cached.lastUpdated > thirtyDaysAgo;

    // 3. Fetch fresh data if needed
    if (!isCacheFresh) {
      console.log(
        `[News Sentiment API] ${forceRefresh ? "Refresh requested" : "Cache miss/stale"} for ${upperSymbol}`
      );

      // Fetch company news from Finnhub (FREE tier)
      // Note: getNewsSentiment() requires PAID tier, so we use Claude to calculate percentages
      const articles = await getCompanyNews(upperSymbol, 7);

      // Need at least 3 articles for meaningful analysis
      // FALLBACK: If not enough articles, use stale cache if available
      if (articles.length < 3) {
        console.log(
          `[News Sentiment API] Not enough articles for ${upperSymbol} (${articles.length}), checking for stale cache fallback`
        );

        // Check if we have cached data to fall back to
        if (cached) {
          console.log(
            `[News Sentiment API] Using stale cache for ${upperSymbol} (last updated: ${cached.lastUpdated.toISOString()})`
          );

          // Fetch recent articles from database (they may be old but still useful)
          const recentArticles = await db.newsArticle.findMany({
            where: { symbol: upperSymbol },
            orderBy: { publishedAt: "desc" },
            take: 5,
            select: {
              id: true,
              headline: true,
              source: true,
              url: true,
              imageUrl: true,
              publishedAt: true,
              sentiment: true,
            },
          });

          // Return stale cache with isStale flag
          return NextResponse.json({
            symbol: upperSymbol,
            available: true,
            isStale: true,
            staleReason: `Not enough recent news articles (${articles.length} found, 3 required). Showing previous analysis.`,
            breakdown: {
              bullish: { percentage: cached.bullishPercent },
              bearish: { percentage: cached.bearishPercent },
              neutral: { percentage: cached.neutralPercent },
            },
            companyNewsScore: cached.companyNewsScore,
            articleCount: cached.articleCount,
            aiAnalysis: {
              summary: cached.summary,
              keyThemes: cached.keyThemes,
              sentimentStrength: cached.sentimentStrength,
              confidence: cached.confidence,
            },
            recentArticles,
            lastUpdated: cached.lastUpdated.toISOString(),
          });
        }

        // No cache available at all - show unavailable message
        return NextResponse.json({
          symbol: upperSymbol,
          available: false,
          message:
            "Not enough news articles found for analysis. Try a more popular ticker.",
        });
      }

      // Format articles for Claude
      const articleData = articles.slice(0, 10).map((a) => ({
        headline: a.headline,
        summary: a.summary || null,
        source: a.source,
      }));

      // Claude analyzes headlines AND calculates percentages
      const aiAnalysis = await analyzeNewsSentiment(upperSymbol, articleData);

      // Calculate companyNewsScore from percentages: (bullish - bearish) / 100 gives -1 to 1 range
      const companyNewsScore =
        (aiAnalysis.bullishPercent - aiAnalysis.bearishPercent) / 100;

      // Upsert cache with Claude's percentages
      // NOTE: Only update AI fields if analysis succeeded (preserves old data when PAUSE_ALL is true)
      const analysisSucceeded = aiAnalysis.summary !== null || aiAnalysis.confidence !== null;

      cached = await db.newsSentimentCache.upsert({
        where: { symbol: upperSymbol },
        create: {
          symbol: upperSymbol,
          bullishPercent: aiAnalysis.bullishPercent,
          bearishPercent: aiAnalysis.bearishPercent,
          neutralPercent: aiAnalysis.neutralPercent,
          companyNewsScore,
          articleCount: articles.length,
          summary: aiAnalysis.summary,
          keyThemes: aiAnalysis.keyThemes,
          sentimentStrength: aiAnalysis.sentimentStrength,
          confidence: aiAnalysis.confidence,
        },
        update: {
          articleCount: articles.length,
          // Only update AI fields if analysis succeeded (don't overwrite with nulls/zeros)
          ...(analysisSucceeded ? {
            bullishPercent: aiAnalysis.bullishPercent,
            bearishPercent: aiAnalysis.bearishPercent,
            neutralPercent: aiAnalysis.neutralPercent,
            companyNewsScore,
            summary: aiAnalysis.summary,
            keyThemes: aiAnalysis.keyThemes,
            sentimentStrength: aiAnalysis.sentimentStrength,
            confidence: aiAnalysis.confidence,
          } : {}),
        },
      });

      // Also store articles for display
      for (const article of articles.slice(0, 10)) {
        await db.newsArticle.upsert({
          where: {
            symbol_url: { symbol: upperSymbol, url: article.url },
          },
          create: {
            symbol: upperSymbol,
            headline: article.headline,
            summary: article.summary || null,
            source: article.source,
            url: article.url,
            imageUrl: article.image || null,
            publishedAt: new Date(article.datetime * 1000),
          },
          update: {
            headline: article.headline,
            summary: article.summary || null,
          },
        });
      }
    }
    else if (forceRefresh) {
      console.log(
        `[News Sentiment API] Refresh blocked by 30-day cooldown for ${upperSymbol}`
      );
    }

    // 4. Fetch recent articles to display
    const recentArticles = await db.newsArticle.findMany({
      where: { symbol: upperSymbol },
      orderBy: { publishedAt: "desc" },
      take: 5,
      select: {
        id: true,
        headline: true,
        source: true,
        url: true,
        imageUrl: true,
        publishedAt: true,
        sentiment: true,
      },
    });

    // 5. Return response
    if (!cached) {
      return NextResponse.json({
        symbol: upperSymbol,
        available: false,
        message: "No news sentiment data available for this stock. Try a more popular ticker like AAPL or TSLA.",
      });
    }

    return NextResponse.json({
      symbol: upperSymbol,
      available: true,
      breakdown: {
        bullish: { percentage: cached.bullishPercent },
        bearish: { percentage: cached.bearishPercent },
        neutral: { percentage: cached.neutralPercent },
      },
      companyNewsScore: cached.companyNewsScore,
      articleCount: cached.articleCount,
      aiAnalysis: {
        summary: cached.summary,
        keyThemes: cached.keyThemes,
        sentimentStrength: cached.sentimentStrength,
        confidence: cached.confidence,
      },
      recentArticles,
      lastUpdated: cached.lastUpdated.toISOString(),
    });

  } catch (error) {
    console.error("[News Sentiment API] Error:", error);

    // Handle specific error types with user-friendly messages
    if (error instanceof FinnhubConfigError) {
      return NextResponse.json(
        {
          error: "News service not configured",
          details: error.message,
          configError: true,
          service: "finnhub",
        },
        { status: 503 } // Service Unavailable
      );
    }

    if (error instanceof FinnhubAPIError) {
      return NextResponse.json(
        {
          error: "News service error",
          details: error.message,
          apiError: true,
          service: "finnhub",
          statusCode: error.statusCode,
        },
        { status: 502 } // Bad Gateway
      );
    }

    if (error instanceof AnthropicConfigError) {
      return NextResponse.json(
        {
          error: "AI analysis service not configured",
          details: error.message,
          configError: true,
          service: "anthropic",
        },
        { status: 503 } // Service Unavailable
      );
    }

    if (error instanceof AnthropicAPIError) {
      return NextResponse.json(
        {
          error: "AI analysis failed",
          details: error.message,
          apiError: true,
          service: "anthropic",
        },
        { status: 502 } // Bad Gateway
      );
    }

    // Generic error fallback
    return NextResponse.json(
      { error: "Failed to fetch news sentiment", details: String(error) },
      { status: 500 }
    );
  }
}
