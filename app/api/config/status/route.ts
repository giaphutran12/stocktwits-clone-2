/**
 * /api/config/status - Application Status Endpoint
 *
 * GET: Returns current AI feature status
 *
 * Response:
 * {
 *   pauseAll: boolean,
 *   message: string
 * }
 */

import { NextResponse } from 'next/server';
import { PAUSE_ALL } from '@/lib/anthropic';

export async function GET() {
  return NextResponse.json({
    pauseAll: PAUSE_ALL,
    message: PAUSE_ALL
      ? 'AI features are temporarily paused'
      : 'AI features are active',
  });
}
