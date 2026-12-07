"use client";

import { Bookmark, EyeOff, Globe2, Search, Sparkles, X } from "lucide-react";
import { JobFilters, PlatformHealth } from "@/types/job";

export interface CountryOption {
  code: string;
  label: string;
  count: number;
}

interface FilterBarProps {
  filters: JobFilters;
  platforms: PlatformHealth[];
  platformCounts: Record<string, number>;
  countryOptions: CountryOption[];
  filteredCount: number;
  forYouMode: boolean;
  hasMatches: boolean;
  aiUsed: boolean;
  onToggleForYou: () => void;
  onChange: (next: JobFilters) => void;
}

const QUICK_COUNTRY_PILLS = [
  { label: "All", value: "ALL" },
  { label: "Worldwide", value: "WORLDWIDE" },
  { label: "Kenya", value: "KE" },
  { label: "US", value: "US" },
  { label: "Remote", value: "REMOTE" },
];

const CATEGORY_OPTIONS = [
  "All",
  "RLHF",
  "Coding",
  "STEM",
  "Multilingual",
  "Audio/Video",
  "Generalist",
];

const PAY_OPTIONS = [
  { label: "Any Pay", value: 0 },
  { label: "$15+/hr", value: 15 },
  { label: "$25+/hr", value: 25 },
  { label: "$40+/hr", value: 40 },
];

export function FilterBar({
  filters,
  platforms,
  platformCounts,
  countryOptions,
  filteredCount,
  forYouMode,
  hasMatches,
  aiUsed,
  onToggleForYou,
  onChange,
}: FilterBarProps) {
  const update = (patch: Partial<JobFilters>) => onChange({ ...filters, ...patch });

  return (
    <section className="sticky top-0 z-20 border-b border-hairline bg-obsidian/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1360px] flex-col gap-3 px-4 py-3.5 sm:px-6">
        {/* Top Row: Search + Country Dropdown + Platform Dropdown + Pay + Toggles */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7685]" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => update({ search: e.target.value })}
              placeholder="Search role, company, Python, Swahili, RLHF..."
              className="w-full rounded-lg border border-hairline bg-surface py-2 pl-9 pr-8 text-sm text-[#F3F5F7] placeholder-[#6B7685] outline-none transition-colors focus:border-emerald-500/60"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => update({ search: "" })}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7685] hover:text-[#F3F5F7]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="relative flex items-center">
            <Globe2 className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#8D98A5]" />
            <select
              value={filters.country}
              onChange={(e) => update({ country: e.target.value })}
              aria-label="Filter by country"
              className="rounded-lg border border-hairline bg-surface py-2 pl-8 pr-3 text-xs font-medium text-[#D0D7DE] outline-none focus:border-emerald-500/60"
            >
              <option value="ALL">All Countries</option>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label} ({c.count})
                </option>
              ))}
            </select>
          </div>

          <select
            value={filters.platform}
            onChange={(e) => update({ platform: e.target.value })}
            aria-label="Filter by platform"
            className="rounded-lg border border-hairline bg-surface px-3 py-2 text-xs font-medium text-[#D0D7DE] outline-none focus:border-emerald-500/60"
          >
            <option value="ALL">All Platforms ({platforms.length})</option>
            {platforms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({platformCounts[p.id] ?? 0})
              </option>
            ))}
          </select>

          <select
            value={filters.minPay}
            onChange={(e) => update({ minPay: Number(e.target.value) })}
            aria-label="Minimum hourly pay"
            className="rounded-lg border border-hairline bg-surface px-3 py-2 text-xs font-medium text-[#D0D7DE] outline-none focus:border-emerald-500/60"
          >
            {PAY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => update({ showSavedOnly: !filters.showSavedOnly })}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              filters.showSavedOnly
                ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
                : "border-hairline bg-surface text-[#8D98A5] hover:text-[#F3F5F7]"
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Saved</span>
          </button>

          <button
            type="button"
            onClick={() => update({ hideActioned: !filters.hideActioned })}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              filters.hideActioned
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-hairline bg-surface text-[#8D98A5] hover:text-[#F3F5F7]"
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>Hide Applied & Hidden</span>
          </button>

          <span className="ml-auto font-mono text-xs tabular-nums text-[#8D98A5]">
            {filteredCount} {filteredCount === 1 ? "role" : "roles"}
          </span>
        </div>

        {/* Bottom Row: For You + Quick Country Pills & Category Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleForYou}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                forYouMode
                  ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
                  : "border-hairline bg-surface text-[#C9D1D9] hover:border-emerald-500/40 hover:text-white"
              }`}
            >
              <Sparkles className="h-3 w-3 text-emerald-400" />
              <span>{hasMatches ? (aiUsed ? "For You (AI Ranked)" : "For You (CV Match)") : "For You (Add CV)"}</span>
            </button>

            <span className="mx-0.5 h-4 w-px bg-hairline" />

            {QUICK_COUNTRY_PILLS.map((opt) => {
              const active = filters.country === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update({ country: opt.value })}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#F3F5F7] text-[#0B0D10]"
                      : "bg-surface text-[#8D98A5] hover:bg-elevated hover:text-[#F3F5F7]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_OPTIONS.map((cat) => {
              const active = filters.category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => update({ category: cat })}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                      : "border-hairline bg-surface text-[#8D98A5] hover:border-[#344052] hover:text-[#F3F5F7]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
