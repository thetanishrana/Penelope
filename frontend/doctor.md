# react-doctor Report

**Tool:** react-doctor v0.0.28
**Date:** 2026-02-20
**Score:** 13 errors, 27 warnings across 30/109 files

Previous baseline (pre-fix): 18 errors, 98 warnings across 55/102 files.

---

## Errors

### E1: setState synchronously in useEffect (10 instances)

Calling `setState` in an effect body triggers cascading renders and blocks React Compiler optimization.

| # | File | Line | Code | Fix approach |
|---|------|------|------|-------------|
| 1 | `Watchlists/index.tsx` | 31 | `setSelectedId(first.id)` — auto-selects first watchlist when none selected | Derive `selectedId` with `useMemo`: `const selectedId = explicitId ?? watchlists[0]?.id ?? null` — eliminates effect entirely |
| 2 | `charts/PlanChart.tsx` | 331 | `setRrLabel(computeRiskReward(...))` — recomputes R:R label when prices change | Replace `useState` + `useEffect` with `useMemo`: `const rrLabel = useMemo(() => computeRiskReward(...), [entryPrice, stopLoss, targetPrice])` |
| 3 | `Backtest/DrawdownChart.tsx` | 63 | `setChartReady(true)` after chart init | Necessary for chart loading pattern — chart lib creates DOM outside React. Suppress or accept. |
| 4 | `layout/CommandPalette.tsx` | 77 | `setActiveIndex(0)` when palette opens | Move into the `open()` handler that sets `isOpen=true`, so both state updates happen in one event handler |
| 5 | `guidance/TourSpotlight.tsx` | 48 | `measure()` calls `setRect(...)` in a resize/scroll listener effect | The `setRect` call is inside event listeners (resize/scroll callbacks), not synchronous in the effect body. False positive — the synchronous call `measure()` on line 48 is the trigger. Move initial measure to a `useLayoutEffect` or call `measure()` outside the subscription effect. |
| 6 | `guidance/WelcomeTour.tsx` | 59 | `setReady(true)` after polling for DOM target | `waitForTarget()` sets `ready` via a setTimeout poll. Inherent to the pattern — tour waits for DOM elements to mount. Accept. |
| 7 | `Backtest/AnalysisTab.tsx` | 186 | `setReady(true)` after Rolling Sharpe chart init | Same chart loading pattern as #3. Accept. |
| 8 | `Backtest/DateRangePicker.tsx` | 58 | `setActivePreset(null)` when dates no longer match a preset | Derive `activePreset` with `useMemo`: `const activePreset = useMemo(() => detectActivePreset(startDate, endDate), [startDate, endDate])` — eliminates effect and state entirely |
| 9 | `Backtest/EquityCurveChart.tsx` | 113 | `setChartReady(true)` after chart init | Same chart loading pattern as #3. Accept. |
| 10 | `Discover/index.tsx` | 44 | `setPage(1)` when filters change | Move `setPage(1)` into each filter-change handler. The filter handlers already call `setSetupType(...)` etc., just add `setPage(1)` there. |

**Fixable:** #1, #2, #4, #8, #10 (5 of 10)
**Accept:** #3, #6, #7, #9 (chart init / tour polling — unavoidable)
**Needs review:** #5 (initial measure timing)

---

### E2: React Compiler — try/catch in callbacks (2 instances)

React Compiler cannot yet optimize value blocks (conditional/optional chaining) inside try/catch.

| # | File | Line | Code | Fix approach |
|---|------|------|------|-------------|
| 1 | `charts/PlanChart.tsx` | 97 | `priceFromY` uses try/catch around `coordinateToPrice()` | Compiler limitation. The try/catch is necessary — `coordinateToPrice` can throw when chart is destroyed. Accept. |
| 2 | `charts/PlanChartV2.tsx` | 91 | Same `priceFromY` pattern | Same. Accept. |

**Fixable:** None — compiler limitation with necessary error handling.

---

### E3: Impure function in render (1 instance)

