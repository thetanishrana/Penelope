# Penelope

**Your personal swing trading assistant — 15 minutes a day, every stock in view.**

[![Stars](https://img.shields.io/github/stars/thetanishrana/Penelope?style=flat-square)](https://github.com/thetanishrana/Penelope/stargazers)
[![Last Commit](https://img.shields.io/github/last-commit/thetanishrana/Penelope?style=flat-square)](https://github.com/thetanishrana/Penelope/commits/main)
[![License](https://img.shields.io/github/license/thetanishrana/Penelope?style=flat-square)](LICENSE)

![Django](https://img.shields.io/badge/Django-5.1-092E20?style=flat-square&logo=django&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Celery](https://img.shields.io/badge/Celery-5.4-37814A?style=flat-square&logo=celery&logoColor=white)
![TimescaleDB](https://img.shields.io/badge/TimescaleDB-PG16-orange?style=flat-square)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?style=flat-square&logo=redis&logoColor=white)

---

## What is Penelope?

Penelope is a full-stack swing trading assistant that consolidates your entire pre-market and post-market workflow into a single 15-minute daily review. It automatically ingests market data, detects high-probability chart patterns, scores each setup with a machine-learning model, and delivers a prioritised morning briefing — replacing the 4–6 disconnected tools most traders juggle every day.

---

## Screenshots

<table>
  <tr>
    <td><strong>Morning Briefing</strong><br/><img src="docs/screenshots/briefing.png" width="440"/></td>
    <td><strong>Top Setups &amp; Catalysts</strong><br/><img src="docs/screenshots/briefing-setups.png" width="440"/></td>
  </tr>
  <tr>
    <td><strong>Setup Discovery</strong><br/><img src="docs/screenshots/discover.png" width="440"/></td>
    <td><strong>Trade Planner</strong><br/><img src="docs/screenshots/trade-planner.png" width="440"/></td>
  </tr>
  <tr>
    <td><strong>Portfolio</strong><br/><img src="docs/screenshots/portfolio.png" width="440"/></td>
    <td><strong>Watchlists</strong><br/><img src="docs/screenshots/watchlists.png" width="440"/></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><strong>Backtest</strong><br/><img src="docs/screenshots/backtest.png" width="600"/></td>
  </tr>
</table>

---

## Features

### Morning Briefing
A structured daily briefing generated at 6 AM with a personalised watchlist, active setups, macro context, and economic catalysts — everything needed to open with a clear game plan.

### Setup Discovery
Automated end-of-day pattern detection across your entire stock universe: flags, pennants, bull/bear flags, breakouts, consolidations, and more. Each setup is scored by a trained ML model and ranked by conviction.

### Trade Plans
Full trade-plan lifecycle management — from initial idea (`PLANNED`) through execution (`ACTIVE`) to close (`CLOSED`). Built-in position sizing calculator and risk/reward analysis per plan.

### Watchlists & Price Alerts
Create and manage multiple watchlists with real-time price alerts. Alerts fire automatically via the Celery beat pipeline at market close.

### Market Data & Charts
Interactive OHLCV charts powered by Lightweight Charts with 14 computed technical indicators (RSI, MACD, Bollinger Bands, ATR, and more) stored per-bar in TimescaleDB.

### Backtests
Historical pattern backtest runner to validate setup performance before committing capital.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Django 5.1, Django REST Framework, SimpleJWT, django-allauth |
| **ML / Analytics** | scikit-learn, pandas, numpy, ta (technical analysis) |
| **Data Ingestion** | yfinance, Polygon.io API |
| **Task Queue** | Celery 5.4 + Redis, django-celery-beat |
| **Database** | TimescaleDB (PostgreSQL 16) |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4 |
| **State / Data** | TanStack Query v5, Zustand, Axios |
| **Charts** | Lightweight Charts v4 |
| **Infrastructure** | Docker Compose, Nginx, Gunicorn |
| **API Docs** | drf-spectacular (OpenAPI 3) |

---

## Architecture

```
Browser (React 19 + Vite)
        │  REST /api/v1/*
        ▼
Django REST Framework (Gunicorn)
        │               │
        ▼               ▼
  TimescaleDB       Redis (broker)
   (PG 16)              │
                         ▼
                  Celery Workers + Beat
                  (ingestion, detection,
                   scoring, briefings)
```

All market data flows through the post-market pipeline: **ingest bars → compute indicators → detect patterns → ML score → generate briefing**. Beat schedules ensure fresh data is ready before the next trading day opens.

---

## Local Development

### Prerequisites

- Docker Desktop
- Make
- A `.env` file at the project root (see below)

### 1. Clone

```bash
git clone https://github.com/thetanishrana/Penelope.git
cd Penelope
```

### 2. Configure environment

Create a `.env` file at the project root. At minimum:

```env
SECRET_KEY=your-django-secret-key
DATABASE_URL=postgres://penelope:penelope@db:5432/penelope
REDIS_URL=redis://redis:6379/0

# Optional data providers
POLYGON_API_KEY=your-polygon-key
```

### 3. Start all services

```bash
make build   # build images (first time or after dependency changes)
make up      # start TimescaleDB, Redis, Django, Celery worker+beat, Vite frontend
```

The app will be available at:
- Frontend: http://localhost:5173
- Backend API: http://localhost:8000/api/v1/
- Flower (Celery monitor): http://localhost:5555

### 4. Run migrations

```bash
make migrate
```

### 5. Seed stock universe & backfill historical data

```bash
make seed      # seed S&P 500 + other tracked tickers
make backfill  # pull historical OHLCV bars for all seeded stocks
```

---

## Make Commands

| Command | Description |
|---|---|
| `make up` | Start all Docker services in detached mode |
| `make down` | Stop and remove containers |
| `make build` | Build or rebuild Docker images |
| `make logs` | Tail logs from all services |
| `make migrate` | Run Django database migrations |
| `make makemigrations` | Create new Django migration files |
| `make shell` | Open Django management shell |
| `make test` | Run pytest inside the backend container |
| `make seed` | Seed the stock universe (`seed_stocks`) |
| `make backfill` | Backfill historical OHLCV data (`backfill_data`) |
| `make lint` | Run flake8 (backend) + ESLint (frontend) |
| `make format` | Run Black formatter on backend code |
| `make flower` | Start Flower task monitor |

---

## Automated Schedule

Celery Beat runs the following tasks on New York time:

| Task | Schedule | Description |
|---|---|---|
| `open-refresh` | Mon–Fri 10:00 AM ET | Refresh bars and recompute indicators at market open |
| `warm-market-indices` | Mon–Fri every 4 min, 6 AM–8 PM | Keep market index cache warm for the dashboard |
| `refresh-morning-data` | Mon–Fri 9:35 AM ET | Refresh pre-market catalyst and macro data |
| `daily-pipeline` | Mon–Fri 4:30 PM ET | Full pipeline: ingest bars → indicators → discovery → alerts |
| `generate-briefings` | Mon–Fri 6:00 AM ET | Generate personalised morning briefings for all users |
| `refresh-catalysts` | Sunday 6:00 PM ET | Pull upcoming earnings, economic events, and macro catalysts |
| `retrain-ml-model` | Sunday 7:00 PM ET | Retrain the setup scoring ML model on the latest labelled data |

---

## Project Structure

```
Penelope/
├── backend/
│   ├── apps/
│   │   ├── backtests/          # Backtest runner
│   │   ├── briefings/          # Daily briefing, catalysts, alerts engine
│   │   ├── market_data/        # Stock model, DailyBar (OHLCV + indicators)
│   │   ├── setups/             # Pattern detectors, ML scorer, discovery pipeline
│   │   ├── trades/             # TradePlan CRUD with lifecycle management
│   │   ├── users/              # Custom User model, JWT, Google OAuth
│   │   └── watchlists/         # Watchlists and price alerts
│   ├── common/                 # Shared utilities (pagination, exceptions, SSE)
│   └── config/
│       ├── celery.py           # Beat schedule
│       └── settings/           # base / dev / prod / test
├── frontend/
│   └── src/
│       ├── api/                # Axios client + all TanStack Query hooks
│       ├── components/         # Shared UI components
│       ├── hooks/              # Custom React hooks
│       ├── pages/              # Route-level page components
│       ├── stores/             # Zustand state stores
│       └── types/              # Shared TypeScript types
├── infra/
│   ├── docker-compose.yml      # Dev compose (DB, Redis, backend, workers, Vite)
│   ├── docker-compose.prod.yml # Production compose with Nginx
│   └── scripts/               # DB init scripts
├── docs/                       # Additional documentation
└── Makefile                    # Top-level developer commands
```
