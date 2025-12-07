const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { v4: uuid } = require("uuid");

// POST /deposits → add money to an account
// Body: { account_id, amount, currency, description }
router.post("/deposits", async (req, res) => {
  const { account_id, amount, currency, description } = req.body;

  // Basic validation
  if (!account_id || !amount || !currency) {
    return res.status(400).json({ error: "account_id, amount, currency are required" });
  }

  const numericAmount = Number(amount);
  if (isNaN(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ error: "amount must be a positive number" });
  }

  const txId = uuid();

  const conn = await pool.getConnection();
  try {
    // Start DB transaction (ACID)
    await conn.beginTransaction();

    // 1) Insert into transactions table
    await conn.query(
      `INSERT INTO transactions (id, type, destination_account_id, amount, currency, description, status)
       VALUES (?, 'deposit', ?, ?, ?, ?, 'pending')`,
      [txId, account_id, numericAmount, currency, description || null]
    );

    // 2) Insert ledger entry (credit)
    await conn.query(
      `INSERT INTO ledger_entries (id, transaction_id, account_id, entry_type, amount)
       VALUES (?, ?, ?, 'credit', ?)`,
      [uuid(), txId, account_id, numericAmount]
    );

    // 3) Mark transaction as completed
    await conn.query(
      `UPDATE transactions SET status = 'completed' WHERE id = ?`,
      [txId]
    );

    // 4) Commit transaction
    await conn.commit();

    res.status(201).json({
      transaction_id: txId,
      message: "Deposit successful"
    });
  } catch (error) {
    console.log("MYSQL ERROR (deposit):", error);
    await conn.rollback();
    res.status(500).json({ error: "Something went wrong" });
  } finally {
    conn.release();
  }
});
// POST /withdrawals → take money out of an account
// Body: { account_id, amount, currency, description }
// POST /withdrawals → take money out of an account
// Body: { account_id, amount, currency, description }
router.post("/withdrawals", async (req, res) => {
  const { account_id, amount, currency, description } = req.body;

  // Basic validation
  if (!account_id || !amount || !currency) {
    return res.status(400).json({ error: "account_id, amount, currency are required" });
  }

  const numericAmount = Number(amount);
  if (isNaN(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ error: "amount must be a positive number" });
  }

  const txId = uuid();
  const conn = await pool.getConnection();

  try {
    // 1) Start DB transaction
    await conn.beginTransaction();

    // 2) Insert into transactions table (status = pending)
    await conn.query(
      `INSERT INTO transactions (id, type, source_account_id, amount, currency, description, status)
       VALUES (?, 'withdrawal', ?, ?, ?, ?, 'pending')`,
      [txId, account_id, numericAmount, currency, description || null]
    );

    // 3) Insert ledger entry (debit)
    await conn.query(
      `INSERT INTO ledger_entries (id, transaction_id, account_id, entry_type, amount)
       VALUES (?, ?, ?, 'debit', ?)`,
      [uuid(), txId, account_id, numericAmount]
    );

    // 4) Compute balance AFTER this debit
    const [ledgerRows] = await conn.query(
      `SELECT COALESCE(SUM(
          CASE WHEN entry_type = 'credit' THEN amount
               ELSE -amount
          END
       ), 0) AS balance
       FROM ledger_entries
       WHERE account_id = ?`,
      [account_id]
    );

    const balance = Number(ledgerRows[0]?.balance ?? 0);

    // 5) If balance < 0 → not allowed
    if (balance < 0) {
      // mark transaction as failed
      await conn.query(
        `UPDATE transactions SET status = 'failed' WHERE id = ?`,
        [txId]
      );

      // rollback database changes
      await conn.rollback();

      // send proper 422 response
      return res.status(422).json({ error: "Insufficient funds" });
    }

    // 6) All good → mark transaction completed
    await conn.query(
      `UPDATE transactions SET status = 'completed' WHERE id = ?`,
      [txId]
    );

    // 7) Commit transaction
    await conn.commit();

    return res.status(201).json({
      transaction_id: txId,
      message: "Withdrawal successful"
    });
  } catch (error) {
    console.log("MYSQL ERROR (withdrawal):", error);

    // try rollback if anything failed
    try {
      await conn.rollback();
    } catch (e) {
      // ignore rollback error
    }

    return res.status(500).json({ error: "Something went wrong" });
  } finally {
    conn.release();
  }
});
// POST /transfers → move money from one account to another
// Body: { source_account_id, destination_account_id, amount, currency, description }
router.post("/transfers", async (req, res) => {
  const { source_account_id, destination_account_id, amount, currency, description } = req.body;

  // Basic validation
  if (!source_account_id || !destination_account_id || !amount || !currency) {
    return res.status(400).json({ error: "source_account_id, destination_account_id, amount, currency are required" });
  }

  if (source_account_id === destination_account_id) {
    return res.status(400).json({ error: "Source and destination accounts cannot be the same" });
  }

  const numericAmount = Number(amount);
  if (isNaN(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({ error: "Amount must be a positive number" });
  }

  const txId = uuid();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // 1) Insert transaction record
    await conn.query(
      `INSERT INTO transactions (id, type, source_account_id, destination_account_id, amount, currency, description, status)
       VALUES (?, 'transfer', ?, ?, ?, ?, ?, 'pending')`,
      [txId, source_account_id, destination_account_id, numericAmount, currency, description || null]
    );

    // 2) Create DEBIT entry for source account
    await conn.query(
      `INSERT INTO ledger_entries (id, transaction_id, account_id, entry_type, amount)
       VALUES (?, ?, ?, 'debit', ?)`,
      [uuid(), txId, source_account_id, numericAmount]
    );

    // 3) Create CREDIT entry for destination account
    await conn.query(
      `INSERT INTO ledger_entries (id, transaction_id, account_id, entry_type, amount)
       VALUES (?, ?, ?, 'credit', ?)`,
      [uuid(), txId, destination_account_id, numericAmount]
    );

    // 4) Check source account balance after debit
    const [balanceRows] = await conn.query(
      `SELECT COALESCE(SUM(
          CASE WHEN entry_type = 'credit' THEN amount
               ELSE -amount
          END
       ), 0) AS balance
       FROM ledger_entries
       WHERE account_id = ?`,
      [source_account_id]
    );

    const balance = Number(balanceRows[0].balance);

    if (balance < 0) {
      // insufficient funds → rollback
      await conn.query(`UPDATE transactions SET status='failed' WHERE id=?`, [txId]);
      await conn.rollback();
      conn.release();
      return res.status(422).json({ error: "Insufficient funds for transfer" });
    }

    // 5) Mark transaction completed
    await conn.query(
      `UPDATE transactions SET status='completed' WHERE id=?`,
      [txId]
    );

    await conn.commit();

    return res.status(201).json({
      transaction_id: txId,
      message: "Transfer completed successfully"
    });

  } catch (error) {
    console.log("MYSQL ERROR (transfer):", error);
    await conn.rollback();
    return res.status(500).json({ error: "Something went wrong" });
  } finally {
    conn.release();
  }
});

module.exports = router;
