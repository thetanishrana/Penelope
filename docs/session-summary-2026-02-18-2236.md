# Penelope Frontend UI/UX Audit Report

**Date**: 2026-02-17
**Scope**: Full frontend codebase — pages, components, styling/theming, API integration, state management, accessibility, and user flows
**Method**: Automated multi-agent deep exploration of all source files under `frontend/src/`

---

## Summary

| Severity | Count | Description |
|----------|------:|-------------|
| Critical | 6 | Bugs, data integrity, light-mode breakage |
| High | 9 | Major UX gaps, accessibility, validation |
| Medium | 13 | Consistency, duplication, missing guards |
| Low | 26 | Polish, minor accessibility, cosmetic |
| **Total** | **54** | |

---

## Critical Issues (6)

Issues that cause data integrity problems, broken rendering, or violate React correctness.

### C-1. QueryClient cache not cleared on logout — cross-user data leakage

| | |
|---|---|
| **Files** | `src/components/layout/AppShell.tsx` (logout handler), `src/stores/authStore.ts` |
| **Problem** | On logout only `queryKeys.user.current` is removed. Trade plans, watchlists, and briefing data from the previous user remain cached. If another user logs in on the same browser session, stale data briefly appears. |
| **Fix** | Call `queryClient.clear()` in the logout function to wipe all cached queries. |

### C-2. Silent failure on onboarding save

| | |
|---|---|
| **File** | `src/pages/Auth/Onboarding.tsx` (catch block) |
| **Problem** | If `updateProfile.mutateAsync` throws, the user is silently navigated to `/` with preferences unsaved and no error shown. |
| **Fix** | Show an error toast in the catch block before navigating. |

### C-3. Briefing data not invalidated after trade plan mutations

| | |
|---|---|
| **File** | `src/api/endpoints.ts` — `useCreateTradePlan`, `useActivatePlan`, `useClosePlan` |
| **Problem** | Daily Briefing's `portfolio_status` (open positions, daily P&L) is stale for up to 5 minutes after creating/activating/closing a trade plan because the briefing query is not invalidated. |
| **Fix** | Add `queryClient.invalidateQueries({ queryKey: queryKeys.briefing.daily })` to each trade plan mutation's `onSuccess` handler. |

### C-4. State mutation in render body — WatchlistStockDetail

| | |
|---|---|
| **File** | `src/pages/Watchlists/WatchlistStockDetail.tsx` |
| **Problem** | `if (watchlistItem && !alertsInitialized) { setAlertAbove(...); setAlertsInitialized(true); }` runs during render — a React anti-pattern that can cause infinite re-render loops. |
| **Fix** | Move the initialization logic into a `useEffect`. |

### C-5. EquityCurve hardcodes dark-only chart colors

| | |
|---|---|
| **File** | `src/pages/Portfolio/EquityCurve.tsx` — `CHART_BG`, `CHART_TEXT`, `CHART_GRID`, `CHART_BORDER` |
| **Problem** | Constants are hardcoded to dark-mode hex values. In light mode a near-black chart renders inside a white card. |
| **Fix** | Read resolved CSS custom property values via `getComputedStyle()` at mount time, and update on theme change. |

### C-6. Skeleton shimmer broken in light mode

| | |
|---|---|
| **File** | `src/styles/globals.css` — `@keyframes skeleton-shimmer` |
| **Problem** | Hardcoded dark zinc colors (`#27272a`, `#3f3f46`). In light mode, dark gray shimmer bars appear on a white background. |
| **Fix** | Replace hardcoded hex with `var(--bg-tertiary)` / `var(--bg-secondary)`. |

---

## High Priority Issues (9)

Significant UX impact — missing core interactions, accessibility barriers, or broken validation.

### H-1. No debounce on stock search

| | |
|---|---|
| **Files** | `src/pages/TradePlanner/StockSearch.tsx`, `src/pages/TradePlanner/PlanForm.tsx` |
| **Problem** | Every keystroke (from length >= 1) fires an API call. Typing "AAPL" = 4 requests. |
| **Fix** | Add a 300ms debounce before triggering the search query. |

