# Penelope — How to Use the Platform

## Overview

Penelope is a stock trading setup discovery platform. It scans the S&P 500 daily for technical patterns, scores them, and helps you plan trades with proper risk management.

The core workflow: **Discover setups → Plan a trade → Track it in your portfolio**

---

## Pages

### 1. Daily Briefing (`/`) — Your Morning Dashboard

This is the home page. Think of it as your trading command center each morning.

**What you see:**

- **Market Overview** — S&P 500, NASDAQ, VIX with current prices and changes
- **Portfolio Status** — Your account totals, open positions, daily P&L
- **Action Items** — Alerts like "AAPL hit stop loss" or "TSLA within 2% of stop"
- **Top Setups** — The best 5 setups the scanner found, filtered by your preferred sectors
- **Weekly Performance** — Win rate, closed trades, cumulative P&L for the week
- **Catalyst Calendar** — Upcoming earnings, FDA decisions, etc. for the next 7 days

**What to do here:** Check this first thing in the morning. It tells you what needs attention today. Click on any setup to explore it further.

---

### 2. Discover (`/discover`) — Find Trading Setups

This is where the scanner's results live. It shows all 20 setups detected today across the S&P 500.

**What you see:**

- **Filters (left sidebar)** — Narrow by setup type (Pullback, Breakout, etc.), sector, confidence score, price range, market cap
- **Sector Heatmap** — Visual overview of which sectors have the most setups
- **Setup Cards (main grid)** — Each card shows:
  - Stock ticker and name
  - Confidence score (0–100 gauge) — how strongly it matches winning patterns
  - R:R ratio — reward vs risk (green = good, red = bad)
  - Mini candlestick chart
  - Entry / Stop / Target price levels
  - "Plan Trade" button

**What to do here:**

1. Browse the cards, use filters to find setups that match your style
2. Click the info icons (circle-?) to learn what confidence score and R:R mean
3. Click a card to see full setup detail (explanation of why it was flagged)
4. Click **"Plan Trade"** on a card you like — this takes you to the Trade Planner with that setup pre-loaded
5. Click the star icon to add a stock to your watchlist

---

### 3. Trade Planner (`/trade-planner`) — Size & Plan Your Trade

This is where you turn a setup into an actual trade plan with specific share counts and risk management.

**What you see:**

- **Left: Interactive chart** — Full candlestick chart with EMA lines and draggable entry/stop/target lines
- **Right: Planning form** — Entry price, stop loss, target, position size calculator, upcoming catalysts

**What to do here:**

1. If you came from "Plan Trade" on Discover, the setup's entry/stop/target are pre-filled
2. **Drag the lines on the chart** to adjust entry, stop, and target visually — the form updates automatically
3. Or **type prices directly** in the form — the chart updates
4. The **position sizer** calculates how many shares to buy based on your account size and risk % (set these in Profile first)
5. Review the R:R ratio and risk amount
6. Click **Save** to create the trade plan — it appears in your Portfolio

---

### 4. Portfolio (`/portfolio`) — Track Your Trades

This is where all your trade plans live, organized by status.

**Tabs:**

- **Planned** — Trades you've planned but haven't entered yet
- **Active** — Trades you're currently in
- **Closed** — Completed trades (wins, losses, cancelled)
- **Analytics** — Performance dashboard with equity curve, win rate, profit factor

**What to do here:**

1. Check the **Planned** tab for trades waiting to trigger
2. Monitor the **Active** tab for open positions — watch for stop/target hits
3. Review the **Closed** tab to see your trade history and P&L
4. Use **Analytics** to track your overall performance over time
5. Click any trade row to view details or edit it in the Trade Planner

---

### 5. Watchlists (`/watchlists`) — Track Stocks You're Watching

Custom lists of stocks you want to keep an eye on.

**What to do here:**

1. Click **"New Watchlist"** to create a list (e.g., "Tech Breakouts", "Earnings This Week")
2. Use the **search box** to find and add stocks
3. Click any **ticker** to go to its Stock Detail page
4. You can also add stocks to watchlists from the star icon on Discover cards and Stock Detail pages

---

### 6. Stock Detail (`/stocks/:ticker`) — Deep Dive on a Stock

Full analysis page for a single stock.

**What you see:**

- Stock info (sector, industry, market cap)
- Full candlestick chart with toggleable EMA 9/20/50 overlays
- Upcoming catalysts for this stock

**What to do here:** Toggle EMAs on/off to analyze the trend, then click **"Plan Trade"** if you want to trade it.

---

### 7. Profile (`/profile`) — Your Settings

**Set these first — they affect everything else:**

1. **Account Size** — Your total trading capital (quick buttons: $5K, $10K, $25K, $50K, $100K)
2. **Risk Per Trade** — Percentage of account you risk per trade (slider, 0.5%–5%). Stay at 1–2% to be safe
3. **Preferred Sectors** — Select sectors you focus on. The Daily Briefing's "Top Setups" will filter to these. Leave empty to see all sectors

---

## Recommended First Steps

1. Go to **Profile** → set your account size, risk %, and preferred sectors → Save
2. Go to **Discover** → browse the 20 setups → find one with high confidence and good R:R
3. Click **"Plan Trade"** on that card
4. In Trade Planner, review the chart, adjust levels if needed, check the position size
5. **Save** the plan → it appears in **Portfolio** under the "Planned" tab
6. Create a **Watchlist** for stocks you want to monitor but aren't ready to trade yet

---

## Automation

The platform runs these tasks automatically every weekday (requires Celery Beat running):

| Task | Time (ET) | What it does |
|------|-----------|--------------|
| Ingest daily bars | 4:30 PM | Fetches that day's OHLCV data and computes indicators |
| Run setup discovery | 5:00 PM | Scans for new setups |
| Generate briefings | 6:00 AM | Pre-caches morning briefings |
| Refresh morning data | 9:35 AM | Clears stale caches after market open |

---

## Glossary

| Term | Meaning |
|------|---------|
| **Confidence Score** | A 0–100 score measuring how strongly a setup matches historically winning patterns. Above 70 is considered strong. |
| **R:R Ratio** | Potential profit vs potential loss. A 2:1 ratio means you gain $2 for every $1 risked. Higher is better — most pros look for at least 2:1. |
| **Entry Price** | The price you plan to buy at, ideally near a support level. |
| **Stop Loss** | The exit price for a losing trade to limit your downside. |
| **Target Price** | Your profit-taking price, usually placed at a resistance level. |
| **Position Sizing** | How many shares to buy based on your account size and risk tolerance. |
| **EMA** | Exponential Moving Average — a trend indicator that weights recent prices more heavily. |
| **Pullback to MA** | A setup where price pulls back to a rising moving average and bounces — a classic trend-continuation entry. |
| **Breakout** | A setup where price breaks above resistance with increased volume. |
| **Mean Reversion** | A setup betting that an over-extended price will return toward its average. |
| **Bullish Engulfing** | A two-candle reversal pattern where a large green candle fully engulfs the prior red candle. |
| **ATR** | Average True Range — a measure of daily price volatility. |
| **Catalyst** | An upcoming event (earnings, FDA decision, etc.) that could move a stock's price significantly. |
