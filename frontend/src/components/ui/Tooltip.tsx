import { type ReactNode, useState, useRef, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface TooltipProps {
  content: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  interactive?: boolean;
  trigger?: "hover" | "click";
  className?: string;
  children: ReactNode;
}

const sideStyles: Record<NonNullable<TooltipProps["side"]>, string> = {
  top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
  bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
  left: "right-full top-1/2 -translate-y-1/2 mr-2",
  right: "left-full top-1/2 -translate-y-1/2 ml-2",
};

export default function Tooltip({
  content,
  side = "top",
  interactive = false,
  trigger = "hover",
  className,
  children,
}: TooltipProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const isStringContent = typeof content === "string";

  // Close on outside click for click-triggered tooltips
  useEffect(() => {
    if (trigger !== "click" || !open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [trigger, open]);

  const isClick = trigger === "click";

  return (
    <span
      ref={ref}
      className={cn("relative inline-flex", className)}
      {...(!isClick && {
        onMouseEnter: () => setOpen(true),
        onMouseLeave: () => setOpen(false),
      })}
    >
      <span
        {...(isClick && {
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            setOpen((v) => !v);
          },
        })}
      >
        {children}
      </span>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className={cn(
              "absolute z-50 rounded-lg px-3.5 py-2.5 text-xs",
              "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-secondary)]",
              "shadow-lg shadow-black/30",
              interactive || isClick ? "pointer-events-auto" : "pointer-events-none",
              isStringContent ? "whitespace-nowrap" : "w-64",
              sideStyles[side],
            )}
          >
            {content}
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}
