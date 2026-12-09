"use client";

import { useState } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { CalendarIcon, ClockIcon } from "@/components/icons";
import { Calendar } from "@/components/ui/Calendar";
import { cn } from "@/lib/utils/cn";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseLocalDateTime(value: string): { date: Date | undefined; time: string } {
  if (!value) return { date: undefined, time: "09:00" };
  const [datePart, timePart] = value.split("T");
  if (!datePart) return { date: undefined, time: "09:00" };
  const [y, m, d] = datePart.split("-").map(Number);
  if (!y || !m || !d) return { date: undefined, time: "09:00" };
  const parsed = new Date(y, m - 1, d);
  if (Number.isNaN(parsed.getTime())) return { date: undefined, time: "09:00" };
  return {
    date: parsed,
    time: timePart && /^\d{2}:\d{2}/.test(timePart) ? timePart.slice(0, 5) : "09:00",
  };
}

function formatLocalDateTimeValue(date: Date, time: string): string {
  const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : "09:00";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${safeTime}`;
}

function formatDisplay(date: Date | undefined, time: string): string | null {
  if (!date) return null;
  const [hh, mm] = time.split(":").map(Number);
  const full = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hh || 0, mm || 0);
  return full.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export interface DateTimePickerProps {
  /** Local datetime string (`YYYY-MM-DDTHH:mm`). */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minDate?: Date;
  id?: string;
  className?: string;
}

/** Popover Calendar + time input for scheduling flows. */
export function DateTimePicker({
  value,
  onChange,
  placeholder = "Pick date & time",
  minDate,
  id,
  className,
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false);
  const { date, time } = parseLocalDateTime(value);
  const display = formatDisplay(date, time);

  function handleDateSelect(nextDate: Date | undefined) {
    if (!nextDate) return;
    onChange(formatLocalDateTimeValue(nextDate, time));
  }

  function handleTimeChange(nextTime: string) {
    const baseDate = date ?? minDate ?? new Date();
    onChange(formatLocalDateTimeValue(baseDate, nextTime));
  }

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          id={id}
          type="button"
          className={cn(
            "flex w-full items-center gap-2.5 rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-left text-sm text-zinc-900 outline-none transition-all duration-200 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 dark:border-white/12 dark:bg-white/5 dark:text-zinc-100 dark:focus:border-brand-400/70",
            !display && "text-zinc-400 dark:text-zinc-500",
            className
          )}
        >
          <CalendarIcon className="h-4 w-4 shrink-0 text-zinc-400" />
          <span className="truncate">{display ?? placeholder}</span>
        </button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          className="z-[60] w-auto rounded-2xl border border-black/10 bg-white p-2 shadow-xl shadow-black/15 outline-none dark:border-white/12 dark:bg-zinc-900"
        >
          <Calendar
            mode="single"
            selected={date}
            onSelect={handleDateSelect}
            disabled={
              minDate
                ? {
                    before: new Date(
                      minDate.getFullYear(),
                      minDate.getMonth(),
                      minDate.getDate()
                    ),
                  }
                : undefined
            }
          />

          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-black/8 px-2.5 pt-3.5 pb-1.5 dark:border-white/10">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              <ClockIcon className="h-3.5 w-3.5" />
              Time
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => handleTimeChange(e.target.value)}
              className="rounded-lg border border-black/10 bg-white px-2.5 py-1 text-sm font-medium text-zinc-900 outline-none focus:border-brand-400 dark:border-white/12 dark:bg-white/5 dark:text-zinc-100"
            />
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
