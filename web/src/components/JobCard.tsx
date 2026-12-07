"use client";

import { ArrowUpRight, Check, Sparkles, Star, X } from "lucide-react";
import { Job, UserJobStatus } from "@/types/job";

interface JobCardProps {
  job: Job;
  match?: { score: number; reasons: string[] };
  onStatusChange: (jobId: string, status: UserJobStatus) => void;
}

function getFreshness(job: Job): {
  label: string;
  tier: "fresh" | "recent" | "older";
  tooltip: string;
} {
  const postedIso = job.source_posted_at;
  const seenTooltip = `Detected by radar: ${new Date(job.first_seen_at).toLocaleString()}`;

  if (!postedIso) {
    const diffMs = Date.now() - new Date(job.first_seen_at).getTime();
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    const hrs = Math.floor(mins / 60);
    const days = Math.floor(hrs / 24);
    const seenLabel = mins < 60 ? `${mins}m ago` : hrs < 24 ? `${hrs}h ago` : `${days}d ago`;
    return {
      label: `Detected ${seenLabel}`,
      tier: "older",
      tooltip: `Platform did not publish a post date · ${seenTooltip}`,
    };
  }

  const diffMs = Date.now() - new Date(postedIso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  const postedTooltip = `Posted by ${job.company}: ${new Date(postedIso).toLocaleString()} · ${seenTooltip}`;

  if (mins < 60) {
    return { label: `POSTED • ${mins}m ago`, tier: "fresh", tooltip: postedTooltip };
  }
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) {
    return { label: `Posted ${hrs}h ago`, tier: "fresh", tooltip: postedTooltip };
  }
  const days = Math.floor(hrs / 24);
  if (days <= 7) {
    return { label: `Posted ${days}d ago`, tier: "recent", tooltip: postedTooltip };
  }
  return { label: `Posted ${days}d ago`, tier: "older", tooltip: postedTooltip };
}

function cleanSnippet(raw: string | null): string | null {
  if (!raw) return null;
  const decoded = raw
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
  const stripped = decoded.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return stripped || null;
}

export function JobCard({ job, match, onStatusChange }: JobCardProps) {
  const freshness = getFreshness(job);
  const snippet = cleanSnippet(job.description_snippet);
  const isApplied = job.user_status === "applied";
  const isSaved = job.user_status === "saved";

  return (
    <article
      className={`group flex flex-col justify-between rounded-xl border bg-surface p-4 transition-colors duration-150 ${
        isApplied
          ? "border-emerald-500/30 opacity-75"
          : "border-hairline hover:border-[#323C4A]"
      }`}
    >
      <div>
        {/* Meta Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-hairline bg-elevated px-2 py-0.5 text-xs font-medium text-[#D0D7DE]">
              {job.company}
            </span>
            <span className="rounded-md bg-[#1D242E] px-2 py-0.5 text-xs font-medium text-[#9BA7B4]">
              {job.category}
            </span>
          </div>

          {freshness.tier === "fresh" && (
            <span
              title={freshness.tooltip}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              {freshness.label}
            </span>
          )}
          {freshness.tier === "recent" && (
            <span
              title={freshness.tooltip}
              className="rounded-md bg-sky-500/15 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-300"
            >
              {freshness.label}
            </span>
          )}
          {freshness.tier === "older" && (
            <span title={freshness.tooltip} className="font-mono text-[11px] text-[#6B7685]">
              {freshness.label}
            </span>
          )}
        </div>

        {/* Title */}
        <div className="mt-2.5 flex items-start justify-between gap-2">
          <h2 className="font-display text-base font-semibold leading-snug text-[#F3F5F7] group-hover:text-white">
            {job.title}
          </h2>
          {match && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                match.score >= 70
                  ? "bg-emerald-500/20 text-emerald-300"
                  : match.score >= 45
                  ? "bg-sky-500/15 text-sky-300"
                  : "bg-elevated text-[#8D98A5]"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {match.score}%
            </span>
          )}
        </div>

        {match && match.reasons.length > 0 && (
          <p className="mt-1.5 text-[11px] font-medium text-emerald-300/90">
            {match.reasons.join(" · ")}
          </p>
        )}

        {/* Pay + Location Row */}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {job.pay_raw && (
            <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-emerald-300">
              {job.pay_raw}
            </span>
          )}
          {job.is_worldwide && (
            <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
              Worldwide
            </span>
          )}
          {job.countries
            .filter((c) => c !== "WORLDWIDE" && c !== "REMOTE")
            .slice(0, 3)
            .map((country) => (
              <span
                key={country}
                className="rounded-md border border-hairline bg-obsidian px-2 py-0.5 font-mono text-[11px] text-[#9BA7B4]"
              >
                {country}
              </span>
            ))}
          {job.location_raw && (
            <span className="truncate text-xs text-[#8D98A5]">{job.location_raw}</span>
          )}
        </div>

        {/* Snippet */}
        {snippet && (
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#8D98A5]">
            {snippet}
          </p>
        )}
      </div>

      {/* Action Footer */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-hairline pt-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onStatusChange(job.id, isApplied ? "new" : "applied")}
            title={isApplied ? "Unmark applied" : "Mark as applied"}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isApplied
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-hairline bg-obsidian text-[#8D98A5] hover:border-[#344052] hover:text-[#F3F5F7]"
            }`}
          >
            <Check className="h-3.5 w-3.5" />
            <span>{isApplied ? "Applied" : "Mark Applied"}</span>
          </button>

          <button
            type="button"
            onClick={() => onStatusChange(job.id, isSaved ? "new" : "saved")}
            title={isSaved ? "Remove from saved" : "Save job"}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
              isSaved
                ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                : "border-hairline bg-obsidian text-[#8D98A5] hover:border-[#344052] hover:text-[#F3F5F7]"
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${isSaved ? "fill-amber-300" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => onStatusChange(job.id, "hidden")}
            title="Hide job"
            className="inline-flex items-center rounded-md border border-hairline bg-obsidian px-2 py-1.5 text-xs text-[#8D98A5] transition-colors hover:border-rose-500/40 hover:text-rose-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <a
          href={job.apply_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#06120D] transition-colors hover:bg-emerald-400"
        >
          <span>Apply Now</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </article>
  );
}
