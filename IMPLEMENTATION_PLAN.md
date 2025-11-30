# AI Pause Feature - Implementation Plan

## Overview
This plan implements AI pause notifications and manual refresh controls for when `PAUSE_ALL = true` in `lib/anthropic.ts`. The feature pauses LLM processing to save API costs while showing users that AI features are temporarily unavailable.

## Dependency Analysis

### Task Dependencies
- **Backend API**: No dependencies - provides information to frontend
- **UI Components**: Depend on API being available first
- **Rate Limiting**: Depends on component creation (adds state to existing component)
- **Inngest Jobs**: Standalone - can be modified independently

### Execution Strategy
Tasks are organized into **3 execution waves** for maximum parallelization:

---

## WAVE 1: Backend Setup (No Dependencies)

These can all run in parallel because they don't depend on each other.

### Task 1.1: Create Config Status API
- **File**: `app/api/config/status/route.ts` (CREATE)
- **What**: Simple GET endpoint that exposes `PAUSE_ALL` state
- **Returns**: `{ pauseAll: boolean }`
- **Why**: Frontend needs to know if AI is paused
- **Complexity**: **SIMPLE**
- **Dependencies**: None
- **Est. Time**: 5-10 min

### Task 1.2: Add Refresh Query Param Support to Sentiment API
- **File**: `app/api/stocks/[symbol]/sentiment/route.ts` (MODIFY)
- **What**: Add `?refresh=true` query parameter to skip cache
- **Where**: Line 56-60 (after period validation)
- **How**: Check for `refresh` param and set cache freshness to false if present
- **Complexity**: **SIMPLE**
- **Dependencies**: None
- **Est. Time**: 5 min

### Task 1.3: Update Inngest Functions to Respect PAUSE_ALL
- **File**: `lib/inngest/functions.ts` (MODIFY)
- **What**: Add `PAUSE_ALL` check to cron jobs before processing
- **Lines to Modify**:
  - Line 164: `refreshNewsSentimentFunction` (cron: */30)
  - Line 309: `cleanupOldNewsFunction` (cron: daily)
- **How**: Early return/skip if `PAUSE_ALL` is true
- **Why**: Prevent API calls when AI is paused
- **Complexity**: **SIMPLE**
- **Dependencies**: None
- **Est. Time**: 10 min

---

## WAVE 2: UI Components (Depends on Wave 1)

These can run in parallel AFTER Wave 1 is complete, because they all use the status API but don't depend on each other.

### Task 2.1: Create AI Pause Banner Component
- **File**: `components/ui/ai-pause-banner.tsx` (CREATE)
- **What**: Dismissible amber banner showing AI is paused
- **Features**:
  - Amber/warning color (use Tailwind `bg-amber-500/10`, `text-amber-700`)
  - Dismissible with X button
  - Icon: AlertCircle from lucide-react
  - Message: "AI features are temporarily paused to reduce costs"
  - Store dismiss state in localStorage (`ai-pause-banner-dismissed`)
  - Re-show if user refreshes or clears localStorage
- **Complexity**: **SIMPLE**
- **Dependencies**: Task 1.1 (Config API exists)
- **Est. Time**: 15 min

### Task 2.2: Add Banner to Root Layout
- **File**: `app/layout.tsx` (MODIFY)
- **What**: Include `<AIPauseBanner />` in layout
- **Where**: After `<Header />` component (line 40)
- **Why**: Shows to all users globally if AI is paused
- **Complexity**: **SIMPLE**
- **Dependencies**: Task 2.1 (Banner component exists)
- **Est. Time**: 5 min

### Task 2.3: Add Refresh Button to Community Sentiment Component
- **File**: `components/stock/community-sentiment.tsx` (MODIFY)
- **What**: Add refresh button to period toggle section
- **Where**: Line 112-127 (period toggle buttons area)
- **How**:
  - Add "Refresh" button next to period toggle
  - Use `RefreshCw` icon from lucide-react
  - Call `fetchData(true)` with cache bypass (`?refresh=true`)
  - Show spinner while refreshing
  - Disable during refresh
- **Complexity**: **MEDIUM**
- **Dependencies**: Task 1.2 (Refresh API param exists)
- **Est. Time**: 15 min

### Task 2.4: Add Rate Limiting to News Sentiment Refresh Button
- **File**: `components/stock/news-sentiment.tsx` (MODIFY)
- **What**: Add 30-second cooldown to existing refresh button (already exists at line 251)
- **Where**: Lines 64-106 (in fetchData function)
- **How**:
  - Add `useState` for last refresh timestamp
  - Check timestamp before allowing refresh
  - Disable button if refresh happened < 30s ago
  - Show remaining cooldown time in button title/tooltip
