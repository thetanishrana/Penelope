import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";
import { m, AnimatePresence } from "framer-motion";
import {
  Search,
  LayoutDashboard,
  Compass,
  LineChart,
  Briefcase,
  Eye,
  ArrowRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCommandPalette, type Command } from "@/hooks/useCommandPalette";
import { useGuidanceStore } from "@/stores/guidanceStore";
import { overlayVariants, panelVariants } from "@/components/motion";

export default function CommandPalette() {
  const navigate = useNavigate();
  const { startTour } = useGuidanceStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleOpen = useCallback(() => {
    setActiveIndex(0);
  }, []);

  const commands: Command[] = [
    {
      id: "briefing",
      label: "Go to Daily Briefing",
      shortcut: "Alt+1",
      action: () => navigate({ to: "/" }),
    },
    {
      id: "discover",
      label: "Go to Discover",
      shortcut: "Alt+2",
      action: () => navigate({ to: "/discover" }),
    },
    {
      id: "planner",
      label: "Go to Trade Planner",
      shortcut: "Alt+3",
      action: () => navigate({ to: "/trade-planner" }),
    },
    {
      id: "portfolio",
      label: "Go to Portfolio",
      shortcut: "Alt+4",
      action: () => navigate({ to: "/portfolio" }),
    },
    {
      id: "watchlists",
      label: "Go to Watchlists",
      shortcut: "Alt+5",
      action: () => navigate({ to: "/watchlists" }),
    },
    {
      id: "new-plan",
      label: "New Trade Plan",
      action: () => navigate({ to: "/trade-planner" }),
    },
    {
      id: "search-setups",
      label: "Search Setups",
      action: () => navigate({ to: "/discover" }),
    },
    {
      id: "tour",
      label: "Take a Tour — Guide / Help",
      action: () => startTour(),
    },
  ];

  const { isOpen, close, search, setSearch, filtered } =
    useCommandPalette(commands, handleOpen);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      filtered[activeIndex].action();
      close();
    }
  }

  function getIcon(id: string) {
    switch (id) {
      case "briefing":
        return <LayoutDashboard className="h-4 w-4" />;
      case "discover":
      case "search-setups":
        return <Compass className="h-4 w-4" />;
      case "planner":
      case "new-plan":
        return <LineChart className="h-4 w-4" />;
      case "portfolio":
        return <Briefcase className="h-4 w-4" />;
      case "watchlists":
        return <Eye className="h-4 w-4" />;
      case "tour":
        return <Compass className="h-4 w-4" />;
      default:
        return <ArrowRight className="h-4 w-4" />;
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-label="Command palette" onKeyDown={handleKeyDown}>
          {/* Backdrop */}
          <m.div
            variants={overlayVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="absolute inset-0 bg-black/50"
            onClick={close}
          />

          {/* Panel */}
          <div className="flex items-start justify-center pt-[20vh] px-4">
            <m.div
              variants={panelVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="relative w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-secondary)] bg-[var(--bg-card)] shadow-2xl"
            >
              {/* Search Input */}
              <div className="flex items-center gap-3 border-b border-[var(--border-primary)] px-4 py-3">
                <Search className="h-5 w-5 text-[var(--text-tertiary)]" />
                <input
                  ref={inputRef}
                  type="text"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setActiveIndex(0); }}
                  placeholder="Type a command or search..."
                  className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
                />
                <kbd className="rounded border border-[var(--border-primary)] bg-[var(--bg-tertiary)] px-1.5 py-0.5 text-xs text-[var(--text-tertiary)]">
                  esc
                </kbd>
              </div>

              {/* Commands List */}
              <div className="max-h-64 overflow-y-auto p-2">
                {filtered.length === 0 ? (
                  <p className="px-3 py-4 text-center text-sm text-[var(--text-tertiary)]">
                    No results found
                  </p>
                ) : (
                  filtered.map((cmd, idx) => (
                    <button
                      key={cmd.id}
                      onClick={() => {
                        cmd.action();
                        close();
                      }}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                        idx === activeIndex
                          ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)]",
                      )}
                    >
                      <span className="text-[var(--text-tertiary)]">
                        {getIcon(cmd.id)}
                      </span>
                      <span className="flex-1">{cmd.label}</span>
                      {cmd.shortcut && (
                        <kbd className="rounded border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-1.5 py-0.5 text-xs text-[var(--text-tertiary)]">
                          {cmd.shortcut}
                        </kbd>
                      )}
                    </button>
                  ))
                )}
              </div>

              {/* Footer */}
              <div className="border-t border-[var(--border-primary)] px-4 py-2">
                <p className="text-xs text-[var(--text-tertiary)]">
                  <kbd className="rounded border border-[var(--border-primary)] bg-[var(--bg-tertiary)] px-1 py-0.5 text-xs">&uarr;</kbd>
                  <kbd className="ml-1 rounded border border-[var(--border-primary)] bg-[var(--bg-tertiary)] px-1 py-0.5 text-xs">&darr;</kbd>
                  <span className="ml-2">to navigate</span>
                  <kbd className="ml-3 rounded border border-[var(--border-primary)] bg-[var(--bg-tertiary)] px-1 py-0.5 text-xs">&crarr;</kbd>
                  <span className="ml-2">to select</span>
                </p>
              </div>
            </m.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
