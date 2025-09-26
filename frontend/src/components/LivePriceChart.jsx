import React, { useState, useEffect } from "react";
import Papa from "papaparse";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

// CSV file in public folder
const CSV_FILE = "/fx_sample_30days.csv";
const WINDOW_SIZE = 5; // SMA over last 5 days

export default function LivePriceChartCSV() {
  const [data, setData] = useState([]);
  const [currency, setCurrency] = useState("USD"); // default selected currency
  const [days, setDays] = useState(30); // default last 30 days

  // Function to calculate SMA
  const calculateSMA = (arr, windowSize) => {
    if (arr.length < windowSize) return null;
    const slice = arr.slice(-windowSize);
    const sum = slice.reduce((acc, point) => acc + parseFloat(point.price), 0);
    return (sum / windowSize).toFixed(2);
  };

  // Load CSV and filter data
  useEffect(() => {
    Papa.parse(CSV_FILE, {
      download: true,
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        // Filter for selected currency
        const chartData = results.data
          .filter((row) => row.Currency === currency)
          .map((row) => ({
            time: row.Date,
            price: parseFloat(row["Current Price"]),
          }));

        // Take only last N days
        const limitedData = chartData.slice(-days);

        // Add SMA for each point
        const chartWithSMA = limitedData.map((point, idx, arr) => ({
          ...point,
          sma:
            idx >= WINDOW_SIZE - 1
              ? calculateSMA(arr.slice(idx - WINDOW_SIZE + 1, idx + 1), WINDOW_SIZE)
              : null,
        }));

        setData(chartWithSMA);
      },
    });
  }, [currency, days]);

  if (data.length === 0) return <div>Loading CSV data...</div>;

  return (
    <div className="p-4 bg-white shadow-md rounded-lg">
      <h2 className="text-lg font-semibold mb-4">📈 FX Price Chart with SMA</h2>

      {/* Dropdowns */}
      <div className="mb-4">
        <label className="mr-2 font-semibold">Select Currency:</label>
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          className="border p-1 rounded mr-6"
        >
          <option value="USD">USD</option>
          <option value="EUR">EUR</option>
          <option value="GBP">GBP</option>
          <option value="JPY">JPY</option>
          <option value="AUD">AUD</option>
        </select>

        <label className="mr-2 font-semibold">Select Period:</label>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="border p-1 rounded"
        >
          <option value={10}>Last 10 days</option>
          <option value={20}>Last 20 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </div>

      {/* Chart */}
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="time" />
          <YAxis domain={["dataMin - 1", "dataMax + 1"]} />
          <Tooltip />
          <Legend />
          <Line
            type="monotone"
            dataKey="price"
            stroke="#2563eb"
            strokeWidth={2}
            dot={false}
            name="Price"
          />
          <Line
            type="monotone"
            dataKey="sma"
            stroke="#dc2626"
            strokeWidth={2}
            dot={false}
            name={`SMA (${WINDOW_SIZE})`}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
