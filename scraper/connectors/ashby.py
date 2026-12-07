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


class AshbyConnector(BaseConnector):
    """Connector for Ashby public job board JSON API."""

    async def fetch_jobs(self) -> list[RawJob]:
        url = f"https://api.ashbyhq.com/posting-api/job-board/{self.platform.slug}"
        data = await self.fetch_json(url)
        if not isinstance(data, dict):
            return []

        jobs: list[RawJob] = []
        for item in data.get("jobs", []):
            ext_id = str(item.get("id", "")).strip()
            title = (item.get("title") or "").strip()
            apply_url = (item.get("jobUrl") or item.get("applyUrl") or "").strip()
            if not ext_id or not title or not apply_url:
                continue

            location_parts = [item.get("location")]
            if item.get("isRemote"):
                location_parts.append("Remote")
            secondary = item.get("secondaryLocations") or []
            for sec in secondary[:3]:
                if isinstance(sec, dict) and sec.get("location"):
                    location_parts.append(sec["location"])
            location_raw = " | ".join(p for p in location_parts if p) or None

            pay_raw = item.get("compensationTierSummary") or None
            desc = item.get("descriptionPlain") or item.get("descriptionHtml") or ""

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
                    source_posted_at=_parse_iso(item.get("publishedAt")),
                )
            )
        return jobs
