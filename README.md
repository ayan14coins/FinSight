# FinSight

A fully offline personal finance app — no internet, no accounts, no cloud. All your data lives on your device.

![Status](https://img.shields.io/badge/status-active-success)
![Platform](https://img.shields.io/badge/platform-Web%20%2F%20Android-brightgreen)
![Frontend](https://img.shields.io/badge/built%20with-React%20%2B%20Vite-61dafb)
![Mobile](https://img.shields.io/badge/mobile-Capacitor-119eff)
![Storage](https://img.shields.io/badge/storage-Local%20%28Dexie%20%2F%20SQLite%29-orange)

## What Is FinSight

FinSight is a personal finance tracker that works entirely offline. There is no login, no server, no subscription. Your transactions, budgets, accounts, and analytics are stored locally — in IndexedDB in the browser and in Room SQLite on Android.

## Features

- **Dashboard** — spending trends, category breakdown, day-of-week patterns, savings rate, and net-worth chart.
- **Transactions** — add, edit, delete, filter by category/type/date, bulk delete, and full-text search.
- **Budget** — set monthly limits per category, live progress warnings, upsert and delete.
- **Accounts** —  track assets and liabilities, auto-calculates net worth.
- **Settings** — theme toggle (dark/light), currency selector, full JSON backup and restore.
- **Predictions** *(under development)* — trend-based forecasts using your last 6 months of data.

## Architecture

Everything runs locally on the device. No network requests are made during normal use.

```mermaid
flowchart LR
  U[User] --> FE[React + Vite App]
  FE --> CP[Capacitor Plugin Bridge]
  CP -- Android --> SQ[(Room SQLite)]
  CP -- Browser / Dev --> DX[(Dexie IndexedDB)]
```

On Android the Capacitor plugin routes data calls to a native Room/SQLite database.  
In the browser (dev mode) calls fall through to a Dexie IndexedDB implementation with identical behaviour.

## Screenshots

### Dashboard

<table>
  <tr>
    <th align="center">Dashboard 1</th>
    <th align="center">Dashboard 2</th>
    <th align="center">Dashboard 3</th>
  </tr>
  <tr>
    <td><img src="docs/assets/dashboard-1.jpeg" alt="Dashboard 1" width="100%"/></td>
    <td><img src="docs/assets/dashboard-2.jpeg" alt="Dashboard 2" width="100%"/></td>
    <td><img src="docs/assets/dashboard-3.jpeg" alt="Dashboard 3" width="100%"/></td>
  </tr>
</table>

### Accounts · Transactions · Budget

<table>
  <tr>
    <th align="center">Accounts</th>
    <th align="center">Transactions</th>
    <th align="center">Budget</th>
  </tr>
  <tr>
    <td><img src="docs/assets/accounts.jpeg" alt="Accounts" width="100%"/></td>
    <td><img src="docs/assets/transactions.jpeg" alt="Transactions" width="100%"/></td>
    <td><img src="docs/assets/budget.jpeg" alt="Budget" width="100%"/></td>
  </tr>
</table>

### Settings

<table>
  <tr>
    <th align="center">Settings</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/settings.jpeg" alt="Settings" width="50%"/></td>
  </tr>
</table>

## Prerequisites

- Node.js 18+
- npm 9+

Internet is only needed to install dependencies (`npm install`). Daily app usage is offline.

## Setup

No environment variables or external services are required.

```bash
cd frontend/finsightpersonal-main
npm install
npm run dev
```

Open `http://localhost:8080`.

## How To Use

1. Go to **Accounts** and add your account(s) with current balances.
2. Go to **Transactions** and add or edit income/expense entries.
3. Go to **Budget** and set category-wise monthly limits.
4. Open **Dashboard** to review trends, category split, and net worth movement.
5. Open **Predictions** for trend-based insights (currently under development).

## Offline Behavior

- Browser/dev mode stores data in IndexedDB via Dexie.
- Android stores data locally in SQLite through the Capacitor plugin.
- The current app flow does not require backend APIs.

## Build

```bash
npm run build      # production build → dist/
npm run preview    # preview the production build
```

## Android (Capacitor)

```bash
npm run build
npx cap sync android
# then open the android/ folder in Android Studio and run on device or emulator
```

## Tech Stack

| Layer | Technology |
|---|---|
| UI | React 18 + TypeScript |
| Build | Vite + SWC |
| Styling | Tailwind CSS + shadcn-ui |
| Charts | Recharts |
| Local storage (browser) | Dexie (IndexedDB) |
| Local storage (Android) | Room SQLite via Capacitor plugin |
| Mobile wrapper | Capacitor |
| Testing | Vitest + Testing Library |

## Repo Structure

```
frontend/finsightpersonal-main/   # main app (React + Capacitor)
backend/                          # FastAPI service (future / optional integration)
backend_offline/                  # offline category taxonomy and merchant reference data
docs/assets/                      # README screenshots
```

The `backend/` folder contains a FastAPI service built as a future optional integration. It is not used by the current app.

## Current Status

| Area | Status |
|---|---|
| Dashboard | ✅ Complete |
| Transactions | ✅ Complete |
| Budget | ✅ Complete |
| Accounts | ✅ Complete |
| Settings | ✅ Complete |
| Predictions | 🚧 Under development (requires 6+ months of data) |
| Android native build | 🚧 Requires Android Studio setup |

## License

No license file is present. Add a `LICENSE` file before publishing or open-sourcing.
