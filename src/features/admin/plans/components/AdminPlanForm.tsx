"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import {
  ArrowLeftIcon,
  BoltIcon,
  CheckIcon,
  GiftIcon,
  ImageIcon,
  LayersIcon,
  LinkIcon,
  LockIcon,
  PaletteIcon,
  SendIcon,
  ShareIcon,
  ShoppingBagIcon,
  SparkleIcon,
  UserIcon,
  UsersIcon,
} from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { createPlan, updatePlan, type PlanFormInput } from "../actions";
import { DEFAULT_PLAN_LIMITS, normalizePlanLimits, type PlanFeatureKey } from "@/lib/plans/limits";
import type { BillingCycle, Plan, PlanLimits } from "@/types";

type PlanFormTab =
  | "basics"
  | "accounts"
  | "rules"
  | "flows"
  | "broadcasts"
  | "posts"
  | "link-in-bio";

type QuotaKey =
  | "max_accounts"
  | "max_rules"
  | "max_rule_keywords"
  | "max_rule_excluded_keywords"
  | "max_monthly_dms"
  | "max_flows"
  | "max_flow_keywords"
  | "max_flow_excluded_keywords"
  | "max_flow_steps"
  | "max_links"
  | "max_socials"
  | "max_lead_magnets"
  | "max_products"
  | "max_posts";

type ReplySlotKey = "max_rule_public_replies" | "max_flow_public_replies";

interface InnerFeatureConfig {
  key: PlanFeatureKey;
  label: string;
  hint: string;
  quota?: {
    key: QuotaKey;
    label: string;
    defaultValue: number;
    max?: number;
  };
  slotInput?: {
    key: ReplySlotKey;
    label: string;
    min: number;
    max: number;
  };
}

interface InnerFeatureGroupConfig {
  title: string;
  items: InnerFeatureConfig[];
  quotas?: {
    key: QuotaKey;
    label: string;
    hint: string;
    defaultValue: number;
  }[];
}

interface SectionConfig {
  id: string;
  key: PlanFeatureKey;
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
  quota?: {
    key: QuotaKey;
    label: string;
    defaultValue: number;
    max?: number;
  };
  innerFeatures?: InnerFeatureConfig[];
  innerFeatureGroups?: InnerFeatureGroupConfig[];
}

const AUTOMATION_SECTIONS: SectionConfig[] = [
  {
    id: "accounts",
    key: "allow_accounts",
    label: "Accounts",
    hint: "Connect and manage Instagram Business/Creator accounts.",
    icon: UsersIcon,
    quota: {
      key: "max_accounts",
      label: "Max accounts",
      defaultValue: 1,
    },
    innerFeatures: [
      {
        key: "allow_post_insights",
        label: "Posts & Insights tab",
        hint: "Browse posts/reels & view live Graph API metrics",
      },
    ],
  },
  {
    id: "rules",
    key: "allow_rules",
    label: "AutoDMs",
    hint: "Reply automatically to comments, story replies, shares, and DMs.",
    icon: BoltIcon,
    quota: {
      key: "max_rules",
      label: "Max AutoDMs",
      defaultValue: 3,
    },
    innerFeatureGroups: [
      {
        title: "Triggers (Comment on Post/Reel always included)",
        items: [
          {
            key: "allow_rule_story_reply",
            label: "Story replies",
            hint: "Trigger DMs from IG story replies",
          },
          {
            key: "allow_rule_post_share",
            label: "Post / Reel shares",
            hint: "Trigger when someone shares your post",
          },
          {
            key: "allow_rule_dm_keyword",
            label: "DM keywords",
            hint: "Reply when someone DMs a keyword",
          },
          {
            key: "allow_rule_live_comment",
            label: "Live comments",
            hint: "Trigger DMs from IG Live comments",
          },
        ],
      },
      {
        title: "Targeting & Comment Rules",
        quotas: [
          {
            key: "max_rule_keywords",
            label: "Trigger keywords limit",
            hint: 'Words user can add under "Should include any of these"',
            defaultValue: 1,
          },
        ],
        items: [
          {
            key: "allow_rule_any_media",
            label: "All posts / account-wide",
            hint: "Use Any Post/Reel or Any Story scope",
          },
          {
            key: "allow_rule_any_keyword",
            label: "Any comment / reply",
            hint: "Trigger on all comments without a keyword",
          },
          {
            key: "allow_rule_excluded_keywords",
            label: "Excluded keywords",
            hint: "Block triggers on negative keywords",
            quota: {
              key: "max_rule_excluded_keywords",
              label: "Max excluded words",
              defaultValue: 5,
            },
          },
          {
            key: "allow_rule_public_reply",
            label: "Public comment reply",
            hint: "Auto-reply publicly under comments",
            slotInput: {
              key: "max_rule_public_replies",
              label: "Input boxes shown",
              min: 1,
              max: 20,
            },
          },
        ],
      },
      {
        title: "Growth & Lead Capture",
        items: [
          {
            key: "allow_rule_follow_gate",
            label: "Follow-gate",
            hint: "Ask users to follow before sending DM",
          },
          {
            key: "allow_rule_email_capture",
            label: "Email capture",
            hint: "Collect visitor email before primary DM",
          },
        ],
      },
      {
        title: "Rich Formats & Follow-ups",
        items: [
          {
            key: "allow_rule_buttons",
            label: "Link buttons",
            hint: "Add clickable URL buttons under text DMs",
          },
          {
            key: "allow_rule_card",
            label: "Card template",
            hint: "Rich card with image, heading & subtitle",
          },
          {
            key: "allow_rule_attachments",
            label: "Media attachments",
            hint: "Send standalone image, video, audio or file",
          },
          {
            key: "allow_rule_followups",
            label: "Follow-up messages",
            hint: "Schedule timed follow-up DMs after send",
          },
        ],
      },
    ],
  },
  {
    id: "flows",
    key: "allow_flows",
    label: "DM Flows",
    hint: "Multi-step conversational DM sequences and lead capture.",
    icon: LayersIcon,
    quota: {
      key: "max_flows",
      label: "Max flows",
      defaultValue: 1,
    },
    innerFeatureGroups: [
      {
        title: "Trigger & Keywords",
        quotas: [
          {
            key: "max_flow_keywords",
            label: "Trigger keywords limit",
            hint: 'Words user can add under "Should include any of these"',
            defaultValue: 1,
          },
        ],
        items: [
          {
            key: "allow_flow_any_media",
            label: "All posts / account-wide",
            hint: "Use Any Post/Reel scope instead of 1 post",
          },
          {
            key: "allow_flow_any_keyword",
            label: "Any comment",
            hint: "Trigger on all comments without a keyword",
          },
          {
            key: "allow_flow_excluded_keywords",
            label: "Excluded keywords",
            hint: "Block triggers on negative keywords",
            quota: {
              key: "max_flow_excluded_keywords",
              label: "Max excluded words",
              defaultValue: 5,
            },
          },
        ],
      },
      {
        title: "Flow Builder & Steps",
        quotas: [
          {
            key: "max_flow_steps",
            label: "Max steps per flow",
            hint: "Maximum number of DM steps inside one flow",
            defaultValue: 2,
          },
        ],
        items: [
          {
            key: "allow_flow_branching",
            label: "Wait & branch",
            hint: "Route replies by YES / NO / fallback intent",
          },
          {
            key: "allow_flow_options",
            label: "Ask options",
            hint: "Numbered choice menus with step routing",
          },
          {
            key: "allow_flow_email_capture",
            label: "Email capture",
            hint: "Collect visitor email & save as lead",
          },
          {
            key: "allow_flow_buttons",
            label: "Link buttons",
            hint: "Add clickable URL buttons on steps",
          },
          {
            key: "allow_flow_attachments",
            label: "Media attachments",
            hint: "Attach image, video, audio, or file to steps",
          },
          {
            key: "allow_flow_followups",
            label: "No-reply follow-up nudge",
            hint: "Send reminder if user hasn't replied",
          },
        ],
      },
      {
        title: "Comment Auto-Reply",
        items: [
          {
            key: "allow_flow_public_reply",
            label: "Public comment reply",
            hint: "Auto-reply publicly under comments",
            slotInput: {
              key: "max_flow_public_replies",
              label: "Input boxes shown",
              min: 1,
              max: 20,
            },
          },
        ],
      },
    ],
  },
  {
    id: "broadcasts",
    key: "allow_broadcasts",
    label: "Broadcasts",
    hint: "Send bulk DMs to users inside your 24-hour messaging window.",
    icon: SendIcon,
  },
  {
    id: "posts",
    key: "allow_posts",
    label: "Posts",
    hint: "Publish and schedule Instagram posts, reels, stories, and carousels.",
    icon: ImageIcon,
    quota: {
      key: "max_posts",
      label: "Max posts",
      defaultValue: 10,
    },
  },
];

