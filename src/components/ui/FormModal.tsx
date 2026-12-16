"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PlanLimitModalCard } from "@/components/billing/PlanLimitNotice";
import { Modal, type ModalVariant } from "@/components/ui/Modal";

type FormModalError = { error: string; code?: string };

type LoadState<TData> =
  | { status: "loading" }
  | { status: "error"; message: string; code?: string }
  | { status: "ready"; data: TData };

/**
 * Shared loader + error shell for mounted-when-open form modals.
 * Always catches loader rejections so network/server errors show a clean
 * message instead of hanging on the loading skeleton (Q5).
 */
export function FormModal<TResult extends object>({
  title,
  subtitle,
  variant = "card",
  limitTitle,
  load,
  loadKey,
  loadingFallback,
  onClose,
  render,
}: {
  title: string;
  subtitle?: string;
  variant?: ModalVariant;
  limitTitle: string;
  load: () => Promise<TResult>;
  loadKey?: string;
  loadingFallback: ReactNode;
  onClose: () => void;
  render: (data: Exclude<TResult, FormModalError>) => ReactNode;
}) {
  const [state, setState] = useState<LoadState<Exclude<TResult, FormModalError>>>({
    status: "loading",
  });

  useEffect(() => {
    let cancelled = false;

    load()
      .then((result) => {
        if (cancelled) return;
        if ("error" in result && typeof result.error === "string") {
          const errResult = result as FormModalError;
          setState({ status: "error", message: errResult.error, code: errResult.code });
          return;
        }
        setState({
          status: "ready",
          data: result as Exclude<TResult, FormModalError>,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({
          status: "error",
          message: err instanceof Error ? err.message : "Failed to load form data.",
        });
      });

    return () => {
      cancelled = true;
    };
    // `loadKey` tracks the target entity id across mounts/props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey]);

  return (
    <Modal title={title} subtitle={subtitle} variant={variant} onClose={onClose}>
      {state.status === "loading" && loadingFallback}

      {state.status === "error" && (
        variant === "split" ? (
          <div className="p-6 sm:p-7">
            <PlanLimitModalCard
              message={state.message}
              code={state.code}
              limitTitle={limitTitle}
              onClose={onClose}
            />
          </div>
        ) : (
          <PlanLimitModalCard
            message={state.message}
            code={state.code}
            limitTitle={limitTitle}
            onClose={onClose}
          />
        )
      )}

      {state.status === "ready" && render(state.data)}
    </Modal>
  );
}
