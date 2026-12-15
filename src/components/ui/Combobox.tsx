"use client";

import { useId, useState } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { CheckIcon, ChevronDownIcon, SearchIcon } from "@/components/icons";
import { cn } from "@/lib/utils/cn";

export interface ComboboxOption {
  value: string;
  label: string;
  keywords?: string[];
  disabled?: boolean;
}

export interface ComboboxProps {
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  name?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Searchable single-select Combobox built on Radix Popover + cmdk.
 * Pass `name` to emit a hidden input for native `<form action={...}>` submission.
 */
export function Combobox({
  options,
  value,
  onChange,
  name,
  placeholder = "Select an option...",
  searchPlaceholder = "Search...",
  emptyText = "No results found.",
  disabled = false,
  className,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const listboxId = useId();
  const selected = options.find((option) => option.value === value);

  return (
    <>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
        <PopoverPrimitive.Trigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            disabled={disabled}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-left text-sm text-zinc-900 outline-none transition-all duration-200 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/12 dark:bg-white/5 dark:text-zinc-100 dark:focus:border-brand-400/70",
              !selected && "text-zinc-400 dark:text-zinc-500",
              className
            )}
          >
            <span className="truncate">{selected ? selected.label : placeholder}</span>
            <ChevronDownIcon className="h-4 w-4 shrink-0 text-zinc-400" />
          </button>
        </PopoverPrimitive.Trigger>

        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            align="start"
            sideOffset={6}
            className="z-50 w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-xl border border-black/10 bg-white p-1.5 text-zinc-900 shadow-lg shadow-black/10 outline-none dark:border-white/12 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <Command className="flex flex-col">
              <div className="flex items-center gap-2 border-b border-black/8 px-2.5 pb-1.5 dark:border-white/10">
                <SearchIcon className="h-4 w-4 shrink-0 text-zinc-400" />
                <Command.Input
                  placeholder={searchPlaceholder}
                  className="w-full bg-transparent py-1.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>

              <Command.List id={listboxId} className="mt-1 max-h-60 overflow-y-auto">
                <Command.Empty className="px-3 py-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  {emptyText}
                </Command.Empty>
                {options.map((option) => {
                  const isSelected = option.value === value;
                  return (
                    <Command.Item
                      key={option.value}
                      value={option.label}
                      keywords={option.keywords}
                      disabled={option.disabled}
                      onSelect={() => {
                        onChange(option.value);
                        setOpen(false);
                      }}
                      className="relative flex cursor-pointer select-none items-center rounded-lg py-2 pr-2.5 pl-8 text-sm font-medium outline-none transition-colors data-[selected=true]:bg-zinc-100 data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 dark:data-[selected=true]:bg-white/10"
                    >
                      <span className="absolute left-2.5 flex h-4 w-4 items-center justify-center">
                        {isSelected ? (
                          <CheckIcon className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                        ) : null}
                      </span>
                      <span className="truncate">{option.label}</span>
                    </Command.Item>
                  );
                })}
              </Command.List>
            </Command>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    </>
  );
}
