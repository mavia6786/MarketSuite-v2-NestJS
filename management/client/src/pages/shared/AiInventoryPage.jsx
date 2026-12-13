import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { aiInventoryApi } from '../../services/aiInventoryApi';
import { themeOf } from '../../utils/theme';
import { n0 } from '../../utils/format';

const RISK_BADGE = {
  Critical: 'bg-red-100 text-red-700 border border-red-200',
  High: 'bg-orange-100 text-orange-700 border border-orange-200',
  Medium: 'bg-amber-100 text-amber-700 border border-amber-200',
  Low: 'bg-green-100 text-green-700 border border-green-200',
};

const TREND_BADGE = {
  Increasing: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Stable: 'bg-slate-100 text-slate-600 border border-slate-200',
  Declining: 'bg-rose-50 text-rose-700 border border-rose-200',
  'Insufficient Data': 'bg-slate-50 text-slate-400 border border-slate-200',
};

const INSIGHT_STYLE = {
  critical: 'bg-red-50 border-red-200 text-red-900',
  high: 'bg-orange-50 border-orange-200 text-orange-900',
  medium: 'bg-amber-50 border-amber-200 text-amber-900',
  info: 'bg-indigo-50 border-indigo-200 text-indigo-900',
};

const INSIGHT_TAG = {
  urgent_restock: 'Urgent Restock',
  stockout_soon: 'Stockout Risk',
  rising_demand: 'Rising Demand',
  declining_demand: 'Declining Demand',
  excess_stock: 'Excess Inventory',
  data_notice: 'Data Notice',
};

const fmtShortDate = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
};

function StatCard({ label, value, sub, tone = 'text-slate-900', border = 'border-slate-200' }) {
  return (
    <div className={`bg-white rounded-2xl border ${border} p-5 shadow-sm`}>
      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">{label}</p>
      <p className={`text-2xl font-black mt-1.5 ${tone}`}>{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
    </div>
  );
}

function DemandTimelineChart({ history, forecast, accentHex }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window.Chart !== 'function') return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const histSlice = (history || []).slice(-21);
    const fcSlice = forecast || [];
    const labels = [...histSlice.map((h) => fmtShortDate(h.date)), ...fcSlice.map((f) => fmtShortDate(f.date))];

    const actualSeries = [
      ...histSlice.map((h) => h.actualUnits),
      ...fcSlice.map(() => null),
    ];
    // Connect the last historical point to the first forecast point cleanly
    const bridgeIdx = Math.max(0, histSlice.length - 1);
    const predictedSeries = [
      ...histSlice.map((_, i) => (i === bridgeIdx && histSlice.length > 0 ? histSlice[i].actualUnits : null)),
      ...fcSlice.map((f) => f.predictedUnits),
    ];
    const upperSeries = [
      ...histSlice.map(() => null),
      ...fcSlice.map((f) => f.upperBound),
    ];
    const lowerSeries = [
      ...histSlice.map(() => null),
      ...fcSlice.map((f) => f.lowerBound),
    ];

    chartRef.current = new window.Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Actual Units Sold',
            data: actualSeries,
            borderColor: '#0f172a',
            backgroundColor: 'rgba(15, 23, 42, 0.08)',
            borderWidth: 2,
            pointRadius: 2.5,
            tension: 0.3,
          },
          {
            label: 'ML Predicted Demand',
            data: predictedSeries,
            borderColor: accentHex,
            backgroundColor: `${accentHex}22`,
            borderWidth: 2.5,
            borderDash: [6, 4],
            pointRadius: 3,
            tension: 0.3,
          },
          {
            label: 'Upper Confidence',
            data: upperSeries,
            borderColor: 'rgba(148, 163, 184, 0.35)',
            backgroundColor: `${accentHex}14`,
            borderWidth: 1,
            pointRadius: 0,
            fill: '+1',
            tension: 0.3,
          },
          {
            label: 'Lower Confidence',
            data: lowerSeries,
            borderColor: 'rgba(148, 163, 184, 0.35)',
            borderWidth: 1,
            pointRadius: 0,
            fill: false,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              filter: (item) => !item.text.includes('Confidence'),
              boxWidth: 12,
              font: { size: 11 },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxTicksLimit: 12, font: { size: 10 }, color: '#64748b' } },
          y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 10 }, color: '#64748b' } },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [history, forecast, accentHex]);

  return (
    <div className="h-72 relative">
      <canvas ref={canvasRef} />
    </div>
  );
}