| # | File | Line | Code | Fix approach |
|---|------|------|------|-------------|
| 1 | `ui/LoadingSkeleton.tsx` | 118 | `Math.random() * 40` in skeleton bar heights | Precompute random heights once with `useMemo` or a static array: `const heights = useMemo(() => Array.from({ length: 40 }, (_, i) => 20 + Math.sin(i * 0.4) * 30 + Math.random() * 40), [])` |

**Fixable:** Yes.

---

## Warnings

### W1: Large components (9 instances)

Components exceeding ~300 lines. Decomposition candidates.

| # | File | Lines | Split strategy |
|---|------|-------|---------------|
| 1 | `Backtest/BacktestForm.tsx` | 885 | Extract per-section sub-components + `SectionContent` (also fixes W11) |
| 2 | `Portfolio/PlanRow.tsx` | 703 | Extract `ActivateModal`, `CloseModal`, `DeleteModal`, `NotesModal` + split table/card views |
| 3 | `charts/PlanChartV2.tsx` | 551 | Extract chart init into `useChartSetup` hook, tooltip into sub-component |
| 4 | `charts/PlanChart.tsx` | 483 | Extract chart init into `usePlanChart` hook |
| 5 | `Watchlists/WatchlistStockDetail.tsx` | 477 | Extract alert form, price info sections |
| 6 | `layout/AppShell.tsx` | 464 | Extract `NotificationsPanel`, `MobileSidebar` |
| 7 | `TradePlanner/PlanForm.tsx` | 379 | Extract price inputs, account/risk section |
| 8 | `Auth/Onboarding.tsx` | 346 | Extract per-step components |
| 9 | `Watchlists/WatchlistItemRow.tsx` | 338 | Extract expanded detail section |

**Priority:** Low — structural, no runtime impact. Best done as separate PRs.

---

### W3: Array index used as key (10 instances)

All 10 instances are **static skeleton/loading arrays** or fixed calendar grids. None are dynamic lists that get reordered or filtered.

| # | File | Line | Context | Verdict |
|---|------|------|---------|---------|
| 1 | `Portfolio/RiskSummary.tsx` | 17 | `[1,2,3,4].map(i => ...)` skeleton | False positive — static |
| 2 | `Portfolio/PlanList.tsx` | 65 | `[1,2,3,4].map(i => ...)` skeleton | False positive — static |
| 3 | `Watchlists/WatchlistItemList.tsx` | 62 | `[1,2,3].map(i => ...)` skeleton | False positive — static |
| 4 | `ui/DataTable.tsx` | 38 | `[1,2,3,4].map(i => ...)` skeleton | False positive — static |
| 5 | `Watchlists/index.tsx` | 128 | `[1,2,3].map(i => ...)` skeleton | False positive — static |
| 6 | `Backtest/MonthlyReturns.tsx` | 82 | `Array.from({length:12}, (_, i) => ...)` — 12-month calendar | Low risk — fixed grid. Could use `key={monthNum}` |
| 7 | `Discover/SectorHeatmap.tsx` | 59 | `[1,2,3,4,5,6].map(i => ...)` skeleton | False positive — static |
| 8 | `Backtest/StockUniverseSelector.tsx` | 88 | `[1,2].map(i => ...)` skeleton | False positive — static |
| 9 | `DailyBriefing/PortfolioStatus.tsx` | 84 | `[1,2,3].map(i => ...)` skeleton | False positive — static |
| 10 | `DailyBriefing/index.tsx` | 40 | `[1,2,3].map(i => ...)` skeleton | False positive — static |

**Fixable:** #6 (use `key={monthNum}` instead of `key={i}`). Rest are false positives.

---

### W8: useEffect simulating event handler (2 instances)

| # | File | Line | Code | Fix approach |
|---|------|------|------|-------------|
| 1 | `layout/CommandPalette.tsx` | 75 | Sets `activeIndex=0` and focuses input when `isOpen` changes | Move into the handler that opens the palette |
| 2 | `TradePlanner/index.tsx` | 61 | Multi-field init effect populates form from `setup`/`existingPlan` | This is data sync (external → store), not an event handler. The effect runs once when query data arrives. False positive — accept. |

**Fixable:** #1 (overlaps with E1 #4). #2 is acceptable.

---

