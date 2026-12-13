from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd

from .schemas import ProductInput, SaleInput

FEATURE_COLUMNS: List[str] = [
    "dow_sin",
    "dow_cos",
    "is_weekend",
    "day_of_month",
    "month",
    "is_month_start",
    "is_month_end",
    "lag_1",
    "lag_7",
    "lag_14",
    "rolling_mean_7",
    "rolling_mean_14",
    "rolling_mean_30",
    "rolling_std_7",
    "rolling_std_30",
    "ewma_7",
    "velocity_ratio",
    "zero_ratio_14",
    "days_since_last_sale",
    "expanding_avg_rate",
    "unit_price",
    "cost_price",
    "margin_pct",
    "discount_pct",
    "category_code",
]


def _parse_utc_day(value: str | None) -> pd.Timestamp | None:
    if not value:
        return None
    ts = pd.to_datetime(value, utc=True, errors="coerce")
    if pd.isna(ts):
        return None
    return ts.tz_localize(None).normalize()


def build_daily_panel(
    products: List[ProductInput],
    sales: List[SaleInput],
    max_history_days: int = 365,
) -> Tuple[pd.DataFrame, pd.DataFrame, Dict[str, dict]]:
    """
    Construct a dense daily (product_id, date) sales panel from raw transactions.

    Returns:
        panel_df: dense daily dataframe with engineered features and target `units_sold`.
        agg_history_df: daily shop-level total units and revenue.
        product_meta: per-product static attributes and summary counts.
    """
    today = pd.Timestamp(datetime.now(timezone.utc).date())
    min_allowed_day = today - pd.Timedelta(days=max_history_days - 1)

    if not products:
        empty_panel = pd.DataFrame()
        empty_hist = pd.DataFrame(columns=["date", "actualUnits", "actualRevenue"])
        return empty_panel, empty_hist, {}

    # Aggregate raw sales items by (productId, day)
    sale_rows: List[dict] = []
    for sale in sales:
        day = _parse_utc_day(sale.saleDate)
        if day is None or day > today or day < min_allowed_day:
            continue
        for item in sale.items:
            sale_rows.append(
                {
                    "product_id": item.productId,
                    "date": day,
                    "units": int(item.quantity),
                    "revenue": float(item.quantity) * float(item.unitPrice),
                }
            )

    if sale_rows:
        sales_df = pd.DataFrame(sale_rows)
        daily_sales = (
            sales_df.groupby(["product_id", "date"], as_index=False)
            .agg(units_sold=("units", "sum"), revenue=("revenue", "sum"))
        )
        earliest_sale_day = daily_sales["date"].min()
    else:
        daily_sales = pd.DataFrame(columns=["product_id", "date", "units_sold", "revenue"])
        earliest_sale_day = today - pd.Timedelta(days=29)

    shop_start = max(min_allowed_day, min(earliest_sale_day, today - pd.Timedelta(days=6)))

    # Encode product categories deterministically
    categories = sorted({(p.category or "General").strip() for p in products})
    cat_to_code = {cat: idx for idx, cat in enumerate(categories)}

    product_meta: Dict[str, dict] = {}
    panel_parts: List[pd.DataFrame] = []

    for p in products:
        created_day = _parse_utc_day(p.createdAt)
        # Never back-fill zeros prior to when the product was added (if known and after shop_start)
        p_start = max(shop_start, created_day) if created_day is not None else shop_start
        if p_start > today:
            p_start = today

        dates = pd.date_range(start=p_start, end=today, freq="D")
        margin_pct = ((p.unitPrice - p.costPrice) / p.unitPrice) if p.unitPrice > 0 else 0.0
        discount_pct = (
            max(0.0, (p.originalPrice - p.unitPrice) / p.originalPrice)
            if p.originalPrice and p.originalPrice > p.unitPrice > 0
            else 0.0
        )
        cat_name = (p.category or "General").strip()

        part = pd.DataFrame({"product_id": p.id, "date": dates})
        part["unit_price"] = float(p.unitPrice)
        part["cost_price"] = float(p.costPrice)
        part["margin_pct"] = float(np.clip(margin_pct, -1.0, 1.0))
        part["discount_pct"] = float(np.clip(discount_pct, 0.0, 1.0))
        part["category_code"] = float(cat_to_code.get(cat_name, 0))
        panel_parts.append(part)

        product_meta[p.id] = {
            "product": p,
            "start_date": p_start,
            "unit_price": float(p.unitPrice),
            "cost_price": float(p.costPrice),
            "margin_pct": float(np.clip(margin_pct, -1.0, 1.0)),
            "discount_pct": float(np.clip(discount_pct, 0.0, 1.0)),
            "category_code": float(cat_to_code.get(cat_name, 0)),
        }

    panel_df = pd.concat(panel_parts, ignore_index=True)
    panel_df = panel_df.merge(daily_sales, on=["product_id", "date"], how="left")
    panel_df["units_sold"] = panel_df["units_sold"].fillna(0.0).astype(float)
    panel_df["revenue"] = panel_df["revenue"].fillna(0.0).astype(float)
    panel_df = panel_df.sort_values(["product_id", "date"]).reset_index(drop=True)

    # Engineer calendar and strictly causal (shifted) time-series features
    panel_df = add_calendar_features(panel_df)
    panel_df = add_autoregressive_features(panel_df)

    # Shop-level daily actual history (last 60 days or full span up to 60 days for chart clarity)
    all_days = pd.date_range(start=shop_start, end=today, freq="D")
    agg_raw = (
        panel_df.groupby("date", as_index=False)
        .agg(actualUnits=("units_sold", "sum"), actualRevenue=("revenue", "sum"))
    )
    agg_history_df = (
        pd.DataFrame({"date": all_days})
        .merge(agg_raw, on="date", how="left")
        .fillna({"actualUnits": 0, "actualRevenue": 0.0})
    )
    agg_history_df["actualUnits"] = agg_history_df["actualUnits"].astype(int)
    agg_history_df["actualRevenue"] = agg_history_df["actualRevenue"].round(2)

    return panel_df, agg_history_df, product_meta


