from __future__ import annotations

import math
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from .schemas import (
    DailyForecastPoint,
    DailyHistoryPoint,
    ForecastRequest,
    ForecastResponse,
    InsightItem,
    ProductForecast,
    SummaryMetrics,
    TrainingMetadata,
)


def build_recommendations_and_insights(
    req: ForecastRequest,
    panel_df: pd.DataFrame,
    agg_history_df: pd.DataFrame,
    daily_forecasts: Dict[str, List[DailyForecastPoint]],
    model_info: TrainingMetadata,
    residual_std: float,
) -> ForecastResponse:
    """Combine ML daily demand predictions with live stock and PO data into actionable retail outputs."""
    incoming_map: Dict[str, int] = {}
    for order in req.incomingOrders:
        incoming_map[order.productId] = incoming_map.get(order.productId, 0) + int(order.quantity)

    grouped = {pid: grp for pid, grp in panel_df.groupby("product_id", sort=False)} if not panel_df.empty else {}

    product_forecasts: List[ProductForecast] = []
    insights: List[InsightItem] = []

    for prod in req.products:
        grp = grouped.get(prod.id)
        if grp is not None and not grp.empty:
            hist_units = grp["units_sold"].to_numpy(dtype=float)
            active_days = len(hist_units)
            sold_7 = int(np.sum(hist_units[-7:]))
            sold_30 = int(np.sum(hist_units[-30:]))
            total_sold = int(np.sum(hist_units))
            non_zero_days = int(np.sum(hist_units > 0))
            prior_14 = float(np.sum(hist_units[-28:-14])) if active_days >= 28 else 0.0
            recent_14 = float(np.sum(hist_units[-14:])) if active_days >= 14 else 0.0
        else:
            active_days = 0
            sold_7 = 0
            sold_30 = 0
            total_sold = 0
            non_zero_days = 0
            prior_14 = 0.0
            recent_14 = 0.0

        # Data sufficiency & confidence assessment
        if total_sold == 0 or active_days == 0:
            data_status = "No Sales History"
            confidence = "Low"
        elif non_zero_days < 4 or active_days < 14:
            data_status = "Limited History"
            confidence = "Low"
        elif not model_info.fallbackUsed and non_zero_days >= 10 and active_days >= 30:
            data_status = "Sufficient"
            confidence = "High"
        else:
            data_status = "Sufficient" if active_days >= 21 else "Limited History"
            confidence = "Medium"

        pts = daily_forecasts.get(prod.id, [])
        pred_7 = round(sum(pt.predictedUnits for pt in pts[:7]), 1)
        pred_30 = round(sum(pt.predictedUnits for pt in pts[:30]), 1)
        pred_horizon = pred_7 if req.horizonDays == 7 else pred_30
        avg_daily = round(pred_horizon / req.horizonDays, 2) if req.horizonDays > 0 else 0.0

        current_stock = int(prod.stockQuantity)
        incoming_stock = int(incoming_map.get(prod.id, 0))
        effective_stock = current_stock + incoming_stock

        # Days until stockout based on predicted daily demand
        if current_stock <= 0:
            days_until_stockout: Optional[float] = 0.0
        elif avg_daily >= 0.05:
            days_until_stockout = round(current_stock / avg_daily, 1)
        else:
            days_until_stockout = None

        # Safety stock: service level ~95% (z=1.65) over supplier lead time, floored at lowStockThreshold when demand > 0
        sigma_buffer = math.ceil(1.65 * max(0.15, residual_std) * math.sqrt(req.leadTimeDays)) if pred_horizon > 0 else 0
        safety_stock = max(prod.lowStockThreshold if pred_horizon > 0 else 0, sigma_buffer)

        target_demand = pred_7 if req.horizonDays == 7 else pred_30
        suggested_reorder = max(0, math.ceil(target_demand + safety_stock - effective_stock)) if pred_horizon > 0 else 0
        # If out of stock with historical sales, recommend at least lowStockThreshold replenishment
        if current_stock <= 0 and total_sold > 0 and suggested_reorder == 0:
            suggested_reorder = max(1, prod.lowStockThreshold - incoming_stock)

        est_reorder_cost = round(suggested_reorder * float(prod.costPrice), 2)

        # Risk classification
        stock_risk = _classify_stock_risk(
            current_stock=current_stock,
            low_threshold=prod.lowStockThreshold,
            pred_7=pred_7,
            pred_30=pred_30,
            days_until_stockout=days_until_stockout,
            total_sold=total_sold,
        )

        # Trend detection strictly from observed recent vs prior 14-day sales
        demand_trend, trend_pct = _compute_demand_trend(
            active_days=active_days,
            recent_14=recent_14,
            prior_14=prior_14,
        )

        product_forecasts.append(
            ProductForecast(
                productId=prod.id,
                name=prod.name,
                brand=prod.brand,
                category=prod.category or "General",
                vertical=prod.vertical,
                unitPrice=round(float(prod.unitPrice), 2),
                costPrice=round(float(prod.costPrice), 2),
                currentStock=current_stock,
                incomingStock=incoming_stock,
                lowStockThreshold=prod.lowStockThreshold,
                soldLast7Days=sold_7,
                soldLast30Days=sold_30,
                totalUnitsSold=total_sold,
                predictedDemand7d=pred_7,
                predictedDemand30d=pred_30,
                predictedDemandHorizon=pred_horizon,
                avgDailyDemand=avg_daily,
                daysUntilStockout=days_until_stockout,
                safetyStock=safety_stock,
                suggestedReorderQty=suggested_reorder,
                estimatedReorderCost=est_reorder_cost,
                stockRiskLevel=stock_risk,
                demandTrend=demand_trend,
                trendChangePct=trend_pct,
                confidence=confidence,
                dataStatus=data_status,
                dailyForecast=pts[: req.horizonDays],
            )
        )

        # Collect grounded insights (only where data genuinely supports them)
        if stock_risk == "Critical" and (suggested_reorder > 0 or current_stock <= 0):
            insights.append(
                InsightItem(
                    type="urgent_restock",
                    severity="critical",
                    title=f"Urgent restock needed: {prod.name}",
                    description=(
                        f"Only {current_stock} in stock against {pred_7} units predicted over the next 7 days"
                        + (f" ({days_until_stockout} days until stockout)." if days_until_stockout is not None else ".")
                        + (f" Suggested reorder: {suggested_reorder} units." if suggested_reorder > 0 else "")
                    ),
                    productId=prod.id,
                    productName=prod.name,
                    metricValue=days_until_stockout if days_until_stockout is not None else 0.0,
                )
            )
        elif days_until_stockout is not None and 0 < days_until_stockout <= 10:
            insights.append(
                InsightItem(
                    type="stockout_soon",
                    severity="high",
                    title=f"Likely to run out soon: {prod.name}",
                    description=(
                        f"Estimated {days_until_stockout} days of stock remaining at {avg_daily}/day predicted demand "
                        f"({current_stock} on hand, {incoming_stock} incoming)."
                    ),
                    productId=prod.id,
                    productName=prod.name,
                    metricValue=days_until_stockout,
                )
            )

        if demand_trend == "Increasing" and trend_pct is not None:
            insights.append(
                InsightItem(
                    type="rising_demand",
                    severity="info",
                    title=f"Rising demand: {prod.name} (+{round(trend_pct)}%)",
                    description=f"Recent 14-day sales ({int(recent_14)} units) outpaced the prior 14-day window ({int(prior_14)} units).",
                    productId=prod.id,
                    productName=prod.name,
                    metricValue=trend_pct,
                )
            )
        elif demand_trend == "Declining" and trend_pct is not None:
            insights.append(
                InsightItem(
                    type="declining_demand",
                    severity="medium",
                    title=f"Declining demand: {prod.name} ({round(trend_pct)}%)",
                    description=f"Recent 14-day sales ({int(recent_14)} units) dropped compared to the prior 14 days ({int(prior_14)} units).",
                    productId=prod.id,
                    productName=prod.name,
                    metricValue=trend_pct,
                )
            )

        excess_floor = max(20, prod.lowStockThreshold * 4)
        if current_stock >= excess_floor and (
            (pred_30 < 1.0 and active_days >= 21) or (days_until_stockout is not None and days_until_stockout > 90)
        ):
            cover_desc = f"~{round(days_until_stockout)} days of cover" if days_until_stockout is not None else "minimal recent velocity"
            insights.append(
                InsightItem(
                    type="excess_stock",
                    severity="medium",
                    title=f"Excess inventory: {prod.name}",
                    description=f"{current_stock} units on hand with {cover_desc} ({pred_30} predicted over 30 days). Consider promotions or pausing reorders.",
                    productId=prod.id,
                    productName=prod.name,
                    metricValue=float(current_stock),
                )
            )

    if model_info.insufficientHistory:
        insights.insert(
            0,
            InsightItem(
                type="data_notice",
                severity="info",
                title="Limited historical sales data for ML training",
                description=(
                    f"Only {model_info.historyDays} days / {model_info.totalSalesRecords} sale lines available. "
                    "Using adaptive EWMA fallback until at least 21 days and 12 sale events accumulate."
                ),
            ),
        )

    # Sort products: Critical/High risk first, then highest predicted demand
    risk_rank = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
    product_forecasts.sort(key=lambda p: (risk_rank[p.stockRiskLevel], -p.predictedDemandHorizon, -p.suggestedReorderQty))

    # Deduplicate / rank insights cleanly (keep top 18 most actionable)
    severity_rank = {"critical": 0, "high": 1, "medium": 2, "info": 3}
    insights.sort(key=lambda i: severity_rank[i.severity])
    insights = insights[:18]

    # Aggregate daily history (last 30 days) & aggregate daily forecast
    agg_history = [
        DailyHistoryPoint(
            date=row["date"].strftime("%Y-%m-%d"),
            actualUnits=int(row["actualUnits"]),
            actualRevenue=float(row["actualRevenue"]),
        )
        for _, row in agg_history_df.tail(30).iterrows()
    ]

    agg_forecast = _aggregate_daily_forecast(product_forecasts, req.horizonDays)

    critical_count = sum(1 for p in product_forecasts if p.stockRiskLevel == "Critical")
    high_count = sum(1 for p in product_forecasts if p.stockRiskLevel == "High")
    medium_count = sum(1 for p in product_forecasts if p.stockRiskLevel == "Medium")
    low_count = sum(1 for p in product_forecasts if p.stockRiskLevel == "Low")
    restock_count = sum(1 for p in product_forecasts if p.suggestedReorderQty > 0)

    summary = SummaryMetrics(
        totalProductsAnalyzed=len(product_forecasts),
        productsAtRisk=critical_count + high_count,
        criticalRiskCount=critical_count,
        highRiskCount=high_count,
        mediumRiskCount=medium_count,
        lowRiskCount=low_count,
        productsNeedingRestock=restock_count,
        totalSuggestedReorderUnits=sum(p.suggestedReorderQty for p in product_forecasts),
        totalEstimatedReorderCost=round(sum(p.estimatedReorderCost for p in product_forecasts), 2),
        totalPredictedUnitsHorizon=round(sum(p.predictedDemandHorizon for p in product_forecasts), 1),
        totalPredictedRevenueHorizon=round(sum(pt.predictedRevenue for pt in agg_forecast), 2),
        productsWithSufficientHistory=sum(1 for p in product_forecasts if p.dataStatus == "Sufficient"),
        productsWithLimitedHistory=sum(1 for p in product_forecasts if p.dataStatus != "Sufficient"),
    )

    return ForecastResponse(
        shopId=req.shopId,
        shopType=req.shopType,
        horizonDays=req.horizonDays,
        summary=summary,
        aggregateHistory=agg_history,
        aggregateForecast=agg_forecast,
        products=product_forecasts,
        insights=insights,
        modelInfo=model_info,
    )


