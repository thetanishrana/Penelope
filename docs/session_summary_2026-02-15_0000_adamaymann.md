# Session Summary — 2026-02-15

## Objective

Improve chart axes and labels across all charting components for swing trader readability.

## Files Modified

| File | Change |
|------|--------|
| `frontend/src/components/charts/chartTheme.ts` | Added `CHART_FONT`, `swingTickMarkFormatter`, `formatVolumeLabel` |
| `frontend/src/components/charts/CandlestickChart.tsx` | Font, tick formatter, volume hover overlay, disposal fix |
| `frontend/src/components/charts/PlanChart.tsx` | Font, tick formatter |
| `frontend/src/components/charts/IndicatorPanel.tsx` | `showTimeAxis` prop, axis labels on reference lines, font, RSI precision |
| `frontend/src/components/charts/MiniChart.tsx` | Enabled both axes, bumped height 80→130px, 9px font |
| `frontend/src/pages/StockDetail/index.tsx` | Wired `showTimeAxis` to bottom-most indicator panel |
| `frontend/src/pages/Discover/SetupDetail.tsx` | `showTimeAxis` on RSI panel, null guard on `setup.features` |
| `frontend/src/pages/Discover/SetupCard.tsx` | Updated MiniChart height, fixed `<p>`→`<span>` nesting |

## Key Decisions

- **Geist Mono** as the canvas font across all charts — matches the app's `font-data` class.
- **Swing tick formatter**: "2025" at year boundaries, "Feb" at month boundaries, "Mon 15" for individual days. Appropriate for daily bars viewed over weeks/months.
- **Volume label** renders as a hover overlay (`Vol 1.2M`) in bottom-left of the candlestick chart area, not as a permanent fixture.
- **showTimeAxis** defaults to `false` on IndicatorPanel. Only the bottom-most panel in a stack gets the time axis to avoid redundancy.
- **MiniChart** on Discover setup cards now shows both price and time axes at 130px height (was 80px with no axes).

## Issues Encountered and Fixes

### 1. `Object.entries requires input not be null or undefined`
- **Where**: `SetupDetail.tsx` line 87
- **Cause**: `setup.features` can be null from the API.
- **Fix**: `Object.entries(setup.features ?? {})`
- **Lesson**: Always null-guard object destructuring from API responses.

### 2. `Error: Object is disposed` (lightweight-charts)
- **Where**: `CandlestickChart.tsx` — annotation and EMA cleanup effects
- **Cause**: On unmount, React runs all cleanup effects. The annotation cleanup called `series.removePriceLine()` which triggered an internal `requestAnimationFrame` repaint on a canvas that `chart.remove()` had already disposed.
- **Fix**: Null out `chartRef.current` **before** calling `chart.remove()`. Cleanup effects for annotations and EMAs check `chartRef.current` and bail out if null.
- **Lesson**: With lightweight-charts, always null the ref before disposal. Any method call on a disposed chart can trigger async repaints that throw.

### 3. `Value is undefined` on EMA `removeSeries`
- **Where**: `CandlestickChart.tsx` EMA update effect
- **Cause**: Stale series refs from a previous chart instance being passed to `removeSeries` on a new chart.
- **Fix**: Wrap `removeSeries` in try-catch.
- **Lesson**: Series refs don't survive chart recreation. Always guard removal calls.

### 4. HTML nesting: `<div>` inside `<p>`
- **Where**: `SetupCard.tsx` line 97
- **Cause**: `<InfoTip>` renders a `<div>` (via Tooltip), nested inside a `<p>` tag.
- **Fix**: Changed `<p>` to `<span>`.
- **Lesson**: Components that render block elements (tooltips, popovers) can't be children of `<p>`, `<span>`, or other inline elements.

### 5. TypeScript `noUncheckedIndexedAccess`
- **Where**: `chartTheme.ts` — array indexing `SHORT_MONTHS[d.getMonth()]`
- **Cause**: With strict index checking enabled, array access returns `T | undefined`.
- **Fix**: Non-null assertion `!` since `getMonth()` always returns 0-11 and the array has exactly 12 entries.
- **Lesson**: This project has `noUncheckedIndexedAccess` enabled. Use `!` for known-safe array access.

