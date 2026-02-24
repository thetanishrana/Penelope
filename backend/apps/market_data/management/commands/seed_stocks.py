"""
Django management command: seed_stocks

Populates the Stock table with S&P 500 components.  It first tries to
scrape the list from Wikipedia; if that fails it falls back to a hardcoded
list of ~500 popular US equities.

After creating/updating the Stock rows, the command optionally enriches
each stock with sector, industry, and market-cap data from yfinance
(fetched in batches with a polite delay between each).
"""

from __future__ import annotations

import logging
import time

import pandas as pd
import yfinance as yf
from django.core.management.base import BaseCommand

from apps.market_data.models import Stock

logger = logging.getLogger(__name__)

YF_BATCH_SIZE = 50
INTER_BATCH_DELAY = 2  # seconds


class Command(BaseCommand):
    help = "Seed the Stock table with S&P 500 constituents."

    def add_arguments(self, parser):
        parser.add_argument(
            "--skip-enrich",
            action="store_true",
            default=False,
            help="Skip the yfinance enrichment step (sector / industry / market cap).",
        )
        parser.add_argument(
            "--enrich-limit",
            type=int,
            default=None,
            help="Only enrich the first N stocks (useful for quick testing).",
        )

    def handle(self, *args, **options):
        skip_enrich: bool = options["skip_enrich"]
        enrich_limit: int | None = options["enrich_limit"]

        # --- Step 1: build the master ticker list. ---
        tickers = self._fetch_sp500_from_wikipedia()
        if not tickers:
            self.stdout.write(
                self.style.WARNING(
                    "Wikipedia scrape failed -- falling back to hardcoded list."
                )
            )
            tickers = self._hardcoded_sp500()

        self.stdout.write(f"Resolved {len(tickers)} tickers.")

        # --- Step 2: bulk-create / update Stock rows. ---
        stock_objs = [
            Stock(
                ticker=t["ticker"],
                name=t.get("name", ""),
                exchange=t.get("exchange", ""),
                sector=t.get("sector", ""),
                industry=t.get("industry", ""),
                is_active=True,
                is_sp500=True,
            )
            for t in tickers
        ]

        seeded_tickers = [t["ticker"] for t in tickers]

        Stock.objects.bulk_create(
            stock_objs,
            update_conflicts=True,
            unique_fields=["ticker"],
            update_fields=["name", "exchange", "is_active", "is_sp500"],
        )
        self.stdout.write(self.style.SUCCESS(f"Seeded {len(stock_objs)} stocks."))

        # Clear is_sp500 for stocks no longer in the S&P 500.
        cleared = Stock.objects.filter(is_active=True).exclude(
            ticker__in=seeded_tickers
        ).update(is_sp500=False)
        if cleared:
            self.stdout.write(f"Cleared is_sp500 for {cleared} stocks no longer in S&P 500.")

        # --- Step 3 (optional): enrich with yfinance metadata. ---
        if not skip_enrich:
            self._enrich_stocks(enrich_limit)

    # ------------------------------------------------------------------
    # Ticker list sources
    # ------------------------------------------------------------------

    def _fetch_sp500_from_wikipedia(self) -> list[dict]:
        """
        Scrape the S&P 500 constituent table from Wikipedia and return a
        list of dicts with ``ticker``, ``name``, ``sector``, ``industry``,
        and ``exchange`` keys.
        """
        url = "https://en.wikipedia.org/wiki/List_of_S%26P_500_companies"
        try:
            import io
            import urllib.request

            req = urllib.request.Request(url, headers={"User-Agent": "Penelope/1.0"})
            with urllib.request.urlopen(req) as resp:
                html = resp.read().decode("utf-8")
            tables = pd.read_html(io.StringIO(html))
        except Exception:
            logger.exception("Failed to scrape S&P 500 list from Wikipedia.")
            return []

        if not tables:
            return []

        df = tables[0]

        # Column names vary over time; locate them defensively.
        col_map = {}
        for col in df.columns:
            lc = str(col).lower()
            if "symbol" in lc or "ticker" in lc:
                col_map["ticker"] = col
            elif "security" in lc or "company" in lc or "name" in lc:
                col_map["name"] = col
            elif "sector" in lc and "sub" not in lc:
                col_map["sector"] = col
            elif "sub" in lc and "industry" in lc:
                col_map["industry"] = col
            elif "industry" in lc:
                col_map["industry"] = col
            elif "exchange" in lc or "location" in lc:
                col_map["exchange"] = col

        if "ticker" not in col_map:
            logger.warning("Could not identify ticker column in Wikipedia table.")
            return []

        results: list[dict] = []
        for _, row in df.iterrows():
            ticker = str(row[col_map["ticker"]]).strip().replace(".", "-")
            if not ticker or len(ticker) > 10:
                continue
            results.append(
                {
                    "ticker": ticker,
                    "name": str(row.get(col_map.get("name", ""), ""))[:255],
                    "sector": str(row.get(col_map.get("sector", ""), ""))[:100],
                    "industry": str(row.get(col_map.get("industry", ""), ""))[:200],
                    "exchange": "",
                }
            )

        return results

    # ------------------------------------------------------------------
    # yfinance enrichment
    # ------------------------------------------------------------------

    def _enrich_stocks(self, limit: int | None = None) -> None:
        """
        Fetch sector, industry, and market-cap from yfinance in batches
        and update the corresponding Stock rows.
        """
        stocks = list(
            Stock.objects.filter(is_active=True).order_by("ticker")
        )
        if limit is not None:
            stocks = stocks[:limit]

        self.stdout.write(f"Enriching {len(stocks)} stocks via yfinance...")

        updated_count = 0

        for batch_start in range(0, len(stocks), YF_BATCH_SIZE):
            batch = stocks[batch_start : batch_start + YF_BATCH_SIZE]

            for stock in batch:
                try:
                    info = yf.Ticker(stock.ticker).info or {}
                    changed = False

                    sector = info.get("sector", "")
                    industry = info.get("industry", "")
                    market_cap = info.get("marketCap")
                    exchange = info.get("exchange", "")
                    name = info.get("shortName", "") or info.get("longName", "")

                    if sector and stock.sector != sector:
                        stock.sector = sector[:100]
                        changed = True
                    if industry and stock.industry != industry:
                        stock.industry = industry[:200]
                        changed = True
                    if market_cap and stock.market_cap != market_cap:
                        stock.market_cap = market_cap
                        changed = True
                    if exchange and stock.exchange != exchange:
                        stock.exchange = exchange[:20]
                        changed = True
                    if name and stock.name != name:
                        stock.name = name[:255]
                        changed = True

                    if changed:
                        stock.save(
                            update_fields=[
                                "sector",
                                "industry",
                                "market_cap",
                                "exchange",
                                "name",
                                "updated_at",
                            ]
                        )
                        updated_count += 1
                except Exception:
                    logger.debug(
                        "yfinance enrichment failed for %s.", stock.ticker, exc_info=True
                    )

            batch_num = batch_start // YF_BATCH_SIZE + 1
            total_batches = (len(stocks) + YF_BATCH_SIZE - 1) // YF_BATCH_SIZE
            self.stdout.write(
                f"  Enriched batch {batch_num}/{total_batches} "
                f"({min(batch_start + YF_BATCH_SIZE, len(stocks))}/{len(stocks)} stocks)"
            )

            # Be polite to Yahoo Finance.
            if batch_start + YF_BATCH_SIZE < len(stocks):
                time.sleep(INTER_BATCH_DELAY)

        self.stdout.write(
            self.style.SUCCESS(f"Enrichment complete: {updated_count} stocks updated.")
        )

    # ------------------------------------------------------------------
    # Hardcoded fallback
    # ------------------------------------------------------------------

    @staticmethod
    def _hardcoded_sp500() -> list[dict]:
        """
        Return a hardcoded list of ~500 well-known US equities as a
        fallback when the Wikipedia scrape fails.
        """
        tickers = [
            "AAPL", "ABBV", "ABT", "ACN", "ADBE", "ADI", "ADM", "ADP",
            "ADSK", "AEE", "AEP", "AES", "AFL", "AIG", "AIZ", "AJG",
            "AKAM", "ALB", "ALGN", "ALK", "ALL", "ALLE", "AMAT", "AMCR",
            "AMD", "AME", "AMGN", "AMP", "AMT", "AMZN", "ANET", "ANSS",
            "AON", "AOS", "APA", "APD", "APH", "APTV", "ARE", "ATO",
            "ATVI", "AVB", "AVGO", "AVY", "AWK", "AXP", "AZO", "BA",
            "BAC", "BAX", "BBWI", "BBY", "BDX", "BEN", "BF-B", "BIIB",
            "BIO", "BK", "BKNG", "BKR", "BLK", "BMY", "BR", "BRK-B",
            "BRO", "BSX", "BWA", "BXP", "C", "CAG", "CAH", "CARR",
            "CAT", "CB", "CBOE", "CBRE", "CCI", "CCL", "CDAY", "CDNS",
            "CDW", "CE", "CEG", "CF", "CFG", "CHD", "CHRW", "CHTR",
            "CI", "CINF", "CL", "CLX", "CMA", "CMCSA", "CME", "CMG",
            "CMI", "CMS", "CNC", "CNP", "COF", "COO", "COP", "COST",
            "CPB", "CPRT", "CPT", "CRL", "CRM", "CSCO", "CSGP", "CSX",
            "CTAS", "CTLT", "CTRA", "CTSH", "CTVA", "CVS", "CVX", "CZR",
            "D", "DAL", "DD", "DE", "DFS", "DG", "DGX", "DHI",
            "DHR", "DIS", "DISH", "DLTR", "DOV", "DOW", "DPZ", "DRI",
            "DTE", "DUK", "DVA", "DVN", "DXC", "DXCM", "EA", "EBAY",
            "ECL", "ED", "EFX", "EIX", "EL", "EMN", "EMR", "ENPH",
            "EOG", "EPAM", "EQIX", "EQR", "EQT", "ES", "ESS", "ETN",
            "ETR", "ETSY", "EVRG", "EW", "EXC", "EXPD", "EXPE", "EXR",
            "F", "FANG", "FAST", "FBHS", "FCX", "FDS", "FDX", "FE",
            "FFIV", "FIS", "FISV", "FITB", "FLT", "FMC", "FOX", "FOXA",
            "FRC", "FRT", "FTNT", "FTV", "GD", "GE", "GILD", "GIS",
            "GL", "GLW", "GM", "GNRC", "GOOG", "GOOGL", "GPC", "GPN",
            "GRMN", "GS", "GWW", "HAL", "HAS", "HBAN", "HCA", "HD",
            "PEAK", "HES", "HIG", "HII", "HLT", "HOLX", "HON", "HPE",
            "HPQ", "HRL", "HSIC", "HST", "HSY", "HUM", "HWM", "IBM",
            "ICE", "IDXX", "IEX", "IFF", "ILMN", "INCY", "INTC", "INTU",
            "INVH", "IP", "IPG", "IQV", "IR", "IRM", "ISRG", "IT",
            "ITW", "IVZ", "J", "JBHT", "JCI", "JKHY", "JNJ", "JNPR",
            "JPM", "K", "KDP", "KEY", "KEYS", "KHC", "KIM", "KLAC",
            "KMB", "KMI", "KMX", "KO", "KR", "L", "LDOS", "LEN",
            "LH", "LHX", "LIN", "LKQ", "LLY", "LMT", "LNC", "LNT",
            "LOW", "LRCX", "LUMN", "LUV", "LVS", "LW", "LYB", "LYV",
            "MA", "MAA", "MAR", "MAS", "MCD", "MCHP", "MCK", "MCO",
            "MDLZ", "MDT", "MET", "META", "MGM", "MHK", "MKC", "MKTX",
            "MLM", "MMC", "MMM", "MNST", "MO", "MOH", "MOS", "MPC",
            "MPWR", "MRK", "MRNA", "MRO", "MS", "MSCI", "MSFT", "MSI",
            "MTB", "MTCH", "MTD", "MU", "NCLH", "NDAQ", "NDSN", "NEE",
            "NEM", "NFLX", "NI", "NKE", "NOC", "NOW", "NRG", "NSC",
            "NTAP", "NTRS", "NUE", "NVDA", "NVR", "NWL", "NWS", "NWSA",
            "NXPI", "O", "ODFL", "OGN", "OKE", "OMC", "ON", "ORCL",
            "ORLY", "OTIS", "OXY", "PARA", "PAYC", "PAYX", "PCAR", "PCG",
            "PEAK", "PEG", "PEP", "PFE", "PFG", "PG", "PGR", "PH",
            "PHM", "PKG", "PKI", "PLD", "PM", "PNC", "PNR", "PNW",
            "POOL", "PPG", "PPL", "PRU", "PSA", "PSX", "PTC", "PVH",
            "PWR", "PXD", "PYPL", "QCOM", "QRVO", "RCL", "RE", "REG",
            "REGN", "RF", "RHI", "RJF", "RL", "RMD", "ROK", "ROL",
            "ROP", "ROST", "RSG", "RTX", "SBAC", "SBNY", "SBUX", "SCHW",
            "SEE", "SHW", "SIVB", "SJM", "SLB", "SNA", "SNPS", "SO",
            "SPG", "SPGI", "SRE", "STE", "STT", "STX", "STZ", "SWK",
            "SWKS", "SYF", "SYK", "SYY", "T", "TAP", "TDG", "TDY",
            "TECH", "TEL", "TER", "TFC", "TFX", "TGT", "TJX", "TMO",
            "TMUS", "TPR", "TRGP", "TRMB", "TROW", "TRV", "TSCO", "TSLA",
            "TSN", "TT", "TTWO", "TXN", "TXT", "TYL", "UAL", "UDR",
            "UHS", "ULTA", "UNH", "UNP", "UPS", "URI", "USB", "V",
            "VFC", "VICI", "VLO", "VMC", "VNO", "VRSK", "VRSN", "VRTX",
            "VTR", "VTRS", "VZ", "WAB", "WAT", "WBA", "WBD", "WDC",
            "WEC", "WELL", "WFC", "WHR", "WM", "WMB", "WMT", "WRB",
            "WRK", "WST", "WTW", "WY", "WYNN", "XEL", "XOM", "XRAY",
            "XYL", "YUM", "ZBH", "ZBRA", "ZION", "ZTS",
        ]
        # Deduplicate while preserving order.
        seen = set()
        unique: list[str] = []
        for t in tickers:
            if t not in seen:
                seen.add(t)
                unique.append(t)

        return [{"ticker": t, "name": "", "exchange": "", "sector": "", "industry": ""} for t in unique]
