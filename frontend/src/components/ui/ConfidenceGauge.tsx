import { cn } from "../../lib/utils";

/* ─── Types ─── */

export interface ConfidenceGaugeProps {
  score: number;
  size?: number;
  className?: string;
}

/* ─── Helpers ─── */

function getGaugeColor(score: number): string {
  if (score >= 70) return "#10b981"; // emerald
  if (score >= 50) return "#f59e0b"; // amber
  return "#f43f5e"; // rose
}

function getGaugeTextColor(score: number): string {
  if (score >= 70) return "text-emerald-500";
  if (score >= 50) return "text-amber-500";
  return "text-rose-500";
}

/* ─── Component ─── */

export default function ConfidenceGauge({
  score,
  size = 48,
  className,
}: ConfidenceGaugeProps) {
  // Clamp score between 0 and 100
  const clampedScore = Math.max(0, Math.min(100, score));

  // SVG circle geometry
  const strokeWidth = size * 0.1;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clampedScore / 100) * circumference;

  // Font size scales with gauge size
  const fontSize = size * 0.28;
  const color = getGaugeColor(clampedScore);

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="meter"
      aria-valuenow={clampedScore}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Confidence: ${clampedScore}%`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-[var(--border-secondary)]"
        />

        {/* Filled arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: "stroke-dashoffset 0.6s ease-out, stroke 0.3s ease",
          }}
        />
      </svg>

      {/* Score label in center */}
      <span
        className={cn(
          "absolute font-bold font-data",
          getGaugeTextColor(clampedScore)
        )}
        style={{ fontSize }}
      >
        {Math.round(clampedScore)}
      </span>
    </div>
  );
}
