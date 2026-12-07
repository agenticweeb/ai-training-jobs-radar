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


class GreenhouseConnector(BaseConnector):
    """Connector for Greenhouse public boards JSON API."""

    async def fetch_jobs(self) -> list[RawJob]:
        url = f"https://boards-api.greenhouse.io/v1/boards/{self.platform.slug}/jobs?content=true"
        data = await self.fetch_json(url)
        if not isinstance(data, dict):
            return []

        jobs: list[RawJob] = []
        for item in data.get("jobs", []):
            ext_id = str(item.get("id", "")).strip()
            title = (item.get("title") or "").strip()
            apply_url = (item.get("absolute_url") or "").strip()
            if not ext_id or not title or not apply_url:
                continue

            location_obj = item.get("location") or {}
            location_raw = location_obj.get("name") if isinstance(location_obj, dict) else None

            jobs.append(
                RawJob(
                    platform_id=self.platform.id,
                    external_id=ext_id,
                    title=title,
                    company=self.platform.name,
                    apply_url=apply_url,
                    location_raw=location_raw,
                    description_text=item.get("content") or "",
                    source_posted_at=_parse_iso(item.get("updated_at")),
                )
            )
        return jobs
