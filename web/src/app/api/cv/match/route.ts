import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/authServer";
import { JobMatchResult, scoreJobsAgainstCv } from "@/lib/cvMatcher";
import { getServiceSupabase } from "@/lib/supabase";
import { Job } from "@/types/job";

async function aiRerank(
  provider: "gemini" | "openai",
  apiKey: string,
  cvText: string,
  candidates: { job: Job; baseScore: number }[]
): Promise<Map<string, { score: number; reason: string }>> {
  const result = new Map<string, { score: number; reason: string }>();
  const compactJobs = candidates.map((c) => ({
    id: c.job.id,
    title: c.job.title,
    company: c.job.company,
    category: c.job.category,
    pay: c.job.pay_raw ?? "unspecified",
    location: c.job.location_raw ?? (c.job.is_worldwide ? "Worldwide" : "Remote"),
    tags: c.job.tags.slice(0, 6),
  }));

  const prompt = `You are an expert AI recruiting matcher. Given the candidate CV and the list of AI training/tech jobs below, score each job from 0 to 100 for how well it fits the candidate's actual skills, domain, languages, and location eligibility. Return ONLY valid JSON: {"matches":[{"id":"...","score":92,"reason":"1 concise sentence under 14 words"}]}.\n\nCANDIDATE CV:\n${cvText.slice(0, 4000)}\n\nJOBS:\n${JSON.stringify(compactJobs)}`;

  if (provider === "gemini") {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        }),
      }
    );
    if (!resp.ok) throw new Error(`Gemini API returned ${resp.status}`);
    const json = await resp.json();
    const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsed = JSON.parse(raw);
    for (const m of parsed.matches ?? []) {
      if (m.id && typeof m.score === "number") {
        result.set(m.id, { score: Math.min(99, Math.max(1, Math.round(m.score))), reason: String(m.reason ?? "") });
      }
    }
  } else if (provider === "openai") {
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!resp.ok) throw new Error(`OpenAI API returned ${resp.status}`);
    const json = await resp.json();
    const raw = json?.choices?.[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(raw);
    for (const m of parsed.matches ?? []) {
      if (m.id && typeof m.score === "number") {
        result.set(m.id, { score: Math.min(99, Math.max(1, Math.round(m.score))), reason: String(m.reason ?? "") });
      }
    }
  }

  return result;
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return NextResponse.json(
        { error: "Sign in to match your CV against live roles." },
        { status: 401 }
      );
    }

    const db = getServiceSupabase();
    const { data: profile } = await db
      .from("user_profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    const body = await req.json().catch(() => ({}));
    const cvText = (typeof body.cv_text === "string" ? body.cv_text : profile?.cv_text ?? "").trim();
    if (!cvText) {
      return NextResponse.json(
        { error: "Upload or paste your CV first to generate matches." },
        { status: 400 }
      );
    }

    const skills: string[] = profile?.extracted_skills ?? [];
    const countries: string[] = profile?.preferred_countries ?? ["WORLDWIDE"];
    const minPay: number = Number(profile?.min_pay_usd ?? 0) || 0;

    // Fetch all active jobs
    const allJobs: Job[] = [];
    for (let offset = 0; offset < 3000; offset += 1000) {
      const { data } = await db
        .from("jobs")
        .select("*")
        .eq("is_active", true)
        .order("source_posted_at", { ascending: false, nullsFirst: false })
        .order("first_seen_at", { ascending: false })
        .range(offset, offset + 999);
      if (!data || data.length === 0) break;
      allJobs.push(...(data as Job[]));
      if (data.length < 1000) break;
    }

    const baseScores = scoreJobsAgainstCv(allJobs, cvText, skills, countries, minPay);

    // Sort by baseScore DESC, then newest first_seen_at DESC
    const ranked = allJobs
      .map((job) => ({
        job,
        match: baseScores.get(job.id)!,
      }))
      .sort((a, b) => {
        if (b.match.score !== a.match.score) return b.match.score - a.match.score;
        const da = a.job.source_posted_at ?? a.job.first_seen_at;
        const db = b.job.source_posted_at ?? b.job.first_seen_at;
        return db.localeCompare(da);
      });

    let aiUsed = false;
    let aiWarning: string | null = null;
    const provider = (profile?.ai_provider ?? "none") as "none" | "gemini" | "openai";
    const apiKey = (profile?.ai_api_key ?? "").trim();

    if ((provider === "gemini" || provider === "openai") && apiKey) {
      try {
        const top35 = ranked.slice(0, 35).map((r) => ({ job: r.job, baseScore: r.match.score }));
        const aiMap = await aiRerank(provider, apiKey, cvText, top35);
        aiUsed = aiMap.size > 0;
        for (const item of ranked.slice(0, 35)) {
          const ai = aiMap.get(item.job.id);
          if (ai) {
            item.match.score = ai.score;
            if (ai.reason) {
              item.match.reasons = [ai.reason, ...item.match.reasons.slice(0, 2)];
            }
          }
        }
        ranked.sort((a, b) => {
          if (b.match.score !== a.match.score) return b.match.score - a.match.score;
          const da = a.job.source_posted_at ?? a.job.first_seen_at;
          const db = b.job.source_posted_at ?? b.job.first_seen_at;
          return db.localeCompare(da);
        });
      } catch (err) {
        aiWarning = err instanceof Error ? err.message : "AI rerank failed; using instant match";
      }
    }

    const matches: Record<string, JobMatchResult> = {};
    for (const r of ranked) {
      matches[r.job.id] = r.match;
    }

    return NextResponse.json({
      matches,
      aiUsed,
      aiWarning,
      totalMatched: ranked.filter((r) => r.match.score >= 45).length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "CV match failed" },
      { status: 500 }
    );
  }
}
