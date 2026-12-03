"use client";

import { SparkleIcon } from "@/components/icons";
import type { ContentIntelligenceSummary } from "@/lib/instagram/contentIntelligence";
import type { NormalizedMediaItem } from "@/lib/instagram/insightsTypes";

function truncateCaption(caption: string | null, max = 56): string {
  if (!caption) return "Untitled post";
  const single = caption.replace(/\s+/g, " ").trim();
  return single.length > max ? `${single.slice(0, max - 1)}…` : single;
}

function formatMetric(value: number): string {
  return value.toLocaleString("en-US");
}

export function ContentIntelligenceCard({
  summary,
  loading,
  onSelectPost,
}: {
  summary: ContentIntelligenceSummary;
  loading: boolean;
  onSelectPost?: (post: NormalizedMediaItem) => void;
}) {
  const highlights: Array<{
    label: string;
    value: string;
    post: NormalizedMediaItem;
    tone: string;
  }> = [
    ...(summary.bestByViews
      ? [
          {
            label: "Best by views",
            value: `${formatMetric(summary.bestByViews.value)} views`,
            post: summary.bestByViews.post,
            tone: "var(--tint)",
          },
        ]
      : []),
    ...(summary.bestByReach
      ? [
          {
            label: "Best by reach",
            value: `${formatMetric(summary.bestByReach.value)} reach`,
            post: summary.bestByReach.post,
            tone: "var(--tint2)",
          },
        ]
      : []),
    ...(summary.mostEngaging
      ? [
          {
            label: "Most engaging",
            value: `${formatMetric(summary.mostEngaging.value)} interactions`,
            post: summary.mostEngaging.post,
            tone: "var(--success-tint)",
          },
        ]
      : []),
    ...(summary.mostSharesSaves && summary.mostSharesSaves.combined > 0
      ? [
          {
            label: "Most shared & saved",
            value: `${formatMetric(summary.mostSharesSaves.shares)} shares · ${formatMetric(summary.mostSharesSaves.saves)} saves`,
            post: summary.mostSharesSaves.post,
            tone: "var(--warning-tint)",
          },
        ]
      : []),
  ];

  return (
    <section
      className="rounded-[28px] border-[1.5px] p-6"
      style={{ borderColor: "var(--line)", backgroundColor: "var(--bg)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-2xl"
            style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
          >
            <SparkleIcon className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3 className="text-base font-extrabold tracking-tight" style={{ color: "var(--ink)" }}>
              Content Performance Intelligence
            </h3>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Grounded strictly in your loaded posts and available insights
            </p>
          </div>
        </div>
        {loading && (
          <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
            Analyzing recent posts…
          </span>
        )}
      </div>

      {summary.takeaways.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {summary.takeaways.map((line, i) => (
            <li
              key={i}
              className="rounded-2xl bg-white px-4 py-3 text-sm font-medium"
              style={{ color: "var(--ink)", border: "1px solid var(--line)" }}
            >
              {line}
            </li>
          ))}
        </ul>
      )}

      {highlights.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {highlights.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onSelectPost?.(item.post)}
              className="flex flex-col items-start gap-1 rounded-2xl p-4 text-left transition-transform hover:-translate-y-0.5"
              style={{ backgroundColor: item.tone }}
            >
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                {item.label}
              </span>
              <span className="text-base font-extrabold" style={{ color: "var(--ink)" }}>
                {item.value}
              </span>
              <span className="line-clamp-1 text-xs font-medium" style={{ color: "var(--muted)" }}>
                {truncateCaption(item.post.caption)}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
