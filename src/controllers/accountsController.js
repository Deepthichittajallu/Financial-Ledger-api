const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { v4: uuid } = require("uuid");

// POST /accounts → create a new account
router.post("/", async (req, res) => {
  const { user_id, account_type, currency } = req.body;

  // Check if all fields are given
  if (!user_id || !account_type || !currency) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const id = uuid(); // generate unique id for account

  try {
    await pool.query(
      `INSERT INTO accounts (id, user_id, account_type, currency) VALUES (?, ?, ?, ?)`,
      [id, user_id, account_type, currency]
    );

    res.status(201).json({ account_id: id, message: "Account created successfully" });
  }catch (error) {
  console.log("MYSQL ERROR:", error);
  res.status(500).json({ error: error.message });
}
});
// GET /accounts/:id/ledger → list all ledger entries for that account
router.get("/:id/ledger", async (req, res) => {
  const accountId = req.params.id;

  try {
    const [rows] = await pool.query(
      `SELECT id, transaction_id, entry_type, amount, timestamp
       FROM ledger_entries
       WHERE account_id = ?
       ORDER BY timestamp ASC`,
      [accountId]
    );

    res.json(rows);
  } catch (error) {
    console.log("MYSQL ERROR (ledger):", error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// GET /accounts/:id → return account details including balance
router.get("/:id", async (req, res) => {
  const accountId = req.params.id;

  try {
    // Check if account exists
    const [account] = await pool.query(
      `SELECT id, user_id, account_type, currency, status, created_at FROM accounts WHERE id = ?`,
      [accountId]
    );

    if (account.length === 0) {
      return res.status(404).json({ error: "Account not found" });
    }

    // Calculate balance from ledger
    const [ledger] = await pool.query(
      `SELECT COALESCE(SUM(
          CASE WHEN entry_type = 'credit' THEN amount
               ELSE -amount
          END
       ), 0) AS balance
       FROM ledger_entries
       WHERE account_id = ?`,
      [accountId]
    );

    const balance = ledger[0].balance;

    res.json({
      ...account[0],
      balance
    });

  } catch (error) {
    console.log("MYSQL ERROR:", error);
    res.status(500).json({ error: "Something went wrong" });
  }
});

module.exports = router;