const LINK_IN_BIO_SECTIONS: SectionConfig[] = [
  {
    id: "profile",
    key: "allow_profile",
    label: "Creator profile",
    hint: "Public bio page handle, avatar, and profile details.",
    icon: UserIcon,
  },
  {
    id: "links",
    key: "allow_links",
    label: "Links",
    hint: "Custom link buttons on the creator's public page.",
    icon: LinkIcon,
    quota: {
      key: "max_links",
      label: "Max links",
      defaultValue: 3,
    },
    innerFeatures: [
      {
        key: "allow_link_custom_icon",
        label: "Custom icon upload",
        hint: "Upload custom images instead of preset icons",
      },
    ],
  },
  {
    id: "socials",
    key: "allow_socials",
    label: "Social accounts",
    hint: "Connected external social icons and links (up to 7 platforms).",
    icon: ShareIcon,
    quota: {
      key: "max_socials",
      label: "Max active socials",
      defaultValue: 3,
      max: 7,
    },
  },
  {
    id: "lead-magnets",
    key: "allow_lead_magnets",
    label: "Lead magnets",
    hint: "Offer downloadable files in exchange for visitor emails.",
    icon: GiftIcon,
    quota: {
      key: "max_lead_magnets",
      label: "Max lead magnets",
      defaultValue: 1,
    },
  },
  {
    id: "products",
    key: "allow_products",
    label: "Products",
    hint: "Showcase digital or physical product cards with buy links.",
    icon: ShoppingBagIcon,
    quota: {
      key: "max_products",
      label: "Max products",
      defaultValue: 3,
    },
    innerFeatures: [
      {
        key: "allow_product_featured",
        label: "Featured product badge",
        hint: "Highlight products with the Featured star & badge",
      },
    ],
  },
  {
    id: "theme",
    key: "allow_theme",
    label: "Design & theme",
    hint: "Customize templates, fonts, button styles, and colors.",
    icon: PaletteIcon,
    innerFeatures: [
      {
        key: "allow_theme_templates",
        label: "Premium templates",
        hint: "Original stays included; unlock Centered & Noir",
      },
      {
        key: "allow_custom_brand_color",
        label: "Custom hex brand color",
        hint: "7 presets included; unlock custom color picker & hex",
      },
      {
        key: "allow_theme_fonts",
        label: "Custom fonts (Serif & Mono)",
        hint: "Sans stays included; unlock Serif & Mono",
      },
    ],
  },
];

const LINK_IN_BIO_EXTRAS: InnerFeatureConfig[] = [
  {
    key: "full_analytics",
    label: "Full analytics",
    hint: "Unlock Link-in-Bio stats, referrers & UTM tracking beyond 7 days",
  },
  {
    key: "remove_branding",
    label: "Remove DMLink branding",
    hint: "Hide DMLink footer badge on public bio pages",
  },
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseNullableInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isNaN(parsed) || parsed < 0 ? null : parsed;
}

function formatPreviewPrice(amount: number, currency: string) {
  const symbol = currency.toUpperCase() === "INR" ? "₹" : "$";
  const safe = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  return `${symbol}${Number.isInteger(safe) ? safe : safe.toFixed(2)}`;
}

