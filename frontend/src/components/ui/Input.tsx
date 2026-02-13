import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: string;
  error?: string;
  hint?: string;
  icon?: ReactNode;
  size?: "sm" | "md";
  accentColor?: "default" | "cobalt" | "rose" | "emerald";
}

const accentStyles: Record<NonNullable<InputProps["accentColor"]>, string> = {
  default:
    "border-[var(--border-primary)] focus:border-accent focus:ring-accent",
  cobalt: "border-cobalt/30 focus:border-cobalt focus:ring-cobalt",
  rose: "border-rose-500/30 focus:border-rose-500 focus:ring-rose-500",
  emerald:
    "border-emerald-500/30 focus:border-emerald-500 focus:ring-emerald-500",
};

const sizeStyles: Record<NonNullable<InputProps["size"]>, string> = {
  sm: "py-1.5 text-xs",
  md: "py-2 text-sm",
};

const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      hint,
      icon,
      size = "md",
      accentColor = "default",
      id,
      className,
      ...props
    },
    ref,
  ) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, "-");

    return (
      <div>
        {label && (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {icon && (
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]">
              {icon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              "w-full rounded-lg border bg-[var(--bg-primary)] text-[var(--text-primary)]",
              "placeholder:text-[var(--text-tertiary)]",
              "focus:outline-none focus:ring-1",
              accentStyles[accentColor],
              sizeStyles[size],
              icon ? "pl-10 pr-3" : "px-3",
              error && "border-rose-500 focus:border-rose-500 focus:ring-rose-500",
              className,
            )}
            {...props}
          />
        </div>
        {error && (
          <p className="mt-1 text-xs text-rose-500">{error}</p>
        )}
        {hint && !error && (
          <p className="mt-1 text-xs text-[var(--text-tertiary)]">{hint}</p>
        )}
      </div>
    );
  },
);

Input.displayName = "Input";

export default Input;
