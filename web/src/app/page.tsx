import { RadarDashboard } from "@/components/RadarDashboard";
import { getServiceSupabase } from "@/lib/supabase";
import { Job, PlatformHealth } from "@/types/job";

export const dynamic = "force-dynamic";

async function fetchAllActiveJobs(): Promise<Job[]> {
  const db = getServiceSupabase();
  const allJobs: Job[] = [];
  const pageSize = 1000;

  for (let offset = 0; offset < 3000; offset += pageSize) {
    const { data, error } = await db
      .from("jobs")
      .select("*")
      .eq("is_active", true)
      .order("source_posted_at", { ascending: false, nullsFirst: false })
      .order("first_seen_at", { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error || !data || data.length === 0) break;
    allJobs.push(...(data as Job[]));
    if (data.length < pageSize) break;
  }

  return allJobs;
}

export default async function HomePage() {
  const db = getServiceSupabase();

  const [jobs, { data: platforms }, { data: runs }] = await Promise.all([
    fetchAllActiveJobs(),
    db.from("platforms").select("*").order("name", { ascending: true }),
    db.from("scrape_runs").select("*").order("created_at", { ascending: false }).limit(100),
  ]);

  const latestByPlatform = new Map<string, NonNullable<typeof runs>[number]>();
  for (const run of runs ?? []) {
    if (!latestByPlatform.has(run.platform_id)) {
      latestByPlatform.set(run.platform_id, run);
    }
  }

  const health: PlatformHealth[] = (platforms ?? []).map((p) => ({
    ...p,
    latest_run: latestByPlatform.get(p.id) ?? null,
  }));

  return <RadarDashboard initialJobs={jobs} initialPlatforms={health} />;
}