function StockVsDemandChart({ products, horizon, accentHex }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window.Chart !== 'function') return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const top = [...products]
      .sort((a, b) => b.predictedDemandHorizon - a.predictedDemandHorizon)
      .slice(0, 8);

    chartRef.current = new window.Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: top.map((p) => (p.name.length > 18 ? `${p.name.slice(0, 17)}…` : p.name)),
        datasets: [
          {
            label: 'Current Stock',
            data: top.map((p) => p.currentStock),
            backgroundColor: '#94a3b8',
            borderRadius: 6,
          },
          {
            label: `Predicted ${horizon}d Demand`,
            data: top.map((p) => p.predictedDemandHorizon),
            backgroundColor: accentHex,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#64748b' } },
          y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 10 }, color: '#64748b' } },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [products, horizon, accentHex]);

  return (
    <div className="h-72 relative">
      <canvas ref={canvasRef} />
    </div>
  );
}

function ProductForecastModal({ product, horizon, theme, onClose, onGoToInventory, onGoToSuppliers }) {
  if (!product) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${RISK_BADGE[product.stockRiskLevel]}`}>
                {product.stockRiskLevel} Risk
              </span>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${TREND_BADGE[product.demandTrend]}`}>
                {product.demandTrend}{product.trendChangePct != null ? ` (${product.trendChangePct > 0 ? '+' : ''}${product.trendChangePct}%)` : ''}
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                Confidence: {product.confidence} ({product.dataStatus})
              </span>
            </div>
            <h2 className="text-xl font-black text-slate-900 mt-2">{product.name}</h2>
            <p className="text-xs text-slate-500">{product.brand || 'Unbranded'} · {product.category} · {product.vertical} Store</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-xl font-bold px-2">×</button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Current Stock</p>
            <p className="text-lg font-black text-slate-900">{product.currentStock}</p>
            {product.incomingStock > 0 && <p className="text-[11px] text-indigo-600 font-semibold">+{product.incomingStock} incoming PO</p>}
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
            <p className="text-[11px] font-bold text-slate-400 uppercase">{horizon}d Forecast</p>
            <p className={`text-lg font-black ${theme.text}`}>{product.predictedDemandHorizon} units</p>
            <p className="text-[11px] text-slate-500">~{product.avgDailyDemand}/day</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Days to Stockout</p>
            <p className="text-lg font-black text-slate-900">{product.daysUntilStockout === null ? '90+' : `${product.daysUntilStockout}d`}</p>
            <p className="text-[11px] text-slate-500">Safety buffer: {product.safetyStock}</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Suggested Reorder</p>
            <p className="text-lg font-black text-emerald-700">{product.suggestedReorderQty} units</p>
            <p className="text-[11px] text-slate-500">Est. Rs. {n0(product.estimatedReorderCost)}</p>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-bold text-slate-800 mb-2">Daily ML Demand Projection (Next {horizon} Days)</h3>
          <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase sticky top-0">
                <tr>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-right">Predicted Units</th>
                  <th className="px-3 py-2 text-right">Range (Low–High)</th>
                  <th className="px-3 py-2 text-right">Est. Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {product.dailyForecast.map((pt) => (
                  <tr key={pt.date}>
                    <td className="px-3 py-1.5 font-medium text-slate-700">{fmtShortDate(pt.date)}</td>
                    <td className="px-3 py-1.5 text-right font-bold text-slate-900">{pt.predictedUnits}</td>
                    <td className="px-3 py-1.5 text-right text-slate-500">{pt.lowerBound} – {pt.upperBound}</td>
                    <td className="px-3 py-1.5 text-right font-semibold text-slate-700">Rs. {n0(pt.predictedRevenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
          <button onClick={onGoToInventory} className={`px-4 py-2 rounded-xl text-xs font-bold ${theme.btnSoft}`}>
            Adjust Stock
          </button>
          <button onClick={onGoToSuppliers} className={`px-4 py-2 rounded-xl text-xs font-bold ${theme.btn}`}>
            Create Supplier Order
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AiInventoryPage({ vertical }) {
  const { currentShop } = useAuth();
  const navigate = useNavigate();
  const shopVertical = currentShop?.type === 'Clothes' ? 'Clothes' : 'Shoes';
  const theme = themeOf(vertical || (shopVertical === 'Clothes' ? 'clothes' : 'shoes'));

  const [horizon, setHorizon] = useState(30);
  const [leadTimeDays, setLeadTimeDays] = useState(7);
  const [verticalFilter, setVerticalFilter] = useState(shopVertical);
  const [verticalNotice, setVerticalNotice] = useState('');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [trendFilter, setTrendFilter] = useState('');
  const [restockOnly, setRestockOnly] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);

  const loadForecast = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const res = await aiInventoryApi.forecast({
        horizon,
        vertical: shopVertical,
        leadTimeDays,
        refresh: forceRefresh,
      });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to load AI forecast.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [horizon, leadTimeDays, shopVertical]);

  useEffect(() => {
    document.title = `AI Smart Inventory — ${currentShop?.name || 'MarketSuite'}`;
    setVerticalFilter(shopVertical);
    setVerticalNotice('');
    loadForecast(false);
  }, [currentShop, shopVertical, loadForecast]);

  const handleVerticalSelect = (nextVertical) => {
    if (nextVertical !== 'all' && nextVertical !== shopVertical) {
      setVerticalNotice(
        `Shop-scoped isolation active: your account manages a ${shopVertical} Store (${currentShop?.name || 'current shop'}), so ${nextVertical} Store data from other tenants is strictly isolated.`
      );
      return;
    }
    setVerticalNotice('');
    setVerticalFilter(nextVertical);
  };

  const products = useMemo(() => data?.products || [], [data]);
  const categories = useMemo(
    () => [...new Set(products.map((p) => p.category).filter(Boolean))].sort(),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (verticalFilter !== 'all' && p.vertical !== verticalFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.brand || '').toLowerCase().includes(q)) return false;
      if (categoryFilter && p.category !== categoryFilter) return false;
      if (riskFilter && p.stockRiskLevel !== riskFilter) return false;
      if (trendFilter && p.demandTrend !== trendFilter) return false;
      if (restockOnly && p.suggestedReorderQty <= 0) return false;
      return true;
    });
  }, [products, verticalFilter, search, categoryFilter, riskFilter, trendFilter, restockOnly]);

  const summary = data?.summary;
  const modelInfo = data?.modelInfo;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-black text-slate-900">AI Smart Inventory & Demand Forecasting</h1>
            {modelInfo && (
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${modelInfo.fallbackUsed ? 'bg-amber-100 text-amber-800' : theme.chip}`}>
                ML Model: {modelInfo.modelName}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Scikit-learn demand forecasting, stockout risk scoring, and automated reorder recommendations for {currentShop?.name || 'your shop'}
          </p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
            {[7, 30].map((h) => (
              <button
                key={h}
                onClick={() => setHorizon(h)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${horizon === h ? theme.btn : 'text-slate-600 hover:bg-slate-50'}`}
              >
                {h}-Day Forecast
              </button>
            ))}
          </div>

          <select
            value={leadTimeDays}
            onChange={(e) => setLeadTimeDays(Number(e.target.value))}
            aria-label="Supplier Lead Time"
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none shadow-sm"
          >
            <option value={5}>Lead Time: 5d</option>
            <option value={7}>Lead Time: 7d</option>
            <option value={14}>Lead Time: 14d</option>
          </select>

          <button
            onClick={() => loadForecast(true)}
            disabled={loading || refreshing}
            className={`px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-all disabled:opacity-50 ${theme.btn}`}
          >
            {refreshing ? 'Training ML Model...' : 'Re-train & Refresh'}
          </button>
        </div>
      </div>

      {/* Vertical Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">Store Vertical:</span>
          {[
            ['all', 'All Allowed'],
            ['Shoes', 'Shoe Store'],
            ['Clothes', 'Cloth Store'],
          ].map(([val, label]) => {
            const active = verticalFilter === val;
            const locked = val !== 'all' && val !== shopVertical;
            return (
              <button
                key={val}
                onClick={() => handleVerticalSelect(val)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  active
                    ? `${theme.btn} border-transparent`
                    : locked
                    ? 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {label} {locked ? '🔒' : ''}
              </button>
            );
          })}
        </div>
        {data && (
          <div className="text-xs text-slate-500">
            History analyzed: <span className="font-bold text-slate-700">{modelInfo?.historyDays || 0} days</span> ·{' '}
            <span className="font-bold text-slate-700">{modelInfo?.totalSalesRecords || 0}</span> sale events
            {data.cached ? ' · Cached (60s)' : ' · Fresh ML run'}
          </div>
        )}
      </div>

      {verticalNotice && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-800 font-medium">
          {verticalNotice}
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-5 space-y-2">
          <p className="text-sm font-black text-red-800">AI Forecasting Service Unavailable</p>
          <p className="text-xs text-red-700">{error}</p>
          <p className="text-xs text-red-600">
            Start the Python ML microservice (`uvicorn app.main:app --host 127.0.0.1 --port 8001` inside `ai-service/`) and click Retry.
          </p>
          <button onClick={() => loadForecast(true)} className="mt-2 px-4 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700">
            Retry Connection
          </button>
        </div>
      )}

      {loading && !data && (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center space-y-3">
          <div className={`animate-spin rounded-full h-10 w-10 border-b-2 mx-auto ${theme.spin}`} />
          <p className="text-sm font-bold text-slate-700">Training Scikit-learn models on historical sales...</p>
          <p className="text-xs text-slate-400">Evaluating regression models and generating {horizon}-day demand forecasts</p>
        </div>
      )}

      {data && summary && (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Total Products Analyzed"
              value={summary.totalProductsAnalyzed}
              sub={`${summary.productsWithSufficientHistory} sufficient · ${summary.productsWithLimitedHistory} limited/new`}
            />
            <StatCard
              label="Products at Stock Risk"
              value={summary.productsAtRisk}
              tone={summary.productsAtRisk > 0 ? 'text-red-600' : 'text-green-600'}
              border={summary.productsAtRisk > 0 ? 'border-red-200' : 'border-slate-200'}
              sub={`${summary.criticalRiskCount} Critical · ${summary.highRiskCount} High · ${summary.mediumRiskCount} Medium`}
            />
            <StatCard
              label="Requiring Restocking"
              value={summary.productsNeedingRestock}
              tone={summary.productsNeedingRestock > 0 ? 'text-amber-600' : 'text-green-600'}
              border={summary.productsNeedingRestock > 0 ? 'border-amber-200' : 'border-slate-200'}
              sub={`${n0(summary.totalSuggestedReorderUnits)} units · Est. Rs. ${n0(summary.totalEstimatedReorderCost)}`}
            />
            <StatCard
              label={`Predicted ${horizon}-Day Demand`}
              value={`${n0(summary.totalPredictedUnitsHorizon)} units`}
              tone={theme.text}
              sub={`Est. Revenue: Rs. ${n0(summary.totalPredictedRevenueHorizon)}`}
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-black text-slate-900">Actual Sales vs ML Demand Forecast</h3>
                  <p className="text-xs text-slate-400">Recent daily units sold + {horizon}-day recursive ML projection with confidence band</p>
                </div>
              </div>
              {data.aggregateHistory.length === 0 && data.aggregateForecast.length === 0 ? (
                <div className="h-72 flex items-center justify-center text-sm text-slate-400">No sales or forecast timeline available</div>
              ) : (
                <DemandTimelineChart history={data.aggregateHistory} forecast={data.aggregateForecast} accentHex={theme.hex} />
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-black text-slate-900">Stock vs {horizon}-Day Predicted Demand</h3>
                  <p className="text-xs text-slate-400">Top moving products comparing on-hand inventory against predicted units</p>
                </div>
              </div>
              {filteredProducts.length === 0 ? (
                <div className="h-72 flex items-center justify-center text-sm text-slate-400">No matching products to chart</div>
              ) : (
                <StockVsDemandChart products={filteredProducts} horizon={horizon} accentHex={theme.hex} />
              )}
            </div>
          </div>

          {/* AI Inventory Insights + ML Model Evaluation */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-black text-slate-900">AI Inventory Insights</h3>
                  <p className="text-xs text-slate-400">Data-backed alerts generated from historical sales velocity, stockout risk, and demand trends</p>
                </div>
                <span className="text-xs font-bold text-slate-500">{data.insights.length} insight(s)</span>
              </div>
              {data.insights.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-400">
                  No urgent risks or anomalies detected. Inventory and demand are currently balanced.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                  {data.insights.map((ins, idx) => (
                    <div
                      key={`${ins.type}-${ins.productId || idx}`}
                      className={`rounded-xl border p-3.5 transition-all ${INSIGHT_STYLE[ins.severity] || INSIGHT_STYLE.info} ${ins.productId ? 'cursor-pointer hover:shadow-sm' : ''}`}
                      onClick={() => {
                        if (!ins.productId) return;
                        const found = products.find((p) => p.productId === ins.productId);
                        if (found) setSelectedProduct(found);
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] font-black uppercase tracking-wider opacity-80">
                          {INSIGHT_TAG[ins.type] || ins.type}
                        </span>
                        {ins.productId && <span className="text-[10px] font-bold underline opacity-75">Inspect →</span>}
                      </div>
                      <p className="text-xs font-bold">{ins.title}</p>
                      <p className="text-[11px] opacity-85 mt-1 leading-relaxed">{ins.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ML Model Evaluation Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="font-black text-slate-900">ML Model Evaluation</h3>
                <p className="text-xs text-slate-400 mt-0.5">Chronological holdout validation ({modelInfo?.validationDays || 0}d split, {modelInfo?.trainingRows || 0} rows)</p>

                {modelInfo?.candidateModels?.length > 0 ? (
                  <div className="mt-4 space-y-2.5">
                    {modelInfo.candidateModels.map((m) => (
                      <div
                        key={m.name}
                        className={`rounded-xl border p-3 ${m.selected ? `${theme.border} bg-slate-50` : 'border-slate-200 bg-white'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800">{m.name}</span>
                          {m.selected && <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${theme.chip}`}>Selected</span>}
                        </div>
                        <div className="flex gap-4 mt-1.5 text-[11px] text-slate-500">
                          <span>MAE: <strong className="text-slate-700">{m.mae ?? '—'}</strong></span>
                          <span>RMSE: <strong className="text-slate-700">{m.rmse ?? '—'}</strong></span>
                          <span>R²: <strong className="text-slate-700">{m.r2 ?? '—'}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 leading-relaxed">
                    <strong>Fallback Active:</strong> {modelInfo?.modelName}. Once at least 21 days and 12 sale events exist, Scikit-learn models will automatically train and compete on holdout MAE/RMSE.
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-400 mt-4 pt-3 border-t border-slate-100">
                Features: lags (1/7/14d), rolling means & std (7/14/30d), EWMA, velocity momentum, weekend seasonality, pricing & margin.
              </p>
            </div>
          </div>

          {/* Product-Wise Forecast & Stock Recommendation Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-slate-900">Product-Wise Demand & Stock Recommendations</h3>
                  <p className="text-xs text-slate-400">Showing {filteredProducts.length} of {products.length} active products</p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={restockOnly}
                    onChange={(e) => setRestockOnly(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Restock Needed Only
                </label>
              </div>

              <div className="flex flex-wrap gap-3">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product or brand..."
                  className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:bg-white"
                />
                <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-none">
                  <option value="">All Categories</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-none">
                  <option value="">All Risk Levels</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                <select value={trendFilter} onChange={(e) => setTrendFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-none">
                  <option value="">All Trends</option>
                  <option value="Increasing">Increasing</option>
                  <option value="Stable">Stable</option>
                  <option value="Declining">Declining</option>
                  <option value="Insufficient Data">Insufficient Data</option>
                </select>
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">No products match the selected filters.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3 text-left">Product</th>
                      <th className="px-4 py-3 text-right">Stock</th>
                      <th className="px-4 py-3 text-right">Sold (7d / 30d)</th>
                      <th className="px-4 py-3 text-right">Predicted (7d / 30d)</th>
                      <th className="px-4 py-3 text-center">Trend</th>
                      <th className="px-4 py-3 text-right">Est. Stockout</th>
                      <th className="px-4 py-3 text-right">Suggested Reorder</th>
                      <th className="px-4 py-3 text-center">Risk Level</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProducts.map((p) => (
                      <tr key={p.productId} className="hover:bg-slate-50 transition-colors">
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-slate-900">{p.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {p.brand || 'No brand'} · {p.category} · <span className="font-semibold">{p.dataStatus}</span>
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className={`font-black ${p.currentStock <= 0 ? 'text-red-600' : 'text-slate-900'}`}>{p.currentStock}</span>
                          {p.incomingStock > 0 && (
                            <span className="block text-[10px] font-bold text-indigo-600">+{p.incomingStock} on PO</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs text-slate-600 font-semibold">
                          {p.soldLast7Days} / {p.soldLast30Days}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className={`font-black ${theme.text}`}>
                            {horizon === 7 ? p.predictedDemand7d : p.predictedDemand30d}
                          </span>
                          <span className="block text-[10px] text-slate-400">
                            7d: {p.predictedDemand7d} · 30d: {p.predictedDemand30d}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <span className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full ${TREND_BADGE[p.demandTrend]}`}>
                            {p.demandTrend}
                            {p.trendChangePct != null ? ` ${p.trendChangePct > 0 ? '+' : ''}${Math.round(p.trendChangePct)}%` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-slate-800">
                          {p.daysUntilStockout === null ? (
                            <span className="text-slate-400 font-medium">90+ days</span>
                          ) : p.daysUntilStockout === 0 ? (
                            <span className="text-red-600">Out now</span>
                          ) : (
                            <span className={p.daysUntilStockout <= 7 ? 'text-red-600' : p.daysUntilStockout <= 14 ? 'text-amber-600' : 'text-slate-700'}>
                              {p.daysUntilStockout} days
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {p.suggestedReorderQty > 0 ? (
                            <div>
                              <span className="font-black text-emerald-700">{p.suggestedReorderQty} units</span>
                              <span className="block text-[10px] text-slate-400">Rs. {n0(p.estimatedReorderCost)}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <span className={`inline-block text-[11px] font-black px-2.5 py-1 rounded-full ${RISK_BADGE[p.stockRiskLevel]}`}>
                            {p.stockRiskLevel}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            onClick={() => setSelectedProduct(p)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${theme.btnSoft}`}
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <ProductForecastModal
        product={selectedProduct}
        horizon={horizon}
        theme={theme}
        onClose={() => setSelectedProduct(null)}
        onGoToInventory={() => navigate(theme.routes.inventory)}
        onGoToSuppliers={() => navigate(theme.routes.suppliers)}
      />
    </div>
  );
}
