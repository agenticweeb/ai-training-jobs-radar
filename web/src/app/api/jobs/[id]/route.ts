import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";

const ALLOWED_STATUSES = new Set(["new", "applied", "saved", "hidden"]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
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

    const db = getServiceSupabase();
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
