import { type ReactNode } from "react";
import { cn } from "@/lib/utils";
import AnimatedNumber from "./AnimatedNumber";

export interface StatCardProps {
  label: string;
  value: string | number;
  icon?: ReactNode;
  iconBg?: string;
  iconColor?: string;
  valueColor?: string;
  animatedValue?: number;
  formatValue?: (n: number) => string;
}

export default function StatCard({
  label,
  value,
  icon,
  iconBg = "bg-[var(--bg-tertiary)]",
  iconColor,
  valueColor = "text-[var(--text-primary)]",
  animatedValue,
  formatValue,
}: StatCardProps) {
  return (
    <div className="flex items-center gap-3">
      {icon && (
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
            iconBg,
          )}
        >
          <span className={cn("h-5 w-5", iconColor)}>{icon}</span>
        </div>
      )}
      <div>
        <p className="text-xs text-[var(--text-secondary)]">{label}</p>
        <p className={cn("font-data text-lg font-bold", valueColor)}>
          {animatedValue !== undefined ? (
            <AnimatedNumber
              value={animatedValue}
              format={formatValue}
            />
          ) : (
            value
          )}
        </p>
      </div>
    </div>
  );
}
