import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserBillingContext } from "@/lib/billing/plans";
import { PlanFeatureGate } from "@/components/billing/PlanFeatureGate";
import { ExternalLinkIcon, PlusIcon } from "@/components/icons";
import { LeadMagnetsList, type LeadMagnetRow } from "@/features/lead-magnets/components/LeadMagnetsList";
import { NewLeadMagnetButton } from "@/features/lead-magnets/components/NewLeadMagnetButton";
import { displayFont, linkInBioCssVars, linkInBioWrapperClass } from "@/lib/linkInBioTheme";
import type { Profile } from "@/types";
import { getViewPreference } from "@/lib/viewPreference/server";
import { VIEW_PREFERENCE_KEYS } from "@/lib/viewPreference/keys";

export default async function LeadMagnetsPage() {
  const initialView = await getViewPreference(VIEW_PREFERENCE_KEYS.leadMagnets, ["grid", "list"] as const, "grid");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const billing = await getUserBillingContext(user.id);
  if (!billing.currentPlan.limits.allow_lead_magnets) {
    return (
      <PlanFeatureGate
        featureName="Lead magnets"
        planName={billing.currentPlan.name}
        description="Offer downloadable files and free resources on your link-in-bio page to capture emails."
      />
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .single<Pick<Profile, "username">>();

  const { data } = await supabase
    .from("lead_magnets")
    .select("id, title, cover_url, file_name, is_active, lead_magnet_leads(count)")
    .eq("profile_id", user.id)
    .order("position", { ascending: true });

  const leadMagnets: LeadMagnetRow[] = (data ?? []).map((magnet) => ({
    id: magnet.id as string,
    title: magnet.title as string,
    cover_url: (magnet.cover_url as string | null) ?? null,
    file_name: magnet.file_name as string | null,
    is_active: magnet.is_active as boolean,
    leadCount:
      (magnet.lead_magnet_leads as { count: number }[] | null)?.[0]?.count ?? 0,
  }));

  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const protocol = host?.startsWith("localhost") ? "http" : "https";
  const publicUrl = profile?.username ? `${protocol}://${host}/${profile.username}` : null;

  return (
    <div className={linkInBioWrapperClass} style={linkInBioCssVars}>
      <div className="flex flex-col gap-7">
        {/* hero */}
        <div className="relative overflow-hidden rounded-[40px] border border-[var(--line)] bg-white bg-[radial-gradient(#DDD6EC_1.2px,transparent_1.2px)] bg-[length:30px_30px]">
          <div
            className="animate-float pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full opacity-70 blur-[90px]"
            style={{ background: "var(--secondary-pale-border)" }}
          />
          <div
            className="animate-float-delayed pointer-events-none absolute -top-20 -right-24 h-[420px] w-[420px] rounded-full opacity-80 blur-[100px]"
            style={{ background: "var(--tint)" }}
          />
          <div className="relative flex flex-wrap items-center justify-between gap-7 p-9 sm:p-11">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-3.5" style={{ flexBasis: "380px" }}>
              <span className="animate-fade-in-up inline-flex items-center gap-2.5 rounded-full border border-[var(--line)] bg-white py-[7px] pr-4 pl-3 text-xs font-bold tracking-[0.1em] text-[var(--muted)] uppercase">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--success)] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--success)]" />
                </span>
                Link-in-bio
              </span>
              <h1
                className={`animate-fade-in-up m-0 ${displayFont} text-[clamp(36px,4.6vw,56px)] leading-[1.03] font-extrabold tracking-[-0.035em]`}
                style={{ animationDelay: "0.1s" }}
              >
                Lead{" "}
                <span className="relative inline-block text-[var(--accent)]">
                  magnets
                  <svg
                    className="absolute bottom-[-6px] left-0 h-3.5 w-full"
                    viewBox="0 0 200 14"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 9 C 40 2, 90 14, 198 5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>
              <p
                className="animate-fade-in-up m-0 max-w-[540px] text-lg text-[var(--muted)]"
                style={{ animationDelay: "0.2s" }}
              >
                Offer free resources in exchange for a visitor&apos;s email.
              </p>
            </div>
            <div
              className="animate-fade-in-up flex flex-wrap gap-3"
              style={{ animationDelay: "0.2s" }}
            >
              {publicUrl && (
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[50px] items-center gap-2.5 rounded-full border-[1.5px] border-[var(--line)] bg-white px-5.5 font-semibold transition-transform hover:-translate-y-0.5"
                >
                  <ExternalLinkIcon className="h-[18px] w-[18px]" />
                  View public page
                </a>
              )}
              <NewLeadMagnetButton className="inline-flex min-h-[50px] cursor-pointer items-center gap-2.5 rounded-full border-0 bg-[var(--accent)] px-6 font-bold text-white transition-transform hover:-translate-y-0.5">
                <PlusIcon className="h-[18px] w-[18px]" />
                Add lead magnet
              </NewLeadMagnetButton>
            </div>
          </div>
        </div>

        <LeadMagnetsList leadMagnets={leadMagnets} initialView={initialView} />
      </div>
    </div>
  );
}
