"use client";

import { DotsIcon } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";

export interface LinkInBioRowMenuItem {
  label: string;
  onSelect: () => void;
}

/** Kebab dropdown for Products/Lead magnets rows and cards — styled to the
 *  Link-in-bio design system. */
export function LinkInBioRowMenu({
  items,
  label = "More actions",
}: {
  items: LinkInBioRowMenuItem[];
  label?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[var(--line)] bg-white text-[var(--ink)] transition-colors hover:border-[var(--secondary-border)] hover:bg-[var(--secondary-soft-bg)] hover:text-[var(--secondary)]"
        >
          <DotsIcon className="h-[17px] w-[17px]" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="w-[190px] rounded-[20px] border-[var(--line)] bg-white p-2 text-[var(--ink)] shadow-lg shadow-black/10 dark:border-[var(--line)] dark:bg-white dark:text-[var(--ink)]"
      >
        {items.map((item) => (
          <DropdownMenuItem
            key={item.label}
            onSelect={item.onSelect}
            className="min-h-[44px] rounded-xl px-3.5 text-[15px] font-semibold text-[var(--ink)] focus:bg-[var(--secondary-soft-bg)] dark:focus:bg-[var(--secondary-soft-bg)]"
          >
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