## Things to Always Remember

- **lightweight-charts disposal order**: Null refs → then `chart.remove()`. Never the reverse.
- **IndicatorPanel stacking**: Bottom panel gets `showTimeAxis`. When both RSI and MACD are on, MACD (bottom) shows the axis; RSI shows it only when MACD is off.
- **MiniChart is separate from CandlestickChart** — it lives at `components/charts/MiniChart.tsx` and is used only in Discover `SetupCard`. It has no crosshair, no scrolling, no interaction.
- **`setup.features`** can be null from the backend — always guard.
- **InfoTip renders a `<div>`** — cannot be placed inside inline/phrasing elements.
- **`bun`** is the package manager for this project, not npm/yarn.
- **Type checking**: `bun run type-check` runs `tsc --project tsconfig.app.json`.

---

# Session 2 — Infrastructure & CI/CD Improvements

## Objective

Fix misconfigurations in the GitHub Actions CI workflow, align Dockerfiles with project conventions (bun over npm), harden test settings, and add automated dependency management.

## Files Modified

| File | Change |
|------|--------|
| `backend/config/settings/test.py` | Added `briefings` cache alias to prevent `InvalidCacheBackendError`; use `DATABASE_URL` when set (CI uses TimescaleDB), fall back to SQLite in-memory for local speed |
| `.github/workflows/ci.yml` | Switched frontend job from Node/npm to `oven-sh/setup-bun@v2` + `bun install --frozen-lockfile`; fixed `DJANGO_SETTINGS_MODULE` from `config.settings.dev` to `config.settings.test`; added `concurrency` block to cancel stale runs on same branch; added `makemigrations --check --dry-run` step to catch missing migrations |
| `frontend/Dockerfile` | Base image `node:20-alpine` → `oven/bun:1-alpine`; `npm ci` → `bun install --frozen-lockfile`; `npm run dev` → `bun run dev`; copy `bun.lock` instead of `package-lock.json` |
| `frontend/Dockerfile.prod` | Builder stage `node:20-alpine` → `oven/bun:1-alpine`; `npm ci` → `bun install --frozen-lockfile`; `npm run build` → `bun run build` |
| `.github/dependabot.yml` | **New file** — weekly automated dependency update PRs for pip (`/backend`), npm (`/frontend`), and github-actions (`/`) |
| `frontend/package-lock.json` | **Deleted** — `bun.lock` is the canonical lockfile |

## Issues Addressed

### 1. npm used everywhere despite bun mandate
- **Where**: CI workflow, both frontend Dockerfiles
- **Problem**: `npm ci` / `npm run` commands contradicted the project's `bun` requirement. Both `bun.lock` and `package-lock.json` existed, causing potential install inconsistencies.
- **Fix**: Replaced all npm references with bun equivalents. Deleted `package-lock.json`.

### 2. Test settings missing `briefings` cache alias
- **Where**: `backend/config/settings/test.py`
- **Problem**: After infrastructure changes added `caches["briefings"]` usage in briefing tasks/services, test settings only defined `default` cache. Any test hitting briefing code would crash with `InvalidCacheBackendError`.
- **Fix**: Added `briefings` key pointing to `LocMemCache`.

### 3. CI env var mismatch + wasted TimescaleDB container
- **Where**: `ci.yml` backend job, `test.py`
- **Problem**: CI set `DJANGO_SETTINGS_MODULE=config.settings.dev` (misleading, though pytest.ini overrides it). More critically, `test.py` hardcoded SQLite, making the TimescaleDB service container run for nothing — migrations including hypertable conversion were never validated.
- **Fix**: Set `DJANGO_SETTINGS_MODULE=config.settings.test` in CI; made `test.py` conditionally use `DATABASE_URL` via `django-environ` (already a dependency), falling back to SQLite when unset.

