"use client";

import { PlusIcon, TrashIcon } from "@/components/icons";
import { LinkInBioPicker, shouldReplaceButtonLabel } from "@/components/ui/LinkInBioPicker";
import { fieldClass } from "@/components/ui/controls";
import { BUTTON_LABEL_MAX_LENGTH, MAX_BUTTONS } from "@/features/automation/constants";
import type { LinkInBioOptions } from "@/types";

export interface AutomationButtonValue {
  label: string;
  url: string;
}

/** Editable list of up to 3 DM link buttons with Link-in-Bio picker support. */
export function ButtonListEditor({
  buttons,
  onChange,
  linkInBio,
  showHeader = false,
  fullWidthAddButton = true,
}: {
  buttons: AutomationButtonValue[];
  onChange: (next: AutomationButtonValue[]) => void;
  linkInBio?: LinkInBioOptions;
  showHeader?: boolean;
  fullWidthAddButton?: boolean;
}) {
  function updateAt(index: number, patch: Partial<AutomationButtonValue>) {
    onChange(
      buttons.map((button, position) =>
        position === index ? { ...button, ...patch } : button
      )
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {showHeader && (
        <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
          Buttons
          <span className="font-normal" style={{ color: "var(--muted-soft)" }}>
            {" "}
            (up to {MAX_BUTTONS})
          </span>
        </p>
      )}

      {buttons.map((button, index) => (
        <div
          key={index}
          className="rounded-xl border p-3.5"
          style={{ borderColor: "var(--line)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
              Button #{index + 1}
            </p>
            <button
              type="button"
              aria-label={`Remove button ${index + 1}`}
              onClick={() =>
                onChange(buttons.filter((_, position) => position !== index))
              }
              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--danger-tint)] hover:text-[var(--danger-strong)]"
              style={{ color: "var(--muted-soft)" }}
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="relative mt-2">
            <input
              value={button.label}
              onChange={(event) => updateAt(index, { label: event.target.value })}
              maxLength={BUTTON_LABEL_MAX_LENGTH}
              placeholder="Click me"
              aria-label={`Button ${index + 1} label`}
              className={`${fieldClass} pr-16`}
            />
            <span
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs"
              style={{ color: "var(--muted-soft)" }}
            >
              {button.label.length}/{BUTTON_LABEL_MAX_LENGTH}
            </span>
          </div>

          <div className="mt-3 mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
              When someone taps this button, open…
            </p>
            <LinkInBioPicker
              options={linkInBio}
              mode="url"
              onSelectUrl={(url, label) =>
                updateAt(index, {
                  url,
                  ...(label &&
                  shouldReplaceButtonLabel(
                    button.label,
                    linkInBio,
                    BUTTON_LABEL_MAX_LENGTH
                  )
                    ? { label: label.slice(0, BUTTON_LABEL_MAX_LENGTH) }
                    : {}),
                })
              }
            />
          </div>

          <input
            value={button.url}
            onChange={(event) => updateAt(index, { url: event.target.value })}
            placeholder="https://your-link.com"
            aria-label={`Button ${index + 1} link`}
            className={fieldClass}
          />
        </div>
      ))}

      {buttons.length < MAX_BUTTONS && (
        <button
          type="button"
          onClick={() => onChange([...buttons, { label: "", url: "" }])}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-black/4 ${
            fullWidthAddButton ? "" : "w-fit"
          }`}
          style={{ borderColor: "var(--line)", color: "var(--ink)" }}
        >
          <PlusIcon className="h-4 w-4" />
          Add {buttons.length > 0 ? "another " : "a "}button
        </button>
      )}
    </div>
  );
}
