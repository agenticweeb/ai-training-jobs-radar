"use client";

import { useState } from "react";
import { CheckCircle2, FileText, KeyRound, Loader2, LogOut, Sparkles, Upload, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

export interface UserProfileData {
  full_name: string | null;
  cv_filename: string | null;
  cv_text: string | null;
  extracted_skills: string[];
  preferred_countries: string[];
  min_pay_usd: number;
  ai_provider: "none" | "gemini" | "openai";
  has_ai_key: boolean;
}

interface AuthCvModalProps {
  open: boolean;
  userEmail: string | null;
  accessToken: string | null;
  profile: UserProfileData | null;
  onClose: () => void;
  onMatched: (profile: UserProfileData) => void;
  onSignOut: () => void;
}

export function AuthCvModal({
  open,
  userEmail,
  accessToken,
  profile,
  onClose,
  onMatched,
  onSignOut,
}: AuthCvModalProps) {
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationSentTo, setVerificationSentTo] = useState<string | null>(null);

  const [cvText, setCvText] = useState(profile?.cv_text ?? "");
  const [cvFilename, setCvFilename] = useState(profile?.cv_filename ?? "");
  const [skillsText, setSkillsText] = useState((profile?.extracted_skills ?? []).join(", "));
  const [countriesText, setCountriesText] = useState(
    (profile?.preferred_countries ?? ["WORLDWIDE"]).join(", ")
  );
  const [minPay, setMinPay] = useState(String(profile?.min_pay_usd ?? 0));
  const [aiProvider, setAiProvider] = useState<"none" | "gemini" | "openai">(
    profile?.ai_provider ?? "none"
  );
  const [aiApiKey, setAiApiKey] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setVerificationSentTo(null);
    setAuthLoading(true);
    try {
      if (authMode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
          },
        });
        if (err) throw err;
        if (!data.session) {
          setVerificationSentTo(email);
        }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setParsing(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/cv/parse", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to parse CV");
      setCvFilename(data.filename);
      setCvText(data.text);
      if (Array.isArray(data.skills) && data.skills.length > 0) {
        setSkillsText(data.skills.join(", "));
      }
      if (Array.isArray(data.countries) && data.countries.length > 0) {
        setCountriesText(data.countries.join(", "));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "CV parse failed");
    } finally {
      setParsing(false);
    }
  }

  async function handleSaveAndMatch(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    if (!cvText.trim()) {
      setError("Upload a PDF/TXT CV or paste your CV summary first.");
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const extracted_skills = skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const preferred_countries = countriesText
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          cv_filename: cvFilename || "pasted-cv.txt",
          cv_text: cvText,
          extracted_skills,
          preferred_countries,
          min_pay_usd: Number(minPay) || 0,
          ai_provider: aiProvider,
          ai_api_key: aiApiKey.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save CV profile");
      onMatched(data.profile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-hairline bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F3F5F7]">
                {userEmail ? "CV Match Profile" : "Sign In to Match Your CV"}
              </h2>
              <p className="text-xs text-[#8D98A5]">
                {userEmail
                  ? `Signed in as ${userEmail}`
                  : "Create a free account to save your CV, personal job status, and instant AI matching."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {userEmail && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-obsidian px-2.5 py-1.5 text-xs text-[#8D98A5] hover:text-[#F3F5F7]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#8D98A5] hover:bg-elevated hover:text-[#F3F5F7]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="max-h-[78vh] overflow-y-auto p-5">
          {error && (
            <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          {verificationSentTo && !userEmail && (
            <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
              <p className="font-semibold">Check your email to verify your account</p>
              <p className="mt-1 text-emerald-300/80">
                We sent a verification link to <span className="font-mono">{verificationSentTo}</span>. Click the link in your inbox, then sign in here.
              </p>
            </div>
          )}

          {!userEmail ? (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div className="flex gap-2 rounded-lg border border-hairline bg-obsidian p-1">
                <button
                  type="button"
                  onClick={() => setAuthMode("signup")}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    authMode === "signup"
                      ? "bg-[#F3F5F7] text-[#0B0D10]"
                      : "text-[#8D98A5] hover:text-[#F3F5F7]"
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("signin")}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    authMode === "signin"
                      ? "bg-[#F3F5F7] text-[#0B0D10]"
                      : "text-[#8D98A5] hover:text-[#F3F5F7]"
                  }`}
                >
                  Sign In
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#C9D1D9]">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-[#F3F5F7] outline-none focus:border-emerald-500/60"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#C9D1D9]">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-[#F3F5F7] outline-none focus:border-emerald-500/60"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 py-2.5 text-sm font-semibold text-[#06120D] transition-colors hover:bg-emerald-400 disabled:opacity-50"
              >
                {authLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{authMode === "signup" ? "Create Free Account" : "Sign In"}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleSaveAndMatch} className="space-y-4">
              {/* Upload PDF / TXT */}
              <div className="rounded-xl border border-dashed border-[#323C4A] bg-obsidian p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-emerald-400" />
                    <div>
                      <p className="text-sm font-medium text-[#F3F5F7]">
                        {cvFilename ? `Loaded: ${cvFilename}` : "Upload your CV (PDF, TXT, or MD)"}
                      </p>
                      <p className="text-xs text-[#8D98A5]">
                        We extract your skills & location automatically.
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs font-medium text-[#F3F5F7] hover:border-[#344052]">
                    {parsing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>{parsing ? "Parsing..." : "Choose File"}</span>
                    <input
                      type="file"
                      accept=".pdf,.txt,.md"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#C9D1D9]">
                  CV Text / Skills Summary
                </label>
                <textarea
                  rows={5}
                  value={cvText}
                  onChange={(e) => setCvText(e.target.value)}
                  placeholder="Paste your CV, domain expertise, programming languages, spoken languages (e.g., Python, RLHF, Swahili, Math, Law), and country..."
                  className="w-full rounded-lg border border-hairline bg-obsidian p-3 text-xs leading-relaxed text-[#F3F5F7] placeholder-[#6B7685] outline-none focus:border-emerald-500/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#C9D1D9]">
                    Key Skills (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    placeholder="python, rlhf, math, swahili"
                    className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-xs text-[#F3F5F7] outline-none focus:border-emerald-500/60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#C9D1D9]">
                    Min Pay ($/hr)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={minPay}
                    onChange={(e) => setMinPay(e.target.value)}
                    className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-xs text-[#F3F5F7] outline-none focus:border-emerald-500/60"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#C9D1D9]">
                  Preferred Countries (comma-separated codes, e.g. WORLDWIDE, KE, US, UK)
                </label>
                <input
                  type="text"
                  value={countriesText}
                  onChange={(e) => setCountriesText(e.target.value)}
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-xs text-[#F3F5F7] outline-none focus:border-emerald-500/60"
                />
              </div>

              {/* Optional BYOK AI API Key */}
              <div className="rounded-xl border border-hairline bg-obsidian p-3.5">
                <div className="flex items-center gap-2 text-xs font-medium text-[#F3F5F7]">
                  <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Optional AI Semantic Rerank (Bring Your Own Key)</span>
                  {profile?.has_ai_key && (
                    <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> Key saved
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[#8D98A5]">
                  Instant skill matching works free with no key. Add a Gemini or OpenAI key for semantic AI ranking and custom fit reasons.
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    value={aiProvider}
                    onChange={(e) =>
                      setAiProvider(e.target.value as "none" | "gemini" | "openai")
                    }
                    className="rounded-lg border border-hairline bg-surface px-2.5 py-2 text-xs text-[#F3F5F7] outline-none"
                  >
                    <option value="none">Instant (No AI Key)</option>
                    <option value="gemini">Google Gemini (Free tier)</option>
                    <option value="openai">OpenAI (gpt-4o-mini)</option>
                  </select>
                  <input
                    type="password"
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                    disabled={aiProvider === "none"}
                    placeholder={
                      profile?.has_ai_key
                        ? "•••••••••••••••• (leave blank to keep)"
                        : "Paste API key..."
                    }
                    className="sm:col-span-2 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs text-[#F3F5F7] placeholder-[#6B7685] outline-none disabled:opacity-40"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 py-2.5 text-sm font-semibold text-[#06120D] transition-colors hover:bg-emerald-400 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{saving ? "Matching Roles..." : "Save CV & Find Best Matches"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
