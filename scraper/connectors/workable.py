from datetime import datetime
from typing import Optional

from connectors.base import BaseConnector
from models import RawJob


def _parse_iso(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except ValueError:
        return None


class WorkableConnector(BaseConnector):
    """Connector for Workable public widget JSON API."""

    MAX_JOBS_PER_BOARD = 250

    async def fetch_jobs(self) -> list[RawJob]:
        url = f"https://apply.workable.com/api/v1/widget/accounts/{self.platform.slug}"
        data = await self.fetch_json(url)
        if not isinstance(data, dict):
            return []

        jobs: list[RawJob] = []
        for item in (data.get("jobs") or [])[: self.MAX_JOBS_PER_BOARD]:
            ext_id = str(item.get("shortcode") or item.get("id") or "").strip()
            title = (item.get("title") or "").strip()
            apply_url = (item.get("url") or item.get("shortlink") or "").strip()
            if not ext_id or not title or not apply_url:
                continue

            loc_parts = [item.get("city"), item.get("state"), item.get("country")]
            location_raw = ", ".join(p for p in loc_parts if p)
            if item.get("telecommuting"):
                location_raw = f"Remote - {location_raw}" if location_raw else "Remote"

            jobs.append(
                RawJob(
                    platform_id=self.platform.id,
                    external_id=ext_id,
                    title=title,
                    company=self.platform.name,
                    apply_url=apply_url,
                    location_raw=location_raw or None,
                    description_text=item.get("department") or "",
                    source_posted_at=_parse_iso(item.get("created_at")),
                )
            )
        return jobs
