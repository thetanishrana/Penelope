import { useState, useEffect, useMemo } from "react";
import { Button, Input } from "@/components/ui";

const PRESETS = [
  { label: "1M", months: 1 },
  { label: "3M", months: 3 },
  { label: "6M", months: 6 },
  { label: "1Y", months: 12 },
  { label: "2Y", months: 24 },
];

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getPresetDates(months: number) {
  const end = new Date();
  const start = new Date();
  start.setMonth(start.getMonth() - months);
  return { start: formatDate(start), end: formatDate(end) };
}

function detectActivePreset(startDate: string, endDate: string): string | null {
  for (const p of PRESETS) {
    const { start, end } = getPresetDates(p.months);
    if (startDate === start && endDate === end) return p.label;
  }
  return null;
}

function daysBetween(start: string, end: string): number | null {
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return null;
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
}

interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
}

export default function DateRangePicker({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
}: DateRangePickerProps) {
  const [activePreset, setActivePreset] = useState<string | null>(() =>
    detectActivePreset(startDate, endDate),
  );

  // Clear active preset when user manually edits dates
  useEffect(() => {
    const detected = detectActivePreset(startDate, endDate);
    if (!detected) setActivePreset(null);
  }, [startDate, endDate]);

  function applyPreset(label: string, months: number) {
    const { start, end } = getPresetDates(months);
    onStartDateChange(start);
    onEndDateChange(end);
    setActivePreset(label);
  }

  const rangeDays = useMemo(() => daysBetween(startDate, endDate), [startDate, endDate]);

  return (
    <div className="space-y-3">
      {/* Quick presets */}
      <div className="flex gap-1.5">
        {PRESETS.map((p) => (
          <Button
            key={p.label}
            variant={activePreset === p.label ? "primary" : "secondary"}
            size="sm"
            onClick={() => applyPreset(p.label, p.months)}
            className="px-2.5 py-1 text-[11px]"
          >
            {p.label}
          </Button>
        ))}
      </div>

      {/* Date inputs */}
      <div className="grid grid-cols-2 gap-3">
        <Input
          type="date"
          size="sm"
          value={startDate}
          onChange={(e) => onStartDateChange(e.target.value)}
        />
        <Input
          type="date"
          size="sm"
          value={endDate}
          onChange={(e) => onEndDateChange(e.target.value)}
        />
      </div>

      {/* Range label */}
      {rangeDays !== null && rangeDays > 0 && (
        <p className="text-[11px] text-[var(--text-tertiary)]">~{rangeDays} days</p>
      )}
    </div>
  );
}
