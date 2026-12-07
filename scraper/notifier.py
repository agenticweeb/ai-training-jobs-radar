import asyncio
import html
import httpx

from config import (
    DISCORD_WEBHOOK_URL,
    MIN_PAY_USD,
    TARGET_COUNTRIES,
    TELEGRAM_BOT_TOKEN,
    TELEGRAM_CHAT_ID,
)


def matches_alert_filters(job: dict) -> bool:
    """Filter candidate jobs against TARGET_COUNTRIES and MIN_PAY_USD."""
    if MIN_PAY_USD > 0:
        pay_max = job.get("pay_max_usd")
        if pay_max is None or float(pay_max) < MIN_PAY_USD:
            return False

    if TARGET_COUNTRIES and "ALL" not in TARGET_COUNTRIES:
        job_countries = {c.upper() for c in (job.get("countries") or [])}
        if job.get("is_worldwide"):
            job_countries.add("WORLDWIDE")
        if job.get("is_remote"):
            job_countries.add("REMOTE")
        if not job_countries.intersection(TARGET_COUNTRIES):
            return False

    return True


def _format_telegram_job(job: dict) -> str:
    title = html.escape(job.get("title", "Untitled"))
    company = html.escape(job.get("company", "Unknown"))
    pay = html.escape(job.get("pay_raw") or "Not listed")
    loc = html.escape(job.get("location_raw") or "Remote")
    category = html.escape(job.get("category") or "Generalist")

    return (
        f"🚨 <b>NEW AI JOB</b>\n"
        f"<b>Role:</b> {title}\n"
        f"<b>Platform:</b> {company} ({category})\n"
        f"<b>Pay:</b> {pay}\n"
        f"<b>Location:</b> {loc}\n"
        f"<b>Detected:</b> Just now"
    )


async def send_telegram_message(text: str, apply_url: str | None = None) -> bool:
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID:
        return False

    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    payload: dict = {
        "chat_id": TELEGRAM_CHAT_ID,
        "parse_mode": "HTML",
        "text": text,
        "disable_web_page_preview": True,
    }
    if apply_url:
        payload["reply_markup"] = {
            "inline_keyboard": [[{"text": "⚡ Apply Now", "url": apply_url}]]
        }

    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(url, json=payload)
        return resp.status_code == 200


async def send_discord_alert(job: dict) -> bool:
    if not DISCORD_WEBHOOK_URL:
        return False

    payload = {
        "embeds": [
            {
                "title": f"🚨 {job.get('title', 'New AI Job')}",
                "url": job.get("apply_url"),
                "color": 16744272,
                "fields": [
                    {"name": "Platform", "value": job.get("company", "Unknown"), "inline": True},
                    {"name": "Pay", "value": job.get("pay_raw") or "Not listed", "inline": True},
                    {"name": "Location", "value": job.get("location_raw") or "Remote", "inline": True},
                ],
            }
        ]
    }
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(DISCORD_WEBHOOK_URL, json=payload)
        return resp.status_code in (200, 204)


async def dispatch_job_alerts(jobs: list[dict]) -> list[str]:
    """Send Telegram/Discord alerts for matching jobs. Returns list of alerted job IDs."""
    matching = [j for j in jobs if matches_alert_filters(j)]
    if not matching:
        return []

    alerted_ids: list[str] = []

    if len(matching) > 10:
        lines = [f"🚨 <b>{len(matching)} NEW AI TRAINING JOBS DETECTED</b>\n"]
        for j in matching[:12]:
            title = html.escape(j.get("title", "Untitled"))
            company = html.escape(j.get("company", ""))
            pay = html.escape(j.get("pay_raw") or "—")
            lines.append(f"• <a href=\"{html.escape(j['apply_url'])}\">{title}</a> — {company} ({pay})")
        if len(matching) > 12:
            lines.append(f"\n+ {len(matching) - 12} more on the Radar dashboard.")
        await send_telegram_message("\n".join(lines))
        return [j["id"] for j in matching]

    for job in matching:
        tg_ok = await send_telegram_message(_format_telegram_job(job), job.get("apply_url"))
        dc_ok = await send_discord_alert(job)
        if tg_ok or dc_ok or (not TELEGRAM_BOT_TOKEN and not DISCORD_WEBHOOK_URL):
            alerted_ids.append(job["id"])
        await asyncio.sleep(0.5)

    return alerted_ids


async def send_health_alert(platform_name: str, failures: int, error: str) -> None:
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID:
        return
    msg = (
        f"⚠️ <b>SCRAPER HEALTH ALERT</b>\n"
        f"<b>Platform:</b> {html.escape(platform_name)}\n"
        f"<b>Consecutive Failures:</b> {failures}\n"
        f"<b>Last Error:</b> {html.escape(error[:200])}"
    )
    await send_telegram_message(msg)
