import { RadarDashboard } from "@/components/RadarDashboard";
import { getServiceSupabase } from "@/lib/supabase";
import { Job, PlatformHealth } from "@/types/job";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const db = getServiceSupabase();

  const [{ data: jobs }, { data: platforms }, { data: runs }] = await Promise.all([
    db
      .from("jobs")
      .select("*")
      .eq("is_active", true)
      .order("first_seen_at", { ascending: false })
      .limit(500),
    db.from("platforms").select("*").order("name", { ascending: true }),
    db.from("scrape_runs").select("*").order("created_at", { ascending: false }).limit(50),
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

  return (
    <RadarDashboard
      initialJobs={(jobs as Job[]) ?? []}
      initialPlatforms={health}
    />
  );
}
