"""
Refresh the price data used by the API.

Downloads daily adjusted closes for the current S&P 500 constituents, plus every
asset already in the dataset, and the 13-week T-bill yield (^IRX) as the risk-free rate.
Company names and sectors come from the same S&P 500 list.

    python -m api.refresh_data
"""
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

import pandas as pd
import yfinance as yf

DATA_DIR = Path(os.environ.get("DATA_DIR", "data"))
PRICES_FILE = DATA_DIR / "price_history.parquet"
META_FILE = DATA_DIR / "meta.json"
ASSETS_FILE = DATA_DIR / "assets.json"

SP500_URL = "https://en.wikipedia.org/wiki/List_of_S%26P_500_companies"
BATCH_SIZE = 100
MAX_STALENESS = timedelta(days=7)
MIN_FETCHED_SHARE = 0.8


# Columns of the constituents table, in order.
ASSET_FIELDS = ("longName", "sector", "subSector", "headQuarters", "dateAdded", "CIK", "founded")


class _ConstituentsTable(HTMLParser):
    """Collects the cell texts of each row of the table with id="constituents"."""

    def __init__(self) -> None:
        super().__init__()
        self.rows: list[list[str]] = []
        self._in_table = False
        self._in_cell = False

    def handle_starttag(self, tag, attrs):
        if tag == "table" and dict(attrs).get("id") == "constituents":
            self._in_table = True
        elif self._in_table and tag == "tr":
            self.rows.append([])
        elif self._in_table and tag == "td":
            self._in_cell = True
            self.rows[-1].append("")

    def handle_data(self, data):
        if self._in_table and self._in_cell:
            self.rows[-1][-1] += data

    def handle_endtag(self, tag):
        if tag == "table":
            self._in_table = False
        elif tag == "td":
            self._in_cell = False


def sp500_constituents() -> dict[str, dict[str, str]]:
    """Current S&P 500 constituents: column name -> company details."""
    request = urllib.request.Request(SP500_URL, headers={"User-Agent": "fin.tomoswells.com data refresh"})
    with urllib.request.urlopen(request, timeout=30) as response:
        parser = _ConstituentsTable()
        parser.feed(response.read().decode("utf-8"))
    constituents = {}
    for row in parser.rows:
        cells = [re.sub(r"\[[^\]]*\]", "", cell).strip() for cell in row]
        if len(cells) > len(ASSET_FIELDS) and cells[0]:
            details = dict(zip(ASSET_FIELDS, cells[1:]))
            details["CIK"] = details["CIK"].lstrip("0")
            constituents[column_name(cells[0])] = details
    if len(constituents) < 400:
        raise RuntimeError(f"Expected about 500 S&P 500 constituents, found {len(constituents)}")
    return constituents


def column_name(symbol: str) -> str:
    """BRK.B / BRK-B -> BRK_B"""
    return symbol.replace(".", "_").replace("-", "_")


def yahoo_symbol(column: str) -> str:
    """BRK_B -> BRK-B"""
    return column.replace("_", "-")


def _closes(symbols: list[str], threads: bool) -> pd.DataFrame:
    data = yf.download(symbols, period="max", auto_adjust=True, progress=False, threads=threads)
    closes = data["Close"]
    if isinstance(closes, pd.Series):
        closes = closes.to_frame(symbols[0])
    return closes.rename(columns=column_name).dropna(axis=1, how="all")


def download_closes(columns: list[str]) -> pd.DataFrame:
    """Adjusted closes, one column per asset, indexed by date. Assets Yahoo has no data for are left out."""
    frames = []
    for i in range(0, len(columns), BATCH_SIZE):
        batch = columns[i : i + BATCH_SIZE]
        closes = _closes([yahoo_symbol(c) for c in batch], threads=True)
        frames.append(closes)
        print(f"[REFRESH] {min(i + BATCH_SIZE, len(columns))}/{len(columns)} requested, {closes.shape[1]} of this batch found")

    # Batched downloads fail for the odd asset; ask again for those, one at a time.
    found = {c for frame in frames for c in frame.columns}
    missing = [c for c in columns if c not in found]
    recovered = 0
    for column in missing:
        try:
            closes = _closes([yahoo_symbol(column)], threads=False)
        except Exception:
            continue
        if not closes.empty:
            frames.append(closes)
            recovered += 1
    print(f"[REFRESH] {len(missing)} retried, {recovered} recovered")

    prices = pd.concat(frames, axis=1)
    prices.index = pd.to_datetime(prices.index).tz_localize(None)
    return drop_incomplete_days(prices.sort_index())


