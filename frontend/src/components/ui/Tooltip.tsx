import { type ReactNode, useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";

export interface TooltipProps {
  content: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  interactive?: boolean;
  trigger?: "hover" | "click";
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
  children,
}: TooltipProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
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
    <div
      ref={ref}
      className="relative inline-flex"
      {...(!isClick && {
        onMouseEnter: () => setOpen(true),
        onMouseLeave: () => setOpen(false),
      })}
    >
      <div
        {...(isClick && {
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            setOpen((v) => !v);
          },
        })}
      >
        {children}
      </div>
      {open && (
        <div
          className={cn(
            "absolute z-50 rounded-lg px-3.5 py-2.5 text-xs",
            "bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-secondary)]",
            "shadow-lg shadow-black/30",
            "animate-in fade-in duration-150",
            interactive || isClick ? "pointer-events-auto" : "pointer-events-none",
            isStringContent ? "whitespace-nowrap" : "w-64",
            sideStyles[side],
          )}
        >
          {content}
        </div>
      )}
    </div>
  );
}
