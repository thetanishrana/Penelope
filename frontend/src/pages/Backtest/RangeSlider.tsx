import { motion, AnimatePresence } from "framer-motion";
import { InfoTip } from "@/components/ui";

interface RangeSliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  formatValue?: (value: number) => string;
  glossaryTerm?: string;
}

export default function RangeSlider({
  label,
  value,
  onChange,
  min,
  max,
  step,
  formatValue,
  glossaryTerm,
}: RangeSliderProps) {
  const percent = ((value - min) / (max - min)) * 100;
  const displayValue = formatValue ? formatValue(value) : String(value);
  const minLabel = formatValue ? formatValue(min) : String(min);
  const maxLabel = formatValue ? formatValue(max) : String(max);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          {label}
          {glossaryTerm && <InfoTip term={glossaryTerm} />}
        </span>
        <AnimatePresence mode="wait">
          <motion.span
            key={displayValue}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
            className="font-data text-xs font-semibold text-[var(--text-primary)]"
          >
            {displayValue}
          </motion.span>
        </AnimatePresence>
      </div>
      <div className="relative flex h-5 items-center">
        {/* Track background */}
        <div className="absolute inset-x-0 h-1.5 rounded-full bg-[var(--bg-tertiary)]" />
        {/* Filled track */}
        <div
          className="absolute left-0 h-1.5 rounded-full bg-accent shadow-[0_0_6px_rgba(37,99,235,0.3)]"
          style={{ width: `${percent}%` }}
        />
        {/* Thumb */}
        <div
          className="absolute h-4 w-4 rounded-full border-2 border-[var(--bg-primary)] bg-accent shadow-md transition-transform hover:scale-110"
          style={{ left: `clamp(0px, calc(${percent}% - 8px), calc(100% - 16px))` }}
        />
        {/* Invisible native input for accessibility + drag */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </div>
      {/* Min/max tick labels */}
      <div className="mt-1 flex justify-between">
        <span className="text-[10px] text-[var(--text-tertiary)]">{minLabel}</span>
        <span className="text-[10px] text-[var(--text-tertiary)]">{maxLabel}</span>
      </div>
    </div>
  );
}
