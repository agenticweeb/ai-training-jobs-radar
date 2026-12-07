import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getServiceSupabase();
    const allJobs: Record<string, unknown>[] = [];
    const pageSize = 1000;

    for (let offset = 0; offset < 3000; offset += pageSize) {
      const { data, error } = await db
        .from("jobs")
        .select("*")
        .eq("is_active", true)
        .order("first_seen_at", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      if (!data || data.length === 0) break;
      allJobs.push(...data);
      if (data.length < pageSize) break;
    }

    const [{ data: platforms, error: platError }, { data: runs }] = await Promise.all([
      db.from("platforms").select("*").order("name", { ascending: true }),
      db.from("scrape_runs").select("*").order("created_at", { ascending: false }).limit(100),
    ]);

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
      jobs: allJobs,
      platforms: health,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load jobs" },
      { status: 500 }
    );
  }
}
