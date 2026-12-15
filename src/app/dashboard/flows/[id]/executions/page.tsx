import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { checkPageFeatureAccess } from "@/lib/billing/pageGate";
import { AlertIcon, ArrowLeftIcon, CheckIcon, ClockIcon } from "@/components/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { currentTimestamp } from "@/lib/utils/format";
import { pageRange, parsePageParam } from "@/lib/pagination";
import {
  FlowSessionsTable,
  type FlowSessionRow,
} from "@/features/flows/components/FlowSessionsTable";

const PAGE_SIZE = 50;

export default async function FlowExecutionsPage(
  props: PageProps<"/dashboard/flows/[id]/executions"> & {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
  }
) {
  const access = await checkPageFeatureAccess("allow_flows", {
    featureName: "DM Flows",
    description: "Build multi-step conversational DM sequences with follow-ups and lead capture.",
  });
  if (access.gate) return access.gate;

  const [{ id }, params] = await Promise.all([props.params, props.searchParams]);
  const page = parsePageParam(params.page);
  const { from, to } = pageRange(page, PAGE_SIZE);
  const supabase = await createClient();

  const [
    { data: flow },
    { data: sessions },
    { data: steps },
    { count: activeCount },
    { count: completedCount },
    { count: expiredCount },
  ] = await Promise.all([
    supabase.from("dm_flows").select("id, name").eq("id", id).maybeSingle(),
    supabase
      .from("dm_flow_sessions")
      .select("id, ig_sender_id, current_step_order, status, started_at, last_interaction_at")
      .eq("flow_id", id)
      .order("last_interaction_at", { ascending: false })
      .range(from, to),
    supabase
      .from("dm_flow_steps")
      .select("step_order")
      .eq("flow_id", id)
      .order("step_order", { ascending: false })
      .limit(1),
    supabase
      .from("dm_flow_sessions")
      .select("id", { count: "exact", head: true })
      .eq("flow_id", id)
      .eq("status", "active"),
    supabase
      .from("dm_flow_sessions")
      .select("id", { count: "exact", head: true })
      .eq("flow_id", id)
      .eq("status", "completed"),
    supabase
      .from("dm_flow_sessions")
      .select("id", { count: "exact", head: true })
      .eq("flow_id", id)
      .eq("status", "expired"),
  ]);

  if (!flow) {
    notFound();
  }

  const totalSteps = steps?.[0]?.step_order ?? null;

  const rows: FlowSessionRow[] = (sessions ?? []).map((session) => ({
    id: session.id,
    flowName: flow.name,
    ig_sender_id: session.ig_sender_id,
    current_step_order: session.current_step_order,
    totalSteps,
    status: session.status,
    started_at: session.started_at,
    last_interaction_at: session.last_interaction_at,
  }));

  const totalSessions = (activeCount ?? 0) + (completedCount ?? 0) + (expiredCount ?? 0);
  const pageCount = Math.max(1, Math.ceil(totalSessions / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-8">
      <Link
        href="/dashboard/flows"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-800 dark:hover:text-zinc-200"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Back to flows
      </Link>

      <PageHeader
        eyebrow="Logs"
        title={flow.name}
        description="Every conversation started by this flow, newest first."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Active"
          value={activeCount ?? 0}
          tone="amber"
          icon={<ClockIcon className="h-5 w-5" />}
        />
        <StatCard
          label="Completed"
          value={completedCount ?? 0}
          tone="green"
          icon={<CheckIcon className="h-5 w-5" />}
        />
        <StatCard
          label="Expired"
          value={expiredCount ?? 0}
          tone="zinc"
          icon={<AlertIcon className="h-5 w-5" />}
        />
      </div>

      {totalSessions === 0 ? (
        <EmptyState
          icon={<ClockIcon className="h-6 w-6" />}
          title="No conversations yet"
          description="Once someone comments this flow's trigger keyword, their conversation shows up here."
        />
      ) : (
        <>
          <FlowSessionsTable sessions={rows} now={currentTimestamp()} />
          {pageCount > 1 && (
            <div className="flex items-center justify-between text-sm text-[var(--muted)]">
              <p className="m-0">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, totalSessions)} of {totalSessions}
              </p>
              <div className="flex items-center gap-2.5">
                {page > 1 ? (
                  <Link
                    href={page - 1 <= 1 ? `/dashboard/flows/${id}/executions` : `/dashboard/flows/${id}/executions?page=${page - 1}`}
                    className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-bold transition-colors hover:bg-[var(--secondary-soft-bg)]"
                  >
                    Prev
                  </Link>
                ) : (
                  <span className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-bold opacity-40">
                    Prev
                  </span>
                )}
                <span className="text-xs font-semibold text-[var(--muted-soft)]">
                  Page {Math.min(page, pageCount)} of {pageCount}
                </span>
                {page < pageCount ? (
                  <Link
                    href={`/dashboard/flows/${id}/executions?page=${page + 1}`}
                    className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-bold transition-colors hover:bg-[var(--secondary-soft-bg)]"
                  >
                    Next
                  </Link>
                ) : (
                  <span className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-bold opacity-40">
                    Next
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
