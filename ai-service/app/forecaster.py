from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from .features import FEATURE_COLUMNS, compute_step_features
from .schemas import DailyForecastPoint, ModelEvaluation, TrainingMetadata


def _build_candidate_models() -> List[Tuple[str, object]]:
    return [
        (
            "HistGradientBoostingRegressor",
            HistGradientBoostingRegressor(
                loss="squared_error",
                learning_rate=0.06,
                max_iter=180,
                max_depth=6,
                min_samples_leaf=10,
                l2_regularization=0.5,
                random_state=42,
            ),
        ),
        (
            "RandomForestRegressor",
            RandomForestRegressor(
                n_estimators=120,
                max_depth=10,
                min_samples_leaf=4,
                random_state=42,
                n_jobs=1,
            ),
        ),
        (
            "RidgeRegression",
            Pipeline(
                [
                    ("scaler", StandardScaler()),
                    ("ridge", Ridge(alpha=3.0)),
                ]
            ),
        ),
    ]


def train_and_forecast(
    panel_df: pd.DataFrame,
    product_meta: Dict[str, dict],
    horizon_days: int,
) -> Tuple[Dict[str, List[DailyForecastPoint]], TrainingMetadata, float]:
    """
    Train candidate ML regressors on the chronological panel, select the best model by
    holdout MAE/RMSE, retrain on full history, and generate recursive 30-day forecasts.

    Always produces 30 days of daily predictions per product so both 7-day and 30-day
    metrics are consistent and ready.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    forecast_horizon = 30  # Always generate 30 daily steps; caller slices 7 or 30 as needed

    if panel_df.empty or not product_meta:
        meta = TrainingMetadata(
            modelName="Statistical Fallback (No Data)",
            fallbackUsed=True,
            insufficientHistory=True,
            historyDays=0,
            totalSalesRecords=0,
            trainingRows=0,
            validationDays=0,
            candidateModels=[],
            featuresUsed=FEATURE_COLUMNS,
            trainedAt=now_iso,
        )
        return {}, meta, 0.0

    unique_days = sorted(panel_df["date"].unique())
    history_days = len(unique_days)
    non_zero_rows = int((panel_df["units_sold"] > 0).sum())
    total_units = float(panel_df["units_sold"].sum())
    today = pd.Timestamp(unique_days[-1])

    # Determine if there is enough historical data to train a genuine supervised ML model
    can_train_ml = history_days >= 21 and non_zero_rows >= 12 and total_units >= 12

    if not can_train_ml:
        forecasts = _statistical_fallback_forecasts(panel_df, product_meta, today, forecast_horizon)
        meta = TrainingMetadata(
            modelName="Adaptive EWMA Fallback (Insufficient History)",
            fallbackUsed=True,
            insufficientHistory=True,
            historyDays=history_days,
            totalSalesRecords=non_zero_rows,
            trainingRows=len(panel_df),
            validationDays=0,
            candidateModels=[],
            featuresUsed=["ewma_7", "rolling_mean_14", "is_weekend"],
            trainedAt=now_iso,
        )
        return forecasts, meta, 0.35

    # Chronological validation split: hold out last 7 days (or 20% up to 14 days)
    val_days = min(14, max(5, history_days // 5))
    split_date = unique_days[-val_days]

    train_df = panel_df[panel_df["date"] < split_date]
    val_df = panel_df[panel_df["date"] >= split_date]

    # Guard against degenerate split where train has too few rows
    if len(train_df) < 15 or len(val_df) == 0:
        val_days = max(3, history_days // 4)
        split_date = unique_days[-val_days]
        train_df = panel_df[panel_df["date"] < split_date]
        val_df = panel_df[panel_df["date"] >= split_date]

    X_train = train_df[FEATURE_COLUMNS].to_numpy(dtype=float)
    y_train = train_df["units_sold"].to_numpy(dtype=float)
    X_val = val_df[FEATURE_COLUMNS].to_numpy(dtype=float)
    y_val = val_df["units_sold"].to_numpy(dtype=float)

    evaluations: List[ModelEvaluation] = []
    best_name = ""
    best_model = None
    best_mae = float("inf")
    best_rmse = float("inf")
    best_residual_std = 0.35

    for name, model in _build_candidate_models():
        model.fit(X_train, y_train)
        preds = np.clip(model.predict(X_val), 0.0, None)
        mae = float(mean_absolute_error(y_val, preds))
        rmse = float(np.sqrt(mean_squared_error(y_val, preds)))
        r2 = float(r2_score(y_val, preds)) if np.std(y_val) > 1e-8 else 0.0
        evaluations.append(
            ModelEvaluation(
                name=name,
                mae=round(mae, 4),
                rmse=round(rmse, 4),
                r2=round(r2, 4),
                selected=False,
            )
        )
        if (mae < best_mae - 1e-6) or (abs(mae - best_mae) <= 1e-6 and rmse < best_rmse):
            best_mae = mae
            best_rmse = rmse
            best_name = name
            best_residual_std = max(0.15, float(np.std(y_val - preds)))

    for ev in evaluations:
        if ev.name == best_name:
            ev.selected = True

    # Retrain the selected winning model architecture on 100% of available history
    for name, model in _build_candidate_models():
        if name == best_name:
            best_model = model
            break

    X_full = panel_df[FEATURE_COLUMNS].to_numpy(dtype=float)
    y_full = panel_df["units_sold"].to_numpy(dtype=float)
    best_model.fit(X_full, y_full)

    forecasts = _recursive_ml_forecast(
        model=best_model,
        panel_df=panel_df,
        product_meta=product_meta,
        today=today,
        forecast_horizon=forecast_horizon,
        residual_std=best_residual_std,
    )

    meta = TrainingMetadata(
        modelName=best_name,
        fallbackUsed=False,
        insufficientHistory=False,
        historyDays=history_days,
        totalSalesRecords=non_zero_rows,
        trainingRows=len(panel_df),
        validationDays=val_days,
        candidateModels=evaluations,
        featuresUsed=FEATURE_COLUMNS,
        trainedAt=now_iso,
    )
    return forecasts, meta, best_residual_std


def _recursive_ml_forecast(
    model: object,
    panel_df: pd.DataFrame,
    product_meta: Dict[str, dict],
    today: pd.Timestamp,
    forecast_horizon: int,
    residual_std: float,
) -> Dict[str, List[DailyForecastPoint]]:
    """Iteratively predict day t+1..t+30 per product while updating autoregressive buffers."""
    results: Dict[str, List[DailyForecastPoint]] = {}
    grouped = {pid: grp for pid, grp in panel_df.groupby("product_id", sort=False)}
    future_dates = [today + pd.Timedelta(days=step) for step in range(1, forecast_horizon + 1)]

    for pid, meta in product_meta.items():
        grp = grouped.get(pid)
        if grp is None or grp.empty:
            results[pid] = [
                DailyForecastPoint(
                    date=dt.strftime("%Y-%m-%d"),
                    predictedUnits=0.0,
                    lowerBound=0.0,
                    upperBound=0.0,
                    predictedRevenue=0.0,
                )
                for dt in future_dates
            ]
            continue

        hist = grp["units_sold"].to_numpy(dtype=float).tolist()
        non_zero_events = int(np.sum(np.array(hist) > 0))
        total_sold = float(np.sum(hist))
        recent_30_mean = float(np.mean(hist[-30:])) if hist else 0.0
        expanding_sum = total_sold
        expanding_count = len(hist)

        # Days since last actual sale at end of history
        days_since = 30.0
        for val in reversed(hist):
            if val > 0:
                days_since = 1.0
                break
            days_since = min(days_since + 1.0, 90.0)
        # If no sales at all in history, keep high days_since
        if non_zero_events == 0:
            days_since = float(min(len(hist), 90))

        # Safety cap: prevent recursive predictions on zero-sales items from drifting upwards
        max_plausible_daily = max(2.0, float(np.max(hist)) * 1.5, recent_30_mean * 3.0) if total_sold > 0 else 0.25

        points: List[DailyForecastPoint] = []
        for step_idx, dt in enumerate(future_dates, start=1):
            x_row = compute_step_features(
                history_window=hist,
                target_date=dt,
                meta=meta,
                days_since_sale=days_since,
                expanding_sum=expanding_sum,
                expanding_count=expanding_count,
            ).reshape(1, -1)

            raw_pred = float(model.predict(x_row)[0])
            # For brand-new / zero-sale items, dampen pure tree extrapolation so we don't invent demand
            if non_zero_events == 0:
                pred = 0.0
            elif non_zero_events < 3:
                # Blend ML output conservatively with observed empirical rate for sparse products
                empirical_rate = total_sold / max(1, len(hist))
                pred = 0.35 * max(0.0, raw_pred) + 0.65 * empirical_rate
            else:
                pred = float(np.clip(raw_pred, 0.0, max_plausible_daily))

            horizon_spread = residual_std * np.sqrt(1.0 + step_idx / 14.0)
            low = max(0.0, pred - 1.28 * horizon_spread) if pred > 0 else 0.0
            high = max(pred, pred + 1.28 * horizon_spread) if (pred > 0 or non_zero_events > 0) else 0.0

            points.append(
                DailyForecastPoint(
                    date=dt.strftime("%Y-%m-%d"),
                    predictedUnits=round(pred, 2),
                    lowerBound=round(low, 2),
                    upperBound=round(high, 2),
                    predictedRevenue=round(pred * meta["unit_price"], 2),
                )
            )

            # Update autoregressive buffers for step_idx + 1
            hist.append(pred)
            expanding_sum += pred
            expanding_count += 1
            days_since = 1.0 if pred >= 0.5 else min(days_since + 1.0, 90.0)

        results[pid] = points

    return results


def _statistical_fallback_forecasts(
    panel_df: pd.DataFrame,
    product_meta: Dict[str, dict],
    today: pd.Timestamp,
    forecast_horizon: int,
) -> Dict[str, List[DailyForecastPoint]]:
    """Graceful EWMA + weekend-factor fallback when a shop does not yet have 21 days of data."""
    results: Dict[str, List[DailyForecastPoint]] = {}
    grouped = {pid: grp for pid, grp in panel_df.groupby("product_id", sort=False)}
    future_dates = [today + pd.Timedelta(days=step) for step in range(1, forecast_horizon + 1)]

    for pid, meta in product_meta.items():
        grp = grouped.get(pid)
        if grp is None or grp.empty or float(grp["units_sold"].sum()) <= 0:
            base_rate = 0.0
        else:
            vals = grp["units_sold"].to_numpy(dtype=float)
            ewma = vals[0]
            for v in vals[1:]:
                ewma = 0.3 * v + 0.7 * ewma
            overall = float(np.mean(vals))
            base_rate = 0.6 * ewma + 0.4 * overall

        points: List[DailyForecastPoint] = []
        for dt in future_dates:
            weekend_mult = 1.15 if dt.day_of_week in (4, 5, 6) else 0.94
            pred = max(0.0, base_rate * weekend_mult) if base_rate > 0 else 0.0
            points.append(
                DailyForecastPoint(
                    date=dt.strftime("%Y-%m-%d"),
                    predictedUnits=round(pred, 2),
                    lowerBound=round(max(0.0, pred * 0.6), 2),
                    upperBound=round(pred * 1.4, 2),
                    predictedRevenue=round(pred * meta["unit_price"], 2),
                )
            )
        results[pid] = points

    return results
