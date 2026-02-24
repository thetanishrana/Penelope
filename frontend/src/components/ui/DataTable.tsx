import { type ReactNode } from "react";
import { m } from "framer-motion";
import { ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  sortable?: boolean;
  align?: "left" | "right" | "center";
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  rowKey?: (row: T, index: number) => string;
  sortField?: string;
  sortDir?: "asc" | "desc";
  onSort?: (field: string) => void;
  loading?: boolean;
  emptyState?: ReactNode;
}

const alignStyles: Record<string, string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

export default function DataTable<T>(props: DataTableProps<T>) {
  const { columns, data, rowKey, sortField, sortDir, onSort, loading, emptyState } = props;
  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-12 skeleton-shimmer rounded-lg"
          />
        ))}
      </div>
    );
  }

  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[var(--border-primary)]">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn(
                  "px-4 py-3 font-medium text-[var(--text-secondary)]",
                  alignStyles[col.align ?? "left"],
                  col.sortable &&
                    "cursor-pointer select-none hover:text-[var(--text-primary)]",
                )}
                onClick={
                  col.sortable && onSort
                    ? () => onSort(col.key)
                    : undefined
                }
              >
                <div
                  className={cn(
                    "flex items-center gap-1",
                    col.align === "right" && "justify-end",
                    col.align === "center" && "justify-center",
                  )}
                >
                  {col.header}
                  {col.sortable && col.key === sortField && (
                    <m.span
                      animate={{ rotate: sortDir === "desc" ? 180 : 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <ChevronUp className="h-3 w-3" />
                    </m.span>
                  )}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx) => (
            <tr
              key={rowKey ? rowKey(row, idx) : idx}
              className="border-b border-[var(--border-primary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:shadow-[inset_2px_0_0_var(--color-accent)] last:border-0"
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={cn(
                    "px-4 py-3",
                    alignStyles[col.align ?? "left"],
                  )}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
