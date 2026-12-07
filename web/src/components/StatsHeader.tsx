"use client";

import { Activity, Globe2, RefreshCw, Sparkles, UserCheck } from "lucide-react";
import { PlatformHealth } from "@/types/job";

interface StatsHeaderProps {
  totalActive: number;
  new24h: number;
  worldwideCount: number;
  platforms: PlatformHealth[];
  lastSyncAt: string | null;
  isRefreshing: boolean;
  userEmail: string | null;
  hasCv: boolean;
  onRefresh: () => void;
  onOpenHealth: () => void;
  onOpenAuthCv: () => void;
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "Never";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function StatsHeader({
  totalActive,
  new24h,
  worldwideCount,
  platforms,
  lastSyncAt,
  isRefreshing,
  userEmail,
  hasCv,
  onRefresh,
  onOpenHealth,
  onOpenAuthCv,
}: StatsHeaderProps) {
  const healthyCount = platforms.filter(
    (p) => p.latest_run?.status === "success" || p.consecutive_failures === 0
  ).length;
  const hasFailures = platforms.some((p) => p.consecutive_failures > 0);

  return (
    <header className="border-b border-hairline bg-obsidian/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1360px] flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </span>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#F3F5F7] sm:text-[28px]">
                AI Training Jobs Radar
              </h1>
            </div>
            <p className="mt-1 text-sm text-[#8D98A5]">
              First-seen aggregator across {platforms.length} live ATS feeds · Sorted newest detected first
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-hairline bg-surface px-3 py-2">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-xs text-[#8D98A5]">New 24h</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#F3F5F7]">
              {new24h}
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-hairline bg-surface px-3 py-2">
            <span className="text-xs text-[#8D98A5]">Active</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#F3F5F7]">
              {totalActive}
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-hairline bg-surface px-3 py-2">
            <Globe2 className="h-3.5 w-3.5 text-sky-400" />
            <span className="text-xs text-[#8D98A5]">Worldwide</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#F3F5F7]">
              {worldwideCount}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenHealth}
            className="flex items-center gap-2 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs font-medium text-[#C9D1D9] transition-colors hover:border-[#344052] hover:bg-elevated"
          >
            <Activity
              className={`h-3.5 w-3.5 ${hasFailures ? "text-amber-400" : "text-emerald-400"}`}
            />
            <span>
              {healthyCount}/{platforms.length} Healthy
            </span>
            <span className="text-[#6B7685]">· {formatRelativeTime(lastSyncAt)}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuthCv}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              hasCv
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20"
                : "border-hairline bg-[#F3F5F7] text-[#0B0D10] hover:bg-white"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>{hasCv ? "CV Match Active" : userEmail ? "Upload CV" : "Sign In & Match CV"}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh feed"
            className="flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs font-medium text-[#C9D1D9] transition-colors hover:border-[#344052] hover:bg-elevated disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>
    </header>
  );
}
