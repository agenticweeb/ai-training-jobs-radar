-- AI Training Jobs Radar — User Accounts, Per-User Job State & CV Matching Profile

CREATE TABLE IF NOT EXISTS user_profiles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    cv_filename TEXT,
    cv_text TEXT,
    extracted_skills TEXT[] DEFAULT '{}',
    preferred_countries TEXT[] DEFAULT '{}',
    min_pay_usd NUMERIC(10, 2) DEFAULT 0,
    ai_provider TEXT DEFAULT 'none' CHECK (ai_provider IN ('none', 'gemini', 'openai')),
    ai_api_key TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_job_actions (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('new', 'applied', 'saved', 'hidden')),
    notes TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, job_id)
);

CREATE INDEX IF NOT EXISTS idx_user_job_actions_user ON user_job_actions (user_id, status);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_job_actions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own profile" ON user_profiles;
CREATE POLICY "Users manage own profile"
    ON user_profiles FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own job actions" ON user_job_actions;
CREATE POLICY "Users manage own job actions"
    ON user_job_actions FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

GRANT ALL PRIVILEGES ON public.user_profiles, public.user_job_actions TO authenticated, service_role;
