# Trade Planner UX Spec

## Vision: Chart-First Trade Planning

The chart dominates the viewport. Users place levels (entry, stop, target) via toolbar mode buttons by clicking on the chart. A floating summary card progressively reveals as levels are set.

## Layout

- **Full-width chart** — no sidebar split
- **Toolbar** — horizontal bar below chart with Entry/Stop/Target toggle buttons + Suggest buttons
- **Floating summary card** — overlays bottom-right of chart, appears progressively

## Interaction Model

### Mode-Based Click Placement
1. User clicks a toolbar button (Entry, Stop, or Target) to enter placement mode
2. User clicks on chart to place the level at that price
3. Mode auto-clears after placement (or user presses Esc)
4. Keyboard shortcuts: `1`=Entry, `2`=Stop, `3`=Target, `Esc`=clear

### Visual Feedback
- **Shading zones**: green (entry→target), red (entry→stop) filled rectangles on chart
- **Thermometer bar**: right-edge indicator showing proportional R:R
- **Suggest lines**: dashed purple price lines with reasoning tooltip

## Floating Summary Card

### Progressive Disclosure
- **Hidden**: no levels set
- **Badge**: 1-2 levels set → count pill ("2/3 levels set")
- **Expanded**: all 3 levels → full card with position sizing, risk warnings, save buttons
- **Minimized**: compact pill ("AAPL | 2.0:1 | 138 shr")

### Card Contents (expanded)
- Stock ticker + name
- Entry/Stop/Target prices (read-only, colored)
- Account size input + risk % slider
- Computed: shares, risk amount, R:R, capital deployed
- Inline risk warnings
- Collapsible notes textarea
- Save Plan + Save & Activate buttons

## Suggest Levels

Backend endpoint `POST /api/v1/trade-plans/suggest/` returns suggested stop/target based on:
- Setup type (PULLBACK_MA, BREAKOUT, MEAN_REVERSION, etc.)
- ATR-14, EMA-20, EMA-50, swing highs/lows
- Default 2:1 R:R target

## Stock Search

Compact search input in page header. Shows selected stock as chip. Reuses existing `useStocks` hook.

## Navigation

- From Discover: `?setup=<id>` pre-populates levels from setup
- From Portfolio: `/$id` loads existing plan for editing
- Manual: search and select stock, then place levels
