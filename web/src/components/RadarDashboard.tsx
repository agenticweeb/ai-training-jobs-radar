"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Job, JobFilters, PlatformHealth, UserJobStatus } from "@/types/job";
import { AuthCvModal, UserProfileData } from "./AuthCvModal";
import { CountryOption, FilterBar } from "./FilterBar";
import { HealthModal } from "./HealthModal";
import { JobCard } from "./JobCard";
import { StatsHeader } from "./StatsHeader";

interface RadarDashboardProps {
  initialJobs: Job[];
  initialPlatforms: PlatformHealth[];
}

interface MatchMap {
  [jobId: string]: { score: number; reasons: string[] };
}

const DEFAULT_FILTERS: JobFilters = {
  country: "ALL",
  category: "All",
  minPay: 0,
  hideActioned: true,
  showSavedOnly: false,
  platform: "ALL",
  search: "",
};

const COUNTRY_NAMES: Record<string, string> = {
  WORLDWIDE: "Worldwide",
  REMOTE: "Remote",
  KE: "Kenya",
  US: "United States",
  UK: "United Kingdom",
  CA: "Canada",
  NG: "Nigeria",
  ZA: "South Africa",
  GH: "Ghana",
  EG: "Egypt",
  IN: "India",
  PK: "Pakistan",
  PH: "Philippines",
  DE: "Germany",
  FR: "France",
  ES: "Spain",
  PL: "Poland",
  BR: "Brazil",
  MX: "Mexico",
  JP: "Japan",
  SG: "Singapore",
  EU: "Europe / EU",
  LATAM: "Latin America",
  AU: "Australia",
};

