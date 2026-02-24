import { type ReactNode } from "react";
import { m } from "framer-motion";
import { cn } from "@/lib/utils";

interface SettingsCardProps {
  id: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
  danger?: boolean;
}

export default function SettingsCard({
  id,
  title,
  icon,
  children,
  className,
  danger,
}: SettingsCardProps) {
  return (
    <m.section
      id={id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      whileHover={{ y: -1 }}
      className={cn(
        "rounded-xl border bg-[var(--bg-card)] p-6",
        danger
          ? "border-rose-500/20"
          : "border-[var(--border-primary)]",
        className,
      )}
    >
      <div className="mb-5 flex items-center gap-3">
        <div
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg",
            danger ? "bg-rose-500/10 text-rose-500" : "bg-accent/10 text-accent",
          )}
        >
          {icon}
        </div>
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
      </div>
      {children}
    </m.section>
  );
}
