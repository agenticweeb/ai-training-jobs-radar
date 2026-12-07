from datetime import datetime, timezone
from typing import Optional

from connectors.base import BaseConnector
from models import RawJob


def _parse_epoch_ms(ms: Optional[int | float]) -> Optional[datetime]:
    if not ms:
        return None
    try:
        return datetime.fromtimestamp(float(ms) / 1000.0, tz=timezone.utc)
    except (ValueError, TypeError, OSError):
        return None


class LeverConnector(BaseConnector):
    """Connector for Lever public postings JSON API."""

    async def fetch_jobs(self) -> list[RawJob]:
        url = f"https://api.lever.co/v0/postings/{self.platform.slug}?mode=json"
        data = await self.fetch_json(url)
        if not isinstance(data, list):
            return []

        jobs: list[RawJob] = []
        for item in data:
            ext_id = str(item.get("id", "")).strip()
            title = (item.get("text") or "").strip()
            apply_url = (item.get("applyUrl") or item.get("hostedUrl") or "").strip()
            if not ext_id or not title or not apply_url:
                continue

            categories = item.get("categories") or {}
            location_raw = categories.get("location") if isinstance(categories, dict) else None
            workplace = item.get("workplaceType")
            if workplace and location_raw:
                location_raw = f"{location_raw} ({workplace})"
            elif workplace and not location_raw:
                location_raw = str(workplace)

            desc = item.get("descriptionPlain") or item.get("description") or ""
            salary_range = item.get("salaryRange") or {}
            pay_raw = None
            if isinstance(salary_range, dict) and salary_range.get("min") and salary_range.get("max"):
                interval = salary_range.get("interval", "")
                pay_raw = f"${salary_range['min']} - ${salary_range['max']} {interval}".strip()

            jobs.append(
                RawJob(
                    platform_id=self.platform.id,
                    external_id=ext_id,
                    title=title,
                    company=self.platform.name,
                    apply_url=apply_url,
                    location_raw=location_raw,
                    pay_raw=pay_raw,
                    description_text=desc,
                    source_posted_at=_parse_epoch_ms(item.get("createdAt")),
                )
            )
        return jobs