function buildSuggestedBullets(limits: PlanLimits): string[] {
  const bullets: string[] = [];

  if (limits.allow_accounts) {
    bullets.push(
      limits.max_accounts === null
        ? "Unlimited Instagram accounts"
        : `${limits.max_accounts} Instagram ${limits.max_accounts === 1 ? "account" : "accounts"}`
    );
    if (limits.allow_post_insights) {
      bullets.push("Instagram post & reel insights");
    }
  }
  if (limits.allow_rules) {
    bullets.push(
      limits.max_rules === null
        ? "Unlimited AutoDM rules"
        : `Up to ${limits.max_rules} AutoDM ${limits.max_rules === 1 ? "rule" : "rules"}`
    );
    const triggers = [
      limits.allow_rule_story_reply ? "Story" : null,
      limits.allow_rule_dm_keyword ? "DM" : null,
      limits.allow_rule_post_share ? "Share" : null,
      limits.allow_rule_live_comment ? "Live" : null,
    ].filter(Boolean);
    if (triggers.length > 0) {
      bullets.push(`Comment + ${triggers.join(", ")} triggers`);
    }
    const growth = [
      limits.allow_rule_follow_gate ? "Follow-gate" : null,
      limits.allow_rule_email_capture ? "Email capture" : null,
      limits.allow_rule_followups ? "Follow-ups" : null,
    ].filter(Boolean);
    if (growth.length > 0) {
      bullets.push(growth.join(", "));
    }
  }
  bullets.push(
    limits.max_monthly_dms === null
      ? "Unlimited DMs / month"
      : `${limits.max_monthly_dms.toLocaleString()} DMs / month`
  );
  if (limits.allow_flows) {
    bullets.push(
      limits.max_flows === null
        ? "Unlimited DM Flows"
        : `Up to ${limits.max_flows} DM ${limits.max_flows === 1 ? "Flow" : "Flows"}`
    );
    if (limits.max_flow_steps === null) {
      bullets.push("Unlimited steps per flow");
    }
    const flowFeatures = [
      limits.allow_flow_branching ? "Intent branching" : null,
      limits.allow_flow_options ? "Choice menus" : null,
      limits.allow_flow_email_capture ? "Lead capture" : null,
      limits.allow_flow_followups ? "Follow-up nudges" : null,
    ].filter(Boolean);
    if (flowFeatures.length > 0) {
      bullets.push(flowFeatures.join(", "));
    }
  }
  if (limits.allow_broadcasts) bullets.push("Broadcast DMs");
  if (limits.allow_posts) {
    bullets.push(
      limits.max_posts === null
        ? "Unlimited Instagram posts & scheduling"
        : `Up to ${limits.max_posts} scheduled Instagram ${limits.max_posts === 1 ? "post" : "posts"}`
    );
  }
  if (limits.allow_lead_magnets || limits.allow_products) {
    const parts = [
      limits.allow_lead_magnets
        ? limits.max_lead_magnets === null
          ? "Unlimited lead magnets"
          : `${limits.max_lead_magnets} lead ${limits.max_lead_magnets === 1 ? "magnet" : "magnets"}`
        : null,
      limits.allow_products
        ? limits.max_products === null
          ? "Unlimited products"
          : `${limits.max_products} ${limits.max_products === 1 ? "product" : "products"}`
        : null,
    ].filter(Boolean);
    bullets.push(parts.join(" & "));
  } else if (limits.allow_links || limits.allow_socials) {
    bullets.push(
      limits.allow_links && limits.max_links !== null
        ? `Link-in-bio page (${limits.max_links} ${limits.max_links === 1 ? "link" : "links"})`
        : "Link-in-bio page"
    );
  }
  if (limits.allow_theme && (limits.allow_theme_templates || limits.allow_custom_brand_color)) {
    bullets.push("Custom Link-in-bio themes & colors");
  }
  if (limits.allow_csv_export) bullets.push("CSV lead export");
  bullets.push(limits.full_analytics ? "Full analytics history" : "7-day analytics history");
  if (limits.remove_branding) bullets.push("Remove DMLink branding");

  return bullets;
}

function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={`relative inline-flex shrink-0 items-center ${
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      }`}
    >
      <input
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span className="h-5 w-9 rounded-full bg-zinc-200 transition-colors peer-checked:bg-[var(--primary)]" />
      <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
    </label>
  );
}