def drop_incomplete_days(prices: pd.DataFrame) -> pd.DataFrame:
    """Drops days without any price, and newest days that most assets have no price for yet."""
    prices = prices.dropna(how="all")
    counts = prices.notna().sum(axis=1)
    while len(prices) > 1 and counts.iloc[-1] < 0.5 * counts.iloc[-2]:
        prices, counts = prices.iloc[:-1], counts.iloc[:-1]
    return prices


def risk_free_rate() -> tuple[float, str]:
    irx = yf.download("^IRX", period="1mo", auto_adjust=True, progress=False)["Close"].squeeze().dropna()
    return float(irx.iloc[-1]) / 100, irx.index[-1].date().isoformat()


def write_atomically(path: Path, write) -> None:
    tmp = path.with_name(path.name + ".tmp")
    write(tmp)
    os.replace(tmp, path)


def refresh() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    existing = drop_incomplete_days(pd.read_parquet(PRICES_FILE).set_index("date")) if PRICES_FILE.exists() else None
    known = list(existing.columns) if existing is not None else []
    try:
        constituents = sp500_constituents()
    except Exception as e:
        if not known:
            raise
        print(f"[REFRESH] Could not read the S&P 500 list ({e}); refreshing known assets only")
        constituents = {}
    columns = sorted(set(known) | set(constituents))
    print(f"[REFRESH] {len(columns)} assets ({len(set(constituents) - set(known))} new)")

    fresh = download_closes(columns)
    if fresh.shape[1] < MIN_FETCHED_SHARE * len(columns):
        raise RuntimeError(f"Only {fresh.shape[1]} of {len(columns)} assets downloaded")
    last = fresh.index.max()
    if datetime.now(timezone.utc).replace(tzinfo=None) - last > MAX_STALENESS:
        raise RuntimeError(f"Newest downloaded price is from {last.date()}")

    prices = fresh
    if existing is not None:
        # Assets that can no longer be downloaded keep the history we already have.
        kept = existing[[c for c in existing.columns if c not in fresh.columns]]
        prices = pd.concat([fresh, kept], axis=1).sort_index().dropna(how="all")
        if len(prices) < len(existing):
            raise RuntimeError(f"Refusing to shrink the dataset from {len(existing)} to {len(prices)} rows")
        print(f"[REFRESH] {kept.shape[1]} assets kept from the previous dataset")
    prices = prices[sorted(prices.columns)].astype("float64")
    prices.index.name = "date"

    try:
        r_f, r_f_date = risk_free_rate()
    except Exception as e:
        if not META_FILE.exists():
            raise
        previous = json.loads(META_FILE.read_text())
        r_f, r_f_date = previous["risk_free_rate"], previous["risk_free_rate_date"]
        print(f"[REFRESH] Could not read ^IRX ({e}); keeping {r_f} from {r_f_date}")

    meta = {
        "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "last_price_date": last.date().isoformat(),
        "assets": prices.shape[1],
        "rows": len(prices),
        "risk_free_rate": r_f,
        "risk_free_rate_date": r_f_date,
    }
    # Details of assets that have left the index are kept.
    assets = json.loads(ASSETS_FILE.read_text()) if ASSETS_FILE.exists() else {}
    assets.update(constituents)
    write_atomically(ASSETS_FILE, lambda tmp: tmp.write_text(json.dumps(assets, indent=2, sort_keys=True) + "\n"))
    write_atomically(META_FILE, lambda tmp: tmp.write_text(json.dumps(meta, indent=2) + "\n"))
    write_atomically(PRICES_FILE, lambda tmp: prices.reset_index().to_parquet(tmp, index=False))
    print(f"[REFRESH] Done: {json.dumps(meta)}")


if __name__ == "__main__":
    try:
        refresh()
    except Exception as e:
        print(f"[REFRESH] Failed: {e}", file=sys.stderr)
        sys.exit(1)
