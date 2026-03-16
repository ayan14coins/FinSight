# FinSight — Category Taxonomy

15 categories. Every transaction must have exactly one.

| Key              | Display Label         | Budgetable | Notes                          |
|------------------|-----------------------|------------|--------------------------------|
| `food_dining`    | Food & Dining         | Yes        | Restaurants, Swiggy, Zomato    |
| `groceries`      | Groceries             | Yes        | BigBasket, DMart, Zepto        |
| `transport`      | Transport             | Yes        | Uber, Ola, metro, auto         |
| `fuel`           | Fuel                  | Yes        | Petrol, diesel, EV charging    |
| `shopping`       | Shopping              | Yes        | Amazon, Flipkart, Myntra       |
| `subscriptions`  | Subscriptions         | Yes        | Netflix, Spotify, YouTube      |
| `emi_loan`       | EMI / Loan Repayment  | Yes        | Home loan, car EMI, education  |
| `utilities`      | Utilities             | Yes        | Electricity, water, broadband  |
| `healthcare`     | Healthcare            | Yes        | Hospital, pharmacy, insurance  |
| `entertainment`  | Entertainment         | Yes        | Movies, events, gaming         |
| `travel`         | Travel                | Yes        | Flights, hotels, Irctc         |
| `transfers`      | Transfers             | No         | UPI self-transfers, NEFT       |
| `atm_withdrawal` | ATM Withdrawal        | No         | Cash withdrawals               |
| `income`         | Income                | No         | Salary, freelance, interest    |
| `other`          | Other                 | Yes        | Uncategorized / fallback       |

## Rules

1. SMS-parsed transactions start as `other` (or whatever the LLM/local matcher decides).
2. User can reassign any transaction to any category at any time.
3. User edits permanently override LLM suggestions.
4. Budget-eligible categories = all except `income`, `transfers`, `atm_withdrawal`.
