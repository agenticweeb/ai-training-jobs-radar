# AI Training Jobs Radar

Zero-cost, automated AI training job aggregator, first-seen detector, instant push-alert engine, and live Next.js dashboard.

## Architecture

- **Scraper (`scraper/`)**: Python async engine fetching public JSON APIs from Ashby, Greenhouse, and Workable every 15 minutes via GitHub Actions (`.github/workflows/scrape.yml`).
- **Database (`supabase/`)**: PostgreSQL on Supabase storing normalized jobs, `first_seen_at`, `scrape_runs` telemetry, and user status (`new`, `applied`, `saved`, `hidden`).
- **Alerts (`scraper/notifier.py`)**: Optional Telegram Bot API & Discord Webhook notifications for newly detected roles matching country and pay filters.
- **Dashboard (`web/`)**: Next.js App Router + Tailwind CSS deployed on Vercel, sorted strictly by `first_seen_at DESC`.

## Local Development

### Scraper
```bash
pip install -r scraper/requirements.txt
export SUPABASE_URL="https://hqbaxagjpuirhnxvjdmh.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="..."
export INITIAL_SEED_MODE="true"
python scraper/main.py
```

### Web Dashboard
```bash
cd web
cp .env.local.example .env.local
npm install
npm run dev
```
