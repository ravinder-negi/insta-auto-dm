"use client";

import type { ComponentProps } from "react";
import { DayPicker } from "react-day-picker";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/icons";
import { cn } from "@/lib/utils/cn";

export type CalendarProps = ComponentProps<typeof DayPicker>;

/** Styled DayPicker calendar matching the dashboard light/dark design tokens. */
export function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-2.5", className)}
      classNames={{
        months: "flex flex-col gap-3 sm:flex-row",
        month: "flex flex-col gap-3",
        month_caption: "relative flex h-8 items-center justify-center",
        caption_label: "text-sm font-semibold text-zinc-900 dark:text-zinc-100",
        nav: "flex items-center gap-1",
        button_previous:
          "absolute left-0 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-black/10 bg-white text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-white/12 dark:bg-white/5 dark:text-zinc-300 dark:hover:bg-white/10",
        button_next:
          "absolute right-0 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-black/10 bg-white text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-white/12 dark:bg-white/5 dark:text-zinc-300 dark:hover:bg-white/10",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday:
          "w-9 text-center text-[11px] font-semibold uppercase text-zinc-400 dark:text-zinc-500",
        week: "mt-1 flex w-full",
        day: "relative h-9 w-9 p-0 text-center text-sm",
        day_button:
          "flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg font-medium text-zinc-900 transition-colors hover:bg-zinc-100 focus:outline-none dark:text-zinc-100 dark:hover:bg-white/10",
        selected:
          "[&>button]:bg-brand-600 [&>button]:text-white [&>button]:hover:bg-brand-600 dark:[&>button]:bg-brand-500",
        today:
          "[&>button]:border [&>button]:border-brand-500/50 [&>button]:font-bold",
        outside: "[&>button]:text-zinc-300 dark:[&>button]:text-zinc-600",
        disabled:
          "[&>button]:cursor-not-allowed [&>button]:opacity-35 [&>button]:hover:bg-transparent",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <ArrowLeftIcon className="h-3.5 w-3.5" />
          ) : (
            <ArrowRightIcon className="h-3.5 w-3.5" />
          ),
      }}
      {...props}
    />
  );
}
