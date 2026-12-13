# MarketSuite AI Smart Inventory & Demand Forecasting Service

Python FastAPI + Scikit-learn microservice that powers demand forecasting, stockout risk scoring, reorder recommendations, and data-backed inventory insights for MarketSuite.

> **Security:** Never expose this service directly to browsers or public networks. It binds to `127.0.0.1:8001` by default and is called only by the Node.js/Express backend with `X-Internal-API-Key`.

## Setup

```bash
cd ai-service
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```

## Run

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8001
```

## Test

```bash
pytest -v
```
