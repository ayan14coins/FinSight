# FinSight Frontend

Frontend app for personal finance tracking and insights.

## Stack

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS
- Vitest

## Prerequisites

- Node.js 18+
- npm

## Local development

```sh
npm install
npm run dev
```

Default dev server: `http://localhost:5173`

## Environment

Create a `.env` file in this folder if needed:

```env
VITE_API_BASE_URL=http://localhost:8000
VITE_API_KEY=your_api_key
```

If `VITE_API_BASE_URL` is not set, API calls can still use the Vite proxy for `/api` when configured.

## Scripts

```sh
npm run dev        # Start dev server
npm run build      # Production build
npm run preview    # Preview production build
npm run lint       # Lint code
npm test           # Run Vitest once
npm run test:watch # Run Vitest in watch mode
```

## Build output

```sh
npm run build
```

Generated files are written to `dist/`.

## Mobile wrapper (Capacitor)

Android project files are under `android/`. Typical flow:

```sh
npm run build
npx cap sync android
```

Open Android Studio from the Android project when needed.
