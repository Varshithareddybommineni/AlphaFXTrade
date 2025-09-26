// frontend/src/App.js
import React, { useEffect, useState, useRef } from "react";
import axios from "axios";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from "recharts";

// NOTE: Navbar removed per request (no top nav labels)
// import Navbar from "./components/Navbar";
import LivePriceChart from "./components/LivePriceChart";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import ClientTable from "./ClientTable";
import "./ClientTable.css";
import "./StockPage.css";

// Stock pages (from first file)
import AAPL from "./stocks/AAPL";
import TSLA from "./stocks/TSLA";
import AMZN from "./stocks/AMZN";
import MSFT from "./stocks/MSFT";
import GOOG from "./stocks/GOOG";
import NFLX from "./stocks/NFLX";

// Chatbot
import Chat from "./Chat";

// -------------------- CONFIG --------------------
const BACKEND = "http://127.0.0.1:8001";
const WS_URL = "ws://127.0.0.1:8001/ws/rates";
const DEFAULT_PAIR = "EURUSD";

// -------------------- HELPERS --------------------
function computeSMA(data, window = 15) {
  const sma = [];
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const price = Number(data[i]?.price ?? 0);
    sum += price;
    if (i >= window) sum -= Number(data[i - window]?.price ?? 0);
    if (i >= window - 1) {
      sma.push(sum / window);
    } else {
      sma.push(null);
    }
  }
  return sma;
}

function formatLabel(tsIdx) {
  return tsIdx.toString();
}

// Mock backtest generator to keep UI functional if backend is down
function generateMockBacktest({ days = 200, startPrice = 1.0 }) {
  const trades = [];
  let cash = 100000;
  let position = 0;
  const equity = [];

  for (let i = 0; i < days; i++) {
    const price = Number((startPrice * (1 + 0.005 * Math.sin(i / 10) + (Math.random() - 0.5) * 0.002)).toFixed(6));

    if (i % Math.max(3, Math.floor(3 + Math.random() * 4)) === 0) {
      const action = (Math.random() > 0.5) ? "BUY" : "SELL";
      const qty = 1000;
      if (action === "BUY") { position += qty; cash -= qty * price; }
      else { position -= qty; cash += qty * price; }
      trades.push({ ts_index: i, action, qty, price });
    }

    const total = cash + position * price;
    equity.push({ ts_index: i, cash: Number(cash.toFixed(2)), total: Number(total.toFixed(2)) });
  }

  const pnl = equity.length ? (equity[equity.length - 1].total - equity[0].cash) : 0;
  return {
    trades,
    equity,
    metrics: {
      pnl,
      trade_count: trades.length,
      wins: Math.floor(trades.length / 2)
    }
  };
}

// Local recommendation generator (fallback)
function computeLocalRecommendation(series, pair = DEFAULT_PAIR, lookback = 12) {
  if (!Array.isArray(series) || series.length < 3) {
    return { pair, rec: "HOLD", score: 0.0 };
  }
  const slice = series.slice(Math.max(0, series.length - lookback));
  const n = slice.length;
  const xs = slice.map((p, i) => i);
  const ys = slice.map(p => Number(p.price || 0));

  const xMean = xs.reduce((a, b) => a + b, 0) / n;
  const yMean = ys.reduce((a, b) => a + b, 0) / n;

  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - xMean) * (ys[i] - yMean);
    den += (xs[i] - xMean) * (xs[i] - xMean);
  }
  const slope = den === 0 ? 0 : num / den;

  const scale = Math.max(1e-6, Math.abs(yMean) || 1);
  const rawScore = Math.tanh((slope * 100) / (scale * 0.01));
  const score = Math.min(1, Math.max(0, (rawScore + 1) / 2));

  const thresholdBuy = 0.55;
  const thresholdSell = 0.45;

  let rec = "HOLD";
  if (score >= thresholdBuy) rec = "BUY";
  else if (score <= thresholdSell) rec = "SELL";

  return { pair, rec, score: Number(score.toFixed(3)) };
}

