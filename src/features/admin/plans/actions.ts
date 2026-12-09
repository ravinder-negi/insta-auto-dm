"use server";

import { revalidatePath } from "next/cache";
import { requireAdminUser } from "@/lib/auth/admin";
import { normalizePlanLimits } from "@/lib/plans/limits";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BillingCycle, PlanLimits, SubscriptionStatus } from "@/types";

export interface PlanFormInput {
  slug: string;
  name: string;
  tagline: string;
  monthly_price_cents: number;
  yearly_price_cents: number;
  currency: string;
  features: string[];
  limits: PlanLimits;
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
  provider_monthly_id: string | null;
  provider_yearly_id: string | null;
}

export type ActionResult = { ok: true } | { ok: false; error: string };

function validatePlanInput(input: PlanFormInput): string | null {
  const slug = input.slug.trim().toLowerCase();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return "Slug must contain only lowercase letters, numbers, and hyphens.";
  }
  if (!input.name.trim()) {
    return "Plan name is required.";
  }
  if (input.monthly_price_cents < 0 || input.yearly_price_cents < 0) {
    return "Prices cannot be negative.";
  }
  if (!input.currency.trim()) {
    return "Currency is required.";
  }
  return null;
}

function normalizePlanPayload(input: PlanFormInput) {
  return {
    slug: input.slug.trim().toLowerCase(),
    name: input.name.trim(),
    tagline: input.tagline.trim(),
    monthly_price_cents: Math.round(input.monthly_price_cents),
    yearly_price_cents: Math.round(input.yearly_price_cents),
    currency: input.currency.trim().toUpperCase(),
    features: input.features.map((f) => f.trim()).filter(Boolean),
    limits: normalizePlanLimits(input.limits),
    is_popular: input.is_popular,
    is_active: input.is_active,
    sort_order: Math.round(input.sort_order),
    provider_monthly_id: input.provider_monthly_id?.trim() || null,
    provider_yearly_id: input.provider_yearly_id?.trim() || null,
    updated_at: new Date().toISOString(),
  };
}

function revalidatePlanPaths() {
  revalidatePath("/");
  revalidatePath("/dashboard/admin", "layout");
  revalidatePath("/dashboard/admin/plans", "layout");
  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard", "layout");
}

export async function createPlan(input: PlanFormInput): Promise<ActionResult> {
  await requireAdminUser();
  const validationError = validatePlanInput(input);
  if (validationError) return { ok: false, error: validationError };

  const admin = createAdminClient();
  if (input.is_popular) {
    const { error: clearError } = await admin
      .from("plans")
      .update({ is_popular: false })
      .eq("is_popular", true);
    if (clearError) return { ok: false, error: clearError.message };
  }

  const { error } = await admin.from("plans").insert(normalizePlanPayload(input));

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "A plan with this slug already exists." };
    }
    return { ok: false, error: error.message };
  }

  revalidatePlanPaths();
  return { ok: true };
}

export async function updatePlan(planId: string, input: PlanFormInput): Promise<ActionResult> {
  await requireAdminUser();
  const validationError = validatePlanInput(input);
  if (validationError) return { ok: false, error: validationError };

  const admin = createAdminClient();
  const { data: existingPlan, error: existingError } = await admin
    .from("plans")
    .select("slug")
    .eq("id", planId)
    .maybeSingle();

  if (existingError) return { ok: false, error: existingError.message };
  if (!existingPlan) return { ok: false, error: "Plan not found." };

  if (existingPlan.slug === "free") {
    if (input.slug.trim().toLowerCase() !== "free") {
      return { ok: false, error: "The default Free plan slug cannot be changed." };
    }
    if (!input.is_active) {
      return { ok: false, error: "The default Free plan cannot be archived." };
    }
  }

  if (input.is_popular) {
    const { error: clearError } = await admin
      .from("plans")
      .update({ is_popular: false })
      .eq("is_popular", true)
      .neq("id", planId);
    if (clearError) return { ok: false, error: clearError.message };
  }

  const { error } = await admin
    .from("plans")
    .update(normalizePlanPayload(input))
    .eq("id", planId);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "A plan with this slug already exists." };
    }
    return { ok: false, error: error.message };
  }

  revalidatePlanPaths();
  return { ok: true };
}

export async function togglePlanStatus(planId: string, isActive: boolean): Promise<ActionResult> {
  await requireAdminUser();
  const admin = createAdminClient();

  if (!isActive) {
    const { data: existingPlan, error: existingError } = await admin
      .from("plans")
      .select("slug")
      .eq("id", planId)
      .maybeSingle();

    if (existingError) return { ok: false, error: existingError.message };
    if (existingPlan?.slug === "free") {
      return { ok: false, error: "The default Free plan cannot be archived." };
    }
  }

  const { error } = await admin
    .from("plans")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", planId);

  if (error) return { ok: false, error: error.message };

  revalidatePlanPaths();
  return { ok: true };
}

export async function deletePlan(planId: string): Promise<ActionResult> {
  await requireAdminUser();
  const admin = createAdminClient();

  const { data: existingPlan, error: existingError } = await admin
    .from("plans")
    .select("slug")
    .eq("id", planId)
    .maybeSingle();

  if (existingError) return { ok: false, error: existingError.message };
  if (existingPlan?.slug === "free") {
    return { ok: false, error: "The default Free plan cannot be deleted." };
  }

  const { count, error: countError } = await admin
    .from("subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("plan_id", planId);

  if (countError) return { ok: false, error: countError.message };
  if ((count ?? 0) > 0) {
    return {
      ok: false,
      error: "Cannot delete a plan with assigned subscribers. Archive it instead.",
    };
  }

  const { error } = await admin.from("plans").delete().eq("id", planId);
  if (error) return { ok: false, error: error.message };

  revalidatePlanPaths();
  return { ok: true };
}

export async function assignUserPlan({
  userId,
  planId,
  billingCycle,
  status,
}: {
  userId: string;
  planId: string;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
}): Promise<ActionResult> {
  await requireAdminUser();
  const admin = createAdminClient();

  const { data: planRow } = await admin
    .from("plans")
    .select("id")
    .eq("id", planId)
    .maybeSingle();
  if (!planRow) {
    return { ok: false, error: "Selected plan does not exist." };
  }

  const now = new Date().toISOString();
  const { error } = await admin.from("subscriptions").upsert(
    {
      user_id: userId,
      plan_id: planId,
      billing_cycle: billingCycle,
      status,
      provider: "manual",
      current_period_start: now,
      updated_at: now,
    },
    { onConflict: "user_id" }
  );

  if (error) return { ok: false, error: error.message };

  revalidatePlanPaths();
  return { ok: true };
}
