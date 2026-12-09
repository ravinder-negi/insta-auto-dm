"use client";

import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";

const EMPTY_VALUE_SENTINEL = "__empty__";

/** A Radix Select styled as a pill with a leading icon — used across the
 *  analytics/executions filters (literal brand hex, matching the Products/Links
 *  filter toolbar). */
export function PillSelect({
  value,
  onChange,
  icon,
  ariaLabel,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  icon: ReactNode;
  ariaLabel: string;
  children: ReactNode;
}) {
  const options = Children.toArray(children)
    .filter((child): child is ReactElement<{ value?: string; children?: ReactNode }> =>
      isValidElement(child) && child.type === "option"
    )
    .map((child) => ({
      value: String(child.props.value ?? ""),
      label: child.props.children,
    }));

  const normalizedValue = value === "" ? EMPTY_VALUE_SENTINEL : value;

  return (
    <Select
      value={normalizedValue}
      onValueChange={(next) => onChange(next === EMPTY_VALUE_SENTINEL ? "" : next)}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        className="relative min-h-[46px] w-auto min-w-[140px] rounded-full border-[1.5px] border-[var(--line)] bg-white py-0 pr-4 pl-10 text-sm font-semibold text-[var(--ink)] focus:border-[var(--primary)] focus:ring-0 dark:border-[var(--line)] dark:bg-white dark:text-[var(--ink)]"
      >
        <span className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--muted)]">
          {icon}
        </span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem
            key={opt.value || EMPTY_VALUE_SENTINEL}
            value={opt.value === "" ? EMPTY_VALUE_SENTINEL : opt.value}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
