import { useRef, useCallback } from "react";
import { m } from "framer-motion";
import { cn } from "@/lib/utils";

export interface Tab {
  value: string;
  label: string;
  count?: number;
}

export interface TabsProps {
  tabs: Tab[];
  value: string;
  onChange: (value: string) => void;
}

export default function Tabs({ tabs, value, onChange }: TabsProps) {
  const tablistRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const currentIndex = tabs.findIndex((t) => t.value === value);
      let nextIndex: number | null = null;

      if (e.key === "ArrowRight") {
        nextIndex = (currentIndex + 1) % tabs.length;
      } else if (e.key === "ArrowLeft") {
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      } else if (e.key === "Home") {
        nextIndex = 0;
      } else if (e.key === "End") {
        nextIndex = tabs.length - 1;
      }

      if (nextIndex !== null) {
        e.preventDefault();
        const tab = tabs[nextIndex];
        if (tab) {
          onChange(tab.value);
          const buttons = tablistRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
          buttons?.[nextIndex]?.focus();
        }
      }
    },
    [tabs, value, onChange],
  );

  return (
    <div ref={tablistRef} role="tablist" className="flex gap-1" onKeyDown={handleKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          aria-selected={value === tab.value}
          tabIndex={value === tab.value ? 0 : -1}
          onClick={() => onChange(tab.value)}
          className={cn(
            "relative flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium transition-colors",
            value === tab.value
              ? "text-[var(--text-primary)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
          )}
        >
          {value === tab.value && (
            <m.div
              layoutId="tab-indicator"
              className="absolute inset-0 rounded-md bg-[var(--bg-card)]"
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
            />
          )}
          <span className="relative">{tab.label}</span>
          {tab.count !== undefined && tab.count > 0 && (
            <span
              className={cn(
                "relative rounded-full px-1.5 py-0.5 text-xs",
                value === tab.value
                  ? "bg-accent/10 text-accent"
                  : "bg-[var(--bg-tertiary)] text-[var(--text-tertiary)]",
              )}
            >
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
