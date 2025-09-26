import React from "react";

export default function Navbar() {
  return (
    <nav className="bg-blue-600 p-4 shadow-md">
      <div className="container mx-auto flex justify-between items-center">
        {/* App Title */}
        <h1 className="text-white text-xl font-bold">
          AlphaFxTrader
        </h1>

        {/* Future Menu (optional) */}
        <ul className="flex space-x-6 text-white">
          <li className="hover:text-yellow-300 cursor-pointer">Dashboard</li>
          <li className="hover:text-yellow-300 cursor-pointer">Trades</li>
          <li className="hover:text-yellow-300 cursor-pointer">Settings</li>
        </ul>
      </div>
    </nav>
  );
}
