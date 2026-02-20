import { useState, useEffect, type ReactNode } from "react";
import { Link, useNavigate, useLocation } from "@tanstack/react-router";
import { m, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Search,
  LineChart,
  Briefcase,
  Eye,
  FlaskConical,
  ChevronLeft,
  ChevronRight,
  LogOut,
  User,
  Command,
  Compass,
  Sun,
  Moon,
  Bell,
  ArrowUpRight,
  ArrowDownRight,
  X,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Tooltip } from "@/components/ui";
import { dropdownVariants } from "@/components/motion";
import { useAuthStore } from "@/stores/authStore";
import { useGuidanceStore } from "@/stores/guidanceStore";
import { useThemeStore } from "@/stores/themeStore";
import { useLogout, usePriceAlerts, useMarkAlertsRead } from "@/api/endpoints";
import MobileNav from "./MobileNav";
import CommandPalette from "./CommandPalette";
import WelcomeTour from "@/components/guidance/WelcomeTour";
import TourFAB from "@/components/guidance/TourFAB";

interface AppShellProps {
  children: ReactNode;
}

const navSections = [
  {
    label: "Markets",
    items: [
      { label: "Daily Briefing", path: "/", icon: LayoutDashboard, shortcut: "1" },
      { label: "Discover", path: "/discover", icon: Search, shortcut: "2" },
    ],
  },
  {
    label: "Trading",
    items: [
      { label: "Trade Planner", path: "/trade-planner", icon: LineChart, shortcut: "3" },
      { label: "Portfolio", path: "/portfolio", icon: Briefcase, shortcut: "4" },
      { label: "Watchlists", path: "/watchlists", icon: Eye, shortcut: "5" },
    ],
  },
  {
    label: "Analysis",
    items: [
      { label: "Backtest", path: "/backtest", icon: FlaskConical, shortcut: "6" },
    ],
  },
] as const;

const allNavItems = navSections.flatMap((s) => [...s.items]);

function SidebarLink({
  item,
  collapsed,
}: {
  item: (typeof navSections)[number]["items"][number];
  collapsed: boolean;
}) {
  const { pathname } = useLocation();
  const isActive =
    item.path === "/"
      ? pathname === "/"
      : pathname === item.path || pathname.startsWith(item.path + "/");

  return (
    <Link
      to={item.path}
      className={cn(
        "relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
        "hover:bg-[var(--sidebar-hover)]",
        isActive
          ? "text-[var(--text-inverse)]"
          : "text-[var(--text-secondary)] hover:text-[var(--text-inverse)]",
        collapsed && "justify-center px-2",
      )}
    >
      {isActive && (
        <m.div
          layoutId="sidebar-active"
          className="absolute inset-0 rounded-md bg-[var(--sidebar-active)]"
          transition={{
            type: "spring",
            damping: 25,
            stiffness: 300,
          }}
        />
      )}
      <item.icon className="relative h-5 w-5 shrink-0" />
      {!collapsed && (
        <>
          <span className="relative flex-1">{item.label}</span>
          <kbd className="relative rounded border border-[var(--sidebar-border)] bg-[var(--sidebar-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-tertiary)]">
            {item.shortcut}
          </kbd>
        </>
      )}
    </Link>
  );
}

