-- CreateTable
CREATE TABLE "RefreshJobState" (
    "id" TEXT NOT NULL,
    "lastRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefreshJobState_pkey" PRIMARY KEY ("id")
);
