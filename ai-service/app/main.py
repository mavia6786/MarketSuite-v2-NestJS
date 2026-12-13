from __future__ import annotations

import os
import secrets
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status

from .features import build_daily_panel
from .forecaster import train_and_forecast
from .recommendations import build_recommendations_and_insights
from .schemas import ForecastRequest, ForecastResponse

app = FastAPI(
    title="MarketSuite AI Smart Inventory & Demand Forecasting Service",
    version="1.0.0",
    docs_url="/docs" if os.getenv("NODE_ENV") != "production" and os.getenv("ENV") != "production" else None,
    redoc_url=None,
)


def verify_internal_key(x_internal_api_key: Optional[str] = Header(default=None)) -> None:
    """
    Ensure only the trusted Node.js backend can invoke ML endpoints when AI_SERVICE_API_KEY is set.
    """
    expected = os.getenv("AI_SERVICE_API_KEY", "").strip()
    if not expected:
        return
    if not x_internal_api_key or not secrets.compare_digest(x_internal_api_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized internal service request.",
        )


@app.get("/health")
def health():
    return {"status": "ok", "service": "marketsuite-ai-forecasting"}


@app.post("/api/ml/forecast", response_model=ForecastResponse, dependencies=[Depends(verify_internal_key)])
def generate_forecast(payload: ForecastRequest) -> ForecastResponse:
    panel_df, agg_history_df, product_meta = build_daily_panel(
        products=payload.products,
        sales=payload.sales,
    )
    daily_forecasts, model_info, residual_std = train_and_forecast(
        panel_df=panel_df,
        product_meta=product_meta,
        horizon_days=payload.horizonDays,
    )
    return build_recommendations_and_insights(
        req=payload,
        panel_df=panel_df,
        agg_history_df=agg_history_df,
        daily_forecasts=daily_forecasts,
        model_info=model_info,
        residual_std=residual_std,
    )


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT") or os.getenv("AI_SERVICE_PORT") or "8001")
    host = os.getenv("AI_SERVICE_HOST", "0.0.0.0" if os.getenv("PORT") else "127.0.0.1")
    uvicorn.run("app.main:app", host=host, port=port, reload=False)
