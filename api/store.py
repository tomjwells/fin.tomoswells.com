import asyncio
import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import pandas as pd

DATA_DIR = Path(os.environ.get("DATA_DIR", "data"))
PRICES_FILE = DATA_DIR / "price_history.parquet"
META_FILE = DATA_DIR / "meta.json"
ASSETS_FILE = DATA_DIR / "assets.json"
RELOAD_CHECK_SECS = 5 * 60


@dataclass
class Store:
    prices: Optional[pd.DataFrame] = None
    returns: Optional[pd.DataFrame] = None
    r_f: Optional[float] = None             # latest risk-free rate
    last_loaded: float = 0.0                # mtime of the price file currently in memory
    _lock: asyncio.Lock = asyncio.Lock()

    def _read(self) -> tuple[pd.DataFrame, pd.DataFrame, float, float]:
        mtime = PRICES_FILE.stat().st_mtime
        prices = pd.read_parquet(PRICES_FILE)
        prices["date"] = pd.to_datetime(prices["date"], errors="coerce")
        prices = prices.dropna(subset=["date"]).sort_values("date").drop_duplicates(subset=["date"], keep="last")
        # Days without a price for any asset would otherwise count as a gap in every asset's history.
        prices = prices.dropna(how="all", subset=[c for c in prices.columns if c != "date"]).reset_index(drop=True)
        returns = prices.set_index("date").pct_change(fill_method=None).iloc[1:].reset_index()
        r_f = float(json.loads(META_FILE.read_text())["risk_free_rate"])
        return prices, returns, r_f, mtime

    def status(self) -> Optional[dict]:
        return json.loads(META_FILE.read_text()) if META_FILE.exists() else None

    def asset_info(self) -> dict:
        """Company name, sector and other details per asset, where known."""
        return json.loads(ASSETS_FILE.read_text()) if ASSETS_FILE.exists() else {}

    async def load_once(self) -> None:
        prices, returns, r_f, mtime = await asyncio.to_thread(self._read)
        async with self._lock:
            self.prices = prices
            self.returns = returns
            self.r_f = r_f
            self.last_loaded = mtime
        print(f"[STORE] Loaded {len(prices)} rows, {prices.shape[1] - 1} assets, up to {prices['date'].max().date()}")

    async def _download_then_load(self) -> None:
        from api.refresh_data import refresh

        try:
            await asyncio.to_thread(refresh)
            await self.load_once()
        except Exception as e:
            print(f"[STORE] Initial download failed: {e}")

    async def init(self) -> None:
        if PRICES_FILE.exists() and META_FILE.exists():
            await self.load_once()
        else:
            print("[STORE] No data yet, downloading in the background")
            asyncio.create_task(self._download_then_load())

    async def refresh_periodically(self, period: int = RELOAD_CHECK_SECS) -> None:
        """Reload when the price file has been replaced (see api/refresh_data.py)."""
        while True:
            await asyncio.sleep(period)
            try:
                if PRICES_FILE.exists() and PRICES_FILE.stat().st_mtime != self.last_loaded:
                    await self.load_once()
            except Exception as e:
                # keep serving previous data if a reload fails
                print(f"[STORE] Reload failed: {e}")


store = Store()