def _classify_stock_risk(
    current_stock: int,
    low_threshold: int,
    pred_7: float,
    pred_30: float,
    days_until_stockout: Optional[float],
    total_sold: int,
) -> str:
    if current_stock <= 0:
        return "Critical" if (pred_7 >= 0.5 or total_sold > 0) else "Medium"
    if (days_until_stockout is not None and days_until_stockout <= 3.0) or (pred_7 > 0 and current_stock < pred_7 * 0.5):
        return "Critical"
    if (days_until_stockout is not None and days_until_stockout <= 7.0) or (pred_7 > 0 and current_stock < pred_7) or current_stock <= low_threshold:
        return "High"
    if (days_until_stockout is not None and days_until_stockout <= 21.0) or (pred_30 > 0 and current_stock < pred_30):
        return "Medium"
    return "Low"


def _compute_demand_trend(
    active_days: int,
    recent_14: float,
    prior_14: float,
) -> Tuple[str, Optional[float]]:
    if active_days < 28 or (recent_14 == 0 and prior_14 == 0):
        return "Insufficient Data", None
    if prior_14 == 0 and recent_14 >= 2:
        return "Increasing", 100.0
    if prior_14 < 2 and recent_14 < 2:
        return "Insufficient Data", None
    pct = ((recent_14 - prior_14) / max(1.0, prior_14)) * 100.0
    if pct >= 20.0 and (recent_14 - prior_14) >= 2.0:
        return "Increasing", round(pct, 1)
    if pct <= -20.0 and (prior_14 - recent_14) >= 2.0:
        return "Declining", round(pct, 1)
    return "Stable", round(pct, 1)


def _aggregate_daily_forecast(
    products: List[ProductForecast],
    horizon_days: int,
) -> List[DailyForecastPoint]:
    if not products:
        return []
    buckets: Dict[str, dict] = {}
    for prod in products:
        for pt in prod.dailyForecast[:horizon_days]:
            b = buckets.setdefault(
                pt.date,
                {"date": pt.date, "units": 0.0, "low": 0.0, "high": 0.0, "rev": 0.0},
            )
            b["units"] += pt.predictedUnits
            b["low"] += pt.lowerBound
            b["high"] += pt.upperBound
            b["rev"] += pt.predictedRevenue
    return [
        DailyForecastPoint(
            date=b["date"],
            predictedUnits=round(b["units"], 1),
            lowerBound=round(b["low"], 1),
            upperBound=round(b["high"], 1),
            predictedRevenue=round(b["rev"], 2),
        )
        for b in sorted(buckets.values(), key=lambda x: x["date"])
    ]
