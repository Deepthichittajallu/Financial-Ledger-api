
# Financial Ledger API (Double-Entry Bookkeeping System)

A fully functional financial ledger backend built using **Node.js**, **Express.js**, and **MySQL**, implementing **double-entry bookkeeping**, **ACID-safe transactions**, and **ledger-based balance computation**.

This system supports:
- Account creation  
- Deposits  
- Withdrawals (with insufficient-funds protection)  
- Transfers between accounts (debit + credit)  
- Balance calculation from immutable ledger entries  
- ACID database guarantees for financial correctness  

---

## 🚀 Features
- Double-entry bookkeeping  
- Immutable ledger entries  
- Accurate balance computation  
- Withdrawal & transfer safety (no negative balances)  
- ACID-compliant MySQL transactions  
- Includes architecture diagram, ERD, and Postman collection  

---

# 📦 Project Structure

```
src/
 ├── config/
 │    └── db.js
 ├── controllers/
 │    ├── accountsController.js
 │    ├── transactionsController.js
 ├── app.js
server.js
.env
README.md
financial-ledger-api.postman_collection.json
```

---

# 🛠 Prerequisites
- Node.js (LTS)
- npm
- MySQL Server (8.x recommended)
- MySQL Workbench or CLI
- Docker + Docker Compose (optional)
- Postman

---

# ⚙️ 1. Local Setup (Without Docker)

## 1️⃣ Clone the repository
```bash
git clone https://github.com/Deepthichittajallu/Financial-Ledger-api.git
cd Financial-Ledger-api
```

## 2️⃣ Install dependencies
```bash
npm install
```

## 3️⃣ Create `.env`
```
DB_HOST=localhost
DB_USER=your_db_username
DB_PASS=your_db_password
DB_NAME=ledger_demo
PORT=3000

```

## 4️⃣ Create database schema

Run in MySQL Workbench:

```sql
CREATE DATABASE IF NOT EXISTS ledger_demo;
USE ledger_demo;

CREATE TABLE accounts (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  account_type ENUM('checking','savings') NOT NULL,
  currency VARCHAR(10) NOT NULL,
  status ENUM('active','frozen') DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE transactions (
  id CHAR(36) PRIMARY KEY,
  type ENUM('transfer','deposit','withdrawal') NOT NULL,
  source_account_id CHAR(36),
  destination_account_id CHAR(36),
  amount DECIMAL(18,2) NOT NULL,
  currency VARCHAR(10) NOT NULL,
  status ENUM('pending','completed','failed') DEFAULT 'pending',
  description VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE ledger_entries (
  id CHAR(36) PRIMARY KEY,
  transaction_id CHAR(36) NOT NULL,
  account_id CHAR(36) NOT NULL,
  entry_type ENUM('debit','credit') NOT NULL,
  amount DECIMAL(18,2) NOT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (transaction_id) REFERENCES transactions(id),
  FOREIGN KEY (account_id) REFERENCES accounts(id)
);
```

## 5️⃣ Run server
```bash
node server.js
```

---

# 🐳 2. Docker Setup (Recommended)

Create `Dockerfile`:

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
```

Create `docker-compose.yml`:

```yaml
version: "3.8"

services:
  db:
    image: mysql:8
    restart: always
    environment:
      MYSQL_ROOT_PASSWORD: rootpassword
      MYSQL_DATABASE: ledger_demo
    ports:
      - "3306:3306"

  api:
    build: .
    ports:
      - "3000:3000"
    environment:
      DB_HOST: db
      DB_USER: root
      DB_PASS: rootpassword
      DB_NAME: ledger_demo
    depends_on:
      - db