### 4. No concurrency control
- **Problem**: Multiple pushes to the same PR branch triggered parallel CI runs, wasting Actions minutes.
- **Fix**: Added top-level `concurrency` block with `cancel-in-progress: true`, grouped by workflow + ref.

### 5. No migration check
- **Problem**: Model changes without corresponding migration files could be merged silently.
- **Fix**: Added `makemigrations --check --dry-run` step that fails CI if migrations are out of date.

### 6. No automated dependency updates
- **Problem**: No mechanism to receive security patches or version bumps for pip, npm, or Actions dependencies.
- **Fix**: Added `.github/dependabot.yml` with weekly schedules and PR limits (5 for pip/npm, 3 for Actions).

## Key Decisions

- **Conditional DATABASE_URL in test.py**: CI provides `DATABASE_URL` → tests run against TimescaleDB (validates real migrations including hypertable). Local `pytest` without the env var → SQLite in-memory for speed. This avoids maintaining two separate test settings files.
- **`oven/bun:1-alpine`** as Docker base image for frontend — matches the official bun image tag pattern, Alpine for minimal size.
- **`--frozen-lockfile`** enforced in all bun install contexts (CI, Dockerfile, Dockerfile.prod) to ensure reproducible installs.
- **Dependabot `npm` ecosystem** used for the frontend directory — Dependabot understands `package.json` regardless of which package manager is used.

---

# Session 3 — Frontend Performance Optimizations & TanStack Router Migration

## Objective

Implement five frontend optimization batches: TanStack Query cache tuning, Vite chunk splitting, lightweight-charts v5 upgrade with conflation, React Compiler, and full TanStack Router migration from react-router-dom.

## Batches Implemented

### Batch 1A: TanStack Query Domain-Specific Cache Tuning

