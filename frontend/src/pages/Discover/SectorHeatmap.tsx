import { motion } from "framer-motion";
import { useSectorSummary } from "@/api/endpoints";
import { useFilterStore } from "@/stores/filterStore";
import { cn } from "@/lib/utils";

const ALL_SECTORS = [
  "Communication Services",
  "Consumer Discretionary",
  "Consumer Staples",
  "Energy",
  "Financials",
  "Health Care",
  "Industrials",
  "Information Technology",
  "Materials",
  "Real Estate",
  "Utilities",
];

// Shorter labels for the heatmap cells
const SECTOR_SHORT_LABELS: Record<string, string> = {
  "Communication Services": "Comm Svcs",
  "Consumer Discretionary": "Cons Disc",
  "Consumer Staples": "Cons Stpl",
  Energy: "Energy",
  Financials: "Financials",
  "Health Care": "Health",
  Industrials: "Industrials",
  "Information Technology": "Info Tech",
  Materials: "Materials",
  "Real Estate": "Real Est",
  Utilities: "Utilities",
};

function getIntensityClass(count: number, maxCount: number): string {
  if (maxCount === 0) return "bg-emerald-500/5";
  const ratio = count / maxCount;
  if (ratio >= 0.8) return "bg-emerald-500/40";
  if (ratio >= 0.6) return "bg-emerald-500/30";
  if (ratio >= 0.4) return "bg-emerald-500/20";
  if (ratio >= 0.2) return "bg-emerald-500/15";
  if (count > 0) return "bg-emerald-500/10";
  return "bg-[var(--bg-tertiary)]";
}

export default function SectorHeatmap() {
  const { data: sectorData, isLoading } = useSectorSummary();
  const { sector: activeSector, setFilter } = useFilterStore();

  if (isLoading) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Sector Heatmap
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-lg bg-[var(--bg-tertiary)]"
            />
          ))}
        </div>
      </div>
    );
  }

  // Build a map from sector name to count
  const countMap = new Map<string, number>();
  sectorData?.forEach((s) => {
    countMap.set(s.sector, s.count);
  });

  const maxCount = Math.max(...(sectorData?.map((s) => s.count) ?? [0]));

  function handleSectorClick(sector: string) {
    if (activeSector === sector) {
      setFilter("sector", "");
    } else {
      setFilter("sector", sector);
    }
  }

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
        Sector Heatmap
      </h3>
      <div className="grid grid-cols-2 gap-2">
        {ALL_SECTORS.map((sector) => {
          const count = countMap.get(sector) ?? 0;
          const isActive = activeSector === sector;

          return (
            <motion.button
              key={sector}
              onClick={() => handleSectorClick(sector)}
              whileHover={{ scale: 1.03 }}
              transition={{ type: "spring", stiffness: 400, damping: 25 }}
              className={cn(
                "flex flex-col items-center justify-center rounded-lg p-2.5 text-center transition-all",
                getIntensityClass(count, maxCount),
                isActive && "ring-2 ring-accent ring-offset-1 ring-offset-[var(--bg-card)]",
                "hover:opacity-80",
              )}
            >
              <span className="text-xs font-medium text-[var(--text-primary)]">
                {SECTOR_SHORT_LABELS[sector] ?? sector}
              </span>
              <span className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {count} setup{count !== 1 ? "s" : ""}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