// =================================================
export default function App() {
  // Shared app state
  const [rates, setRates] = useState({});
  const [timestamp, setTimestamp] = useState("");
  const [live, setLive] = useState(false);
  const [series, setSeries] = useState([]);
  const seriesRef = useRef([]);
  const [rec, setRec] = useState(null);
  const [trades, setTrades] = useState([]);
  const [selectedPair, setSelectedPair] = useState(DEFAULT_PAIR);

  // Client state & trading
  const [clients, setClients] = useState([]);
  const [systemClient, setSystemClient] = useState(null);
  const [userClient, setUserClient] = useState(null);
  const [systemTrades, setSystemTrades] = useState([]);
  const [userTrades, setUserTrades] = useState([]);
  const [autoTradingActive, setAutoTradingActive] = useState(true);
  const [dailyTradingVolume, setDailyTradingVolume] = useState(0);
  const [lastResetDate, setLastResetDate] = useState(new Date().toDateString());

  // Manual trading
  const [manualTradePair, setManualTradePair] = useState("EURUSD");
  const [manualTradeAmount, setManualTradeAmount] = useState(1000);
  const [manualTradeAction, setManualTradeAction] = useState("BUY");

  // Backtest state
  const [btStrategy, setBtStrategy] = useState("sma");
  const [btN, setBtN] = useState(200);
  const [btResult, setBtResult] = useState(null);
  const [btExecuting, setBtExecuting] = useState(false);

  // ----------------- Utils -----------------
  function generateMockRates() {
    const pairs = ["EURUSD", "USDJPY", "GBPUSD", "AUDUSD", "USDCAD", "USDCHF"];
    const mockRates = {};
    pairs.forEach(pair => {
      mockRates[pair] = (1.0 + Math.random() * 0.5).toFixed(6);
    });
    return mockRates;
  }

  function getPairs() {
    const keys = Object.keys(rates || {});
    if (keys.length === 0) return [selectedPair];
    if (!keys.includes(selectedPair)) return [selectedPair, ...keys];
    return keys;
  }

  function getLastPrice(pair) {
    if (rates && rates[pair]) return Number(rates[pair]);
    if (seriesRef.current && seriesRef.current.length > 0) {
      return Number(seriesRef.current[seriesRef.current.length - 1].price || 1.0);
    }
    return 1.0;
  }

  // ----------------- Initial REST + WS (with mock fallback) -----------------
  useEffect(() => {
    let isMounted = true;

    axios.get(`${BACKEND}/api/rates`).then((res) => {
      if (!isMounted) return;
      setRates(res.data.rates || {});
      setTimestamp(res.data.timestamp || "");
      const p = (res.data.rates && (res.data.rates[selectedPair])) ? res.data.rates[selectedPair] : 1.0;
      const initial = Array.from({ length: 40 }).map((_, i) => ({ ts: i, price: Number(p) }));
      seriesRef.current = initial;
      setSeries(initial);
    }).catch(() => {
      console.log('Backend unavailable, using mock FX rates');
      const mockRates = generateMockRates();
      setRates(mockRates);
      setTimestamp(new Date().toISOString());
      const p = mockRates[selectedPair] || 1.0;
      const initial = Array.from({ length: 40 }).map((_, i) => ({ ts: i, price: Number(p) }));
      seriesRef.current = initial;
      setSeries(initial);
    });

    let ws;
    let mockInterval = null;

    try {
      ws = new WebSocket(WS_URL);
      ws.onopen = () => { console.log("WebSocket connected"); if (isMounted) setLive(true); };
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (!isMounted) return;
          setTimestamp(data.ts || "");
          setRates(data.rates || {});
          const price = Number((data.rates && (data.rates[selectedPair] || data.rates[DEFAULT_PAIR])) || 1.0);
          const nextIdx = (seriesRef.current.length > 0) ? seriesRef.current[seriesRef.current.length - 1].ts + 1 : 0;
          seriesRef.current = [...seriesRef.current.slice(-119), { ts: nextIdx, price }];
          setSeries(seriesRef.current);
        } catch (e) {
          console.error("Error parsing WS message:", e);
        }
      };
      ws.onclose = () => { console.log("WebSocket closed"); if (isMounted) setLive(false); };
      ws.onerror = () => {
        console.log("WebSocket error, starting mock simulation");
        if (!isMounted) return;
        setLive(true);
        if (mockInterval) clearInterval(mockInterval);
        mockInterval = setInterval(() => {
          if (!isMounted) return;
          const mockRates = generateMockRates();
          setRates(mockRates);
          setTimestamp(new Date().toISOString());
          const price = Number(mockRates[selectedPair] || 1.0);
          const nextIdx = (seriesRef.current.length > 0) ? seriesRef.current[seriesRef.current.length - 1].ts + 1 : 0;
          seriesRef.current = [...seriesRef.current.slice(-119), { ts: nextIdx, price }];
          setSeries(seriesRef.current);
        }, 1000);
      };
    } catch (e) {
      console.log("WebSocket failed, starting mock simulation");
      if (isMounted) setLive(true);
      mockInterval = setInterval(() => {
        if (!isMounted) return;
        const mockRates = generateMockRates();
        setRates(mockRates);
        setTimestamp(new Date().toISOString());
        const price = Number(mockRates[selectedPair] || 1.0);
        const nextIdx = (seriesRef.current.length > 0) ? seriesRef.current[seriesRef.current.length - 1].ts + 1 : 0;
        seriesRef.current = [...seriesRef.current.slice(-119), { ts: nextIdx, price }];
        setSeries(seriesRef.current);
      }, 1000);
    }

    fetchTrades();
    fetchClients();
    setRec(computeLocalRecommendation(seriesRef.current || [], selectedPair));
    setTimeout(() => {
      if (isMounted) fetchRecommendation(selectedPair);
    }, 400);

    return () => {
      isMounted = false;
      try { ws && ws.close(); } catch (e) { }
      if (mockInterval) clearInterval(mockInterval);
    };
  }, []); // run once

  useEffect(() => {
    const lastPrice = getLastPrice(selectedPair);
    seriesRef.current = Array.from({ length: 40 }).map((_, i) => ({ ts: i, price: lastPrice }));
    setSeries(seriesRef.current);
    setRec(computeLocalRecommendation(seriesRef.current || [], selectedPair));
    fetchRecommendation(selectedPair);
  }, [selectedPair]);

  // ----------------- Auto trading interval -----------------
  useEffect(() => {
    if (systemClient && autoTradingActive && dailyTradingVolume < 1000000) {
      const interval = setInterval(() => {
        const actions = ['BUY', 'SELL'];
        const pairs = Object.keys(rates).length > 0 ? Object.keys(rates) : [selectedPair];
        const randomAction = actions[Math.floor(Math.random() * actions.length)];
        const randomPair = pairs[Math.floor(Math.random() * pairs.length)];
        const amount = 1000;
        executeAutoTrade(systemClient.id, randomPair, randomAction, amount);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [systemClient, autoTradingActive, dailyTradingVolume, rates, selectedPair]);

  // ----------------- API wrappers -----------------
  async function fetchRecommendation(pair) {
    try {
      const r = await axios.get(`${BACKEND}/api/recommendation?pair=${encodeURIComponent(pair)}&n_last=50`);
      if (r && r.data) {
        if (r.data.rec || r.data.score) {
          setRec(r.data);
        } else if (r.data.recommendation || r.data.result) {
          setRec({
            pair,
            rec: r.data.recommendation || r.data.result || "N/A",
            score: r.data.score ?? null
          });
        } else {
          setRec(computeLocalRecommendation(seriesRef.current || [], pair));
        }
      } else {
        setRec(computeLocalRecommendation(seriesRef.current || [], pair));
      }
    } catch (e) {
      console.warn("Recommendation fetch failed; using local heuristic fallback. Err:", e && e.message);
      setRec(computeLocalRecommendation(seriesRef.current || [], pair));
    }
  }

  async function fetchClients() {
    try {
      const r = await axios.get(`${BACKEND}/api/clients`);
      setClients(r.data || []);

      const system = r.data?.find(c =>
        c.name?.toLowerCase().includes('system') ||
        c.name?.toLowerCase().includes('client_1') ||
        c.id === 1
      );
      const user = r.data?.find(c =>
        c.name?.toLowerCase().includes('user') ||
        c.name?.toLowerCase().includes('client_2') ||
        c.id === 2
      );

      setSystemClient(system);
      setUserClient(user);

      if (system) fetchClientTrades(system.id, 'system');
      if (user) fetchClientTrades(user.id, 'user');

      if (system) calculateDailyVolume(system.id);
    } catch (e) {
      console.error('Error fetching clients:', e);
      const mockSystem = {
        id: 1,
        name: 'SYSTEM Client',
        balance: 100000,
        created_at: new Date().toISOString()
      };
      const mockUser = {
        id: 2,
        name: 'USER Client',
        balance: 100000,
        created_at: new Date().toISOString()
      };
      setSystemClient(mockSystem);
      setUserClient(mockUser);
      setSystemTrades([]);
      setUserTrades([]);
    }
  }

  async function fetchClientTrades(clientId, type) {
    try {
      const r = await axios.get(`${BACKEND}/api/clients/${clientId}`);
      if (r.data && r.data.trades) {
        const t = r.data.trades.slice(-20).reverse();
        if (type === 'system') setSystemTrades(t);
        else setUserTrades(t);
      }
    } catch (e) {
      console.error(`Error fetching ${type} trades:`, e);
    }
  }

  async function fetchTrades() {
    try {
      const r = await axios.get(`${BACKEND}/api/clients/1`);
      if (r.data && r.data.trades) setTrades(r.data.trades.slice(-10).reverse());
      else if (Array.isArray(r.data)) {
        const maybe = r.data.flatMap(c => c.trades || []);
        if (maybe.length) setTrades(maybe.slice(-10).reverse());
      }
    } catch (e) {
      // ignore silently
    }
  }

  async function calculateDailyVolume(clientId) {
    try {
      const r = await axios.get(`${BACKEND}/api/clients/${clientId}`);
      if (r.data && r.data.trades) {
        const today = new Date().toDateString();
        const todayTrades = r.data.trades.filter(trade => {
          const tradeDate = new Date(trade.ts).toDateString();
          return tradeDate === today;
        });

        const volume = todayTrades.reduce((sum, trade) => {
          return sum + ((trade.amount || trade.qty || 0) * (trade.price || 1));
        }, 0);

        if (today !== lastResetDate) {
          setLastResetDate(today);
          setDailyTradingVolume(0);
        } else {
          setDailyTradingVolume(volume);
        }
      }
    } catch (e) {
      console.error('Error calculating daily volume:', e);
    }
  }

  // ----------------- Trading actions -----------------
  async function executeAutoTrade(clientId, pair, action, amount) {
    try {
      if (dailyTradingVolume >= 1000000) {
        console.log('Daily trading limit reached (1M)');
        setAutoTradingActive(false);
        return false;
      }

      const currentPrice = Number(rates[pair] || 1.0);
      const tradeValue = amount * currentPrice;

      try {
        const response = await axios.post(`${BACKEND}/api/trades`, {
          client_id: clientId,
          pair: pair,
          action: action,
          amount: amount
        });

        if (response.data && response.data.status === 'ok') {
          setDailyTradingVolume(prev => prev + tradeValue);
          fetchClients();
          return true;
        }
      } catch (backendError) {
        console.log('Backend unavailable, using mock trading');
      }

      const mockTrade = {
        id: Date.now(),
        client_id: clientId,
        pair: pair,
        action: action,
        amount: amount,
        price: currentPrice,
        ts: new Date().toISOString()
      };

      if (clientId === 1) {
        setSystemTrades(prev => [mockTrade, ...prev.slice(0, 19)]);
      } else {
        setUserTrades(prev => [mockTrade, ...prev.slice(0, 19)]);
      }

      setDailyTradingVolume(prev => prev + tradeValue);
      console.log('Mock trade executed:', mockTrade);
      return true;
    } catch (e) {
      console.error('Auto trade failed:', e);
    }
    return false;
  }

  async function executeManualTrade() {
    try {
      const clientId = userClient?.id || 2;
      const currentPrice = Number(rates[manualTradePair] || 1.0);
      const tradeValue = manualTradeAmount * currentPrice;

      try {
        const response = await axios.post(`${BACKEND}/api/trades`, {
          client_id: clientId,
          pair: manualTradePair,
          action: manualTradeAction,
          amount: manualTradeAmount
        });

        if (response.data && response.data.status === 'ok') {
          alert(`Trade executed successfully! ${manualTradeAction} ${manualTradeAmount} ${manualTradePair}`);
          fetchClients();
          return;
        }
      } catch (backendError) {
        console.log('Backend unavailable, using mock trading');
      }

      const mockTrade = {
        id: Date.now(),
        client_id: clientId,
        pair: manualTradePair,
        action: manualTradeAction,
        amount: manualTradeAmount,
        price: currentPrice,
        ts: new Date().toISOString()
      };

      setUserTrades(prev => [mockTrade, ...prev.slice(0, 19)]);
      alert(`Mock trade executed! ${manualTradeAction} ${manualTradeAmount} ${manualTradePair} at ${currentPrice}`);
      console.log('Mock manual trade executed:', mockTrade);
    } catch (e) {
      alert('Trade execution failed. Check console for details.');
      console.error('Manual trade failed:', e);
    }
  }

  // ----------------- P&L helper -----------------
  function calculateProfitLoss(tradesArray) {
    if (!Array.isArray(tradesArray) || tradesArray.length === 0) return { profit: 0, loss: 0, net: 0 };

    let totalProfit = 0;
    let totalLoss = 0;

    tradesArray.forEach(trade => {
      if (trade.action === "BUY") {
        totalLoss += (trade.amount || trade.qty || 0) * (trade.price || 0);
      } else if (trade.action === "SELL") {
        totalProfit += (trade.amount || trade.qty || 0) * (trade.price || 0);
      }
    });

    return {
      profit: totalProfit,
      loss: totalLoss,
      net: totalProfit - totalLoss
    };
  }

  // ----------------- Backtest functions -----------------
  async function runBacktest() {
    setBtResult(null);
    setBtExecuting(true);
    try {
      const q = Math.max(10, Math.min(5000, Number(btN) || 200));
      const res = await axios.get(`${BACKEND}/api/backtest?strategy=${encodeURIComponent(btStrategy)}&n=${q}&pair=${encodeURIComponent(selectedPair)}`);
      if (!res.data) {
        console.warn("Backtest call returned empty response — falling back to mock generator");
        const mock = generateMockBacktest({ days: Number(btN) || 200, startPrice: Number(rates[selectedPair] || 1.0) });
        setBtResult(mock);
        return;
      }
      console.log("Backtest response:", res.data);
      setBtResult(res.data);
      if (Array.isArray(res.data.trades) && res.data.trades.length === 0) {
        console.info("Backtest completed but returned no trades.");
      }
    } catch (err) {
      console.error("Backtest error:", err);
      const mock = generateMockBacktest({ days: Number(btN) || 200, startPrice: Number(rates[selectedPair] || 1.0) });
      setBtResult(mock);
    } finally {
      setBtExecuting(false);
    }
  }

  async function executeBacktestTrades() {
    if (!btResult || !Array.isArray(btResult.trades) || btResult.trades.length === 0) {
      alert("No trades to execute from backtest.");
      return;
    }

    if (!window.confirm(`Execute ${btResult.trades.length} simulated trades into backend trades (client_id=1)?`)) return;

    setBtExecuting(true);
    let success = 0, failed = 0;
    for (const t of btResult.trades) {
      const payload = {
        client_id: 1,
        pair: selectedPair,
        action: t.action,
        amount: t.qty || t.amount || 1000,
        price: t.price,
        ts_index: t.ts_index
      };
      try {
        await axios.post(`${BACKEND}/api/trades`, payload);
        success++;
      } catch (err) {
        console.error("Failed to post trade", payload, err);
        failed++;
      }
    }
    setBtExecuting(false);
    alert(`Backtest execution done — success: ${success}, failed: ${failed}`);
    fetchTrades();
  }

  // ----------------- Chart helpers -----------------
  function buildEquityChart(equityArray) {
    if (!Array.isArray(equityArray)) return [];
    return equityArray.map(pt => ({ name: String(pt.ts_index), cash: Number(pt.cash), total: Number(pt.total) }));
  }

  // ----------------- Render data for charts / p&l -----------------
  const chartData = series.map((p) => ({ name: formatLabel(p.ts), price: p.price }));
  const smaArr = computeSMA(series, 15);
  const chartDataWithSMA = chartData.map((d, i) => ({ ...d, sma: smaArr[i] }));

  const systemPnL = calculateProfitLoss(systemTrades);
  const userPnL = calculateProfitLoss(userTrades);

  // ----------------- Return JSX -----------------
  return (
    <Router>
      <div style={{
        fontFamily: "Inter, Arial, sans-serif",
        padding: 20,
        background: "linear-gradient(135deg, #f5f7ff 0%, #ffffff 100%)",
        minHeight: "100vh",
        color: "#333"
      }}>
        {/* Header - centered and simplified per request */}
        <div style={{
          background: "white",
          borderRadius: 12,
          padding: 18,
          boxShadow: "0 8px 32px rgba(0,0,0,0.06)",
          marginBottom: 20,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center"
        }}>
          <h1 style={{
            margin: 0,
            fontSize: "2rem",
            fontWeight: "700",
            color: "#2c3e50"
          }}>
            🚀 AlphaFxTrader Dashboard
          </h1>
          <p style={{ marginTop: 6, color: "#7f8c8d" }}>
            Real-time FX Trading & ML-Powered Recommendations — built for hustle.
          </p>
        </div>

        <Routes>
          <Route path="/" element={<ClientTable />} />
          <Route path="/stock/AAPL" element={<AAPL />} />
          <Route path="/stock/TSLA" element={<TSLA />} />
          <Route path="/stock/AMZN" element={<AMZN />} />
          <Route path="/stock/MSFT" element={<MSFT />} />
          <Route path="/stock/GOOG" element={<GOOG />} />
          <Route path="/stock/NFLX" element={<NFLX />} />
        </Routes>

        {/* Live Chart + Side Panel */}
        <div style={{
          background: "white",
          borderRadius: 12,
          padding: 24,
          boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
          marginBottom: 24
        }}>
          <div style={{ display: "flex", gap: 20, alignItems: "flex-start" }}>
            <div style={{
              width: 700,
              minHeight: 320,
              background: "white",
              borderRadius: 12,
              padding: 18,
              boxShadow: "0 4px 20px rgba(0,0,0,0.04)"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.25rem", color: "#2c3e50", display: "flex", gap: 8, alignItems: "center" }}>
                    📈 Live Chart — {selectedPair}
                    <span style={{ fontSize: 12, color: live ? "#27ae60" : "#e74c3c", marginLeft: 8 }}>
                      {live ? "📡 LIVE" : "🔁 OFFLINE"}
                    </span>
                  </h3>
                  <div style={{ fontSize: 12, color: "#7f8c8d", marginTop: 6 }}>
                    Last Update: {timestamp || "Connecting..."}
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <label style={{ fontSize: 14, fontWeight: 600, color: "#2c3e50", marginRight: 8 }}>Currency Pair:</label>
                  <select
                    value={selectedPair}
                    onChange={e => setSelectedPair(e.target.value)}
                    style={{
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid #e1e8ed",
                      fontSize: 14,
                      fontWeight: 500,
                      background: "white",
                      cursor: "pointer"
                    }}
                  >
                    {getPairs().map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ width: "100%", height: 300 }}>
                <ResponsiveContainer>
                  <LineChart data={chartDataWithSMA}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" interval={Math.max(0, Math.floor(chartDataWithSMA.length / 8))} />
                    <YAxis domain={["dataMin", "dataMax"]} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="price" dot={false} stroke="#2f80ed" strokeWidth={2} name="Price" />
                    <Line type="monotone" dataKey="sma" dot={false} stroke="#ff7f0e" strokeWidth={1.5} name="SMA(15)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div style={{ width: 360, display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{
                background: "white",
                padding: 18,
                borderRadius: 12,
                boxShadow: "0 4px 20px rgba(0,0,0,0.04)"
              }}>
                <h4 style={{ marginTop: 0, marginBottom: 12 }}>💱 Live FX Rates</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {Object.entries(rates).slice(0, 6).map(([pair, rate]) => (
                    <div key={pair} style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "8px 12px",
                      background: "#f8f9fa",
                      borderRadius: 8,
                      border: "1px solid #e9eef4"
                    }}>
                      <span style={{ fontWeight: 600 }}>{pair}</span>
                      <span style={{ fontWeight: "700", color: "#27ae60" }}>{rate}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{
                background: "white",
                padding: 18,
                borderRadius: 12,
                boxShadow: "0 4px 20px rgba(0,0,0,0.04)"
              }}>
                <h4 style={{ marginTop: 0, marginBottom: 12 }}>📊 Trading Status</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ fontWeight: 600 }}>Auto Trading:</span>
                    <span style={{
                      padding: "6px 8px",
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: "700",
                      color: "white",
                      background: autoTradingActive ? "#27ae60" : "#e74c3c"
                    }}>{autoTradingActive ? "ACTIVE" : "INACTIVE"}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ fontWeight: 600 }}>Daily Volume:</span>
                    <span style={{ fontWeight: 700 }}>${dailyTradingVolume.toLocaleString()}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ fontWeight: 600 }}>Daily Limit:</span>
                    <span style={{ fontWeight: 700, color: "#e74c3c" }}>$1,000,000</span>
                  </div>
                </div>
              </div>

              <div style={{
                background: "white",
                padding: 18,
                borderRadius: 12,
                boxShadow: "0 4px 20px rgba(0,0,0,0.04)"
              }}>
                <h4 style={{ marginTop: 0, marginBottom: 8 }}>Recommendation</h4>
                <div><b>Pair:</b> {selectedPair}</div>
                <div><b>Rec:</b> {rec ? rec.rec : "N/A"}</div>
                <div><b>Score:</b> {rec && (rec.score !== null && rec.score !== undefined) ? Number(rec.score).toFixed(3) : "—"}</div>

                <h4 style={{ marginTop: 12 }}>Recent Trades</h4>
                <ul style={{ paddingLeft: 16 }}>
                  {trades.map((t, idx) => <li key={idx}>{t.action} {t.pair} @ {t.price}</li>)}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Client Trading Section (System + User) */}
        <div style={{
          background: "white",
          borderRadius: 12,
          padding: 24,
          boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
          marginBottom: 24
        }}>
          <h2 style={{ margin: "0 0 20px 0", fontSize: "1.6rem", color: "#2c3e50" }}>👥 Client Trading Dashboard</h2>

          <div style={{ display: "flex", gap: 20 }}>
            {/* SYSTEM */}
            <div style={{ flex: 1, padding: 20, background: "#fff8e6", borderRadius: 8, border: "2px solid #ffeaa7" }}>
              <h3 style={{ margin: "0 0 16px 0", color: "#856404" }}>🤖 SYSTEM Client (Auto Trading)</h3>

              <div style={{ marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontWeight: 600 }}>Balance:</span>
                  <span style={{ fontWeight: 700, color: "#856404" }}>${systemClient?.balance?.toLocaleString() || "100,000"}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontWeight: 600 }}>P&L:</span>
                  <span style={{ fontWeight: 700, color: systemPnL.net >= 0 ? "#27ae60" : "#e74c3c" }}>${systemPnL.net.toFixed(2)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontWeight: 600 }}>Daily Volume:</span>
                  <span style={{ fontWeight: 700 }}>${dailyTradingVolume.toLocaleString()}</span>
                </div>
              </div>

              <div style={{ marginBottom: 12 }}>
                <button
                  onClick={() => setAutoTradingActive(!autoTradingActive)}
                  disabled={dailyTradingVolume >= 1000000}
                  style={{
                    background: autoTradingActive ? "linear-gradient(45deg, #e74c3c, #c0392b)" : "linear-gradient(45deg, #27ae60, #2ecc71)",
                    color: "white",
                    border: "none",
                    padding: "8px 16px",
                    borderRadius: 6,
                    cursor: dailyTradingVolume >= 1000000 ? "not-allowed" : "pointer",
                    fontWeight: 700
                  }}
                >
                  {autoTradingActive ? "⏹️ Stop Auto Trading" : "▶️ Start Auto Trading"}
                </button>
              </div>

              <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid #e1e8ed", borderRadius: 6, background: "white" }}>
                <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#f8f9fa", borderBottom: "1px solid #e1e8ed" }}>
                      <th style={{ padding: 8, fontWeight: 700 }}>Pair</th>
                      <th style={{ padding: 8, fontWeight: 700 }}>Action</th>
                      <th style={{ padding: 8, fontWeight: 700 }}>Amount</th>
                      <th style={{ padding: 8, fontWeight: 700 }}>Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {systemTrades.length === 0 ? (
                      <tr><td colSpan="4" style={{ padding: 16, textAlign: "center", color: "#7f8c8d" }}>No trades yet</td></tr>
                    ) : systemTrades.map((t, idx) => (
                      <tr key={t.id || idx} style={{ borderBottom: "1px solid #f5f5f5" }}>
                        <td style={{ padding: 6 }}>{t.pair}</td>
                        <td style={{ padding: 6 }}>
                          <span style={{
                            padding: "3px 8px",
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 700,
                            color: "white",
                            background: t.action === "BUY" ? "#27ae60" : "#e74c3c"
                          }}>{t.action}</span>
                        </td>
                        <td style={{ padding: 6 }}>{t.amount || t.qty || "-"}</td>
                        <td style={{ padding: 6 }}>{t.price}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* USER */}
            <div style={{ flex: 1, padding: 20, background: "#e8f7fb", borderRadius: 8, border: "2px solid #bee5eb" }}>
              <h3 style={{ margin: "0 0 16px 0", color: "#0c5460" }}>👤 USER Client (Manual Trading)</h3>

              <div style={{ marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontWeight: 600 }}>Balance:</span>
                  <span style={{ fontWeight: 700 }}>${userClient?.balance?.toLocaleString() || "100,000"}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontWeight: 600 }}>P&L:</span>
                  <span style={{ fontWeight: 700, color: userPnL.net >= 0 ? "#27ae60" : "#e74c3c" }}>${userPnL.net.toFixed(2)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontWeight: 600 }}>Total Trades:</span>
                  <span style={{ fontWeight: 700 }}>{userTrades.length}</span>
                </div>
              </div>

              <div style={{ marginBottom: 12, padding: 12, background: "white", borderRadius: 8 }}>
                <h4 style={{ margin: "0 0 8px 0" }}>Manual Trade</h4>
                <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                  <select value={manualTradePair} onChange={e => setManualTradePair(e.target.value)} style={{ padding: "6px 8px", borderRadius: 6 }}>
                    {getPairs().map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <select value={manualTradeAction} onChange={e => setManualTradeAction(e.target.value)} style={{ padding: "6px 8px", borderRadius: 6 }}>
                    <option value="BUY">BUY</option>
                    <option value="SELL">SELL</option>
                  </select>
                  <input type="number" value={manualTradeAmount} onChange={e => setManualTradeAmount(Number(e.target.value))}
                    style={{ padding: "6px 8px", borderRadius: 6, width: 100 }} />
                </div>
                <button onClick={executeManualTrade} style={{ background: "linear-gradient(45deg,#17a2b8,#138496)", color: "white", border: "none", padding: "8px 12px", borderRadius: 6, fontWeight: 700 }}>
                  🚀 Execute Trade
                </button>
              </div>

              <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid #e1e8ed", borderRadius: 6, background: "white" }}>
                <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#f8f9fa", borderBottom: "1px solid #e1e8ed" }}>
                      <th style={{ padding: 8, fontWeight: 700 }}>Pair</th>
                      <th style={{ padding: 8, fontWeight: 700 }}>Action</th>
                      <th style={{ padding: 8, fontWeight: 700 }}>Amount</th>
                      <th style={{ padding: 8, fontWeight: 700 }}>Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userTrades.length === 0 ? (
                      <tr><td colSpan="4" style={{ padding: 16, textAlign: "center", color: "#7f8c8d" }}>No trades yet</td></tr>
                    ) : userTrades.map((t, idx) => (
                      <tr key={t.id || idx} style={{ borderBottom: "1px solid #f5f5f5" }}>
                        <td style={{ padding: 6 }}>{t.pair}</td>
                        <td style={{ padding: 6 }}>
                          <span style={{
                            padding: "3px 8px",
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 700,
                            color: "white",
                            background: t.action === "BUY" ? "#27ae60" : "#e74c3c"
                          }}>{t.action}</span>
                        </td>
                        <td style={{ padding: 6 }}>{t.amount || t.qty || "-"}</td>
                        <td style={{ padding: 6 }}>{t.price}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* ---------------- Backtest Panel ---------------- */}
        <div style={{
          marginTop: 24,
          background: "white",
          borderRadius: 12,
          padding: 24,
          boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
          marginBottom: 40
        }}>
          <h2 style={{ margin: "0 0 20px 0", fontSize: "1.6rem", color: "#2c3e50" }}>📈 Strategy Backtesting</h2>

          <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 20, padding: 16, background: "#f8f9fa", borderRadius: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <label style={{ fontWeight: 700 }}>Strategy:</label>
              <select value={btStrategy} onChange={e => setBtStrategy(e.target.value)} style={{ padding: "8px 12px", borderRadius: 6 }}>
                <option value="sma">📊 SMA Crossover</option>
                <option value="rsi">📈 RSI Signals</option>
                <option value="bollinger">📉 Bollinger Bands</option>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <label style={{ fontWeight: 700 }}>Periods:</label>
              <input type="number" value={btN} onChange={e => setBtN(e.target.value)} style={{ width: 100, padding: "8px 12px", borderRadius: 6 }} />
            </div>

            <button onClick={() => runBacktest()} disabled={btExecuting} style={{
              background: btExecuting ? "linear-gradient(45deg,#95a5a6,#7f8c8d)" : "linear-gradient(45deg,#27ae60,#2ecc71)",
              color: "white", border: "none", padding: "10px 20px", borderRadius: 6, fontWeight: 700
            }}>{btExecuting ? "⏳ Running..." : "🚀 Run Backtest"}</button>

            <button onClick={() => { setBtResult(null); }} style={{
              background: "linear-gradient(45deg,#e74c3c,#c0392b)", color: "white", border: "none", padding: "10px 20px", borderRadius: 6, fontWeight: 700
            }}>🗑️ Clear</button>
          </div>

          <div style={{ display: "flex", gap: 18 }}>
            <div style={{ width: 420 }}>
              <h4>Equity Curve</h4>
              <div style={{ width: "100%", height: 260 }}>
                <ResponsiveContainer>
                  <LineChart data={buildEquityChart(btResult ? btResult.equity : [])}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="cash" dot={false} stroke="#2f80ed" name="Cash" />
                    <Line type="monotone" dataKey="total" dot={false} stroke="#ff7f0e" name="Total" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div style={{ marginTop: 8 }}>
                <strong>PnL:</strong> {btResult ? (btResult.metrics && btResult.metrics.pnl).toFixed(4) : "0.0000"} &nbsp; — &nbsp;
                <strong>Trades:</strong> {btResult ? (btResult.metrics && btResult.metrics.trade_count) : 0} &nbsp; — &nbsp;
                <strong>Wins:</strong> {btResult ? (btResult.metrics && btResult.metrics.wins) : 0}
              </div>
            </div>

            <div style={{ flex: 1 }}>
              <h4>Trades</h4>
              <div style={{ border: "1px solid #f0f0f0", padding: 8, minHeight: 220 }}>
                {(!btResult || !btResult.trades || btResult.trades.length === 0) ? (
                  <div>No trades</div>
                ) : (
                  <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>
                        <th>idx</th><th>action</th><th>qty</th><th>price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {btResult.trades.map((t, i) => (
                        <tr key={i} style={{ borderBottom: "1px solid #fafafa" }}>
                          <td>{t.ts_index}</td>
                          <td>{t.action}</td>
                          <td>{t.qty ?? t.amount ?? "-"}</td>
                          <td>{t.price}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div style={{ marginTop: 8 }}>
                <button onClick={() => executeBacktestTrades()} disabled={btExecuting || !btResult || !btResult.trades || btResult.trades.length === 0}>
                  {btExecuting ? "Executing..." : "Execute Backtest Trades"}
                </button>
                <span style={{ marginLeft: 12, color: "#666" }}>This will POST trades to /api/trades (client_id=1)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Always load chatbot */}
        <Chat />
      </div>
    </Router>
  );
}
