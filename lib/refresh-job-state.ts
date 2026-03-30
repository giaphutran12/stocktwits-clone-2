import { db } from "@/lib/db";
import { THIRTY_DAYS_MS, getCooldownRemainingMs } from "@/lib/refresh-policy";

export const CLEANUP_OLD_NEWS_JOB_ID = "cleanup-old-news";

export async function getMonthlyJobCooldownRemainingMs(jobId: string): Promise<number> {
  const state = await db.refreshJobState.findUnique({
    where: { id: jobId },
  });

  return getCooldownRemainingMs(state?.lastRunAt ?? null, THIRTY_DAYS_MS);
}

export async function markMonthlyJobRun(jobId: string, runAt = new Date()): Promise<void> {
  await db.refreshJobState.upsert({
    where: { id: jobId },
    update: {
      lastRunAt: runAt,
    },
    create: {
      id: jobId,
      lastRunAt: runAt,
    },
  });
}
