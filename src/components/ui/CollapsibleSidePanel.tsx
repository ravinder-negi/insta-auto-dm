"use client";

import { useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/icons";

interface CollapsibleSidePanelProps {
  panel: ReactNode;
  children: ReactNode;
  width?: number;
  defaultOpen?: boolean;
  openLabel?: string;
  closeLabel?: string;
}

/**
 * Two-column layout with a sticky, independently scrollable left panel and a
 * manual toggle button on desktop (`lg+`). Keeps the panel mounted when
 * collapsed so internal state (search input, scroll position) is preserved.
 */
export function CollapsibleSidePanel({
  panel,
  children,
  width = 420,
  defaultOpen = true,
  openLabel = "Show panel",
  closeLabel = "Hide panel",
}: CollapsibleSidePanelProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-0">
      <div
        aria-hidden={!open}
        style={{ ["--panel-width" as string]: `${width}px` }}
        className={`min-w-0 transition-[width,margin,opacity] duration-300 ease-in-out lg:sticky lg:top-0 lg:shrink-0 lg:self-start ${
          open
            ? "w-full lg:visible lg:mr-6 lg:max-h-[calc(100dvh-2.5rem)] lg:w-[var(--panel-width)] lg:overflow-y-auto lg:pr-2 lg:pb-1 lg:opacity-100 thin-scrollbar"
            : "w-full lg:invisible lg:pointer-events-none lg:mr-0 lg:max-h-0 lg:w-0 lg:overflow-hidden lg:opacity-0"
        }`}
      >
        <div className="lg:w-[calc(var(--panel-width)-0.5rem)]">{panel}</div>
      </div>

      <div className="relative min-w-0 flex-1">
        <div className="pointer-events-none sticky top-4 z-20 hidden h-0 lg:block">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-label={open ? closeLabel : openLabel}
            title={open ? closeLabel : openLabel}
            className="pointer-events-auto relative -left-4 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--line)] bg-white text-[var(--muted)] shadow-sm transition-colors hover:border-[var(--primary)] hover:text-[var(--ink)]"
          >
            <ChevronDownIcon
              className={`h-4 w-4 transition-transform duration-200 ${
                open ? "rotate-90" : "-rotate-90"
              }`}
            />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
