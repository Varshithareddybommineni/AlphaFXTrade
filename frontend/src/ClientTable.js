// src/ClientTable.js
import React from "react";
import { Link } from "react-router-dom";
import "./ClientTable.css";
import clientsData, { stockPrices } from "./data";

const ClientTable = () => {
  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);

  const getOverallShares = (unitsObj) =>
    Object.values(unitsObj).reduce((sum, val) => sum + val, 0);

  const calculateCurrentCash = (unitsObj) =>
    Object.entries(unitsObj).reduce((total, [stock, units]) => {
      const price = stockPrices[stock] || 0;
      return total + price * units;
    }, 0);

  return (
    <div className="table-container">
      <h2>Client Information</h2>
      <table>
        <thead>
          <tr>
            <th>ClientId</th>
            <th>Name</th>
            <th>CurrentCash</th>
            <th>OverallShares</th>
            <th>Stocks</th>
            <th>AvailableBalance</th>
          </tr>
        </thead>
        <tbody>
          {clientsData.map((client) => {
            const currentCash = calculateCurrentCash(
              client.CurrentUnitsInStock
            );
            const overallShares = getOverallShares(client.CurrentUnitsInStock);

            return (
              <tr key={client.ClientId}>
                <td>{client.ClientId}</td>
                <td>{client.Name}</td>
                <td>{formatCurrency(currentCash)}</td>
                <td>{overallShares}</td>
                <td>
                  {client.ListOfStocks.map((stock, i) => (
                    <span key={i}>
                      <Link
                        to={`/stock/${stock}`}
                        state={{ client }}
                        className="stock-link"
                      >
                        {stock}
                      </Link>
                      {i < client.ListOfStocks.length - 1 && ", "}
                    </span>
                  ))}
                </td>
                <td>{formatCurrency(client.AvailableBalance)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default ClientTable;
