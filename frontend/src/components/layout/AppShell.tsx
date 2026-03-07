import { useState, useEffect, useRef, type ReactNode, useCallback } from "react";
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
  Monitor,
  Settings,
  Bell,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui";
import { dropdownVariants } from "@/components/motion";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/authStore";
import { useGuidanceStore } from "@/stores/guidanceStore";
import { useThemeStore } from "@/stores/themeStore";
import { useLogout, usePriceAlerts, queryKeys } from "@/api/endpoints";
import { useSSE } from "@/hooks/useSSE";
import type { MarketIndex } from "@/types";
import MobileNav from "./MobileNav";
import CommandPalette from "./CommandPalette";
import AlertsPanel from "./AlertsPanel";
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
  const [alertsPanelOpen, setAlertsPanelOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const { startTour, tourCompleted } = useGuidanceStore();
  const { theme, preference, toggleTheme } = useThemeStore();
  const navigate = useNavigate();
  const logoutMutation = useLogout();
  const { data: unreadAlerts } = usePriceAlerts(true);
  const [sseUnreadCount, setSseUnreadCount] = useState<number | null>(null);
  const unreadCount = sseUnreadCount ?? (unreadAlerts?.results?.length ?? 0);

  const queryClient = useQueryClient();

  useSSE({
    onMarketIndices: useCallback(
      (indices: MarketIndex[]) => {
        queryClient.setQueryData(queryKeys.briefing.marketIndices, indices);
      },
      [queryClient],
    ),
    onAlertBadge: useCallback(
      ({ unread_count }: { unread_count: number }) => {
        setSseUnreadCount(unread_count);
        queryClient.invalidateQueries({ queryKey: queryKeys.priceAlerts.all });
      },
      [queryClient],
    ),
  });
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close user menu on outside click
  useEffect(() => {
    if (!userMenuOpen) return;
    function handleClick(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [userMenuOpen]);

  function handleLogout() {
    const { refreshToken } = useAuthStore.getState();
    if (refreshToken) {
      logoutMutation.mutate(refreshToken);
    }
    logout();
    queryClient.clear();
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

          {/* Alerts bell */}
          {collapsed ? (
            <Tooltip content="Price Alerts" side="right" className="w-full">
              <button
                onClick={() => { setSseUnreadCount(null); setAlertsPanelOpen(true); }}
                className="relative flex w-full items-center justify-center rounded-md px-2 py-2.5 text-sm font-medium transition-colors text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-inverse)]"
                aria-label="Price Alerts"
              >
                <Bell className="h-5 w-5 shrink-0" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>
            </Tooltip>
          ) : (
            <button
              onClick={() => { setSseUnreadCount(null); setAlertsPanelOpen(true); }}
              className="relative flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-inverse)]"
              aria-label="Price Alerts"
            >
              <Bell className="h-5 w-5 shrink-0" />
              <span>Alerts</span>
              {unreadCount > 0 && (
                <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold leading-none text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
          )}

          {/* Theme toggle */}
          {collapsed ? (
            <Tooltip content={preference === "system" ? "System theme" : theme === "dark" ? "Light mode" : "Dark mode"} side="right" className="w-full">
              <button
                onClick={toggleTheme}
                className="flex w-full items-center justify-center rounded-md px-2 py-2.5 text-sm font-medium transition-colors text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-inverse)]"
                aria-label="Toggle theme"
              >
                {preference === "system" ? <Monitor className="h-5 w-5" /> : theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
            </Tooltip>
          ) : (
            <button
              onClick={toggleTheme}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-inverse)]"
              aria-label="Toggle theme"
            >
              {preference === "system" ? <Monitor className="h-5 w-5" /> : theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              <span>{preference === "system" ? "System" : theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
            </button>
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
              <span>Take a Tour</span>
              {!tourCompleted && (
                <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
              )}
            </button>
          )}

          {/* User menu */}
          <div className="relative" ref={userMenuRef}>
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
                      navigate({ to: "/settings" });
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                      "text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]",
                    )}
                  >
                    <Settings className="h-4 w-4" />
                    Settings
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

      {/* Alerts Panel */}
      <AlertsPanel open={alertsPanelOpen} onClose={() => setAlertsPanelOpen(false)} />

      {/* Welcome Tour */}
      <WelcomeTour />
    </div>
  );
}
