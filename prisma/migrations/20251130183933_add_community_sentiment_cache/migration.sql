-- CreateTable
CREATE TABLE "CommunitySentimentCache" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "bullishCount" INTEGER NOT NULL,
    "bullishPercent" DOUBLE PRECISION NOT NULL,
    "bearishCount" INTEGER NOT NULL,
    "bearishPercent" DOUBLE PRECISION NOT NULL,
    "neutralCount" INTEGER NOT NULL,
    "neutralPercent" DOUBLE PRECISION NOT NULL,
    "qualityPostCount" INTEGER NOT NULL,
    "summary" TEXT,
    "keyThemes" JSONB,
    "sentimentStrength" TEXT,
    "confidence" TEXT,
    "lastUpdated" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunitySentimentCache_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CommunitySentimentCache_symbol_idx" ON "CommunitySentimentCache"("symbol");

-- CreateIndex
CREATE INDEX "CommunitySentimentCache_lastUpdated_idx" ON "CommunitySentimentCache"("lastUpdated");

-- CreateIndex
CREATE UNIQUE INDEX "CommunitySentimentCache_symbol_period_key" ON "CommunitySentimentCache"("symbol", "period");
