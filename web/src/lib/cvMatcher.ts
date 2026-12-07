import { Job } from "@/types/job";

export interface JobMatchResult {
  jobId: string;
  score: number;
  reasons: string[];
}

const SKILL_DICTIONARY = [
  "python", "typescript", "javascript", "react", "next.js", "node.js", "java",
  "c++", "rust", "golang", "sql", "postgres", "aws", "docker", "kubernetes",
  "pytorch", "tensorflow", "llm", "rlhf", "prompt engineering", "evaluation",
  "annotation", "rubric", "red teaming", "safety", "nlp", "computer vision",
  "math", "mathematics", "statistics", "physics", "chemistry", "biology",
  "medicine", "medical", "healthcare", "nursing", "legal", "law", "finance",
  "accounting", "economics", "education", "teaching", "research", "phd",
  "writing", "editing", "copywriting", "journalism", "translation", "localization",
  "bilingual", "swahili", "french", "spanish", "arabic", "german", "portuguese",
  "japanese", "korean", "mandarin", "hindi", "audio", "voice", "transcription",
  "speech", "video", "data analysis", "excel", "product", "qa", "testing",
];

const COUNTRY_HINTS: Record<string, RegExp> = {
  KE: /\b(kenya|nairobi|mombasa)\b/i,
  US: /\b(united states|usa|new york|san francisco|california|texas)\b/i,
  UK: /\b(united kingdom|london|uk|england)\b/i,
  CA: /\b(canada|toronto|vancouver|montreal)\b/i,
  NG: /\b(nigeria|lagos|abuja)\b/i,
  ZA: /\b(south africa|cape town|johannesburg)\b/i,
  IN: /\b(india|bengaluru|bangalore|mumbai|delhi)\b/i,
  PH: /\b(philippines|manila)\b/i,
  DE: /\b(germany|berlin|munich)\b/i,
};

export function extractSkillsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const skill of SKILL_DICTIONARY) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) {
      found.push(skill);
    }
  }
  return found.slice(0, 30);
}

export function extractPreferredCountriesFromText(text: string): string[] {
  const countries: string[] = ["WORLDWIDE"];
  for (const [code, regex] of Object.entries(COUNTRY_HINTS)) {
    if (regex.test(text)) {
      countries.push(code);
    }
  }
  return countries;
}

export function scoreJobsAgainstCv(
  jobs: Job[],
  cvText: string,
  explicitSkills: string[],
  preferredCountries: string[],
  minPayUsd: number
): Map<string, JobMatchResult> {
  const cvLower = cvText.toLowerCase();
  const skills = Array.from(
    new Set([
      ...explicitSkills.map((s) => s.toLowerCase().trim()).filter(Boolean),
      ...extractSkillsFromText(cvLower),
    ])
  );

  // Extract meaningful CV words (>=4 chars) for broad domain matching
  const cvWords = new Set(
    cvLower
      .split(/[^a-z0-9+#]+/)
      .filter((w) => w.length >= 4 && !["with", "that", "this", "from", "have", "your", "work", "experience", "years", "using", "team"].includes(w))
  );

  const results = new Map<string, JobMatchResult>();
  const now = Date.now();

  for (const job of jobs) {
    const haystack = `${job.title} ${job.category} ${job.tags.join(" ")} ${job.description_snippet ?? ""}`.toLowerCase();
    const titleLower = job.title.toLowerCase();
    const reasons: string[] = [];
    let score = 15; // Base score for active AI training/tech role

    // 1. Direct skill hits (up to +50)
    const matchedSkills: string[] = [];
    for (const sk of skills) {
      if (haystack.includes(sk)) {
        matchedSkills.push(sk);
        score += titleLower.includes(sk) ? 14 : 8;
      }
    }
    if (matchedSkills.length > 0) {
      reasons.push(`Skills: ${matchedSkills.slice(0, 4).join(", ")}`);
    }

    // 2. Title keyword overlap with CV vocabulary (up to +20)
    const titleWords = titleLower.split(/[^a-z0-9+#]+/).filter((w) => w.length >= 4);
    const titleHits = titleWords.filter((w) => cvWords.has(w));
    if (titleHits.length > 0) {
      score += Math.min(20, titleHits.length * 7);
      if (matchedSkills.length === 0) {
        reasons.push(`Role match: ${Array.from(new Set(titleHits)).slice(0, 3).join(", ")}`);
      }
    }

    // 3. Country & Remote eligibility (+12)
    const prefSet = new Set(preferredCountries.map((c) => c.toUpperCase()));
    const countryMatch =
      job.is_worldwide ||
      job.countries.some((c) => prefSet.has(c.toUpperCase()));
    if (countryMatch) {
      score += 12;
      reasons.push(job.is_worldwide ? "Worldwide eligible" : "Location match");
    } else if (!job.is_remote) {
      score -= 18;
    }

    // 4. Pay floor check
    if (minPayUsd > 0 && job.pay_max_usd !== null) {
      if (job.pay_max_usd >= minPayUsd) {
        score += 8;
        reasons.push(`Pay ${job.pay_raw ?? `$${job.pay_max_usd}/hr`}`);
      } else {
        score -= 12;
      }
    }

    // 5. Freshness boost based on real platform post date (up to +10)
    if (job.source_posted_at) {
      const ageHours = (now - new Date(job.source_posted_at).getTime()) / 3600000;
      if (ageHours <= 24) {
        score += 10;
      } else if (ageHours <= 72) {
        score += 6;
      } else if (ageHours <= 168) {
        score += 3;
      }
    } else {
      score += 2;
    }

    const clamped = Math.max(5, Math.min(99, Math.round(score)));
    results.set(job.id, {
      jobId: job.id,
      score: clamped,
      reasons: reasons.slice(0, 3),
    });
  }

  return results;
}
