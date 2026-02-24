import { useRef, useEffect, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useInView } from "@/hooks/useInView";
import { useReducedMotion } from "@/hooks/useReducedMotion";

interface SparklineProps {
  data: number[];
  width?: number;
  height?: number;
  className?: string;
}

export default function Sparkline({
  data,
  width = 80,
  height = 32,
  className,
}: SparklineProps) {
  const { ref: containerRef, inView } = useInView<HTMLDivElement>();
  const polylineRef = useRef<SVGPolylineElement>(null);
  const reducedMotion = useReducedMotion();

  const { points, color, gradientId, length } = useMemo(() => {
    if (data.length < 2) return { points: "", color: "var(--text-tertiary)", gradientId: "", length: 0 };

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const padding = 2;
    const innerW = width - padding * 2;
    const innerH = height - padding * 2;

    const pts = data
      .map((v, i) => {
        const x = padding + (i / (data.length - 1)) * innerW;
        const y = padding + innerH - ((v - min) / range) * innerH;
        return `${x},${y}`;
      })
      .join(" ");

    const first = data[0]!;
    const last = data[data.length - 1]!;
    const trending = last > first;
    const flat = last === first;
    const c = flat
      ? "var(--text-tertiary)"
      : trending
        ? "var(--color-market-green)"
        : "var(--color-market-red)";

    // Approximate polyline length for stroke-dasharray animation
    let len = 0;
    for (let i = 1; i < data.length; i++) {
      const x1 = padding + ((i - 1) / (data.length - 1)) * innerW;
      const y1 = padding + innerH - ((data[i - 1]! - min) / range) * innerH;
      const x2 = padding + (i / (data.length - 1)) * innerW;
      const y2 = padding + innerH - ((data[i]! - min) / range) * innerH;
      len += Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
    }

    const id = `sparkline-grad-${Math.random().toString(36).slice(2, 8)}`;
    return { points: pts, color: c, gradientId: id, length: Math.ceil(len) };
  }, [data, width, height]);

  useEffect(() => {
    if (!polylineRef.current || reducedMotion || !inView) return;
    const el = polylineRef.current;
    el.style.setProperty("--sparkline-length", String(length));
  }, [inView, length, reducedMotion]);

  if (data.length < 2) return null;

  // Build the area fill polygon points (line + bottom edge)
  const areaPoints = `${points} ${width - 2},${height - 2} 2,${height - 2}`;

  return (
    <div ref={containerRef} className={cn("inline-flex shrink-0", className)}>
      {inView && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.15} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <polygon
            points={areaPoints}
            fill={`url(#${gradientId})`}
          />
          <polyline
            ref={polylineRef}
            points={points}
            stroke={color}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            className={!reducedMotion ? "sparkline-animate" : undefined}
          />
        </svg>
      )}
    </div>
  );
}