### W9: Multiple setState in single useEffect (2 instances)

| # | File | Line | setState count | Fix approach |
|---|------|------|---------------|-------------|
| 1 | `TradePlanner/index.tsx` | 61 | 5-6 calls | This initializes a Zustand store from fetched data — all calls batch in React 18+. Acceptable. Could be a single `initializeForm(setup)` action on the store. |
| 2 | `charts/PlanChartV2.tsx` | 429 | Multiple `setHoveredSuggest` / `setTooltipPos` | These are inside a crosshair event callback, not synchronous in the effect body. The effect just subscribes. False positive. |

**Fixable:** #1 (add `initializeForm` action to tradeFormStore). #2 is a false positive.

---

### W7: Too many useState calls (1 instance)

| # | File | Line | Count | Fix approach |
|---|------|------|-------|-------------|
| 1 | `Portfolio/PlanRow.tsx` | 27 | 5 | `openModal` (union), `editNotesValue`, `closeNotes`, `entryPriceInput`, `exitPriceInput`. The last 4 are independent form inputs for different modals. Could group modal-specific inputs into per-modal state objects, but the complexity may not justify it. Accept or defer to component decomposition (W1 #2). |

**Fixable:** Partially — decomposing PlanRow (W1 #2) naturally eliminates this.

---

### W11: Inline render function (1 instance)

| # | File | Line | Code | Fix approach |
|---|------|------|------|-------------|
| 1 | `Backtest/BacktestForm.tsx` | 394 | `renderSectionContent(section.key)` called inside JSX | Extract to `<SectionContent sectionKey={section.key} />` component. Overlaps with W1 #1 decomposition. |

**Fixable:** Yes — part of BacktestForm decomposition.

---

### W13: scale:0 animation (2 instances)

| # | File | Line | Code | Fix approach |
|---|------|------|------|-------------|
| 1 | `guidance/TourFAB.tsx` | 14 | `initial={{ scale: 0, opacity: 0 }}` | Change to `scale: 0.8` |
| 2 | `guidance/TourFAB.tsx` | 16 | `exit={{ scale: 0, opacity: 0 }}` | Change to `scale: 0.8` |

**Fixable:** Yes — trivial.

---

## Fix Priority

### Batch A — Quick fixes (no behavior change)

1. **E1 #2** — `PlanChart.tsx:331` — `setRrLabel` → `useMemo`
2. **E1 #8** — `DateRangePicker.tsx:58` — `setActivePreset` → `useMemo`
3. **E3 #1** — `LoadingSkeleton.tsx:118` — `Math.random()` → precomputed `useMemo`
4. **W13** — `TourFAB.tsx:14,16` — `scale: 0` → `scale: 0.8`
5. **W3 #6** — `MonthlyReturns.tsx:82` — `key={i}` → `key={monthNum}`

### Batch B — Event handler refactors (minor logic move)

6. **E1 #1** — `Watchlists/index.tsx:31` — derive `selectedId` instead of effect
7. **E1 #4 + W8 #1** — `CommandPalette.tsx:77` — move `setActiveIndex(0)` into open handler
8. **E1 #10** — `Discover/index.tsx:44` — move `setPage(1)` into filter handlers

### Batch C — Store consolidation

9. **W9 #1** — `TradePlanner/index.tsx:61` — add `initializeForm()` action to tradeFormStore

### Batch D — Component decomposition (separate PRs)

10. **W1** — All 9 large components
11. **W11** — BacktestForm `renderSectionContent` (part of W1 #1)
12. **W7** — PlanRow useState (resolved by W1 #2)

### Accept (no fix needed)

- **E1 #3, #7, #9** — Chart `setChartReady(true)` — inherent to chart library pattern
- **E1 #6** — WelcomeTour DOM polling — inherent to tour pattern
- **E2 #1, #2** — try/catch in `priceFromY` — React Compiler limitation
- **W3 #1-5, #7-10** — Static skeleton arrays — false positives
- **W8 #2** — TradePlanner init effect — data sync, not event simulation
- **W9 #2** — PlanChartV2 crosshair handler — false positive (setState in callback, not effect body)
