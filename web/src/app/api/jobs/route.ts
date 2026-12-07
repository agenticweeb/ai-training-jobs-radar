import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getServiceSupabase();

    const [{ data: jobs, error: jobsError }, { data: platforms, error: platError }, { data: runs }] =
      await Promise.all([
        db
          .from("jobs")
          .select("*")
          .eq("is_active", true)
          .order("first_seen_at", { ascending: false })
          .limit(500),
        db.from("platforms").select("*").order("name", { ascending: true }),
        db
          .from("scrape_runs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

    if (jobsError) {
      return NextResponse.json({ error: jobsError.message }, { status: 500 });
    }
    if (platError) {
      return NextResponse.json({ error: platError.message }, { status: 500 });
    }

    const latestByPlatform = new Map<string, NonNullable<typeof runs>[number]>();
    for (const run of runs ?? []) {
      if (!latestByPlatform.has(run.platform_id)) {
        latestByPlatform.set(run.platform_id, run);
      }
    }

    const health = (platforms ?? []).map((p) => ({
      ...p,
      latest_run: latestByPlatform.get(p.id) ?? null,
    }));

    return NextResponse.json({
      jobs: jobs ?? [],
      platforms: health,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load jobs" },
      { status: 500 }
    );
  }
}
