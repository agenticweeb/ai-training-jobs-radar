import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/authServer";
import { getServiceSupabase } from "@/lib/supabase";

const ALLOWED_STATUSES = new Set(["new", "applied", "saved", "hidden"]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const user = await getUserFromRequest(req);
    const db = getServiceSupabase();

    if (user) {
      const status = typeof body.user_status === "string" ? body.user_status : "new";
      if (!ALLOWED_STATUSES.has(status)) {
        return NextResponse.json({ error: "Invalid user_status" }, { status: 400 });
      }
      const { error } = await db.from("user_job_actions").upsert(
        {
          user_id: user.id,
          job_id: id,
          status,
          notes: typeof body.user_notes === "string" ? body.user_notes : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,job_id" }
      );
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, user_status: status });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.user_status === "string") {
      if (!ALLOWED_STATUSES.has(body.user_status)) {
        return NextResponse.json({ error: "Invalid user_status" }, { status: 400 });
      }
      updates.user_status = body.user_status;
    }
    if (typeof body.user_notes === "string" || body.user_notes === null) {
      updates.user_notes = body.user_notes;
    }

    const { data, error } = await db
      .from("jobs")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ job: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed" },
      { status: 500 }
    );
  }
}
