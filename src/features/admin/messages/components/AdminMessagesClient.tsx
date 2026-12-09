"use client";

import { useMemo, useState } from "react";
import { MailIcon, PhoneIcon, SearchIcon, TrashIcon } from "@/components/icons";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { useToast } from "@/components/ui/Toast";
import { deleteContactMessage } from "../actions";

export interface ContactMessageRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  created_at: string;
}

function formatTimestamp(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function AdminMessagesClient({
  initialMessages,
}: {
  initialMessages: ContactMessageRow[];
}) {
  const toast = useToast();
  const [messages, setMessages] = useState(initialMessages);
  const [query, setQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q)
    );
  }, [messages, query]);

  async function handleDelete(id: string) {
    setDeletingId(id);
    const res = await deleteContactMessage(id);
    setDeletingId(null);
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    setMessages((prev) => prev.filter((m) => m.id !== id));
    toast.success("Message deleted.");
  }

  return (
    <div className="flex flex-col gap-5 rounded-[28px] border-[1.5px] border-[var(--line)] bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-lg font-extrabold">Contact Inbox</h2>
          <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
            Messages submitted via the public /contact form ({messages.length} total).
          </p>
        </div>

        <div className="relative min-w-[240px] flex-1 max-w-xs">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter messages..."
            className="w-full rounded-full border border-[var(--line)] py-2 pr-4 pl-10 text-sm outline-none focus:border-[var(--primary)]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--line)] p-10 text-center">
          <MailIcon className="h-8 w-8 text-[var(--muted)]" />
          <p className="m-0 mt-3 text-sm font-bold text-[var(--ink)]">
            {messages.length === 0 ? "No contact messages yet" : "No messages match your filter"}
          </p>
          <p className="m-0 mt-1 text-xs text-[var(--muted)]">
            {messages.length === 0
              ? "When visitors submit the contact form, their inquiries appear here."
              : "Try clearing your search query."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((msg) => {
            const busy = deletingId === msg.id;
            return (
              <div
                key={msg.id}
                className="flex flex-col gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[var(--ink)]">{msg.name}</span>
                      <span className="text-xs text-[var(--muted)]">
                        {formatTimestamp(msg.created_at)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
                      <a
                        href={`mailto:${msg.email}`}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline"
                      >
                        <MailIcon className="h-3.5 w-3.5" />
                        {msg.email}
                      </a>
                      {msg.phone && (
                        <span className="inline-flex items-center gap-1">
                          <PhoneIcon className="h-3.5 w-3.5" />
                          {msg.phone}
                        </span>
                      )}
                    </div>
                  </div>

                  <ConfirmAction
                    title="Delete message?"
                    description={`Permanently delete the message from ${msg.name}?`}
                    confirmLabel="Delete"
                    action={() => handleDelete(msg.id)}
                    trigger={
                      <button
                        type="button"
                        disabled={busy}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--danger-border)] bg-[var(--danger-tint)] px-3 text-xs font-bold text-[var(--danger-deep)] hover:brightness-95 disabled:opacity-50"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    }
                  />
                </div>

                <p className="m-0 whitespace-pre-wrap rounded-xl bg-white p-3.5 text-sm leading-relaxed text-[var(--ink)]">
                  {msg.message}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
