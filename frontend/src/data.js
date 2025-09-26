// src/data.js
export const stockPrices = {
  AAPL: 15000,
  TSLA: 22000,
  AMZN: 18500,
  MSFT: 20200,
  GOOG: 25000,
  NFLX: 12800,
};

const clientsData = [
  {
    ClientId: 1,
    Name: "John Doe",
    CurrentUnitsInStock: {
      AAPL: 120,
      TSLA: 50,
      AMZN: 30,
      MSFT: 75,
      GOOG: 40,
      NFLX: 60,
    },
    ListOfStocks: ["AAPL", "TSLA", "AMZN", "MSFT", "GOOG", "NFLX"],
    AvailableBalance: 50000,
  },
  {
    ClientId: 2,
    Name: "Jane Smith",
    CurrentUnitsInStock: {
      AAPL: 80,
      TSLA: 25,
      AMZN: 60,
    },
    ListOfStocks: ["AAPL", "TSLA", "AMZN"],
    AvailableBalance: 75000,
  },
  {
    ClientId: 3,
    Name: "Michael Brown",
    CurrentUnitsInStock: {
      MSFT: 100,
      GOOG: 55,
    },
    ListOfStocks: ["MSFT", "GOOG"],
    AvailableBalance: 30000,
  },
  {
    ClientId: 4,
    Name: "Emily Davis",
    CurrentUnitsInStock: {
      NFLX: 70,
      AMZN: 40,
      TSLA: 20,
    },
    ListOfStocks: ["NFLX", "AMZN", "TSLA"],
    AvailableBalance: 45000,
  },
  {
    ClientId: 5,
    Name: "David Wilson",
    CurrentUnitsInStock: {
      AAPL: 150,
      GOOG: 90,
      MSFT: 110,
    },
    ListOfStocks: ["AAPL", "GOOG", "MSFT"],
    AvailableBalance: 100000,
  },
  {
    ClientId: 6,
    Name: "Sophia Johnson",
    CurrentUnitsInStock: {
      AMZN: 80,
      NFLX: 120,
    },
    ListOfStocks: ["AMZN", "NFLX"],
    AvailableBalance: 60000,
  },
  {
    ClientId: 7,
    Name: "Daniel Martinez",
    CurrentUnitsInStock: {
      TSLA: 45,
      MSFT: 130,
      AAPL: 60,
    },
    ListOfStocks: ["TSLA", "MSFT", "AAPL"],
    AvailableBalance: 40000,
  },
  {
    ClientId: 8,
    Name: "Olivia Anderson",
    CurrentUnitsInStock: {
      GOOG: 75,
      AMZN: 55,
    },
    ListOfStocks: ["GOOG", "AMZN"],
    AvailableBalance: 85000,
  },
  {
    ClientId: 9,
    Name: "William Thomas",
    CurrentUnitsInStock: {
      NFLX: 95,
      TSLA: 35,
      AAPL: 50,
    },
    ListOfStocks: ["NFLX", "TSLA", "AAPL"],
    AvailableBalance: 72000,
  },
  {
    ClientId: 10,
    Name: "Isabella Moore",
    CurrentUnitsInStock: {
      MSFT: 200,
      GOOG: 120,
      AMZN: 60,
    },
    ListOfStocks: ["MSFT", "GOOG", "AMZN"],
    AvailableBalance: 150000,
  },
];

export default clientsData;
