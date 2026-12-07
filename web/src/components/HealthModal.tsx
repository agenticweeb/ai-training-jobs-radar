"use client";

import { AlertTriangle, CheckCircle2, ExternalLink, X } from "lucide-react";
import { PlatformHealth } from "@/types/job";

interface HealthModalProps {
  open: boolean;
  platforms: PlatformHealth[];
  onClose: () => void;
}

export function HealthModal({ open, platforms, onClose }: HealthModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-hairline bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F3F5F7]">
              Scraper Platform Health
            </h2>
            <p className="text-xs text-[#8D98A5]">
              Latest execution telemetry from Supabase `scrape_runs`
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8D98A5] hover:bg-elevated hover:text-[#F3F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] divide-y divide-hairline overflow-y-auto px-5 py-2">
          {platforms.map((platform) => {
            const run = platform.latest_run;
            const ok = run?.status === "success" && platform.consecutive_failures === 0;
            return (
              <div
                key={platform.id}
                className="flex items-center justify-between gap-4 py-3 text-sm"
              >
                <div className="flex items-center gap-3">
                  {ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#F3F5F7]">{platform.name}</span>
                      <span className="rounded bg-obsidian px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#8D98A5]">
                        {platform.ats_type}
                      </span>
                    </div>
                    {run?.error_message && (
                      <p className="mt-0.5 text-xs text-rose-400">{run.error_message}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 text-right font-mono text-xs tabular-nums">
                  <div>
                    <div className="text-[#F3F5F7]">{run?.jobs_found ?? 0} jobs</div>
                    <div className="text-[#6B7685]">
                      {run?.duration_ms ? `${run.duration_ms}ms` : "—"}
                    </div>
                  </div>
                  <a
                    href={platform.board_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#8D98A5] hover:text-[#F3F5F7]"
                    title="Open ATS board"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