function SectionModuleCard({
  section,
  limits,
  onToggleFeature,
  onToggleMany,
  onChangeQuota,
  onChangeReplySlots,
  fullSpan = false,
}: {
  section: SectionConfig;
  limits: PlanLimits;
  onToggleFeature: (key: PlanFeatureKey, enabled: boolean) => void;
  onToggleMany: (keys: PlanFeatureKey[], enabled: boolean) => void;
  onChangeQuota: (key: QuotaKey, value: number | null) => void;
  onChangeReplySlots: (key: ReplySlotKey, value: number) => void;
  fullSpan?: boolean;
}) {
  const Icon = section.icon;
  const enabled = Boolean(limits[section.key]);
  const quotaVal = section.quota ? limits[section.quota.key] : undefined;
  const isUnlimited = quotaVal === null || quotaVal === undefined;
  const innerGroups: InnerFeatureGroupConfig[] = section.innerFeatureGroups?.length
    ? section.innerFeatureGroups
    : section.innerFeatures?.length
      ? [{ title: "", items: section.innerFeatures }]
      : [];
  const allInnerKeys = innerGroups.flatMap((group) => group.items.map((item) => item.key));
  const hasInner = allInnerKeys.length > 0;
  const enabledInnerCount = allInnerKeys.filter((key) => Boolean(limits[key])).length;
  const allInnerEnabled = hasInner && enabledInnerCount === allInnerKeys.length;

  const quotaInputGroup = section.quota ? (
    <div
      className={`flex shrink-0 items-center gap-1.5 ${
        !enabled ? "pointer-events-none opacity-45" : ""
      }`}
    >
      {isUnlimited ? (
        <span className="px-1.5 text-xs font-bold text-[var(--primary)]">∞</span>
      ) : (
        <input
          type="number"
          min="0"
          max={section.quota.max}
          disabled={!enabled}
          aria-label={section.quota.label}
          value={quotaVal}
          onChange={(e) => {
            const parsed = parseNullableInt(e.target.value);
            const clamped =
              parsed !== null && section.quota?.max !== undefined
                ? Math.min(section.quota.max, parsed)
                : parsed;
            onChangeQuota(section.quota!.key, clamped);
          }}
          className="w-16 rounded-lg border border-[var(--line)] bg-white px-2 py-1 text-xs font-bold text-[var(--ink)] outline-none focus:border-[var(--primary)]"
        />
      )}
      <button
        type="button"
        disabled={!enabled}
        onClick={() =>
          onChangeQuota(
            section.quota!.key,
            isUnlimited ? section.quota!.defaultValue : null
          )
        }
        className={`rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap transition-colors ${
          isUnlimited
            ? "bg-[var(--primary)] text-white"
            : "border border-[var(--line)] bg-white text-[var(--muted)] hover:text-[var(--ink)]"
        }`}
      >
        {isUnlimited ? "∞ Unlimited" : "Unlimited"}
      </button>
    </div>
  ) : null;

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border transition-colors ${
        enabled
          ? "border-[var(--line)] bg-white"
          : "border-dashed border-[var(--line)] bg-[var(--bg)]/50"
      } ${hasInner || fullSpan ? "md:col-span-2" : ""}`}
    >
      {/* Section Header + Master Toggle + Inline Quota (on wide cards) */}
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="flex min-w-[200px] flex-1 items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              enabled
                ? "bg-[var(--tint)] text-[var(--primary)]"
                : "bg-zinc-100 text-zinc-400"
            }`}
          >
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[var(--ink)]">{section.label}</span>
              {!enabled && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-amber-800 uppercase">
                  <LockIcon className="h-2.5 w-2.5 shrink-0" />
                  <span>Pro Locked</span>
                </span>
              )}
            </div>
            <p className="m-0 mt-0.5 text-xs leading-relaxed text-[var(--muted)]">{section.hint}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {hasInner && section.quota && quotaInputGroup && (
            <div
              className={`flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 ${
                !enabled ? "pointer-events-none opacity-45" : ""
              }`}
            >
              <span className="text-[11px] font-semibold whitespace-nowrap text-[var(--muted)]">
                {section.quota.label}:
              </span>
              {quotaInputGroup}
            </div>
          )}
          <ToggleSwitch
            checked={enabled}
            onChange={(val) => onToggleFeature(section.key, val)}
            ariaLabel={`Enable ${section.label}`}
          />
        </div>
      </div>

      {/* Dedicated Quota Strip for half-width cards without nested features */}
      {!hasInner && section.quota && quotaInputGroup && (
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--bg)]/60 px-4 py-2.5">
          <span
            className={`text-xs font-semibold text-[var(--muted)] ${
              !enabled ? "opacity-55" : ""
            }`}
          >
            {section.quota.label}
          </span>
          {quotaInputGroup}
        </div>
      )}

      {/* Nested Inner Features for this Section */}
      {hasInner && (
        <div
          className={`flex flex-col gap-3.5 border-t border-[var(--line)] bg-[var(--bg)]/60 px-4 py-3.5 ${
            !enabled ? "opacity-55" : ""
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold tracking-wider text-[var(--muted)] uppercase">
                Features inside {section.label}
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--muted)]">
                {enabledInnerCount}/{allInnerKeys.length} enabled
              </span>
            </div>
            {!enabled ? (
              <span className="text-[11px] font-medium text-[var(--muted)]">
                Enable {section.label} above to unlock
              </span>
            ) : (
              allInnerKeys.length > 1 && (
                <button
                  type="button"
                  onClick={() => onToggleMany(allInnerKeys, !allInnerEnabled)}
                  className="rounded-full border border-[var(--line)] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary)] transition-colors hover:border-[var(--primary)]"
                >
                  {allInnerEnabled ? "Lock all" : "Enable all"}
                </button>
              )
            )}
          </div>

          <div className="flex flex-col gap-3">
            {innerGroups.map((group) => (
              <div key={group.title || "default"} className="flex flex-col gap-2">
                {group.title && (
                  <span className="text-[11px] font-bold text-[var(--muted)]">
                    {group.title}
                  </span>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {group.items.map((inner) => {
                    const innerEnabled = Boolean(limits[inner.key]);
                    const innerQuotaVal = inner.quota ? limits[inner.quota.key] : undefined;
                    const innerQuotaUnlimited =
                      innerQuotaVal === null || innerQuotaVal === undefined;
                    const slotVal = inner.slotInput
                      ? limits[inner.slotInput.key]
                      : undefined;

                    return (
                      <div
                        key={inner.key}
                        className={`flex flex-col gap-2.5 rounded-xl border px-3.5 py-2.5 transition-colors ${
                          enabled ? "bg-white" : "bg-white/60"
                        } ${
                          innerEnabled && enabled
                            ? "border-[var(--primary)]/35"
                            : "border-[var(--line)]"
                        }`}
                      >
                        <label
                          className={`flex items-center justify-between gap-3 ${
                            enabled ? "cursor-pointer" : "cursor-not-allowed"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-[var(--ink)]">
                                {inner.label}
                              </span>
                              {!innerEnabled && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  <LockIcon className="h-2.5 w-2.5" />
                                  Pro
                                </span>
                              )}
                            </div>
                            <span className="block truncate text-[11px] text-[var(--muted)]">
                              {inner.hint}
                            </span>
                          </div>

                          <ToggleSwitch
                            checked={innerEnabled}
                            disabled={!enabled}
                            onChange={(val) => onToggleFeature(inner.key, val)}
                            ariaLabel={`Enable ${inner.label}`}
                          />
                        </label>

                        {inner.quota && innerEnabled && enabled && (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)]/70 pt-2">
                            <span className="text-[11px] font-semibold text-[var(--muted)]">
                              {inner.quota.label}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {innerQuotaUnlimited ? (
                                <span className="px-1.5 text-[11px] font-bold text-[var(--primary)]">
                                  ∞
                                </span>
                              ) : (
                                <input
                                  type="number"
                                  min="1"
                                  aria-label={inner.quota.label}
                                  value={innerQuotaVal}
                                  onChange={(e) =>
                                    onChangeQuota(
                                      inner.quota!.key,
                                      parseNullableInt(e.target.value)
                                    )
                                  }
                                  className="w-16 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs font-bold text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                                />
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeQuota(
                                    inner.quota!.key,
                                    innerQuotaUnlimited ? inner.quota!.defaultValue : null
                                  )
                                }
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
                                  innerQuotaUnlimited
                                    ? "bg-[var(--primary)] text-white"
                                    : "border border-[var(--line)] bg-white text-[var(--muted)] hover:text-[var(--ink)]"
                                }`}
                              >
                                {innerQuotaUnlimited ? "∞ Unlimited" : "Unlimited"}
                              </button>
                            </div>
                          </div>
                        )}

                        {inner.slotInput && (
                          <div
                            className={`flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)]/70 pt-2 ${
                              !innerEnabled || !enabled ? "opacity-50" : ""
                            }`}
                          >
                            <span className="text-[11px] font-semibold text-[var(--muted)]">
                              {inner.slotInput.label}
                            </span>
                            <input
                              type="number"
                              min={inner.slotInput.min}
                              max={inner.slotInput.max}
                              disabled={!innerEnabled || !enabled}
                              aria-label={inner.slotInput.label}
                              value={slotVal ?? 1}
                              onChange={(e) => {
                                const parsed = Number.parseInt(e.target.value, 10);
                                if (Number.isNaN(parsed)) return;
                                onChangeReplySlots(
                                  inner.slotInput!.key,
                                  Math.min(
                                    inner.slotInput!.max,
                                    Math.max(inner.slotInput!.min, parsed)
                                  )
                                );
                              }}
                              className="w-16 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs font-bold text-[var(--ink)] outline-none focus:border-[var(--primary)] disabled:cursor-not-allowed"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {group.quotas && group.quotas.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {group.quotas.map((q) => {
                      const qVal = limits[q.key];
                      const qUnlimited = qVal === null || qVal === undefined;
                      return (
                        <div
                          key={q.key}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-white px-3.5 py-2.5 sm:col-span-2"
                        >
                          <div className="min-w-0">
                            <span className="block text-xs font-bold text-[var(--ink)]">
                              {q.label}
                            </span>
                            <span className="block text-[11px] text-[var(--muted)]">
                              {q.hint}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {qUnlimited ? (
                              <span className="px-1.5 text-xs font-bold text-[var(--primary)]">
                                ∞
                              </span>
                            ) : (
                              <input
                                type="number"
                                min="1"
                                disabled={!enabled}
                                aria-label={q.label}
                                value={qVal}
                                onChange={(e) =>
                                  onChangeQuota(q.key, parseNullableInt(e.target.value))
                                }
                                className="w-16 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs font-bold text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                              />
                            )}
                            <button
                              type="button"
                              disabled={!enabled}
                              onClick={() =>
                                onChangeQuota(q.key, qUnlimited ? q.defaultValue : null)
                              }
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition-colors ${
                                qUnlimited
                                  ? "bg-[var(--primary)] text-white"
                                  : "border border-[var(--line)] bg-white text-[var(--muted)] hover:text-[var(--ink)]"
                              }`}
                            >
                              {qUnlimited ? "∞ Unlimited" : "Unlimited"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminPlanForm({
  plan,
  nextSortOrder,
}: {
  plan: Plan | null;
  nextSortOrder: number;
}) {
  const isEdit = Boolean(plan);
  const isDefaultFree = plan?.slug === "free";
  const router = useRouter();
  const toast = useToast();

  const [name, setName] = useState(plan?.name ?? "");
  const [slug, setSlug] = useState(plan?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(plan));
  const [tagline, setTagline] = useState(plan?.tagline ?? "");
  const [monthlyPrice, setMonthlyPrice] = useState(
    plan ? String(plan.monthly_price_cents / 100) : "0"
  );
  const [yearlyPrice, setYearlyPrice] = useState(
    plan ? String(plan.yearly_price_cents / 100) : "0"
  );
  const [currency, setCurrency] = useState(plan?.currency ?? "INR");
  const [sortOrder, setSortOrder] = useState(
    plan ? String(plan.sort_order) : String(nextSortOrder)
  );
  const [isPopular, setIsPopular] = useState(plan?.is_popular ?? false);
  const [isActive, setIsActive] = useState(plan?.is_active ?? true);
  const [featuresText, setFeaturesText] = useState(
    plan ? (plan.features ?? []).join("\n") : ""
  );
  const [limits, setLimits] = useState<PlanLimits>(
    plan ? normalizePlanLimits(plan.limits) : DEFAULT_PLAN_LIMITS
  );
  const [providerMonthlyId, setProviderMonthlyId] = useState(
    plan?.provider_monthly_id ?? ""
  );
  const [providerYearlyId, setProviderYearlyId] = useState(
    plan?.provider_yearly_id ?? ""
  );
  const [previewCycle, setPreviewCycle] = useState<BillingCycle>("yearly");
  const [activeTab, setActiveTab] = useState<PlanFormTab>("basics");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currencySymbol = currency.toUpperCase() === "INR" ? "₹" : "$";
  const monthlyNum = Number.parseFloat(monthlyPrice || "0");
  const yearlyNum = Number.parseFloat(yearlyPrice || "0");
  const discountPct =
    Number.isFinite(monthlyNum) &&
    Number.isFinite(yearlyNum) &&
    monthlyNum > 0 &&
    yearlyNum < monthlyNum
      ? Math.round(((monthlyNum - yearlyNum) / monthlyNum) * 100)
      : 0;

  const previewBullets = featuresText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  function setFeatureFlag(key: PlanFeatureKey, enabled: boolean) {
    setLimits((prev) => ({ ...prev, [key]: enabled }));
  }

  function setFeatureFlags(keys: PlanFeatureKey[], enabled: boolean) {
    setLimits((prev) => {
      const next = { ...prev };
      for (const key of keys) {
        next[key] = enabled;
      }
      return next;
    });
  }

  function setQuota(key: QuotaKey, value: number | null) {
    setLimits((prev) => ({ ...prev, [key]: value }));
  }

  function setReplySlots(key: ReplySlotKey, value: number) {
    setLimits((prev) => ({ ...prev, [key]: value }));
  }

  function toggleSectionGroup(sections: SectionConfig[], enabled: boolean) {
    setLimits((prev) => {
      const next = { ...prev };
      for (const section of sections) {
        next[section.key] = enabled;
      }
      return next;
    });
  }

  function applyTwentyPercentDiscount() {
    if (!Number.isFinite(monthlyNum) || monthlyNum <= 0) return;
    const discounted = Math.round(monthlyNum * 0.8 * 100) / 100;
    setYearlyPrice(String(discounted));
  }

  function handleAutoGenerateBullets() {
    const suggested = buildSuggestedBullets(limits);
    setFeaturesText(suggested.join("\n"));
    toast.info("Feature bullets updated from your quotas & access toggles.");
  }

  function handleResetToDefaults() {
    setLimits({ ...DEFAULT_PLAN_LIMITS });
    toast.info("Reset all quotas & access toggles to new-plan defaults. Save to apply.");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    if (!name.trim()) {
      setActiveTab("basics");
      setError("Plan name is required.");
      setSubmitting(false);
      return;
    }

    if (!slug.trim() || !/^[a-z0-9-]+$/.test(slug.trim().toLowerCase())) {
      setActiveTab("basics");
      setError("Plan slug must contain only lowercase letters, numbers, and hyphens.");
      setSubmitting(false);
      return;
    }

    if (
      Number.isNaN(monthlyNum) ||
      Number.isNaN(yearlyNum) ||
      monthlyNum < 0 ||
      yearlyNum < 0
    ) {
      setActiveTab("basics");
      setError("Please enter valid non-negative numeric prices.");
      setSubmitting(false);
      return;
    }

    const payload: PlanFormInput = {
      name,
      slug,
      tagline,
      monthly_price_cents: Math.round(monthlyNum * 100),
      yearly_price_cents: Math.round(yearlyNum * 100),
      currency,
      sort_order: Number.parseInt(sortOrder || "0", 10) || 0,
      is_popular: isPopular,
      is_active: isActive,
      features: previewBullets,
      limits,
      provider_monthly_id: providerMonthlyId || null,
      provider_yearly_id: providerYearlyId || null,
    };

    try {
      const result = plan
        ? await updatePlan(plan.id, payload)
        : await createPlan(payload);

      if (!result.ok) {
        setError(result.error);
        setSubmitting(false);
        return;
      }

      toast.success(isEdit ? `${name} plan updated.` : `${name} plan created.`);
      router.push("/dashboard/admin/plans");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save plan.");
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm font-normal text-[var(--ink)] outline-none transition-colors focus:border-[var(--primary)]";

  const linkInBioEnabledCount = LINK_IN_BIO_SECTIONS.filter((s) => Boolean(limits[s.key])).length;
  const monthlyDmsUnlimited =
    limits.max_monthly_dms === null || limits.max_monthly_dms === undefined;

  const accountsSection = AUTOMATION_SECTIONS.find((s) => s.id === "accounts")!;
  const rulesSection = AUTOMATION_SECTIONS.find((s) => s.id === "rules")!;
  const flowsSection = AUTOMATION_SECTIONS.find((s) => s.id === "flows")!;
  const broadcastsSection = AUTOMATION_SECTIONS.find((s) => s.id === "broadcasts")!;
  const postsSection = AUTOMATION_SECTIONS.find((s) => s.id === "posts")!;

  const tabs: {
    id: PlanFormTab;
    label: string;
    icon: ComponentType<{ className?: string }>;
    enabledDot?: boolean;
    badge?: string;
  }[] = [
    { id: "basics", label: "Plan details", icon: SparkleIcon },
    {
      id: "accounts",
      label: "Accounts",
      icon: UsersIcon,
      enabledDot: Boolean(limits.allow_accounts),
    },
    {
      id: "rules",
      label: "AutoDMs",
      icon: BoltIcon,
      enabledDot: Boolean(limits.allow_rules),
    },
    {
      id: "flows",
      label: "DM Flows",
      icon: LayersIcon,
      enabledDot: Boolean(limits.allow_flows),
    },
    {
      id: "broadcasts",
      label: "Broadcasts",
      icon: SendIcon,
      enabledDot: Boolean(limits.allow_broadcasts),
    },
    {
      id: "posts",
      label: "Posts",
      icon: ImageIcon,
      enabledDot: Boolean(limits.allow_posts),
    },
    {
      id: "link-in-bio",
      label: "Link-in-Bio",
      icon: LinkIcon,
      badge: `${linkInBioEnabledCount}/${LINK_IN_BIO_SECTIONS.length}`,
    },
  ];
  const activeTabIndex = tabs.findIndex((t) => t.id === activeTab);
  const prevTab = activeTabIndex > 0 ? tabs[activeTabIndex - 1] : null;
  const nextTab = activeTabIndex < tabs.length - 1 ? tabs[activeTabIndex + 1] : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-6">
      {/* Compact Admin Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
            <Link
              href="/dashboard/admin/plans"
              className="inline-flex items-center gap-1 transition-colors hover:text-[var(--ink)]"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              Plans &amp; Billing
            </Link>
            <span>/</span>
            <span className="text-[var(--ink)]">
              {isEdit ? `Edit ${plan?.name}` : "New plan"}
            </span>
          </div>
          <h1 className="font-display m-0 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
            {isEdit ? `Edit ${plan?.name} plan` : "Create subscription plan"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isEdit && (
            <button
              type="button"
              onClick={handleResetToDefaults}
              className="inline-flex min-h-10 cursor-pointer items-center rounded-full border-[1.5px] border-[var(--line)] bg-white px-4 text-xs font-bold text-[var(--muted)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
            >
              Reset to new-plan defaults
            </button>
          )}
          <Link
            href="/dashboard/admin/plans"
            className="inline-flex min-h-10 items-center rounded-full border-[1.5px] border-[var(--line)] bg-white px-5 text-sm font-bold text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--primary)] px-6 text-sm font-bold text-white transition-all hover:brightness-110 disabled:opacity-60"
          >
            {submitting && <Spinner className="h-3.5 w-3.5 border-white/40 border-t-white" />}
            {isEdit ? "Save changes" : "Create plan"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-tint)] px-4 py-3 text-sm font-medium text-[var(--danger-deep)]">
          {error}
        </div>
      )}

      {/* Full-Width 2-Column Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_370px]">
        {/* Left Main Configuration Column */}
        <div className="flex min-w-0 flex-col gap-5">
          {/* Compact Section Tabs */}
          <div
            role="tablist"
            aria-label="Plan configuration sections"
            className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--line)] bg-white p-2"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    selected
                      ? "bg-[var(--primary)] text-white shadow-sm"
                      : "text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.enabledDot !== undefined && (
                    <span
                      className={`h-2 w-2 rounded-full ${
                        selected
                          ? tab.enabledDot
                            ? "bg-emerald-300"
                            : "bg-white/40"
                          : tab.enabledDot
                            ? "bg-emerald-500"
                            : "bg-zinc-300"
                      }`}
                    />
                  )}
                  {tab.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        selected
                          ? "bg-white/20 text-white"
                          : "bg-[var(--bg)] text-[var(--muted)]"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab 1: Plan details & pricing */}
          {activeTab === "basics" && (
            <section className="flex flex-col gap-5 rounded-[24px] border border-[var(--line)] bg-white p-6">
              <div>
                <h2 className="m-0 text-base font-extrabold">Plan details &amp; pricing</h2>
                <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
                  Set the plan name, price, and whether it is visible to users.
                </p>
              </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                Plan name
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!slugTouched) setSlug(slugify(e.target.value));
                  }}
                  placeholder="e.g. Starter, Pro, Agency"
                  className={inputClass}
                />
                <span className="text-[11px] font-normal text-[var(--muted)]">
                  Shown as the plan heading in the upgrade modal.
                </span>
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                Plan slug
                <input
                  type="text"
                  required
                  disabled={isDefaultFree}
                  value={slug}
                  onChange={(e) => {
                    if (isDefaultFree) return;
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  placeholder="e.g. pro"
                  className={`${inputClass} font-mono disabled:cursor-not-allowed disabled:bg-[var(--bg)] disabled:text-[var(--muted)]`}
                />
                <span className="text-[11px] font-normal text-[var(--muted)]">
                  {isDefaultFree
                    ? "Locked: non-subscribed users automatically fall back to the free slug."
                    : "Unique lowercase ID (auto-filled from name)."}
                </span>
              </label>
            </div>

            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Short tagline
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Best for growing creators automating DMs and capturing leads."
                className={inputClass}
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col gap-1.5 text-sm font-semibold">
                <label htmlFor="plan-currency">Currency</label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger id="plan-currency" className={inputClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INR">INR (₹)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                Monthly price ({currencySymbol})
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(e.target.value)}
                  className={inputClass}
                />
                <span className="text-[11px] font-normal text-[var(--muted)]">
                  Enter 0 for a free tier.
                </span>
              </label>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-1 text-sm font-semibold">
                  <span>Yearly ({currencySymbol}/mo)</span>
                  {Number.isFinite(monthlyNum) && monthlyNum > 0 && (
                    <button
                      type="button"
                      onClick={applyTwentyPercentDiscount}
                      className="text-[11px] font-bold text-[var(--primary)] hover:underline"
                    >
                      -20%
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={yearlyPrice}
                  onChange={(e) => setYearlyPrice(e.target.value)}
                  className={inputClass}
                />
                <span className="text-[11px] font-normal text-[var(--muted)]">
                  {discountPct > 0
                    ? `Saves users ${discountPct}% vs monthly.`
                    : "Per-month price when billed yearly."}
                </span>
              </div>

              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                Display order
                <input
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className={inputClass}
                />
                <span className="text-[11px] font-normal text-[var(--muted)]">
                  Lower number shows first (1, 2, 3...).
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
              <label
                className={`flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3 ${
                  isDefaultFree && isActive ? "cursor-not-allowed opacity-75" : "cursor-pointer"
                }`}
              >
                <div>
                  <span className="block text-sm font-bold">Active (visible to users)</span>
                  <span className="block text-xs text-[var(--muted)]">
                    {isDefaultFree
                      ? "Required: the default Free plan must stay active."
                      : "Turn off to hide this plan from the upgrade modal."}
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={isDefaultFree && isActive}
                  checked={isActive}
                  onChange={(e) => {
                    if (isDefaultFree && !e.target.checked) return;
                    setIsActive(e.target.checked);
                  }}
                  className="h-4 w-4 shrink-0 rounded accent-[var(--primary)] disabled:cursor-not-allowed"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3">
                <div>
                  <span className="block text-sm font-bold">Highlight as Popular</span>
                  <span className="block text-xs text-[var(--muted)]">
                    Adds the &ldquo;Popular&rdquo; badge (replaces current popular plan).
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isPopular}
                  onChange={(e) => setIsPopular(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded accent-[var(--primary)]"
                />
              </label>
            </div>

            <div className="flex flex-col gap-3 border-t border-[var(--line)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
                <div>
                  <span className="block text-sm font-bold text-[var(--ink)]">
                    Monthly DM sending limit
                  </span>
                  <span className="block text-xs text-[var(--muted)]">
                    Combined automated DMs &amp; broadcasts allowed per calendar month.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {monthlyDmsUnlimited ? (
                    <span className="rounded-xl border border-dashed border-[var(--line)] bg-white px-3.5 py-2 text-xs font-bold text-[var(--primary)]">
                      ∞ Unlimited DMs / mo
                    </span>
                  ) : (
                    <input
                      type="number"
                      min="0"
                      aria-label="Max monthly DMs"
                      value={limits.max_monthly_dms ?? ""}
                      onChange={(e) => setQuota("max_monthly_dms", parseNullableInt(e.target.value))}
                      className="w-28 rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-sm font-bold text-[var(--ink)] outline-none focus:border-[var(--primary)]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setQuota("max_monthly_dms", monthlyDmsUnlimited ? 500 : null)
                    }
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                      monthlyDmsUnlimited
                        ? "bg-[var(--primary)] text-white"
                        : "border border-[var(--line)] bg-white text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {monthlyDmsUnlimited ? "∞ Unlimited" : "Set unlimited"}
                  </button>
                </div>
              </div>

              <label
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                  limits.allow_csv_export
                    ? "border-[var(--primary)]/35 bg-white"
                    : "border-[var(--line)] bg-[var(--bg)]/60"
                }`}
              >
                <div className="min-w-0">
                  <span className="block text-sm font-bold text-[var(--ink)]">
                    CSV lead export
                  </span>
                  <span className="block text-xs text-[var(--muted)]">
                    Download captured emails from AutoDMs, DM Flows, and Lead Magnets.
                  </span>
                </div>
                <ToggleSwitch
                  checked={Boolean(limits.allow_csv_export)}
                  onChange={(val) => setFeatureFlag("allow_csv_export", val)}
                  ariaLabel="Enable CSV lead export"
                />
              </label>
            </div>
          </section>
          )}

          {/* Tab 2: Accounts */}
          {activeTab === "accounts" && (
            <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--line)] bg-white p-6">
              <div>
                <h2 className="m-0 text-base font-extrabold">Accounts</h2>
                <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
                  Control how many Instagram accounts a user can connect and whether Posts &amp; Insights are unlocked.
                </p>
              </div>
              <SectionModuleCard
                section={accountsSection}
                limits={limits}
                onToggleFeature={setFeatureFlag}
                onToggleMany={setFeatureFlags}
                onChangeQuota={setQuota}
                onChangeReplySlots={setReplySlots}
                fullSpan
              />
            </section>
          )}

          {/* Tab 3: AutoDMs */}
          {activeTab === "rules" && (
            <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--line)] bg-white p-6">
              <div>
                <h2 className="m-0 text-base font-extrabold">AutoDMs</h2>
                <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
                  Configure rule limits, trigger types, keyword quotas, public replies, lead capture, and rich formats.
                </p>
              </div>
              <SectionModuleCard
                section={rulesSection}
                limits={limits}
                onToggleFeature={setFeatureFlag}
                onToggleMany={setFeatureFlags}
                onChangeQuota={setQuota}
                onChangeReplySlots={setReplySlots}
              />
            </section>
          )}

          {/* Tab 4: DM Flows */}
          {activeTab === "flows" && (
            <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--line)] bg-white p-6">
              <div>
                <h2 className="m-0 text-base font-extrabold">DM Flows</h2>
                <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
                  Configure flow limits, max steps, targeting, interactive branching/options, and comment auto-replies.
                </p>
              </div>
              <SectionModuleCard
                section={flowsSection}
                limits={limits}
                onToggleFeature={setFeatureFlag}
                onToggleMany={setFeatureFlags}
                onChangeQuota={setQuota}
                onChangeReplySlots={setReplySlots}
              />
            </section>
          )}

          {/* Tab 5: Broadcasts */}
          {activeTab === "broadcasts" && (
            <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--line)] bg-white p-6">
              <div>
                <h2 className="m-0 text-base font-extrabold">Broadcasts</h2>
                <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
                  Allow bulk DM broadcasts to users within their 24-hour messaging window.
                </p>
              </div>
              <SectionModuleCard
                section={broadcastsSection}
                limits={limits}
                onToggleFeature={setFeatureFlag}
                onToggleMany={setFeatureFlags}
                onChangeQuota={setQuota}
                onChangeReplySlots={setReplySlots}
                fullSpan
              />
            </section>
          )}

          {activeTab === "posts" && (
            <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--line)] bg-white p-6">
              <div>
                <h2 className="m-0 text-base font-extrabold">Instagram Posts</h2>
                <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
                  Allow users to publish and schedule Instagram posts, reels, stories, and carousels.
                </p>
              </div>
              <SectionModuleCard
                section={postsSection}
                limits={limits}
                onToggleFeature={setFeatureFlag}
                onToggleMany={setFeatureFlags}
                onChangeQuota={setQuota}
                onChangeReplySlots={setReplySlots}
                fullSpan
              />
            </section>
          )}

          {/* Tab 6: Link-in-Bio */}
          {activeTab === "link-in-bio" && (
            <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--line)] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="m-0 text-base font-extrabold">Link-in-Bio sections &amp; features</h2>
                    <span className="rounded-full bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--muted)]">
                      {linkInBioEnabledCount}/{LINK_IN_BIO_SECTIONS.length} unlocked
                    </span>
                  </div>
                  <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
                    Control which Link-in-Bio sections, item limits, and customization tools are available on this plan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    toggleSectionGroup(
                      LINK_IN_BIO_SECTIONS,
                      linkInBioEnabledCount < LINK_IN_BIO_SECTIONS.length
                    )
                  }
                  className="rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--primary)] transition-colors hover:border-[var(--primary)]"
                >
                  {linkInBioEnabledCount === LINK_IN_BIO_SECTIONS.length ? "Lock all" : "Enable all"}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {LINK_IN_BIO_SECTIONS.map((section) => (
                  <SectionModuleCard
                    key={section.id}
                    section={section}
                    limits={limits}
                    onToggleFeature={setFeatureFlag}
                    onToggleMany={setFeatureFlags}
                    onChangeQuota={setQuota}
                    onChangeReplySlots={setReplySlots}
                    fullSpan={section.id === "profile"}
                  />
                ))}
              </div>

              <div className="border-t border-[var(--line)] pt-4">
                <div className="mb-3">
                  <h3 className="m-0 text-xs font-bold tracking-wider text-[var(--muted)] uppercase">
                    Analytics &amp; Branding
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {LINK_IN_BIO_EXTRAS.map((opt) => {
                    const enabled = Boolean(limits[opt.key]);
                    return (
                      <label
                        key={opt.key}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                          enabled
                            ? "border-[var(--primary)]/35 bg-white"
                            : "border-[var(--line)] bg-[var(--bg)]/60"
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-bold text-[var(--ink)]">
                            {opt.label}
                          </span>
                          <span className="block text-[11px] text-[var(--muted)]">{opt.hint}</span>
                        </div>
                        <ToggleSwitch
                          checked={enabled}
                          onChange={(val) => setFeatureFlag(opt.key, val)}
                          ariaLabel={`Enable ${opt.label}`}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Previous / Next Tab Stepper */}
          <div className="flex items-center justify-between gap-3">
            {prevTab ? (
              <button
                type="button"
                onClick={() => setActiveTab(prevTab.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-4 py-2 text-xs font-bold text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                ← {prevTab.label}
              </button>
            ) : (
              <span />
            )}
            {nextTab && (
              <button
                type="button"
                onClick={() => setActiveTab(nextTab.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-4 py-2 text-xs font-bold text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                {nextTab.label} →
              </button>
            )}
          </div>
        </div>

        {/* Right Preview & Copy Column */}
        <div className="flex flex-col gap-5 xl:sticky xl:top-6">
          {/* Live Card Preview */}
          <section className="flex flex-col gap-3.5 rounded-[24px] border border-[var(--line)] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold tracking-wider text-[var(--muted)] uppercase">
                Live Plan Preview
              </span>
              <div className="inline-flex rounded-full border border-[var(--line)] bg-[var(--bg)] p-0.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setPreviewCycle("monthly")}
                  className={`rounded-full px-2.5 py-1 transition-colors ${
                    previewCycle === "monthly" ? "bg-white text-[var(--ink)] shadow-sm" : "text-[var(--muted)]"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCycle("yearly")}
                  className={`rounded-full px-2.5 py-1 transition-colors ${
                    previewCycle === "yearly" ? "bg-white text-[var(--ink)] shadow-sm" : "text-[var(--muted)]"
                  }`}
                >
                  Yearly
                </button>
              </div>
            </div>

            <div
              className={`flex flex-col gap-3 rounded-[20px] border-[1.5px] p-4 ${
                isPopular
                  ? "border-[var(--primary)] bg-[var(--tint-faint)]"
                  : "border-[var(--line)] bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="m-0 text-lg font-extrabold tracking-[-0.02em]">
                  {name.trim() || "Plan name"}
                </h3>
                <div className="flex items-center gap-1.5">
                  {isPopular && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary)] px-2.5 py-0.5 text-[11px] font-bold text-white">
                      <SparkleIcon className="h-3 w-3" />
                      Popular
                    </span>
                  )}
                  {!isActive && (
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-600">
                      Hidden
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-3xl font-extrabold tracking-[-0.03em]">
                  {formatPreviewPrice(
                    previewCycle === "yearly" ? yearlyNum : monthlyNum,
                    currency
                  )}
                </span>
                <span className="text-xs font-medium text-[var(--muted)]">/ mo</span>
                {previewCycle === "yearly" && discountPct > 0 && (
                  <span className="ml-1 rounded-full bg-[var(--success-tint)] px-2 py-0.5 text-[11px] font-bold text-[var(--success-text)]">
                    Save {discountPct}%
                  </span>
                )}
              </div>

              <p className="m-0 text-sm text-[var(--muted)]">
                {tagline.trim() || "Short plan description appears here."}
              </p>

              <ul className="m-0 flex list-none flex-col gap-2 p-0 pt-1">
                {(previewBullets.length > 0
                  ? previewBullets
                  : ["Add feature bullets below to preview them here"]
                ).map((bullet, idx) => (
                  <li key={`${bullet}-${idx}`} className="flex items-start gap-2 text-xs">
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                        isPopular
                          ? "bg-[var(--primary)] text-white"
                          : "bg-[var(--tint)] text-[var(--primary)]"
                      }`}
                    >
                      <CheckIcon className="h-2.5 w-2.5" />
                    </span>
                    <span className={previewBullets.length === 0 ? "text-[var(--muted)]" : ""}>
                      {bullet}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Feature Bullets Editor */}
          <section className="flex flex-col gap-3 rounded-[24px] border border-[var(--line)] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="m-0 text-sm font-extrabold">Feature bullet points</h2>
                <p className="m-0 text-xs text-[var(--muted)]">
                  Shown to users on the pricing card (one per line).
                </p>
              </div>
              <button
                type="button"
                onClick={handleAutoGenerateBullets}
                className="shrink-0 rounded-full border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs font-bold text-[var(--primary)] transition-colors hover:border-[var(--primary)]"
              >
                Auto-fill
              </button>
            </div>

            <textarea
              rows={6}
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
              placeholder={"Up to 3 Instagram accounts\nUnlimited AutoDM rules\n10,000 DMs / month"}
              className="w-full rounded-xl border border-[var(--line)] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[var(--primary)]"
            />
          </section>

          {/* Payment Provider IDs */}
          <section className="flex flex-col gap-3 rounded-[24px] border border-[var(--line)] bg-white p-4">
            <div>
              <h2 className="m-0 text-sm font-extrabold">Billing provider IDs (optional)</h2>
              <p className="m-0 text-xs text-[var(--muted)]">
                Needed only when Stripe or Razorpay checkout is connected.
              </p>
            </div>

            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Monthly price ID
              <input
                type="text"
                value={providerMonthlyId}
                onChange={(e) => setProviderMonthlyId(e.target.value)}
                placeholder="price_..."
                className={`${inputClass} font-mono`}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Yearly price ID
              <input
                type="text"
                value={providerYearlyId}
                onChange={(e) => setProviderYearlyId(e.target.value)}
                placeholder="price_..."
                className={`${inputClass} font-mono`}
              />
            </label>
          </section>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--line)] pt-5">
        <Link
          href="/dashboard/admin/plans"
          className="inline-flex min-h-11 items-center rounded-full border-[1.5px] border-[var(--line)] bg-white px-5 text-sm font-bold text-[var(--ink)] hover:border-[var(--ink)]"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--primary)] px-6 text-sm font-bold text-white transition-all hover:brightness-110 disabled:opacity-60"
        >
          {submitting && <Spinner className="h-3.5 w-3.5 border-white/40 border-t-white" />}
          {isEdit ? "Save changes" : "Create plan"}
        </button>
      </div>
    </form>
  );
}