def add_calendar_features(df: pd.DataFrame) -> pd.DataFrame:
    dt = pd.to_datetime(df["date"])
    dow = dt.dt.day_of_week.astype(float)
    df["dow_sin"] = np.sin(2.0 * np.pi * dow / 7.0)
    df["dow_cos"] = np.cos(2.0 * np.pi * dow / 7.0)
    # In Pakistani/global retail (also reflected in MarketSuite demo patterns), Fri-Sun have distinct traffic
    df["is_weekend"] = dow.isin([4.0, 5.0, 6.0]).astype(float)
    df["day_of_month"] = dt.dt.day.astype(float)
    df["month"] = dt.dt.month.astype(float)
    df["is_month_start"] = (dt.dt.day <= 3).astype(float)
    df["is_month_end"] = (dt.dt.day >= 27).astype(float)
    return df


def _compute_days_since_last_sale(series: pd.Series) -> pd.Series:
    """Strictly causal count of days since previous non-zero sale."""
    vals = series.to_numpy(dtype=float)
    out = np.zeros(len(vals), dtype=float)
    days = 30.0
    for idx, val in enumerate(vals):
        out[idx] = days
        if val > 0:
            days = 1.0
        else:
            days = min(days + 1.0, 90.0)
    return pd.Series(out, index=series.index)


