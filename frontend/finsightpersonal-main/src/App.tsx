import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "@/components/ThemeProvider";
import { CurrencyProvider } from "@/components/CurrencyProvider";
import { FinanceProvider } from "@/components/FinanceProvider";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppLayout } from "@/components/layout/AppLayout";
import Dashboard from "./pages/Dashboard";
import Transactions from "./pages/Transactions";
import BudgetPage from "./pages/Budget";
import Predictions from "./pages/Predictions";
import Settings from "./pages/Settings";
import Accounts from "./pages/Accounts";
import NotFound from "./pages/NotFound";

const App = () => (
  <ErrorBoundary>
    <ThemeProvider>
      <CurrencyProvider>
        <FinanceProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <MemoryRouter initialEntries={["/"]}>
            <AppLayout>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/transactions" element={<Transactions />} />
                <Route path="/budget" element={<BudgetPage />} />
                <Route path="/accounts" element={<Accounts />} />
                <Route path="/predictions" element={<Predictions />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </AppLayout>
          </MemoryRouter>
        </TooltipProvider>
        </FinanceProvider>
      </CurrencyProvider>
    </ThemeProvider>
  </ErrorBoundary>
);

export default App;
