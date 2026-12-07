import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/authServer";
import { extractPreferredCountriesFromText, extractSkillsFromText } from "@/lib/cvMatcher";
import { getServiceSupabase } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getServiceSupabase();
  const { data, error } = await db
    .from("user_profiles")
    .select(
      "user_id, full_name, cv_filename, cv_text, extracted_skills, preferred_countries, min_pay_usd, ai_provider, ai_api_key, updated_at"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ profile: null });
  }

  const { ai_api_key, ...safeProfile } = data;
  return NextResponse.json({
    profile: {
      ...safeProfile,
      has_ai_key: Boolean(ai_api_key),
    },
  });
}

export async function PUT(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const cvText = typeof body.cv_text === "string" ? body.cv_text.trim() : "";

  const extractedSkills =
    Array.isArray(body.extracted_skills) && body.extracted_skills.length > 0
      ? body.extracted_skills
      : cvText
      ? extractSkillsFromText(cvText)
      : [];

  const preferredCountries =
    Array.isArray(body.preferred_countries) && body.preferred_countries.length > 0
      ? body.preferred_countries
      : cvText
      ? extractPreferredCountriesFromText(cvText)
      : ["WORLDWIDE"];

  const payload: Record<string, unknown> = {
    user_id: user.id,
    full_name: typeof body.full_name === "string" ? body.full_name.trim() : null,
    cv_filename: typeof body.cv_filename === "string" ? body.cv_filename.trim() : null,
    cv_text: cvText || null,
    extracted_skills: extractedSkills,
    preferred_countries: preferredCountries,
    min_pay_usd: Number(body.min_pay_usd ?? 0) || 0,
    ai_provider: ["none", "gemini", "openai"].includes(body.ai_provider)
      ? body.ai_provider
      : "none",
    updated_at: new Date().toISOString(),
  };

  if (typeof body.ai_api_key === "string" && body.ai_api_key.trim()) {
    payload.ai_api_key = body.ai_api_key.trim();
  } else if (body.clear_ai_key === true) {
    payload.ai_api_key = null;
    payload.ai_provider = "none";
  }

  const db = getServiceSupabase();
  const { data, error } = await db
    .from("user_profiles")
    .upsert(payload, { onConflict: "user_id" })
    .select(
      "user_id, full_name, cv_filename, cv_text, extracted_skills, preferred_countries, min_pay_usd, ai_provider, ai_api_key, updated_at"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { ai_api_key, ...safeProfile } = data;
  return NextResponse.json({
    profile: {
      ...safeProfile,
      has_ai_key: Boolean(ai_api_key),
    },
  });
}
