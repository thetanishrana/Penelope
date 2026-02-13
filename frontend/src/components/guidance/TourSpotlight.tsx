import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { panelVariants, overlayVariants } from "@/components/motion";
import { Button } from "@/components/ui";
import type { TourStep } from "@/lib/tourSteps";

interface TourSpotlightProps {
  step: TourStep;
  stepIndex: number;
  totalSteps: number;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PADDING = 8;

export default function TourSpotlight({
  step,
  stepIndex,
  totalSteps,
  onNext,
  onPrev,
  onSkip,
}: TourSpotlightProps) {
  const [targetRect, setTargetRect] = useState<Rect | null>(null);

  const measure = useCallback(() => {
    const el = document.querySelector(step.targetSelector);
    if (!el) return;
    const r = el.getBoundingClientRect();
    setTargetRect({
      top: r.top - PADDING,
      left: r.left - PADDING,
      width: r.width + PADDING * 2,
      height: r.height + PADDING * 2,
    });
  }, [step.targetSelector]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [measure]);

  // Escape key to skip
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onSkip();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onSkip]);

  const isLast = stepIndex === totalSteps - 1;

  // Popover positioning: place below the target, centered horizontally
  const popoverStyle: React.CSSProperties = targetRect
    ? {
        position: "fixed",
        top: targetRect.top + targetRect.height + 12,
        left: Math.max(
          16,
          Math.min(
            targetRect.left + targetRect.width / 2 - 160,
            window.innerWidth - 336,
          ),
        ),
        width: 320,
        zIndex: 10001,
      }
    : { position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 320, zIndex: 10001 };

  // If popover would go below viewport, place above the target instead
  if (targetRect && targetRect.top + targetRect.height + 12 + 200 > window.innerHeight) {
    popoverStyle.top = Math.max(16, targetRect.top - 200 - 12);
  }

  return (
    <AnimatePresence>
      {/* SVG Overlay with cutout */}
      <motion.div
        key="spotlight-overlay"
        variants={overlayVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="fixed inset-0 z-[10000]"
        style={{ pointerEvents: "auto" }}
      >
        <svg className="h-full w-full" style={{ position: "absolute", inset: 0 }}>
          <defs>
            <mask id="tour-mask">
              <rect x="0" y="0" width="100%" height="100%" fill="white" />
              {targetRect && (
                <rect
                  x={targetRect.left}
                  y={targetRect.top}
                  width={targetRect.width}
                  height={targetRect.height}
                  rx="8"
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="rgba(0,0,0,0.6)"
            mask="url(#tour-mask)"
          />
        </svg>

        {/* Popover card */}
        <motion.div
          key={`popover-${stepIndex}`}
          variants={panelVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          style={popoverStyle}
          className="rounded-lg border border-[var(--border-secondary)] bg-[var(--bg-card)] p-5 shadow-xl"
        >
          {/* Step counter */}
          <p className="mb-1 text-xs font-medium text-accent">
            Step {stepIndex + 1} of {totalSteps}
          </p>

          {/* Title */}
          <h3 className="mb-2 text-base font-bold text-[var(--text-primary)]">
            {step.title}
          </h3>

          {/* Description */}
          <p className="mb-4 text-sm leading-relaxed text-[var(--text-secondary)]">
            {step.description}
          </p>

          {/* Buttons */}
          <div className="flex items-center justify-between">
            <button
              onClick={onSkip}
              className="text-xs font-medium text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Skip tour
            </button>
            <div className="flex gap-2">
              {stepIndex > 0 && (
                <Button variant="ghost" size="sm" onClick={onPrev}>
                  Back
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={onNext}>
                {isLast ? "Finish" : "Next"}
              </Button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
