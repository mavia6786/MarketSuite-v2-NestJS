from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _build_synthetic_sales(product_id: str, days: int, base_daily: int, unit_price: float, ramp: bool = False):
    now = datetime.now(timezone.utc)
    sales = []
    for d in range(days, 0, -1):
        dt = now - timedelta(days=d)
        qty = base_daily
        if dt.weekday() in (4, 5, 6):
            qty += 1
        if ramp and d <= 14:
            qty += 3
        sales.append(
            {
                "saleDate": dt.isoformat(),
                "items": [{"productId": product_id, "quantity": qty, "unitPrice": unit_price}],
            }
        )
    return sales


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_ml_forecast_trains_and_selects_model_for_shoes():
    sales = _build_synthetic_sales("p1", days=45, base_daily=2, unit_price=5000, ramp=True)
    sales += _build_synthetic_sales("p2", days=45, base_daily=1, unit_price=3200, ramp=False)

    payload = {
        "shopId": "shop_shoes_1",
        "shopName": "StepUp Shoes",
        "shopType": "Shoes",
        "horizonDays": 30,
        "leadTimeDays": 7,
        "products": [
            {
                "id": "p1",
                "name": "Nike Air Max",
                "brand": "Nike",
                "category": "Men",
                "vertical": "Shoes",
                "unitPrice": 5000,
                "costPrice": 3200,
                "stockQuantity": 4,
                "lowStockThreshold": 5,
            },
            {
                "id": "p2",
                "name": "Bata Classic Oxford",
                "brand": "Bata",
                "category": "Men",
                "vertical": "Shoes",
                "unitPrice": 3200,
                "costPrice": 2000,
                "stockQuantity": 150,
                "lowStockThreshold": 5,
            },
            {
                "id": "p3",
                "name": "New Launch Sneaker",
                "brand": "Puma",
                "category": "Women",
                "vertical": "Shoes",
                "unitPrice": 4500,
                "costPrice": 2800,
                "stockQuantity": 12,
                "lowStockThreshold": 5,
            },
        ],
        "sales": sales,
        "incomingOrders": [{"productId": "p1", "quantity": 5}],
    }

    res = client.post("/api/ml/forecast", json=payload)
    assert res.status_code == 200
    data = res.json()

    assert data["modelInfo"]["fallbackUsed"] is False
    assert data["modelInfo"]["insufficientHistory"] is False
    assert len(data["modelInfo"]["candidateModels"]) == 3
    assert any(m["selected"] for m in data["modelInfo"]["candidateModels"])

    by_id = {p["productId"]: p for p in data["products"]}
    assert by_id["p1"]["stockRiskLevel"] in ("Critical", "High")
    assert by_id["p1"]["suggestedReorderQty"] > 0
    assert by_id["p1"]["incomingStock"] == 5
    assert by_id["p1"]["demandTrend"] == "Increasing"
    assert by_id["p3"]["dataStatus"] == "No Sales History"
    assert by_id["p3"]["confidence"] == "Low"


def test_insufficient_history_falls_back_gracefully_for_clothes():
    now = datetime.now(timezone.utc)
    payload = {
        "shopId": "shop_clothes_1",
        "shopName": "StyleHub",
        "shopType": "Clothes",
        "horizonDays": 7,
        "products": [
            {
                "id": "c1",
                "name": "Denim Jacket",
                "brand": "Denim House",
                "category": "Outerwear",
                "vertical": "Clothes",
                "unitPrice": 3500,
                "costPrice": 2100,
                "stockQuantity": 8,
                "lowStockThreshold": 4,
            }
        ],
        "sales": [
            {
                "saleDate": (now - timedelta(days=2)).isoformat(),
                "items": [{"productId": "c1", "quantity": 2, "unitPrice": 3500}],
            }
        ],
        "incomingOrders": [],
    }
    res = client.post("/api/ml/forecast", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["modelInfo"]["fallbackUsed"] is True
    assert data["modelInfo"]["insufficientHistory"] is True
    assert data["summary"]["totalProductsAnalyzed"] == 1
    assert any(i["type"] == "data_notice" for i in data["insights"])


def test_internal_api_key_enforced_when_configured(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_API_KEY", "super-secret-key")
    res = client.post("/api/ml/forecast", json={"shopId": "s1", "shopType": "Shoes", "products": [], "sales": []})
    assert res.status_code == 401
    ok = client.post(
        "/api/ml/forecast",
        headers={"X-Internal-API-Key": "super-secret-key"},
        json={"shopId": "s1", "shopType": "Shoes", "products": [], "sales": []},
    )
    assert ok.status_code == 200
