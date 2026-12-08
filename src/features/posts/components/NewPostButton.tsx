"use client";

import { useState } from "react";
import { PlusIcon } from "@/components/icons";
import { primaryButtonClass } from "@/components/ui/styles";
import {
  PostComposerModal,
  type PostAccountOption,
} from "./PostComposerModal";

export function NewPostButton({
  accounts,
  label = "New post",
}: {
  accounts: PostAccountOption[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={accounts.length === 0}
        className={primaryButtonClass}
      >
        <PlusIcon className="h-4 w-4" />
        {label}
      </button>

      {open && (
        <PostComposerModal
          open={open}
          onClose={() => setOpen(false)}
          accounts={accounts}
        />
      )}
    </>
  );
}
