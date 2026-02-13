import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Search,
  LineChart,
  Briefcase,
  Eye,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { label: "Briefing", path: "/", icon: LayoutDashboard },
  { label: "Discover", path: "/discover", icon: Search },
  { label: "Planner", path: "/trade-planner", icon: LineChart },
  { label: "Portfolio", path: "/portfolio", icon: Briefcase },
  { label: "Watch", path: "/watchlists", icon: Eye },
] as const;

export default function MobileNav() {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 flex border-t border-[var(--border-primary)] bg-[var(--bg-primary)] md:hidden">
      {navItems.map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          end={item.path === "/"}
          className={({ isActive }) =>
            cn(
              "relative flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-medium transition-colors",
              isActive
                ? "text-accent"
                : "text-[var(--text-tertiary)]",
            )
          }
        >
          {({ isActive }) => (
            <>
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
              {isActive && (
                <span className="absolute bottom-1 h-1 w-1 rounded-full bg-accent" />
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
