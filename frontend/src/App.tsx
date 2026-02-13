import { Component, lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { AnimatePresence } from "framer-motion";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import AnimatedPage from "@/components/layout/AnimatedPage";
import { ToastProvider } from "@/components/ui";

class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error: Error | null }
> {
  state: { hasError: boolean; error: Error | null } = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)]">
          <div className="max-w-lg text-center">
            <p className="mb-2 text-lg font-semibold text-[var(--text-primary)]">
              Something went wrong
            </p>
            <pre className="mb-4 whitespace-pre-wrap rounded-md bg-[var(--bg-tertiary)] p-3 text-left text-xs text-rose-400">
              {this.state.error?.message}
              {"\n"}
              {this.state.error?.stack?.split("\n").slice(1, 5).join("\n")}
            </pre>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
import DailyBriefing from "@/pages/DailyBriefing";
import Discover from "@/pages/Discover";
import TradePlanner from "@/pages/TradePlanner";
import Portfolio from "@/pages/Portfolio";
import Watchlists from "@/pages/Watchlists";
import StockDetail from "@/pages/StockDetail";
import Login from "@/pages/Auth/Login";
import Register from "@/pages/Auth/Register";
import Onboarding from "@/pages/Auth/Onboarding";
import NotFound from "@/pages/NotFound";

const Profile = lazy(() => import("@/pages/Profile"));

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000, // 2 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AppRoutes() {
  const location = useLocation();

  return (
    <>
      <ToastProvider />
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          {/* Public routes */}
          <Route path="/login" element={<AnimatedPage><Login /></AnimatedPage>} />
          <Route path="/register" element={<AnimatedPage><Register /></AnimatedPage>} />
          <Route
            path="/onboarding"
            element={
              <ProtectedRoute>
                <AnimatedPage>
                  <Onboarding />
                </AnimatedPage>
              </ProtectedRoute>
            }
          />

          {/* Protected routes */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AnimatedPage>
                    <DailyBriefing />
                  </AnimatedPage>
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/discover"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AnimatedPage>
                    <Discover />
                  </AnimatedPage>
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/trade-planner"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AnimatedPage>
                    <TradePlanner />
                  </AnimatedPage>
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/trade-planner/:id"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AnimatedPage>
                    <TradePlanner />
                  </AnimatedPage>
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/portfolio"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AnimatedPage>
                    <Portfolio />
                  </AnimatedPage>
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/watchlists"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AnimatedPage>
                    <Watchlists />
                  </AnimatedPage>
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/stocks/:ticker"
            element={
              <ProtectedRoute>
                <AppShell>
                  <AnimatedPage>
                    <StockDetail />
                  </AnimatedPage>
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <AppShell>
                  <Suspense fallback={null}>
                    <AnimatedPage>
                      <Profile />
                    </AnimatedPage>
                  </Suspense>
                </AppShell>
              </ProtectedRoute>
            }
          />

          {/* 404 catch-all */}
          <Route path="*" element={<AnimatedPage><NotFound /></AnimatedPage>} />
        </Routes>
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
    <GoogleOAuthProvider clientId={googleClientId}>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
    </GoogleOAuthProvider>
    </ErrorBoundary>
  );
}