### H-2. N+1 chart-data requests on Discover grid load

| | |
|---|---|
| **Files** | `src/pages/Discover/index.tsx` → `SetupCard` → `SetupMiniChart` |
| **Problem** | Each card independently fires `useSetupChartData(setupId)` — 20 simultaneous requests on page load. |
| **Fix** | Consider a batch endpoint, or lazy-load charts on viewport intersection with `IntersectionObserver`. |

### H-3. Portfolio page has no pagination

| | |
|---|---|
| **File** | `src/pages/Portfolio/index.tsx` |
| **Problem** | Only reads `.results` (first page) from `PaginatedResponse<TradePlan>`. Power users with 100+ plans only see page 1. Client-side sort only sorts the visible page. |
| **Fix** | Add a `Pagination` component (same pattern as Discover page). |

### H-4. Login / Register misidentifies server errors

| | |
|---|---|
| **Files** | `src/pages/Auth/Login.tsx`, `src/pages/Auth/Register.tsx` |
| **Problem** | All caught exceptions display "Invalid email or password" or "Email may already be in use" — even for 500s, network failures, or backend-down scenarios. |
| **Fix** | Check `error.response?.status` to differentiate 401/409 from 5xx/network errors and display appropriate messages. |

### H-5. Price alerts completely inaccessible on mobile

| | |
|---|---|
| **Files** | `src/components/layout/AppShell.tsx` (bell icon is `hidden md:flex`), `src/components/layout/MobileNav.tsx` |
| **Problem** | Mobile users have no way to view or manage price alerts — the bell icon is hidden below `md` breakpoint and MobileNav has no alerts entry. |
| **Fix** | Add an alerts indicator/drawer to the MobileNav component. |

### H-6. User menu and alerts panel have no click-outside-to-close

| | |
|---|---|
| **File** | `src/components/layout/AppShell.tsx` — `userMenuOpen`, `alertsOpen` state |
| **Problem** | Dropdowns only close on their trigger button click, not on outside clicks. This breaks standard UX expectations. |
| **Fix** | Add a `useEffect` with a document click listener, or use a headless UI popover component. |

### H-7. Form validation gaps across multiple forms

| | |
|---|---|
| **Files** | `src/pages/TradePlanner/PlanForm.tsx`, Activate/Close modals, Watchlist alert modal |
| **Problem** | (a) No message explaining why Save is disabled when stop >= entry zeroes out shares. (b) `targetPrice = 0` is allowed (nonsensical plan). (c) `parseFloat()` on invalid input sends `NaN` to server. (d) `alert_above` can be set lower than `alert_below`. |
| **Fix** | Add explicit validation with user-visible error messages for each case. |

### H-8. Modal accessibility gaps

| | |
|---|---|
| **File** | `src/components/ui/Modal.tsx` |
| **Problem** | No `aria-labelledby` on the dialog, no focus trap (Tab escapes modal), no focus restoration on close. |
| **Fix** | Add `aria-labelledby` pointing to the title, implement a focus trap, and restore focus to the trigger element on close. |

### H-9. Auth pages use raw HTML instead of design system components

| | |
|---|---|
| **Files** | `src/pages/Auth/Login.tsx`, `src/pages/Auth/Register.tsx` |
| **Problem** | Raw `<input>` and `<button>` elements instead of the shared `<Input>` and `<Button>` components. Missing `autocomplete` attributes. Styling will diverge if components are updated. |
| **Fix** | Refactor to use shared UI components and add `autocomplete="email"` / `autocomplete="current-password"`. |

---

## Medium Priority Issues (13)

Consistency problems, code duplication, missing navigation guards, and moderate polish gaps.

### M-1. Entry price color inconsistency

| | |
|---|---|
| **Files** | `SetupCard` / chart lines use cobalt `#2563EB`; `FloatingSummary` / `PlanToolbar` use Tailwind `blue-500` (`#3b82f6`) |
| **Problem** | Visually different blues represent the same concept (entry price). |
| **Fix** | Standardize on one blue color token across the app. |

