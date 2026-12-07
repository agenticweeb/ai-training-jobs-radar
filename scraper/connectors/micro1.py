from datetime import datetime, timezone
from typing import Optional
import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from config import HTTP_TIMEOUT_SECONDS, MAX_RETRIES, USER_AGENT
from connectors.base import BaseConnector
from models import RawJob


def _parse_micro1_date(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        return datetime.strptime(ts.strip(), "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


class Micro1Connector(BaseConnector):
    """Connector for micro1 public job portal POST API."""

    @retry(
        stop=stop_after_attempt(MAX_RETRIES),
        wait=wait_exponential(multiplier=1, min=1, max=8),
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError)),
        reraise=True,
    )
    async def _post_page(self, client: httpx.AsyncClient, page: int, headers: dict[str, str]) -> dict:
        url = f"https://prod-api.micro1.ai/api/v1/job/portal?page={page}&limit=50"
        resp = await client.post(
            url,
            json={"action": "get_all_jobs", "filters": {}},
            headers=headers,
        )
        resp.raise_for_status()
        return resp.json()

    async def fetch_jobs(self) -> list[RawJob]:
        jobs: list[RawJob] = []
        headers = {
            "User-Agent": USER_AGENT,
            "Content-Type": "application/json",
            "Origin": "https://www.micro1.ai",
            "Referer": "https://www.micro1.ai/",
        }

        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS, follow_redirects=True) as client:
            for page in (1, 2, 3, 4):
                payload = await self._post_page(client, page, headers)
                items = payload.get("data") or []
                if not items:
                    break

                for item in items:
                    ext_id = str(item.get("job_id") or "").strip()
                    title = (item.get("job_name") or "").strip()
                    apply_url = (item.get("apply_url") or "").strip()
                    if not apply_url and ext_id:
                        apply_url = f"https://jobs.micro1.ai/post/{ext_id}"
                    if not ext_id or not title or not apply_url:
                        continue

                    rate = item.get("ideal_hourly_rate") or {}
                    pay_raw = None
                    if isinstance(rate, dict) and rate.get("min") and rate.get("max"):
                        pay_raw = f"${rate['min']} - ${rate['max']}/hr"
                    elif isinstance(rate, dict) and (rate.get("min") or rate.get("max")):
                        val = rate.get("min") or rate.get("max")
                        pay_raw = f"${val}/hr"

                    skills = item.get("skills") or []
                    domain = item.get("domain_slug") or ""
                    role_type = item.get("role_type") or ""
                    desc_parts = [
                        f"Domain: {domain}" if domain else "",
                        f"Type: {role_type}" if role_type else "",
                        f"Skills: {', '.join(skills)}" if skills else "",
                    ]
                    desc = " · ".join(p for p in desc_parts if p)

                    loc = item.get("location_type") or "Remote (Worldwide)"
                    jobs.append(
                        RawJob(
                            platform_id=self.platform.id,
                            external_id=ext_id,
                            title=title,
                            company=self.platform.name,
                            apply_url=apply_url,
                            location_raw=str(loc),
                            pay_raw=pay_raw,
                            description_text=desc,
                            source_posted_at=_parse_micro1_date(item.get("date_posted")),
                        )
                    )
        return jobs
