import { m } from "framer-motion";
import { cn } from "../../lib/utils";

/* ─── Types ─── */

export type SkeletonVariant = "card" | "row" | "chart" | "text";

export interface LoadingSkeletonProps {
  variant?: SkeletonVariant;
  /** Number of skeleton items to render (for row/text variants) */
  count?: number;
  className?: string;
}

/* ─── Base shimmer block ─── */

function ShimmerBlock({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={cn(
        "skeleton-shimmer rounded-md",
        className
      )}
      style={style}
    />
  );
}

/* ─── Card Skeleton ─── */

function CardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-lg border border-[var(--border-primary)] p-4 space-y-4",
        className
      )}
    >
      {/* Header row */}
      <div className="flex items-center gap-3">
        <ShimmerBlock className="h-10 w-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <ShimmerBlock className="h-4 w-3/5" />
          <ShimmerBlock className="h-3 w-2/5" />
        </div>
      </div>

      {/* Body lines */}
      <div className="space-y-2">
        <ShimmerBlock className="h-3 w-full" />
        <ShimmerBlock className="h-3 w-4/5" />
        <ShimmerBlock className="h-3 w-3/5" />
      </div>

      {/* Footer row */}
      <div className="flex items-center gap-2 pt-2">
        <ShimmerBlock className="h-6 w-16 rounded-full" />
        <ShimmerBlock className="h-6 w-20 rounded-full" />
      </div>
    </div>
  );
}

/* ─── Row Skeleton ─── */

function RowSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center gap-4 py-2 px-4 border-b border-[var(--border-primary)]",
        className
      )}
    >
      <ShimmerBlock className="h-8 w-8 rounded" />
      <div className="flex-1 space-y-1.5">
        <ShimmerBlock className="h-4 w-1/3" />
        <ShimmerBlock className="h-3 w-1/5" />
      </div>
      <ShimmerBlock className="h-5 w-16" />
      <ShimmerBlock className="h-5 w-12" />
    </div>
  );
}

/* ─── Chart Skeleton ─── */

const CHART_SKELETON_HEIGHTS = Array.from({ length: 40 }, (_, i) =>
  20 + Math.sin(i * 0.4) * 30 + (((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1) * 40,
);

function ChartSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-lg border border-[var(--border-primary)] p-4 space-y-3",
        className
      )}
    >
      {/* Chart header */}
      <div className="flex items-center justify-between">
        <ShimmerBlock className="h-5 w-24" />
        <div className="flex gap-2">
          <ShimmerBlock className="h-6 w-10 rounded" />
          <ShimmerBlock className="h-6 w-10 rounded" />
          <ShimmerBlock className="h-6 w-10 rounded" />
        </div>
      </div>

      {/* Chart area with simulated bar shapes */}
      <div className="relative h-64 flex items-end gap-px">
        {CHART_SKELETON_HEIGHTS.map((h, i) => (
          <ShimmerBlock
            key={i}
            className="flex-1"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>

      {/* Time axis */}
      <div className="flex justify-between pt-1">
        <ShimmerBlock className="h-3 w-12" />
        <ShimmerBlock className="h-3 w-12" />
        <ShimmerBlock className="h-3 w-12" />
        <ShimmerBlock className="h-3 w-12" />
      </div>
    </div>
  );
}

/* ─── Text Skeleton ─── */

function TextSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-2.5", className)}>
      <ShimmerBlock className="h-4 w-full" />
      <ShimmerBlock className="h-4 w-5/6" />
      <ShimmerBlock className="h-4 w-4/6" />
    </div>
  );
}

/* ─── Main Component ─── */

export default function LoadingSkeleton({
  variant = "card",
  count = 1,
  className,
}: LoadingSkeletonProps) {
  const SkeletonComponent = {
    card: CardSkeleton,
    row: RowSkeleton,
    chart: ChartSkeleton,
    text: TextSkeleton,
  }[variant];

  if (count <= 1) {
    return <SkeletonComponent className={className} />;
  }

  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <m.div
          key={i}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: i * 0.1, duration: 0.3 }}
        >
          <SkeletonComponent className={className} />
        </m.div>
      ))}
    </div>
  );
}
