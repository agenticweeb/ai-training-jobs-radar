import os
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "").strip()
DISCORD_WEBHOOK_URL = os.getenv("DISCORD_WEBHOOK_URL", "").strip()

# Comma-separated target countries/tags for instant alerts, e.g. "WORLDWIDE,KE,REMOTE"
TARGET_COUNTRIES = [
    c.strip().upper()
    for c in os.getenv("TARGET_COUNTRIES", "WORLDWIDE,KE,REMOTE").split(",")
    if c.strip()
]

MIN_PAY_USD = float(os.getenv("MIN_PAY_USD", "0"))
INITIAL_SEED_MODE = os.getenv("INITIAL_SEED_MODE", "false").lower() in ("1", "true", "yes")

HTTP_TIMEOUT_SECONDS = float(os.getenv("HTTP_TIMEOUT_SECONDS", "20"))
MAX_RETRIES = int(os.getenv("MAX_RETRIES", "3"))
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)
