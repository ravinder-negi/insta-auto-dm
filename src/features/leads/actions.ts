"use server";

import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/features/flows/components/leadsCsv";
import type { LeadRow } from "@/features/flows/components/LeadsTable";
import { LEAD_SOURCE_CONFIG, type LeadSourceKind } from "./queries";

const EXPORT_BATCH_SIZE = 1000;

/** Fetches all leads for an owned rule, flow, or lead magnet (RLS-enforced)
 *  in 1,000-row batches and returns a CSV string for download. */
export async function exportLeadsCsv(
  kind: LeadSourceKind,
  entityId: string
): Promise<{ ok: true; csv: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const cfg = LEAD_SOURCE_CONFIG[kind];
  const allRows: LeadRow[] = [];

  for (let offset = 0; ; offset += EXPORT_BATCH_SIZE) {
    const { data, error } = await supabase
      .from(cfg.table)
      .select(cfg.selectColumns)
      .eq(cfg.foreignKey, entityId)
      .order(cfg.orderColumn, { ascending: false })
      .range(offset, offset + EXPORT_BATCH_SIZE - 1);

    if (error) {
      return { ok: false, error: error.message };
    }

    const batch = ((data as unknown as Record<string, unknown>[]) ?? []).map((row) => ({
      id: String(row.id),
      ig_sender_id: (row.ig_sender_id as string | null | undefined) ?? null,
      email: String(row.email ?? ""),
      collected_at: String(row.collected_at ?? row.created_at ?? ""),
    }));

    allRows.push(...batch);
    if (batch.length < EXPORT_BATCH_SIZE) break;
  }

  return { ok: true, csv: toCsv(allRows) };
}
