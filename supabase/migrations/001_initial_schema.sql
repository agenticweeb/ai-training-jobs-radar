-- AI Training Jobs Radar — Initial Schema
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Platforms Registry
CREATE TABLE IF NOT EXISTS platforms (
    id TEXT PRIMARY KEY,                     -- e.g., 'mercor', 'alignerr', 'outlier', 'micro1'
    name TEXT NOT NULL,                      -- Display name: 'Mercor', 'Alignerr'
    ats_type TEXT NOT NULL,                  -- 'greenhouse', 'lever', 'ashby', 'workable', 'custom'
    board_url TEXT NOT NULL,                 -- Source URL or API slug
    is_enabled BOOLEAN DEFAULT TRUE,
    consecutive_failures INT DEFAULT 0,
    last_success_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Normalized Jobs Table
CREATE TABLE IF NOT EXISTS jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fingerprint TEXT UNIQUE NOT NULL,        -- SHA-256(platform_id + ':' + external_id)
    platform_id TEXT NOT NULL REFERENCES platforms(id) ON DELETE CASCADE,
    external_id TEXT NOT NULL,               -- ID from the source ATS
    title TEXT NOT NULL,
    company TEXT NOT NULL,
    apply_url TEXT NOT NULL,                 -- Direct application link

    -- Normalized Location & Eligibility
    location_raw TEXT,                       -- Original string e.g., "Remote (Kenya, Global)"
    countries TEXT[] DEFAULT '{}',           -- Standardized ISO/Names e.g., {'WORLDWIDE', 'KE', 'US'}
    is_worldwide BOOLEAN DEFAULT FALSE,      -- True if Global / Anywhere / Worldwide
    is_remote BOOLEAN DEFAULT TRUE,

    -- Normalized Compensation
    pay_raw TEXT,                            -- e.g., "$25 - $45 / hr"
    pay_min_usd NUMERIC(10, 2),              -- Extracted hourly minimum in USD
    pay_max_usd NUMERIC(10, 2),              -- Extracted hourly maximum in USD

    -- Categorization
    category TEXT DEFAULT 'Generalist',      -- 'Coding', 'STEM', 'RLHF', 'Multilingual', 'Audio/Video', 'Generalist'
    tags TEXT[] DEFAULT '{}',                -- Extracted keywords e.g., {'python', 'swahili', 'math'}
    description_snippet TEXT,                -- First 500 chars of clean text

    -- Freshness & Lifecycle Tracking
    source_posted_at TIMESTAMPTZ,            -- If provided by ATS
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    missed_scrapes INT DEFAULT 0,            -- Incremented when missing from a successful scrape
    is_active BOOLEAN DEFAULT TRUE,          -- Set FALSE when missed_scrapes >= 2
    alert_sent BOOLEAN DEFAULT FALSE,        -- Prevents duplicate Telegram alerts

    -- Personal Tracking
    user_status TEXT DEFAULT 'new' CHECK (user_status IN ('new', 'applied', 'saved', 'hidden')),
    user_notes TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Scrape Runs Log (Observability & Health)
CREATE TABLE IF NOT EXISTS scrape_runs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    platform_id TEXT NOT NULL REFERENCES platforms(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'partial')),
    jobs_found INT DEFAULT 0,
    jobs_new INT DEFAULT 0,
    duration_ms INT,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- High-Performance Indexes
CREATE INDEX IF NOT EXISTS idx_jobs_active_first_seen ON jobs (is_active, first_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_countries ON jobs USING GIN (countries);
CREATE INDEX IF NOT EXISTS idx_jobs_category ON jobs (category);
CREATE INDEX IF NOT EXISTS idx_jobs_pay_max ON jobs (pay_max_usd DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_jobs_user_status ON jobs (user_status);
CREATE INDEX IF NOT EXISTS idx_jobs_alert_pending ON jobs (alert_sent, is_active) WHERE alert_sent = FALSE;
CREATE INDEX IF NOT EXISTS idx_scrape_runs_platform_created ON scrape_runs (platform_id, created_at DESC);

-- Row Level Security (RLS)
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE platforms ENABLE ROW LEVEL SECURITY;
ALTER TABLE scrape_runs ENABLE ROW LEVEL SECURITY;

-- Public read-only on jobs, platforms, scrape_runs
DROP POLICY IF EXISTS "Public read jobs" ON jobs;
CREATE POLICY "Public read jobs" ON jobs FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read platforms" ON platforms;
CREATE POLICY "Public read platforms" ON platforms FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read scrape_runs" ON scrape_runs;
CREATE POLICY "Public read scrape_runs" ON scrape_runs FOR SELECT USING (true);

-- Authenticated updates (dashboard server API uses service_role key for single-user status updates)
DROP POLICY IF EXISTS "Auth update job status" ON jobs;
CREATE POLICY "Auth update job status" ON jobs FOR UPDATE USING (auth.role() = 'authenticated');

-- Explicit grants for Supabase API roles
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.jobs, public.platforms, public.scrape_runs TO anon, authenticated;
GRANT ALL PRIVILEGES ON public.jobs, public.platforms, public.scrape_runs TO service_role;