### M-2. Two competing loading skeleton patterns

| | |
|---|---|
| **Files** | `DataTable` uses `skeleton-shimmer` (gradient animation); 8+ other locations use `animate-pulse` (opacity flash) |
| **Problem** | Inconsistent loading feel across pages. |
| **Fix** | Standardize on one skeleton pattern and extract to a reusable `<Skeleton>` component. |

### M-3. Purple AI-suggestion colors outside design system

| | |
|---|---|
| **File** | `src/pages/TradePlanner/PlanToolbar.tsx` — `border-purple-500/30`, `text-purple-400` |
| **Problem** | Purple is not a defined design token. |
| **Fix** | Add purple as a design token or use an existing accent token. |

### M-4. Dual naming: `accent` and `cobalt` both resolve to `#2563EB`

| | |
|---|---|
| **File** | `src/styles/globals.css` — theme definitions |
| **Problem** | Two token names for the same color creates fragmented usage. |
| **Fix** | Deprecate one name and standardize on the other. |

### M-5. Massive code duplication across forms and modals

| | |
|---|---|
| **Files** | `src/pages/Auth/Onboarding.tsx`, `src/pages/Profile/index.tsx`, `src/pages/Discover/SetupFilters.tsx`, `src/pages/Portfolio/PlanRow.tsx`, `src/pages/Watchlists/WatchlistItemRow.tsx` |
| **Problem** | (a) `SECTORS` array duplicated in 3 files. (b) Risk calculator UI fully duplicated between Onboarding and Profile. (c) PlanRow modals duplicated verbatim in card vs table view (4 modals x 2 = 8). (d) WatchlistItemRow same duplication pattern. |
| **Fix** | Extract shared constants to a single module and shared form sections to reusable components. |

### M-6. Tabs component missing ARIA roles

| | |
|---|---|
| **File** | `src/components/ui/Tabs.tsx` |
| **Problem** | No `role="tablist"`, `role="tab"`, `aria-selected`, `role="tabpanel"`, and no keyboard navigation (Arrow keys). |
| **Fix** | Add proper ARIA roles and keyboard arrow-key support per the WAI-ARIA tabs pattern. |

### M-7. Tooltip accessibility issues

| | |
|---|---|
| **File** | `src/components/ui/Tooltip.tsx` |
| **Problem** | No keyboard trigger (`onFocus`), no `role="tooltip"`, z-index conflicts with Modal (both `z-50`). |
| **Fix** | Add `onFocus`/`onBlur` triggers, `role="tooltip"`, and fix z-index layering. |

### M-8. No route guards for authenticated users on auth pages

| | |
|---|---|
| **Files** | `src/routes/login.tsx`, `src/routes/register.tsx`, `src/routes/onboarding.tsx` |
| **Problem** | Authenticated users can navigate to login/register. Users who completed onboarding can revisit `/onboarding`. |
| **Fix** | Add redirect guards that send authenticated users to the dashboard. |

### M-9. Missing "unsaved changes" guards on forms

| | |
|---|---|
| **Files** | `src/pages/TradePlanner/index.tsx`, `src/pages/Profile/index.tsx` |
| **Problem** | Navigating away mid-form loses all work with no warning. |
| **Fix** | Add a `beforeunload` event listener and/or a router navigation prompt. |

### M-10. Error states lack retry buttons

| | |
|---|---|
| **Files** | `src/pages/Discover/index.tsx`, `src/pages/Portfolio/index.tsx`, `src/pages/Watchlists/index.tsx`, `src/pages/Profile/index.tsx`, `src/pages/DailyBriefing/index.tsx` |
| **Problem** | Error banners say "check your connection" but have no "Try Again" button. User must refresh the entire page. |
| **Fix** | Add a retry button that calls `refetch()` from the relevant query. |

### M-11. Pagination state not in URL

