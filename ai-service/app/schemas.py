from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class ProductInput(BaseModel):
    id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    brand: str = ""
    category: str = "General"
    subCategory: str = ""
    vertical: Literal["Shoes", "Clothes"]
    unitPrice: float = Field(0.0, ge=0.0)
    originalPrice: Optional[float] = None
    costPrice: float = Field(0.0, ge=0.0)
    stockQuantity: int = Field(0, ge=0)
    lowStockThreshold: int = Field(5, ge=0)
    createdAt: Optional[str] = None
    season: Optional[str] = None
    gender: Optional[str] = None


class SaleItemInput(BaseModel):
    productId: str
    quantity: int = Field(..., ge=1)
    unitPrice: float = Field(0.0, ge=0.0)


class SaleInput(BaseModel):
    saleDate: str
    items: List[SaleItemInput]


class IncomingOrderInput(BaseModel):
    productId: str
    quantity: int = Field(..., ge=1)


class ForecastRequest(BaseModel):
    shopId: str = Field(..., min_length=1)
    shopName: str = ""
    shopType: Literal["Shoes", "Clothes"]
    horizonDays: Literal[7, 30] = 30
    leadTimeDays: int = Field(7, ge=1, le=60)
    products: List[ProductInput] = Field(default_factory=list)
    sales: List[SaleInput] = Field(default_factory=list)
    incomingOrders: List[IncomingOrderInput] = Field(default_factory=list)


class DailyForecastPoint(BaseModel):
    date: str
    predictedUnits: float
    lowerBound: float
    upperBound: float
    predictedRevenue: float


class DailyHistoryPoint(BaseModel):
    date: str
    actualUnits: int
    actualRevenue: float


class ProductForecast(BaseModel):
    productId: str
    name: str
    brand: str
    category: str
    vertical: Literal["Shoes", "Clothes"]
    unitPrice: float
    costPrice: float
    currentStock: int
    incomingStock: int
    lowStockThreshold: int
    soldLast7Days: int
    soldLast30Days: int
    totalUnitsSold: int
    predictedDemand7d: float
    predictedDemand30d: float
    predictedDemandHorizon: float
    avgDailyDemand: float
    daysUntilStockout: Optional[float] = None
    safetyStock: int
    suggestedReorderQty: int
    estimatedReorderCost: float
    stockRiskLevel: Literal["Critical", "High", "Medium", "Low"]
    demandTrend: Literal["Increasing", "Stable", "Declining", "Insufficient Data"]
    trendChangePct: Optional[float] = None
    confidence: Literal["High", "Medium", "Low"]
    dataStatus: Literal["Sufficient", "Limited History", "No Sales History"]
    dailyForecast: List[DailyForecastPoint] = Field(default_factory=list)


class InsightItem(BaseModel):
    type: Literal[
        "urgent_restock",
        "stockout_soon",
        "rising_demand",
        "declining_demand",
        "excess_stock",
        "data_notice",
    ]
    severity: Literal["critical", "high", "medium", "info"]
    title: str
    description: str
    productId: Optional[str] = None
    productName: Optional[str] = None
    metricValue: Optional[float] = None


class ModelEvaluation(BaseModel):
    name: str
    mae: Optional[float] = None
    rmse: Optional[float] = None
    r2: Optional[float] = None
    selected: bool = False


class TrainingMetadata(BaseModel):
    modelName: str
    fallbackUsed: bool
    insufficientHistory: bool
    historyDays: int
    totalSalesRecords: int
    trainingRows: int
    validationDays: int
    candidateModels: List[ModelEvaluation] = Field(default_factory=list)
    featuresUsed: List[str] = Field(default_factory=list)
    trainedAt: str


class SummaryMetrics(BaseModel):
    totalProductsAnalyzed: int
    productsAtRisk: int
    criticalRiskCount: int
    highRiskCount: int
    mediumRiskCount: int
    lowRiskCount: int
    productsNeedingRestock: int
    totalSuggestedReorderUnits: int
    totalEstimatedReorderCost: float
    totalPredictedUnitsHorizon: float
    totalPredictedRevenueHorizon: float
    productsWithSufficientHistory: int
    productsWithLimitedHistory: int


class ForecastResponse(BaseModel):
    shopId: str
    shopType: Literal["Shoes", "Clothes"]
    horizonDays: int
    summary: SummaryMetrics
    aggregateHistory: List[DailyHistoryPoint]
    aggregateForecast: List[DailyForecastPoint]
    products: List[ProductForecast]
    insights: List[InsightItem]
    modelInfo: TrainingMetadata
