import { Link, useLocation } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Search,
  LineChart,
  Briefcase,
  Bell,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePriceAlerts } from "@/api/endpoints";

const navItems = [
  { label: "Briefing", path: "/", icon: LayoutDashboard },
  { label: "Discover", path: "/discover", icon: Search },
  { label: "Planner", path: "/trade-planner", icon: LineChart },
  { label: "Portfolio", path: "/portfolio", icon: Briefcase },
  { label: "Alerts", path: "/watchlists", icon: Bell, showBadge: true },
] as const;

function MobileNavItem({ item, badge }: { item: (typeof navItems)[number]; badge?: number }) {
  const { pathname } = useLocation();
  const isActive = item.path === "/" ? pathname === "/" : pathname.startsWith(item.path);

  return (
    <Link
      to={item.path}
      className={cn(
        "relative flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-medium transition-colors",
        isActive ? "text-accent" : "text-[var(--text-tertiary)]",
      )}
    >
      <div className="relative">
        <item.icon className="h-5 w-5" />
        {badge != null && badge > 0 && (
          <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-[0.875rem] items-center justify-center rounded-full bg-accent px-0.5 text-[9px] font-bold leading-none text-white">
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </div>
      <span>{item.label}</span>
      {isActive && (
        <span className="absolute bottom-1 h-1 w-1 rounded-full bg-accent" />
      )}
    </Link>
  );
}

export default function MobileNav() {
  const { data: unreadAlerts } = usePriceAlerts(true);
  const unreadCount = unreadAlerts?.results?.length ?? 0;

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 flex border-t border-[var(--border-primary)] bg-[var(--bg-primary)] md:hidden">
      {navItems.map((item) => (
        <MobileNavItem
          key={item.path}
          item={item}
          badge={"showBadge" in item && item.showBadge ? unreadCount : undefined}
        />
      ))}
    </nav>
  );
}