| | |
|---|---|
| **File** | `src/pages/Discover/index.tsx` |
| **Problem** | Page number is client-side state. Refreshing on page 3 returns to page 1. No deep-linking or back-button support. |
| **Fix** | Sync pagination (and filters) to URL search params. |

### M-12. DST not handled in market status calculation

| | |
|---|---|
| **File** | `src/pages/DailyBriefing/MarketOverview.tsx` — `getMarketStatus()` |
| **Problem** | Hardcoded UTC offsets are off by 1 hour from March through November during daylight saving time. |
| **Fix** | Use `Intl.DateTimeFormat` with `timeZone: 'America/New_York'` or a timezone-aware library. |

### M-13. Error boundary exposes stack trace in production

| | |
|---|---|
| **File** | `src/routes/__root.tsx` — ErrorBoundary |
| **Problem** | Raw `error.stack` is rendered unconditionally, including in production builds. |
| **Fix** | Conditionally show stack trace only when `import.meta.env.DEV` is true. |

---

## Low Priority Issues (26)

Minor polish, cosmetic inconsistencies, and small accessibility improvements.

### L-1. No password visibility toggle on Login/Register
- **Files**: `src/pages/Auth/Login.tsx`, `src/pages/Auth/Register.tsx`
- **Fix**: Add an eye icon toggle to switch input type between `password` and `text`.

### L-2. No "Forgot password" link on Login page
- **File**: `src/pages/Auth/Login.tsx`
- **Fix**: Add a password recovery flow or at minimum a link placeholder.

### L-3. No password strength indicator on Register
- **File**: `src/pages/Auth/Register.tsx`
- **Fix**: Add a visual strength meter below the password field.

### L-4. addWatchlistItem mutation has no toast feedback
- **File**: `src/api/endpoints.ts` — `addWatchlistItem`
- **Fix**: Add success/error toast in the mutation's `onSuccess`/`onError` handlers.

### L-5. "Delete Plan" is actually "Cancel" — icon and terminology mismatch
- **File**: `src/pages/Portfolio/PlanRow.tsx`
- **Problem**: Uses `Trash2` icon and "Delete" terminology but the action is cancellation.
- **Fix**: Use an appropriate cancel icon and "Cancel Plan" label.

### L-6. StockDetail "Plan Trade" doesn't pass stock context to TradePlanner
- **File**: `src/pages/StockDetail/index.tsx`
- **Fix**: Pass stock ticker as a URL param or query parameter.

### L-7. WatchlistStockDetail missing "Plan Trade" cross-navigation
- **File**: `src/pages/Watchlists/WatchlistStockDetail.tsx`
- **Fix**: Add a "Plan Trade" button linking to the trade planner with stock context.

### L-8. WatchlistStockDetail missing InfoTip glossary on chart indicators
- **File**: `src/pages/Watchlists/WatchlistStockDetail.tsx`
- **Fix**: Add the same InfoTip pattern used in `StockDetail`.

### L-9. WatchlistItemList uses inline empty state instead of shared EmptyState
- **File**: `src/pages/Watchlists/WatchlistItemList.tsx`
- **Fix**: Refactor to use the shared `EmptyState` component.

### L-10. WatchlistHeader uses inline style instead of Tailwind
- **File**: `src/pages/Watchlists/WatchlistHeader.tsx`
- **Problem**: `style={{ maxWidth: "280px" }}` instead of Tailwind class.
- **Fix**: Use `max-w-[280px]`.

### L-11. MiniChart entry line uses cyan instead of cobalt
- **File**: `src/components/charts/MiniChart.tsx`
- **Problem**: Entry line uses `#06b6d4` (cyan) instead of `#2563EB` (cobalt), inconsistent with other charts.
- **Fix**: Use cobalt for consistency.

### L-12. `--text-inverse` token equals `--text-primary` in both themes
- **File**: `src/styles/globals.css`
- **Problem**: The inverse token has the same value as primary in both dark and light themes — semantically incorrect.
- **Fix**: Set `--text-inverse` to the opposite theme's primary text color.