export function RadarDashboard({
  initialJobs,
  initialPlatforms,
}: RadarDashboardProps) {
  const [jobs, setJobs] = useState<Job[]>(initialJobs);
  const [platforms, setPlatforms] = useState<PlatformHealth[]>(initialPlatforms);
  const [filters, setFilters] = useState<JobFilters>(DEFAULT_FILTERS);
  const [healthOpen, setHealthOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [matches, setMatches] = useState<MatchMap>({});
  const [aiUsed, setAiUsed] = useState(false);
  const [forYouMode, setForYouMode] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 24;

  const runCvMatch = useCallback(async (token: string, cvText?: string) => {
    const res = await fetch("/api/cv/match", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(cvText ? { cv_text: cvText } : {}),
    });
    if (res.ok) {
      const data = await res.json();
      setMatches(data.matches ?? {});
      setAiUsed(Boolean(data.aiUsed));
      setForYouMode(true);
    }
  }, []);

  const loadUserContext = useCallback(
    async (token: string) => {
      const [jobsRes, profRes] = await Promise.all([
        fetch("/api/jobs", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch("/api/profile", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (jobsRes.ok) {
        const jData = await jobsRes.json();
        setJobs(jData.jobs ?? []);
        setPlatforms(jData.platforms ?? []);
      }
      if (profRes.ok) {
        const pData = await profRes.json();
        setProfile(pData.profile ?? null);
        if (pData.profile?.cv_text) {
          await runCvMatch(token, pData.profile.cv_text);
        }
      }
    },
    [runCvMatch]
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      if (session?.access_token) {
        setUserEmail(session.user.email ?? null);
        setAccessToken(session.access_token);
        loadUserContext(session.access_token);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        setUserEmail(session.user.email ?? null);
        setAccessToken(session.access_token);
        loadUserContext(session.access_token);
      } else {
        setUserEmail(null);
        setAccessToken(null);
        setProfile(null);
        setMatches({});
        setAiUsed(false);
        setForYouMode(false);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const { stats, platformCounts, countryOptions } = useMemo(() => {
    const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
    const pCounts: Record<string, number> = {};
    const cCounts: Record<string, number> = {};
    let new24h = 0;
    let worldwideCount = 0;

    for (const j of jobs) {
      pCounts[j.platform_id] = (pCounts[j.platform_id] ?? 0) + 1;
      if (j.source_posted_at && new Date(j.source_posted_at).getTime() >= cutoff24h) new24h += 1;
      if (j.is_worldwide) {
        worldwideCount += 1;
        cCounts.WORLDWIDE = (cCounts.WORLDWIDE ?? 0) + 1;
      }
      if (j.is_remote) {
        cCounts.REMOTE = (cCounts.REMOTE ?? 0) + 1;
      }
      for (const c of j.countries) {
        if (c === "WORLDWIDE" || c === "REMOTE") continue;
        cCounts[c] = (cCounts[c] ?? 0) + 1;
      }
    }

    let lastSyncAt: string | null = null;
    for (const p of platforms) {
      const candidate = p.latest_run?.created_at ?? p.last_success_at;
      if (candidate && (!lastSyncAt || candidate > lastSyncAt)) {
        lastSyncAt = candidate;
      }
    }

    const cOpts: CountryOption[] = Object.entries(cCounts)
      .map(([code, count]) => ({
        code,
        label: COUNTRY_NAMES[code] ?? code,
        count,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      stats: {
        totalActive: jobs.length,
        new24h,
        worldwideCount,
        lastSyncAt,
      },
      platformCounts: pCounts,
      countryOptions: cOpts,
    };
  }, [jobs, platforms]);

  const hasMatches = Object.keys(matches).length > 0;

  const filteredJobs = useMemo(() => {
    const q = filters.search.trim().toLowerCase();

    const list = jobs.filter((job) => {
      if (filters.showSavedOnly && job.user_status !== "saved") {
        return false;
      }
      if (
        filters.hideActioned &&
        !filters.showSavedOnly &&
        (job.user_status === "applied" || job.user_status === "hidden")
      ) {
        return false;
      }
      if (filters.platform !== "ALL" && job.platform_id !== filters.platform) {
        return false;
      }
      if (filters.category !== "All" && job.category !== filters.category) {
        return false;
      }
      if (filters.country !== "ALL") {
        if (filters.country === "WORLDWIDE" && !job.is_worldwide) {
          return false;
        } else if (filters.country === "REMOTE" && !job.is_remote) {
          return false;
        } else if (
          filters.country !== "WORLDWIDE" &&
          filters.country !== "REMOTE" &&
          !job.countries.includes(filters.country) &&
          !job.is_worldwide
        ) {
          return false;
        }
      }
      if (filters.minPay > 0) {
        if (job.pay_max_usd === null || job.pay_max_usd < filters.minPay) {
          return false;
        }
      }
      if (q) {
        const haystack = `${job.title} ${job.company} ${job.category} ${job.location_raw ?? ""} ${job.tags.join(" ")}`.toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });

    if (forYouMode && hasMatches) {
      return [...list].sort((a, b) => {
        const sa = matches[a.id]?.score ?? 0;
        const sb = matches[b.id]?.score ?? 0;
        if (sb !== sa) return sb - sa;
        const da = a.source_posted_at ?? a.first_seen_at;
        const db = b.source_posted_at ?? b.first_seen_at;
        return db.localeCompare(da);
      });
    }

    return list;
  }, [jobs, filters, forYouMode, hasMatches, matches]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedJobs = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredJobs.slice(start, start + PAGE_SIZE);
  }, [filteredJobs, safePage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters, forYouMode]);

  function goToPage(page: number) {
    const clamped = Math.max(1, Math.min(totalPages, page));
    setCurrentPage(clamped);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      const headers: Record<string, string> = {};
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch("/api/jobs", { cache: "no-store", headers });
      if (res.ok) {
        const data = await res.json();
        setJobs(data.jobs ?? []);
        setPlatforms(data.platforms ?? []);
      }
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleStatusChange(jobId: string, nextStatus: UserJobStatus) {
    const previous = jobs;
    setJobs((curr) =>
      curr.map((j) => (j.id === jobId ? { ...j, user_status: nextStatus } : j))
    );

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const res = await fetch(`/api/jobs/${jobId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ user_status: nextStatus }),
    });

    if (!res.ok) {
      setJobs(previous);
    }
  }

  function handleToggleForYou() {
    if (!hasMatches) {
      setAuthModalOpen(true);
      return;
    }
    setForYouMode((prev) => !prev);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setAuthModalOpen(false);
  }

  return (
    <div className="min-h-screen bg-obsidian">
      <StatsHeader
        totalActive={stats.totalActive}
        new24h={stats.new24h}
        worldwideCount={stats.worldwideCount}
        platforms={platforms}
        lastSyncAt={stats.lastSyncAt}
        isRefreshing={isRefreshing}
        userEmail={userEmail}
        hasCv={Boolean(profile?.cv_text)}
        onRefresh={handleRefresh}
        onOpenHealth={() => setHealthOpen(true)}
        onOpenAuthCv={() => setAuthModalOpen(true)}
      />

      <FilterBar
        filters={filters}
        platforms={platforms}
        platformCounts={platformCounts}
        countryOptions={countryOptions}
        filteredCount={filteredJobs.length}
        forYouMode={forYouMode}
        hasMatches={hasMatches}
        aiUsed={aiUsed}
        onToggleForYou={handleToggleForYou}
        onChange={setFilters}
      />

      <main className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6">
        {filteredJobs.length === 0 ? (
          <div className="rounded-xl border border-hairline bg-surface px-6 py-16 text-center">
            <p className="font-display text-base font-medium text-[#F3F5F7]">
              No matching roles found
            </p>
            <p className="mt-1 text-sm text-[#8D98A5]">
              Adjust your country, category, or pay filters to widen the radar.
            </p>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="mt-4 rounded-lg border border-hairline bg-obsidian px-4 py-2 text-xs font-medium text-[#F3F5F7] hover:border-[#344052]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {paginatedJobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  match={forYouMode ? matches[job.id] : undefined}
                  onStatusChange={handleStatusChange}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <nav
                aria-label="Pagination"
                className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-hairline bg-surface px-4 py-3"
              >
                <span className="font-mono text-xs text-[#8D98A5]">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredJobs.length)} of {filteredJobs.length} roles
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => goToPage(safePage - 1)}
                    disabled={safePage <= 1}
                    className="rounded-lg border border-hairline bg-obsidian px-3 py-1.5 text-xs font-medium text-[#D0D7DE] hover:border-[#344052] disabled:opacity-40"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(
                      (p) =>
                        p === 1 ||
                        p === totalPages ||
                        Math.abs(p - safePage) <= 1
                    )
                    .reduce<(number | "ellipsis")[]>((acc, p, idx, arr) => {
                      if (idx > 0 && p - (arr[idx - 1] as number) > 1) {
                        acc.push("ellipsis");
                      }
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((item, idx) =>
                      item === "ellipsis" ? (
                        <span key={`e-${idx}`} className="px-1.5 text-xs text-[#6B7685]">
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => goToPage(item)}
                          className={`min-w-[32px] rounded-lg px-2.5 py-1.5 font-mono text-xs font-medium transition-colors ${
                            item === safePage
                              ? "bg-emerald-500 font-semibold text-[#06120D]"
                              : "border border-hairline bg-obsidian text-[#8D98A5] hover:border-[#344052] hover:text-[#F3F5F7]"
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}

                  <button
                    type="button"
                    onClick={() => goToPage(safePage + 1)}
                    disabled={safePage >= totalPages}
                    className="rounded-lg border border-hairline bg-obsidian px-3 py-1.5 text-xs font-medium text-[#D0D7DE] hover:border-[#344052] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </nav>
            )}
          </>
        )}
      </main>

      <HealthModal
        open={healthOpen}
        platforms={platforms}
        onClose={() => setHealthOpen(false)}
      />

      <AuthCvModal
        open={authModalOpen}
        userEmail={userEmail}
        accessToken={accessToken}
        profile={profile}
        onClose={() => setAuthModalOpen(false)}
        onMatched={(savedProfile) => {
          setProfile(savedProfile);
          if (accessToken) {
            runCvMatch(accessToken, savedProfile.cv_text ?? undefined);
          }
        }}
        onSignOut={handleSignOut}
      />
    </div>
  );
}