- **Example**: "Refresh (cooldown: 25s)"
- **Complexity**: **MEDIUM**
- **Dependencies**: Task 1.2 (Refresh API param exists)
- **Est. Time**: 15 min

---

## WAVE 3: Integration & Testing (Depends on Wave 2)

### Task 3.1: Test End-to-End Flow
- **What**: Manually test all features work together
- **Steps**:
  1. Set `PAUSE_ALL = true` in `lib/anthropic.ts`
  2. Reload browser - verify pause banner appears
  3. Click dismiss - banner should hide
  4. Refresh page - banner reappears (localStorage cleared)
  5. Navigate to stock page
  6. Click refresh button on Community Sentiment - should bypass cache
  7. Try refresh button on News Sentiment - verify 30s cooldown works
  8. Check browser console - no API errors
  9. Set `PAUSE_ALL = false` - banner should disappear
- **Complexity**: **SIMPLE**
- **Dependencies**: All previous tasks
- **Est. Time**: 15 min

---

## Implementation Checklist

### Wave 1 (No Dependencies - Start First)
- [ ] Create `/api/config/status` endpoint
- [ ] Add refresh param to sentiment API
- [ ] Update Inngest functions with PAUSE_ALL checks

### Wave 2 (After Wave 1)
- [ ] Create AI pause banner component
- [ ] Add banner to layout.tsx
- [ ] Add refresh button to community sentiment
- [ ] Add cooldown to news sentiment refresh

### Wave 3 (After Wave 2)
- [ ] Full end-to-end testing

---

## File Modifications Summary

### Files to CREATE
1. `app/api/config/status/route.ts`
2. `components/ui/ai-pause-banner.tsx`

### Files to MODIFY
1. `app/api/stocks/[symbol]/sentiment/route.ts` - Add refresh param
2. `app/layout.tsx` - Add banner
3. `lib/inngest/functions.ts` - Add PAUSE_ALL checks
4. `components/stock/community-sentiment.tsx` - Add refresh button
5. `components/stock/news-sentiment.tsx` - Add cooldown

---

## Technical Notes

### localStorage Keys
- `ai-pause-banner-dismissed` (boolean) - Stores banner dismiss state

### Query Parameters
- `/api/stocks/[symbol]/sentiment?refresh=true` - Force refresh
- `/api/stocks/[symbol]/news-sentiment?refresh=true` - Already supported

### Rate Limiting Details
- **Community Sentiment**: No built-in limit (can refresh anytime)
- **News Sentiment**: 30-second cooldown between refreshes
- Cooldown resets on page refresh/reload

### Component States
- **Banner**: Shows unless dismissed OR PAUSE_ALL = false
- **Refresh Buttons**: Disabled during request, disabled during cooldown
- **Spinners**: Show during refresh state

---

## Testing Scenarios

### Scenario 1: Fresh User Visit with PAUSE_ALL = true
1. User lands on site
2. Pause banner visible
3. User can dismiss
4. Banner gone until refresh
5. After refresh, banner reappears

### Scenario 2: Stock Page Refresh Actions
1. User on stock page
2. Community Sentiment: Click refresh multiple times (no limit)
3. News Sentiment: Click refresh, wait 30s, click again
4. Verify data updates, no errors

### Scenario 3: PAUSE_ALL Toggle
1. Set PAUSE_ALL = true, reload
2. Banner shows
3. Set PAUSE_ALL = false, reload
4. Banner disappears
5. All refresh buttons work normally

---

## Code Examples (Reference)

### Config Status API Response
```json
{
  "pauseAll": true,
  "message": "AI features are temporarily paused"
}
```

### Banner Component Props
```typescript
interface AIPauseBannerProps {
  dismissible?: boolean; // default: true
}
```

### Refresh Button Implementation
```typescript
const [lastRefreshTime, setLastRefreshTime] = useState<number>(0);
const refreshCooldown = 30000; // 30 seconds in ms

const handleRefresh = () => {
  const now = Date.now();
  if (now - lastRefreshTime < refreshCooldown) {
    // Show cooldown message
    return;
  }
  setLastRefreshTime(now);
  fetchData(true);
};
```

---

## Post-Implementation

After all tasks complete:
1. Run `npm run build` to verify no TypeScript errors
2. Test in development environment
3. Commit changes with message: "Add AI pause UI and manual refresh controls"
4. PR should include all files from Wave 1, 2, and 3

