import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserBillingContext } from "@/lib/billing/plans";
import { PlanFeatureGate } from "@/components/billing/PlanFeatureGate";
import { AutomationHero } from "@/components/ui/AutomationHero";
import { EmptyState } from "@/components/ui/EmptyState";
import { primaryButtonClass } from "@/components/ui/styles";
import { PlusIcon, SendIcon } from "@/components/icons";
import { NewBroadcastButton } from "@/features/broadcasts/components/NewBroadcastButton";
import { BroadcastsTable, type BroadcastRow } from "@/features/broadcasts/components/BroadcastsTable";

export default async function BroadcastsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const billing = await getUserBillingContext(user.id);
  if (!billing.currentPlan.limits.allow_broadcasts) {
    return (
      <PlanFeatureGate
        featureName="Broadcast DMs"
        planName={billing.currentPlan.name}
        description="Send targeted bulk DMs to everyone inside your 24-hour messaging window."
      />
    );
  }

  const [{ data: broadcastData }, { data: accountsData }] = await Promise.all([
    supabase
      .from("broadcast_dms")
      .select(`
        id,
        name,
        message,
        buttons,
        card_title,
        card_subtitle,
        status,
        audience_count,
        created_at,
        instagram_account_id,
        instagram_accounts(username, instagram_user_id),
        scheduled_dms(status, recipient_ig_id)
      `)
      .order("created_at", { ascending: false }),
    supabase
      .from("instagram_accounts")
      .select("id, username, instagram_user_id")
      .eq("is_active", true)
      .eq("token_status", "active")
      .order("created_at", { ascending: true }),
  ]);

  type RawBroadcast = {
    id: string;
    name: string;
    message: string;
    buttons: { label: string; url: string }[] | null;
    card_title: string | null;
    card_subtitle: string | null;
    status: "draft" | "sending" | "sent";
    audience_count: number;
    created_at: string;
    instagram_account_id: string;
    instagram_accounts: { username: string | null; instagram_user_id: string } | null;
    scheduled_dms: { status: string; recipient_ig_id: string }[];
  };

  const rows: BroadcastRow[] = ((broadcastData as unknown as RawBroadcast[]) ?? []).map((b) => {
    const byRecipient = new Map<string, string[]>();
    for (const s of b.scheduled_dms ?? []) {
      const list = byRecipient.get(s.recipient_ig_id) ?? [];
      list.push(s.status);
      byRecipient.set(s.recipient_ig_id, list);
    }

    let sent_count = 0;
    let failed_count = 0;
    for (const statuses of byRecipient.values()) {
      if (statuses.some((st) => st === "failed" || st === "canceled")) {
        failed_count += 1;
      } else if (statuses.every((st) => st === "sent")) {
        sent_count += 1;
      }
    }

    return {
      id: b.id,
      name: b.name,
      message: b.message,
      buttons: b.buttons ?? [],
      card_title: b.card_title,
      card_subtitle: b.card_subtitle,
      status: b.status,
      audience_count: b.audience_count,
      sent_count,
      failed_count,
      created_at: b.created_at,
      accountHandle:
        b.instagram_accounts?.username ??
        b.instagram_accounts?.instagram_user_id ??
        "unknown",
    };
  });

  const accounts = (accountsData ?? []).map((a) => ({
    id: a.id as string,
    handle: (a.username ?? a.instagram_user_id) as string,
  }));

  return (
    <div className="flex flex-col gap-8">
      <AutomationHero
        eyebrow="Automation"
        titlePlain="Broad"
        titleAccent="casts"
        description="Send a DM to everyone who's messaged you in the last 24 hours — perfect for launches, announcements, and flash sales."
        actions={
          <NewBroadcastButton accounts={accounts} className={primaryButtonClass}>
            <PlusIcon className="h-4 w-4" />
            New Broadcast
          </NewBroadcastButton>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<SendIcon className="h-6 w-6" />}
          title="No broadcasts yet"
          description="Send your first broadcast to reach everyone in your 24-hour messaging window at once."
          action={
            <NewBroadcastButton accounts={accounts} className={`${primaryButtonClass} mt-2`}>
              <PlusIcon className="h-4 w-4" />
              Send your first broadcast
            </NewBroadcastButton>
          }
        />
      ) : (
        <BroadcastsTable rows={rows} />
      )}
    </div>
  );
}