def add_autoregressive_features(df: pd.DataFrame) -> pd.DataFrame:
    grp = df.groupby("product_id", sort=False)["units_sold"]
    shifted = grp.shift(1).fillna(0.0)

    df["lag_1"] = shifted
    df["lag_7"] = grp.shift(7).fillna(0.0)
    df["lag_14"] = grp.shift(14).fillna(0.0)

    df["rolling_mean_7"] = grp.transform(lambda s: s.shift(1).rolling(7, min_periods=1).mean()).fillna(0.0)
    df["rolling_mean_14"] = grp.transform(lambda s: s.shift(1).rolling(14, min_periods=1).mean()).fillna(0.0)
    df["rolling_mean_30"] = grp.transform(lambda s: s.shift(1).rolling(30, min_periods=1).mean()).fillna(0.0)

    df["rolling_std_7"] = grp.transform(lambda s: s.shift(1).rolling(7, min_periods=2).std()).fillna(0.0)
    df["rolling_std_30"] = grp.transform(lambda s: s.shift(1).rolling(30, min_periods=2).std()).fillna(0.0)

    df["ewma_7"] = grp.transform(lambda s: s.shift(1).ewm(alpha=0.3, adjust=False).mean()).fillna(0.0)
    df["velocity_ratio"] = np.clip(df["rolling_mean_7"] / (df["rolling_mean_30"] + 0.05), 0.0, 5.0)
    df["zero_ratio_14"] = grp.transform(
        lambda s: (s.shift(1) == 0).rolling(14, min_periods=1).mean()
    ).fillna(1.0)
    df["days_since_last_sale"] = grp.transform(_compute_days_since_last_sale)
    df["expanding_avg_rate"] = grp.transform(lambda s: s.shift(1).expanding(min_periods=1).mean()).fillna(0.0)
    return df


def compute_step_features(
    history_window: List[float],
    target_date: pd.Timestamp,
    meta: dict,
    days_since_sale: float,
    expanding_sum: float,
    expanding_count: int,
) -> np.ndarray:
    """Build a single-row feature vector matching FEATURE_COLUMNS for recursive multi-step prediction."""
    n = len(history_window)
    lag_1 = history_window[-1] if n >= 1 else 0.0
    lag_7 = history_window[-7] if n >= 7 else 0.0
    lag_14 = history_window[-14] if n >= 14 else 0.0

    w7 = history_window[-7:] if n > 0 else [0.0]
    w14 = history_window[-14:] if n > 0 else [0.0]
    w30 = history_window[-30:] if n > 0 else [0.0]

    rm7 = float(np.mean(w7))
    rm14 = float(np.mean(w14))
    rm30 = float(np.mean(w30))
    rs7 = float(np.std(w7, ddof=1)) if len(w7) >= 2 else 0.0
    rs30 = float(np.std(w30, ddof=1)) if len(w30) >= 2 else 0.0

    # Compute causal EWMA(alpha=0.3) over recent buffer
    ewma = 0.0
    for idx, val in enumerate(w30):
        ewma = val if idx == 0 else (0.3 * val + 0.7 * ewma)

    vel_ratio = float(np.clip(rm7 / (rm30 + 0.05), 0.0, 5.0))
    zero_ratio_14 = float(np.mean([1.0 if v <= 0.0 else 0.0 for v in w14]))
    exp_avg = (expanding_sum / expanding_count) if expanding_count > 0 else 0.0

    dow = float(target_date.day_of_week)
    dom = float(target_date.day)
    month = float(target_date.month)

    return np.array(
        [
            np.sin(2.0 * np.pi * dow / 7.0),
            np.cos(2.0 * np.pi * dow / 7.0),
            1.0 if dow in (4.0, 5.0, 6.0) else 0.0,
            dom,
            month,
            1.0 if dom <= 3.0 else 0.0,
            1.0 if dom >= 27.0 else 0.0,
            lag_1,
            lag_7,
            lag_14,
            rm7,
            rm14,
            rm30,
            rs7,
            rs30,
            ewma,
            vel_ratio,
            zero_ratio_14,
            days_since_sale,
            exp_avg,
            meta["unit_price"],
            meta["cost_price"],
            meta["margin_pct"],
            meta["discount_pct"],
            meta["category_code"],
        ],
        dtype=float,
    )
