"use client";

import { useState } from "react";
import { SignOutDialog } from "./SignOutDialog";
import { SignOutIcon } from "@/components/icons";

export function SignOutButton({
  signOutAction,
  variant = "icon",
}: {
  signOutAction: () => Promise<void>;
  variant?: "icon" | "text";
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Sign out"
          title="Sign out"
          className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-black/5 hover:text-black dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <SignOutIcon className="h-4.5 w-4.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border-[1.5px] border-[var(--line)] bg-white px-4.5 text-sm font-bold text-[var(--ink)] transition-colors hover:border-[var(--ink)] hover:bg-[var(--bg)] dark:border-white/15 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
        >
          <SignOutIcon className="h-4 w-4" />
          Sign out
        </button>
      )}

      <SignOutDialog
        open={open}
        onClose={() => setOpen(false)}
        signOutAction={signOutAction}
      />
    </>
  );
}
