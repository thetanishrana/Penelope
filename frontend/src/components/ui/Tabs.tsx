import { motion } from "framer-motion";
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
  return (
    <div className="flex gap-1 rounded-lg bg-[var(--bg-secondary)] p-1">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            "relative flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium transition-colors",
            value === tab.value
              ? "text-[var(--text-primary)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
          )}
        >
          {value === tab.value && (
            <motion.div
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