```

Run everything:
```bash
docker-compose up --build
```

---

# 🔥 API Endpoints

## ➤ POST /accounts
```json
{
  "user_id": "user001",
  "account_type": "checking",
  "currency": "USD"
}
```

## ➤ GET /accounts/:id  
Returns account + computed balance.

## ➤ GET /accounts/:id/ledger  
Returns chronological ledger entries.

---

## ➤ POST /deposits
```json
{
  "account_id": "uuid",
  "amount": 500,
  "currency": "USD"
}
```

## ➤ POST /withdrawals
```json
{
  "account_id": "uuid",
  "amount": 200,
  "currency": "USD"
}
```

On insufficient funds:
```json
{ "error": "Insufficient funds" }
```

---

## ➤ POST /transfers
```json
{
  "source_account_id": "uuid1",
  "destination_account_id": "uuid2",
  "amount": 100,
  "currency": "USD"
}
```

---

# 🧠 Design Decisions (Required for Submission)

## 1️⃣ Double-entry bookkeeping implementation
Each financial action creates one or two ledger entries:
- Deposit → credit  
- Withdrawal → debit  
- Transfer → **1 debit + 1 credit**  
Both refer to the same `transaction_id`. Ledger entries are immutable.

---

## 2️⃣ Ensuring ACID properties
Each transaction uses:
- `BEGIN`
- Create transaction record
- Insert ledger entries
- Validate final balance
- `COMMIT` or `ROLLBACK`

This ensures:
- **Atomicity**: all-or-nothing  
- **Consistency**: no invalid/negative balances  
- **Isolation**: no dirty reads  
- **Durability**: MySQL writes survive crashes  

---

## 3️⃣ Isolation level decision
Using MySQL InnoDB's default: **REPEATABLE READ**

Benefits:
- Prevents dirty / non-repeatable reads  
- Ensures stable balance checks  
- Safe for concurrent transfers  

---

## 4️⃣ Balance calculation + negative balance prevention

Balance is computed **on demand**:

```sql
SELECT SUM(
  CASE WHEN entry_type='credit' THEN amount
       ELSE -amount
  END
) FROM ledger_entries WHERE account_id = ?;
```

To prevent overdrafts:
1. Insert debit  
2. Recalculate balance  
3. If negative → rollback  

---

# 🏗 Architecture Diagram

```mermaid
flowchart LR
Client --> API[Express API]
API --> TxCtrl[Transaction Controller]
TxCtrl --> DB[(MySQL Database)]
DB --> ACC[(accounts)]
DB --> TX[(transactions)]
DB --> LEDGER[(ledger_entries)]

API -->|POST /transfers| TxCtrl
TxCtrl -->|BEGIN; insert tx; insert debit; insert credit| DB
TxCtrl -->|Check Balance| DB
TxCtrl -->|COMMIT / ROLLBACK| DB
```

---

# 🗄 ER Diagram (Schema)

```mermaid
erDiagram
  ACCOUNTS {
    CHAR(36) id PK
    CHAR(36) user_id
    ENUM account_type
    VARCHAR currency
    ENUM status
    TIMESTAMP created_at
  }

  TRANSACTIONS {
    CHAR(36) id PK
    ENUM type
    CHAR(36) source_account_id FK
    CHAR(36) destination_account_id FK
    DECIMAL amount
    VARCHAR currency
    ENUM status
    VARCHAR description
    TIMESTAMP created_at
  }

  LEDGER_ENTRIES {
    CHAR(36) id PK
    CHAR(36) transaction_id FK
    CHAR(36) account_id FK
    ENUM entry_type
    DECIMAL amount
    TIMESTAMP timestamp
  }

  ACCOUNTS ||--o{ TRANSACTIONS : source
  ACCOUNTS ||--o{ TRANSACTIONS : destination
  TRANSACTIONS ||--o{ LEDGER_ENTRIES : contains
  ACCOUNTS ||--o{ LEDGER_ENTRIES : has
```

---

# 🧪 Postman Collection
Import:
```
financial-ledger-api.postman_collection.json
```

Includes:
- Create Account  
- Deposit  
- Withdrawal  
- Transfer  
- Get Account + Balance  
- Get Ledger  

---

# ✅ Ready for Submission
This README covers:
- Setup  
- API docs  
- Architecture  
- ERD  
- Design Decisions  
- ACID + Isolation Justification  
- Double-entry Explanation  

