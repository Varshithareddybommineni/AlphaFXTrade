// src/stocks/AAPL.js
import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";
import { stockPrices } from "../data";
import "../StockPage.css";
import Chat from "../Chat"; // ✅ chatbot

const AAPL = () => {
  const location = useLocation();
  const client = location.state?.client;
  const [data, setData] = useState([]);

  useEffect(() => {
    let price = stockPrices.AAPL;
    const interval = setInterval(() => {
      price += Math.floor(Math.random() * 200 - 100);
      setData((prev) => [
        ...prev.slice(-9),
        { time: new Date().toLocaleTimeString(), price },
      ]);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  if (!client) {
    return (
      <div className="stock-container">
        <h2 className="stock-header">No client data found</h2>
        <Link to="/" className="back-link">
          ⬅ Back to Clients
        </Link>
        <Chat /> {/* ✅ chatbot */}
      </div>
    );
  }

  const units = client.CurrentUnitsInStock.AAPL || 0;

  return (
    <div className="stock-container">
      <h2 className="stock-header">Apple Inc. (AAPL)</h2>
      <div className="stock-details">
        <p className="stock-info">
          <span className="stock-label">Stock Price:</span> ₹{stockPrices.AAPL}
        </p>
        <p className="stock-info">
          <span className="stock-label">Holder:</span> {client.Name}
        </p>
        <p className="stock-info">
          <span className="stock-label">Units:</span> {units}
        </p>
      </div>
      <div className="stock-graph">
        <h3>📈 Real-Time Price Graph</h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="time" />
            <YAxis domain={["dataMin - 200", "dataMax + 200"]} />
            <Tooltip />
            <Line
              type="monotone"
              dataKey="price"
              stroke="#007bff"
              strokeWidth={2}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <Link to="/" className="back-link">
        ⬅ Back to Clients
      </Link>
      <Chat /> {/* ✅ chatbot */}
    </div>
  );
};
export default AAPL;