export function AppShell({ children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const { user, logout } = useAuthStore();
  const { data: alertsData } = usePriceAlerts(true);
  const markRead = useMarkAlertsRead();
  const unreadCount = alertsData?.results?.length ?? 0;
  const { startTour, tourCompleted } = useGuidanceStore();
  const { theme, toggleTheme } = useThemeStore();
  const navigate = useNavigate();
  const logoutMutation = useLogout();

  function handleLogout() {
    const { refreshToken } = useAuthStore.getState();
    if (refreshToken) {
      logoutMutation.mutate(refreshToken);
    }
    logout();
    navigate({ to: "/login" });
  }

  // Keyboard shortcuts: Alt+1..4
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!e.altKey) return;
      const idx = parseInt(e.key, 10) - 1;
      const item = allNavItems[idx];
      if (idx >= 0 && item) {
        e.preventDefault();
        navigate({ to: item.path });
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [navigate]);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar - hidden on mobile */}
      <aside
        className={cn(
          "hidden md:flex flex-col border-r transition-all duration-300",
          "bg-[var(--bg-sidebar)] text-[var(--text-inverse)]",
          "border-[var(--border-primary)]",
          collapsed ? "w-16" : "w-60",
        )}
      >
        {/* Logo / Brand */}
        <div className={cn(
          "flex h-14 items-center",
          collapsed ? "px-2" : "justify-between px-4",
        )}>
          {!collapsed && (
            <span className="text-lg font-bold tracking-tight">Penelope</span>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={cn(
              "rounded-md transition-colors hover:bg-[var(--sidebar-hover)]",
              collapsed
                ? "flex w-full items-center justify-center px-2 py-2.5"
                : "p-1.5",
            )}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="h-5 w-5 shrink-0" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2 py-4">
          {navSections.map((section) => (
            <div key={section.label} className="mb-4">
              {!collapsed && (
                <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                  {section.label}
                </p>
              )}
              <div className="space-y-1">
                {section.items.map((item) => (
                  <SidebarLink key={item.path} item={item} collapsed={collapsed} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom section */}
        <div className="space-y-2 border-t border-[var(--sidebar-border)] p-2">
          {/* Cmd+K hint */}
          {!collapsed && (
            <div className="flex items-center gap-2 rounded-md px-3 py-2 text-xs text-[var(--text-tertiary)]">
              <Command className="h-3.5 w-3.5" />
              <span>
                <kbd className="rounded border border-[var(--sidebar-border)] bg-[var(--sidebar-muted)] px-1 py-0.5 text-[10px]">
                  {"\u2318"}K
                </kbd>{" "}
                Command palette
              </span>
            </div>
          )}

          {/* Tour button */}
          {collapsed ? (
            <Tooltip content="Take a Tour" side="right" className="w-full">
              <button
                onClick={startTour}
                className="relative flex w-full items-center justify-center rounded-md px-2 py-2.5 text-sm font-medium transition-colors text-accent hover:bg-[var(--sidebar-hover)]"
                aria-label="Take a Tour"
              >
                <Compass className="h-5 w-5 shrink-0" />
                {!tourCompleted && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full bg-accent" />
                )}
              </button>
            </Tooltip>
          ) : (
            <button
              onClick={startTour}
              className="relative flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors text-accent hover:bg-[var(--sidebar-hover)]"
              aria-label="Take a Tour"
            >
              <Compass className="h-5 w-5 shrink-0" />
              <span className="flex-1">Take a Tour</span>
              {!tourCompleted && (
                <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
              )}
            </button>
          )}

          {/* Theme toggle */}
          {collapsed ? (
            <Tooltip content={theme === "dark" ? "Light mode" : "Dark mode"} side="right" className="w-full">
              <button
                onClick={toggleTheme}
                className="flex w-full items-center justify-center rounded-md px-2 py-2.5 text-sm font-medium transition-colors text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-inverse)]"
                aria-label="Toggle theme"
              >
                {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
            </Tooltip>
          ) : (
            <button
              onClick={toggleTheme}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-inverse)]"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              <span>{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
            </button>
          )}

          {/* User menu */}
          <div className="relative">
            <button
              onClick={() => setUserMenuOpen(!userMenuOpen)}
              className={cn(
                "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                "text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-inverse)]",
                collapsed && "justify-center px-2",
              )}
              aria-label="User menu"
            >
              <User className="h-5 w-5 shrink-0" />
              {!collapsed && (
                <span className="truncate">
                  {user?.email || "Account"}
                </span>
              )}
            </button>

            <AnimatePresence>
              {userMenuOpen && (
                <m.div
                  variants={dropdownVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className={cn(
                    "absolute bottom-full mb-1 rounded-lg border p-1",
                    "border-[var(--border-secondary)] bg-[var(--bg-card)]",
                    collapsed ? "left-full ml-2" : "left-0 w-full",
                  )}
                >
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate({ to: "/profile" });
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                      "text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]",
                    )}
                  >
                    <User className="h-4 w-4" />
                    Profile
                  </button>
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      handleLogout();
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                      "text-market-red hover:bg-[var(--bg-tertiary)]",
                    )}
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <main className="relative flex-1 overflow-y-auto bg-[var(--bg-primary)] p-6 pb-20 md:pb-6">
          {/* Alerts bell */}
          <div className="absolute right-6 top-4 z-20 hidden md:block">
            <div className="relative">
              <button
                onClick={() => setAlertsOpen(!alertsOpen)}
                className="relative rounded-md p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]"
                aria-label="Price alerts"
              >
                <Bell className="h-4 w-4" />
                <AnimatePresence>
                  {unreadCount > 0 && (
                    <m.span
                      key={unreadCount}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                      transition={{ type: "spring", stiffness: 500, damping: 20 }}
                      className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white"
                    >
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </m.span>
                  )}
                </AnimatePresence>
              </button>

              <AnimatePresence>
                {alertsOpen && (
                  <m.div
                    variants={dropdownVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="absolute right-0 top-full z-50 mt-1 w-80 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] shadow-xl"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--border-primary)] px-4 py-3">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Price Alerts
                      </h3>
                      <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                          <button
                            onClick={() => markRead.mutate()}
                            className="text-xs text-accent hover:underline"
                          >
                            Mark all read
                          </button>
                        )}
                        <button
                          onClick={() => setAlertsOpen(false)}
                          className="rounded p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="max-h-64 overflow-y-auto">
                      {unreadCount === 0 ? (
                        <p className="px-4 py-6 text-center text-sm text-[var(--text-tertiary)]">
                          No unread alerts
                        </p>
                      ) : (
                        alertsData?.results?.map((alert) => (
                          <div
                            key={alert.id}
                            className="flex items-start gap-3 border-b border-[var(--border-primary)] px-4 py-3 last:border-0"
                          >
                            <div
                              className={cn(
                                "mt-0.5 rounded-full p-1",
                                alert.alert_type === "ABOVE"
                                  ? "bg-emerald-500/10 text-emerald-500"
                                  : "bg-rose-500/10 text-rose-500",
                              )}
                            >
                              {alert.alert_type === "ABOVE" ? (
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowDownRight className="h-3.5 w-3.5" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-[var(--text-primary)]">
                                {alert.stock.ticker}
                              </p>
                              <p className="text-xs text-[var(--text-secondary)]">
                                {alert.alert_type === "ABOVE" ? "Above" : "Below"}{" "}
                                {formatCurrency(alert.threshold_price)} — triggered at{" "}
                                {formatCurrency(alert.triggered_price)}
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          {children}
        </main>

        {/* Footer disclaimer */}
        <footer className="hidden md:block border-t border-[var(--border-primary)] bg-[var(--bg-secondary)] px-6 py-2">
          <p className="text-center text-xs text-[var(--text-tertiary)]">
            For educational purposes only. Not financial advice.
          </p>
        </footer>
      </div>

      {/* Mobile bottom nav */}
      <MobileNav />

      {/* Mobile tour FAB */}
      <TourFAB />

      {/* Command Palette */}
      <CommandPalette />

      {/* Welcome Tour */}
      <WelcomeTour />
    </div>
  );
}
