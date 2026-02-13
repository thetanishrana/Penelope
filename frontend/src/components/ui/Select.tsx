import { forwardRef, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  label?: string;
  options: SelectOption[];
  size?: "sm" | "md";
}

const sizeStyles: Record<NonNullable<SelectProps["size"]>, string> = {
  sm: "py-1.5 text-xs",
  md: "py-2 text-sm",
};

const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, options, size = "md", id, className, ...props }, ref) => {
    const selectId = id || label?.toLowerCase().replace(/\s+/g, "-");

    return (
      <div>
        {label && (
          <label
            htmlFor={selectId}
            className="mb-2 block text-sm font-medium text-[var(--text-primary)]"
          >
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          className={cn(
            "w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 text-[var(--text-primary)]",
            "focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent",
            sizeStyles[size],
            className,
          )}
          {...props}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    );
  },
);

Select.displayName = "Select";

export default Select;
