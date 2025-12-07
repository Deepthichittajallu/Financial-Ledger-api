const express = require("express");
const app = express();

app.use(express.json());
const accountsController = require("./controllers/accountsController");
app.use("/accounts", accountsController);
const transactionsController = require("./controllers/transactionsController");
app.use("/", transactionsController); // will handle /deposits, /withdrawals, /transfers
// Temporary root route for testing
app.get("/", (req, res) => {
  res.send("Server is running successfully");
});

module.exports = app;
