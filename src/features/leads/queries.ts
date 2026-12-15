import "server-only";
import { createClient } from "@/lib/supabase/server";
import { escapeIlikePattern, pageRange } from "@/lib/pagination";
import type { LeadRow } from "@/features/flows/components/LeadsTable";

export type LeadSourceKind = "rule" | "flow" | "lead_magnet";

export const LEADS_PAGE_SIZE = 20;

interface LeadSourceConfig {
  table: "automation_rule_leads" | "dm_flow_leads" | "lead_magnet_leads";
  foreignKey: "automation_rule_id" | "flow_id" | "lead_magnet_id";
  orderColumn: "collected_at" | "created_at";
  selectColumns: string;
}

export const LEAD_SOURCE_CONFIG: Record<LeadSourceKind, LeadSourceConfig> = {
  rule: {
    table: "automation_rule_leads",
    foreignKey: "automation_rule_id",
    orderColumn: "collected_at",
    selectColumns: "id, ig_sender_id, email, collected_at",
  },
  flow: {
    table: "dm_flow_leads",
    foreignKey: "flow_id",
    orderColumn: "collected_at",
    selectColumns: "id, ig_sender_id, email, collected_at",
  },
  lead_magnet: {
    table: "lead_magnet_leads",
    foreignKey: "lead_magnet_id",
    orderColumn: "created_at",
    selectColumns: "id, email, created_at",
  },
};

export async function getPaginatedLeads({
  kind,
  entityId,
  page,
  query,
}: {
  kind: LeadSourceKind;
  entityId: string;
  page: number;
  query: string;
}): Promise<{
  leads: LeadRow[];
  totalCount: number;
  filteredCount: number;
}> {
  const supabase = await createClient();
  const cfg = LEAD_SOURCE_CONFIG[kind];
  const { from, to } = pageRange(page, LEADS_PAGE_SIZE);
  const needle = escapeIlikePattern(query);

  let filteredCountQuery = supabase
    .from(cfg.table)
    .select("id", { count: "exact", head: true })
    .eq(cfg.foreignKey, entityId);

  let rowsQuery = supabase
    .from(cfg.table)
    .select(cfg.selectColumns)
    .eq(cfg.foreignKey, entityId)
    .order(cfg.orderColumn, { ascending: false })
    .range(from, to);

  if (needle) {
    const pattern = `%${needle}%`;
    filteredCountQuery = filteredCountQuery.ilike("email", pattern);
    rowsQuery = rowsQuery.ilike("email", pattern);
  }

  const [{ count: totalCount }, { count: filteredCount }, { data }] = await Promise.all([
    supabase
      .from(cfg.table)
      .select("id", { count: "exact", head: true })
      .eq(cfg.foreignKey, entityId),
    filteredCountQuery,
    rowsQuery,
  ]);

  const rows = ((data as unknown as Record<string, unknown>[]) ?? []).map((row) => ({
    id: String(row.id),
    ig_sender_id: (row.ig_sender_id as string | null | undefined) ?? null,
    email: String(row.email ?? ""),
    collected_at: String(row.collected_at ?? row.created_at ?? ""),
  }));

  return {
    leads: rows,
    totalCount: totalCount ?? 0,
    filteredCount: filteredCount ?? 0,
  };
}
