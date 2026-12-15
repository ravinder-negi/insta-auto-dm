import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { checkPageFeatureAccess } from "@/lib/billing/pageGate";
import { ArrowLeftIcon, MailIcon } from "@/components/icons";
import { LeadsTable } from "@/features/flows/components/LeadsTable";
import { getPaginatedLeads, LEADS_PAGE_SIZE } from "@/features/leads/queries";
import { parsePageParam, singleParam } from "@/lib/pagination";
import { displayFont, linkInBioCssVars, linkInBioWrapperClass } from "@/lib/linkInBioTheme";

export default async function RuleLeadsPage(
  props: PageProps<"/dashboard/rules/[id]/leads"> & {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
  }
) {
  const access = await checkPageFeatureAccess("allow_rules", {
    featureName: "AutoDMs",
    description: "Trigger instant automated DMs from comments, story replies, shares, and DMs.",
  });
  if (access.gate) return access.gate;

  const emailAccess = await checkPageFeatureAccess("allow_rule_email_capture", {
    featureName: "Email capture",
    description: "Collect and view visitor email leads captured inside your AutoDMs.",
  });
  if (emailAccess.gate) return emailAccess.gate;

  const [{ id }, params] = await Promise.all([props.params, props.searchParams]);
  const page = parsePageParam(params.page);
  const query = singleParam(params.q);
  const supabase = await createClient();

  const [{ data: rule }, { leads, totalCount, filteredCount }] = await Promise.all([
    supabase.from("automation_rules").select("id, name").eq("id", id).maybeSingle(),
    getPaginatedLeads({ kind: "rule", entityId: id, page, query }),
  ]);

  if (!rule) {
    notFound();
  }

  return (
    <div className={linkInBioWrapperClass} style={linkInBioCssVars}>
      <div className="flex flex-col gap-7">
        <Link
          href="/dashboard/rules"
          className="inline-flex w-fit items-center gap-2 rounded-full border-[1.5px] border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold transition-colors hover:bg-[var(--secondary-soft-bg)]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Back to AutoDMs
        </Link>

        {/* hero */}
        <div className="relative overflow-hidden rounded-[40px] border border-[var(--line)] bg-white bg-[radial-gradient(#DDD6EC_1.2px,transparent_1.2px)] bg-[length:30px_30px]">
          <div
            className="animate-float pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full opacity-70 blur-[90px]"
            style={{ background: "var(--tint)" }}
          />
          <div
            className="animate-float-delayed pointer-events-none absolute -top-20 -right-24 h-[420px] w-[420px] rounded-full opacity-80 blur-[100px]"
            style={{ background: "var(--secondary-pale-border)" }}
          />
          <div className="relative flex flex-col gap-3.5 p-9 sm:p-11">
            <span className="animate-fade-in-up inline-flex w-fit items-center gap-2.5 rounded-full border border-[var(--line)] bg-white py-[7px] pr-4 pl-3 text-xs font-bold tracking-[0.1em] text-[var(--muted)] uppercase">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--success)] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--success)]" />
              </span>
              Automation
            </span>
            <h1
              className={`animate-fade-in-up m-0 ${displayFont} text-[clamp(32px,4.2vw,48px)] leading-[1.03] font-extrabold tracking-[-0.035em]`}
              style={{ animationDelay: "0.1s" }}
            >
              Collected{" "}
              <span className="relative inline-block text-[var(--accent)]">
                emails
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
              Emails collected by <strong className="font-bold text-[var(--ink)]">{rule.name}</strong>&apos;s
              email-collection step, newest first.
            </p>
          </div>
        </div>

        {totalCount > 0 ? (
          <LeadsTable
            leads={leads}
            flowName={rule.name}
            page={page}
            pageSize={LEADS_PAGE_SIZE}
            totalCount={totalCount}
            filteredCount={filteredCount}
            query={query}
            exportSource={{ kind: "rule", entityId: id }}
          />
        ) : (
          <div className="flex flex-col items-center gap-4 rounded-[36px] border-[1.5px] border-dashed border-[var(--secondary-border)] bg-[var(--secondary-faint-bg)] px-7 py-14 text-center">
            <span className="animate-float flex h-[72px] w-[72px] items-center justify-center rounded-[22px] bg-[var(--violet)] text-white">
              <MailIcon className="h-[34px] w-[34px]" />
            </span>
            <h3 className={`m-0 ${displayFont} text-[28px] font-extrabold tracking-[-0.03em]`}>
              No emails collected yet
            </h3>
            <p className="m-0 max-w-[380px] text-[var(--muted)]">
              Once someone replies with a valid email to this AutoDM&apos;s email-collection step, it&apos;ll show up here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