### L-13. No `prefers-color-scheme` detection — always defaults to dark
- **File**: `src/stores/themeStore.ts`
- **Fix**: Check `window.matchMedia('(prefers-color-scheme: dark)')` on initial load.

### L-14. CANCELLED status uses warm gray instead of neutral
- **File**: `src/lib/constants.ts`
- **Problem**: Uses `gray-500` (warm tint) instead of `zinc-500` (neutral).
- **Fix**: Change to `zinc-500`.

### L-15. No Firefox scrollbar styling
- **File**: `src/styles/globals.css`
- **Problem**: Only webkit scrollbar styles are defined.
- **Fix**: Add `scrollbar-width: thin` and `scrollbar-color` for Firefox.

### L-16. Toast auto-dismiss timer not cleaned up on manual dismiss
- **Files**: `src/components/ui/Toast.tsx`, `src/stores/toastStore.ts`
- **Fix**: Call `clearTimeout` when a toast is manually dismissed.

### L-17. No exit animation on toast dismiss
- **File**: `src/components/ui/Toast.tsx`
- **Problem**: Rest of the app uses Framer Motion but toast has no exit animation.
- **Fix**: Add Framer Motion `exit` animation.

### L-18. Daily P&L header stat hidden on mobile
- **File**: `src/components/layout/AppShell.tsx`
- **Problem**: Uses `hidden sm:block` — invisible on mobile phones.
- **Fix**: Show in a different layout on mobile or remove the breakpoint hide.

### L-19. 10px text in FloatingSummary — accessibility concern
- **File**: `src/pages/TradePlanner/FloatingSummary.tsx`
- **Problem**: `text-[10px]` is below the recommended minimum of 12px.
- **Fix**: Increase to at least `text-xs` (12px).

### L-20. Icon-only buttons use `title` instead of `aria-label`
- **Files**: `src/pages/Portfolio/PlanRow.tsx`, `src/pages/Watchlists/WatchlistItemRow.tsx`
- **Fix**: Add `aria-label` to all icon-only buttons for screen reader support.

### L-21. Card padding inconsistent across pages
- **Files**: Various page components
- **Problem**: Mixed `p-4`, `p-5`, `p-6` on similar card elements.
- **Fix**: Standardize through the shared `Card` component.

### L-22. Grid gap values inconsistent across similar layouts
- **Files**: Various page components
- **Problem**: `gap-3` vs `gap-4` used interchangeably.
- **Fix**: Standardize gap values.

### L-23. Z-index scale not centralized — overlapping `z-50`
- **Files**: `src/components/ui/Modal.tsx`, `src/components/ui/Tooltip.tsx`, `src/components/layout/CommandPalette.tsx`
- **Fix**: Create a centralized z-index scale (constants or CSS variables).

### L-24. Filter state not persisted across sessions
- **File**: `src/stores/filterStore.ts`
- **Fix**: Persist filter state to `localStorage` or URL search params.

### L-25. Profile save button always enabled even with no changes
- **File**: `src/pages/Profile/index.tsx`
- **Fix**: Track dirty state and disable the button when no changes have been made.

### L-26. Hardcoded page size in Discover pagination
- **File**: `src/pages/Discover/index.tsx`
- **Problem**: Page size `20` is hardcoded in pagination calculation.
- **Fix**: Extract to a named constant (e.g., `PAGE_SIZE = 20`).

---

## Recommended Priority Order

### Phase 1 — Immediate (Critical)
Fix all 6 critical issues first. These are active bugs affecting data integrity, light-mode usability, and React correctness.

### Phase 2 — Next Sprint (High)
Address the 9 high-priority issues. Focus on accessibility (modal focus trap, ARIA), mobile UX (alerts), and validation gaps.

### Phase 3 — Ongoing (Medium)
Tackle the 13 medium issues as part of regular development. Code duplication (M-5) and design token cleanup (M-1, M-4) will pay dividends long-term.

### Phase 4 — Backlog (Low)
Schedule the 26 low-priority items as incremental polish. Many are quick wins (5-15 min each).

---

*Report generated via automated multi-agent codebase exploration.*
