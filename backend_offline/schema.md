# FinSight — Room Database Schema

> All data lives on-device in SQLite via Room. No server. No cloud.

---

## 1. transactions

| Column             | Type    | Constraints                        | Notes                                  |
|--------------------|---------|------------------------------------|----------------------------------------|
| `id`               | TEXT    | PRIMARY KEY                        | UUID string, generated on-device       |
| `amount`           | REAL    | NOT NULL                           | Always positive                        |
| `txn_type`         | TEXT    | NOT NULL                           | `debit`, `credit`, or `transfer`       |
| `category`         | TEXT    | NOT NULL, DEFAULT `'other'`        | One of the 15-category taxonomy        |
| `merchant_raw`     | TEXT    |                                    | Original merchant string from SMS      |
| `merchant_clean`   | TEXT    |                                    | Cleaned merchant name (LLM or user)    |
| `source`           | TEXT    | NOT NULL, DEFAULT `'manual'`       | `sms` or `manual`                      |
| `enrichment_status`| TEXT    | NOT NULL, DEFAULT `'skipped'`      | `pending`, `done`, `failed`, `skipped` |
| `llm_confidence`   | REAL    |                                    | 0.0–1.0, nullable                      |
| `notes`            | TEXT    |                                    | User notes                             |
| `description`      | TEXT    |                                    | Auto-generated or user description     |
| `date`             | INTEGER | NOT NULL                           | Epoch milliseconds                     |
| `created_at`       | INTEGER | NOT NULL                           | Epoch milliseconds                     |
| `updated_at`       | INTEGER | NOT NULL                           | Epoch milliseconds                     |

**Indices**: `idx_txn_date (date)`, `idx_txn_category (category)`, `idx_txn_type (txn_type)`

---

## 2. budgets

| Column        | Type    | Constraints                       | Notes                |
|---------------|---------|-----------------------------------|----------------------|
| `id`          | TEXT    | PRIMARY KEY                       | UUID string          |
| `category`    | TEXT    | NOT NULL                          | Category key         |
| `limit_amount`| REAL    | NOT NULL                          | Monthly budget limit |
| `month`       | TEXT    | NOT NULL                          | `YYYY-MM` format     |
| `created_at`  | INTEGER | NOT NULL                          | Epoch milliseconds   |

**Unique Index**: `idx_budget_cat_month (category, month)`

---

## 3. accounts

| Column           | Type    | Constraints                    | Notes                                          |
|------------------|---------|--------------------------------|------------------------------------------------|
| `id`             | TEXT    | PRIMARY KEY                    | UUID string                                    |
| `name`           | TEXT    | NOT NULL                       | User-defined name                              |
| `type`           | TEXT    | NOT NULL                       | `asset` or `liability`                         |
| `account_category`| TEXT   | NOT NULL, DEFAULT `'other'`    | `cash`, `savings`, `investment`, `property`, `vehicle`, `loan`, `credit_card`, `other` |
| `current_balance`| REAL   | NOT NULL, DEFAULT 0            | Current balance                                |
| `currency`       | TEXT   | NOT NULL, DEFAULT `'₹'`       | Currency symbol                                |
| `last_updated`   | INTEGER| NOT NULL                       | Epoch milliseconds                             |

**Index**: `idx_account_type (type)`

---

## 4. sms_queue

| Column             | Type    | Constraints               | Notes                            |
|--------------------|---------|---------------------------|----------------------------------|
| `id`               | TEXT    | PRIMARY KEY               | UUID string                      |
| `extracted_payload` | TEXT   | NOT NULL                  | JSON string of parsed SMS data   |
| `retry_count`      | INTEGER | NOT NULL, DEFAULT 0       | Number of LLM call attempts      |
| `created_at`       | INTEGER | NOT NULL                  | Epoch milliseconds               |

---

## 5. app_settings

| Column  | Type | Constraints  | Notes                                   |
|---------|------|--------------|-----------------------------------------|
| `key`   | TEXT | PRIMARY KEY  | Setting key (e.g., `theme`, `currency`) |
| `value` | TEXT | NOT NULL     | Setting value (encrypted for sensitive)  |

---

## Net Worth Formula

```
Net Worth = SUM(accounts WHERE type='asset') 
          + Running Transaction Balance (SUM credits − SUM debits)
          − SUM(accounts WHERE type='liability')
```