- **Global defaults** (`App.tsx`): `staleTime: 5 min`, `gcTime: 30 min` (was 2 min staleTime, no gcTime)
- **Per-query overrides** (`endpoints.ts`):
  - `useStock()`, `useStockBars()`, `useSetupChartData()`: `staleTime: Infinity`, `gcTime: 24h` (historical data doesn't change)
  - `useMarketIndices()`: `staleTime: 30s`, `refetchInterval: 60s` (live during market hours)
  - `useSetups()`, `useSetup()`: `staleTime: 5 min` (scans refresh daily)
  - `useBriefing()`, `usePortfolioAnalytics()`: kept at 5 min
  - `useTradePlans()`, `useWatchlists()`: use global default

### Batch 1B: Vite Manual Chunk Splitting

- Added `build.rollupOptions.output.manualChunks` to `vite.config.ts`
- `charts` chunk: `lightweight-charts` (~168kB) — only loaded on chart pages
- `motion` chunk: `framer-motion` (~133kB) — loaded eagerly since App.tsx uses AnimatePresence

### Batch 1C: lightweight-charts v4 → v5 Migration + enableConflation

- **Discovery**: `enableConflation` only exists in v5, not v4.3+ as originally planned
- **Version bump**: `^4.2.1` → `5.1.0`
- **Breaking API change**: `chart.addXxxSeries(opts)` → `chart.addSeries(XxxSeries, opts)`
- **Files migrated**: `CandlestickChart.tsx`, `PlanChart.tsx`, `IndicatorPanel.tsx`, `MiniChart.tsx`, `EquityCurve.tsx`
- **enableConflation** added to `CandlestickChart`, `PlanChart`, `IndicatorPanel` (skipped MiniChart — only 30 bars)

### Batch 2: React Compiler

- Installed `babel-plugin-react-compiler@1.0.0`
- Configured in `vite.config.ts` via `react({ babel: { plugins: [["babel-plugin-react-compiler"]] } })`
- Bumped React `^19.0.0` → `19.2.4` for compiler compatibility
- Existing `useCallback` calls become redundant but harmless

### Batch 4: TanStack Router Migration (from react-router-dom v7)

- **23 files** migrated from `react-router-dom` to `@tanstack/react-router`
- Installed `@tanstack/react-router`, `@tanstack/router-plugin`, `@tanstack/router-devtools`
- Removed `react-router-dom`

#### Route Tree Created (`src/routes/`)

| Route File | Page |
|------------|------|
| `__root.tsx` | Root layout: QueryClient, GoogleOAuthProvider, ErrorBoundary, ToastProvider |
| `_authenticated.tsx` | Auth guard via `beforeLoad` + `throw redirect()`, wraps children in AppShell + AnimatePresence |
| `_authenticated/index.tsx` | DailyBriefing (`/`) |
| `_authenticated/discover.tsx` | Discover |
| `_authenticated/trade-planner/index.tsx` | TradePlanner with `validateSearch` for `?setup=` param |
| `_authenticated/trade-planner/$id.tsx` | TradePlanner edit (typed `$id` param) |
| `_authenticated/portfolio.tsx` | Portfolio |
| `_authenticated/watchlists.tsx` | Watchlists |
| `_authenticated/stocks/$ticker.tsx` | StockDetail (typed `$ticker` param) |
| `_authenticated/profile.tsx` | Profile (lazy-loaded) |
| `login.tsx` | Public login route with auth redirect guard |
| `register.tsx` | Public register route |
| `onboarding.tsx` | Onboarding with auth + completion guards |

#### Key Migration Patterns

- **App.tsx**: Replaced `BrowserRouter`/`Routes` with `createRouter(routeTree)` + `RouterProvider`
- **Auth guard**: Moved from `ProtectedRoute` wrapper to `_authenticated.tsx` `beforeLoad` with `throw redirect()`
- **NavLink active state**: Created custom `SidebarLink` using `useMatchRoute()` + `motion.div layoutId` animation
- **Type-safe navigation**: All `navigate("/path")` → `navigate({ to: "/path" })`, template literals → `to="/stocks/$ticker" params={{ ticker }}`
- **Search params**: `useSearchParams` → `Route.useSearch()` with `validateSearch` schema
- **Route params**: `useParams()` → `useParams({ strict: false })` for shared components
- **TourStep type**: `route: string` → `route: keyof FileRoutesByTo` for strict typing

### Batch 3: Axios → fetch (DEFERRED)

- Deliberately deferred: 13kB savings not worth the risk of breaking the token refresh interceptor with concurrent request queueing

## Files Modified

### Frontend (Config + Libraries)

| File | Change |
|------|--------|
| `frontend/package.json` | Added `@tanstack/react-router`, router plugin, router devtools, `babel-plugin-react-compiler`; bumped `lightweight-charts` to 5.1.0, React to 19.2.4; removed `react-router-dom` |
| `frontend/vite.config.ts` | TanStackRouterVite plugin, React Compiler babel plugin, manualChunks |
| `frontend/src/App.tsx` | Complete rewrite: BrowserRouter → RouterProvider |
| `frontend/src/api/endpoints.ts` | Per-query staleTime/gcTime overrides |

### Frontend (Route Tree — New Files)

| File | Description |
|------|-------------|
| `frontend/src/routes/__root.tsx` | Root layout with providers |
| `frontend/src/routes/_authenticated.tsx` | Auth guard layout route |
| `frontend/src/routes/_authenticated/index.tsx` | DailyBriefing route |
| `frontend/src/routes/_authenticated/discover.tsx` | Discover route |
| `frontend/src/routes/_authenticated/trade-planner/index.tsx` | TradePlanner list route |
| `frontend/src/routes/_authenticated/trade-planner/$id.tsx` | TradePlanner edit route |
| `frontend/src/routes/_authenticated/portfolio.tsx` | Portfolio route |
| `frontend/src/routes/_authenticated/watchlists.tsx` | Watchlists route |
| `frontend/src/routes/_authenticated/stocks/$ticker.tsx` | StockDetail route |
| `frontend/src/routes/_authenticated/profile.tsx` | Profile route (lazy) |
| `frontend/src/routes/login.tsx` | Login route |
| `frontend/src/routes/register.tsx` | Register route |
| `frontend/src/routes/onboarding.tsx` | Onboarding route |
| `frontend/src/routeTree.gen.ts` | Auto-generated route types |

### Frontend (Migrated Components — 23 files)

| File | Change |
|------|--------|
| `frontend/src/components/layout/AppShell.tsx` | NavLink → SidebarLink with useMatchRoute |
| `frontend/src/components/layout/MobileNav.tsx` | Rewritten with Link + useMatchRoute |
| `frontend/src/components/layout/ProtectedRoute.tsx` | Simplified to pass-through (auth in route) |
| `frontend/src/components/layout/CommandPalette.tsx` | navigate to object syntax |
| `frontend/src/components/guidance/WelcomeTour.tsx` | navigate with route from tour steps |
| `frontend/src/components/guidance/GettingStartedHero.tsx` | Link import updated |
| `frontend/src/components/WatchlistPicker.tsx` | Link import updated |
| `frontend/src/pages/Auth/Login.tsx` | Removed useLocation, navigate to object syntax |
| `frontend/src/pages/Auth/Register.tsx` | navigate to object syntax |
| `frontend/src/pages/Auth/Onboarding.tsx` | navigate to object syntax |
| `frontend/src/pages/NotFound.tsx` | useRouter for history.back() |
| `frontend/src/pages/TradePlanner/index.tsx` | useParams/useSearch with strict: false |
| `frontend/src/pages/TradePlanner/PlanForm.tsx` | navigate to object syntax |
| `frontend/src/pages/StockDetail/index.tsx` | useParams with strict: false |
| `frontend/src/pages/Discover/SetupCard.tsx` | Link with params, navigate with search |
| `frontend/src/pages/Discover/SetupDetail.tsx` | Link with params, navigate with search |
| `frontend/src/pages/Portfolio/PlanRow.tsx` | Link/navigate with params |
| `frontend/src/pages/Portfolio/PlanList.tsx` | navigate updated |
| `frontend/src/pages/Portfolio/EquityCurve.tsx` | lightweight-charts v5 API |
| `frontend/src/pages/Watchlists/WatchlistItemRow.tsx` | Link with params |
| `frontend/src/pages/DailyBriefing/TopSetups.tsx` | navigate with search params |
| `frontend/src/pages/DailyBriefing/ActionItems.tsx` | navigate to object syntax |
| `frontend/src/lib/tourSteps.ts` | route type → keyof FileRoutesByTo |

### Frontend (Chart v5 Migration)

| File | Change |
|------|--------|
| `frontend/src/components/charts/CandlestickChart.tsx` | addSeries(CandlestickSeries), enableConflation |
| `frontend/src/components/charts/PlanChart.tsx` | addSeries(CandlestickSeries), enableConflation |
| `frontend/src/components/charts/IndicatorPanel.tsx` | addSeries(LineSeries/HistogramSeries), enableConflation |
| `frontend/src/components/charts/MiniChart.tsx` | addSeries(CandlestickSeries) |
| `frontend/src/pages/Portfolio/EquityCurve.tsx` | addSeries(AreaSeries) |

### Backend

| File | Change |
|------|--------|
| `backend/requirements/base.txt` | Fixed `djangorestframework-orjson` → `drf-orjson-renderer` (wrong PyPI package name) |
| `backend/apps/market_data/migrations/0002_convert_dailybar_to_hypertable.py` | Added PK restructure to `(id, time)` before `create_hypertable` |

## Issues Encountered and Fixes

### 1. lightweight-charts enableConflation not in v4.x
- **Expected**: Available in v4.3+
- **Reality**: Only exists in v5.0+. The v4 line topped out at 4.2.3.
- **Fix**: Upgraded to v5.1.0, migrated all series creation API calls (5 files).

### 2. TanStack Router type-safe Link errors (7 errors)
- **Problem**: Template literal paths like `` to={`/stocks/${ticker}`} `` not assignable to strict route type union.
- **Fix**: Converted to `to="/stocks/$ticker" params={{ ticker }}` syntax.

### 3. navigate() with template literal search/path params
- **Problem**: `navigate({ to: `/trade-planner?setup=${id}` })` didn't match strict types.
- **Fix**: `navigate({ to: "/trade-planner", search: { setup: String(id) } })` and similar for path params.

### 4. TourStep.route typed as string
- **Problem**: Didn't match TanStack Router's strict `to` type.
- **Fix**: Imported `FileRoutesByTo` from `routeTree.gen` and typed as `keyof FileRoutesByTo`.

### 5. Docker frontend_node_modules volume stale
- **Problem**: Named Docker volume `frontend_node_modules:/app/node_modules` persisted old packages across image rebuilds, causing `Cannot find package '@tanstack/router-plugin/vite'`.
- **Fix**: `docker volume rm infra_frontend_node_modules` + recreate container.

### 6. babel-plugin-react-compiler not installed in Docker
- **Problem**: Package was added to package.json but Docker container had stale node_modules volume.
- **Fix**: Removed volume, rebuilt image, recreated container.

### 7. Wrong PyPI package for drf-orjson-renderer
- **Problem**: `requirements/base.txt` had `djangorestframework-orjson>=2.0` but Django settings reference `drf_orjson_renderer.renderers.ORJSONRenderer` — wrong package.
- **Fix**: Changed to `drf-orjson-renderer>=1.7`.

### 8. TimescaleDB hypertable migration fails on unique constraint
- **Problem**: DailyBar has `id` as PK (BigAutoField). TimescaleDB requires partitioning column (`time`) in all unique indexes. `create_hypertable` fails because `id`-only PK violates this.
- **Fix**: Added SQL to migration 0002 to drop the `id`-only PK, recreate as composite `(id, time)`, and recreate `unique_together` as `(stock_id, time)` index before calling `create_hypertable`.

### 9. Redis connection refused for briefings cache
- **Problem**: Backend container's `BRIEFING_CACHE_URL` env var was empty, falling back to `localhost:6379` default. `docker compose restart` doesn't re-read `env_file`.
- **Fix**: Recreated container with `docker compose up -d backend` (not `restart`) to pick up env vars from `.env`.

## Build Output

```
chunks:
  charts-AeLTbXLl.js:  168kB (lightweight-charts)
  motion-CWSnzQUz.js:  133kB (framer-motion)
  index-_eHsIJwa.js:   716kB (main bundle)
```

## Key Decisions

- **Strict TypeScript throughout**: All TanStack Router navigation uses type-safe params/search objects, never template literal paths.
- **`useParams({ strict: false })`**: Used in TradePlanner and StockDetail to share components across routes without route-specific hook errors.
- **Auth guard in route `beforeLoad`**: Cleaner than a wrapper component — redirects happen before any rendering.
- **SidebarLink with `useMatchRoute()`**: Preserves the `motion.div layoutId` animation for active nav indicator that was previously done with react-router's NavLink render props.
- **Batch 3 (Axios → fetch) deferred**: 13kB savings not worth risking the sophisticated token refresh interceptor with concurrent request queueing.
- **`docker compose restart` vs `up -d`**: `restart` reuses the existing container (same env vars, same volumes). `up -d` recreates the container, picking up new env_file values and image changes.

## Things to Always Remember

- **lightweight-charts v5 series API**: `chart.addSeries(SeriesType, options)` — import series types (`CandlestickSeries`, `LineSeries`, etc.) from the package.
- **Docker named volumes override image contents**: A named volume for `node_modules` will persist old packages even after rebuilding the image. Must remove the volume to get fresh packages.
- **`docker compose restart` does NOT re-read env_file**: Use `up -d` to recreate containers with updated environment.
- **TanStack Router strict typing**: Never use template literal paths. Always use `to="/path/$param" params={{ param }}` and `search: { key: value }`.
- **`drf-orjson-renderer`** is the correct PyPI package for `drf_orjson_renderer` module (not `djangorestframework-orjson`).
- **TimescaleDB hypertable PK requirement**: The partitioning column must be part of every unique constraint. Composite PKs like `(id, time)` are required.
