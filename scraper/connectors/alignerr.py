from connectors.base import BaseConnector
from models import RawJob


class AlignerrConnector(BaseConnector):
    """Connector for Alignerr public /api/jobs JSON endpoint."""

    async def fetch_jobs(self) -> list[RawJob]:
        jobs: list[RawJob] = []
        for page in (1, 2, 3):
            url = f"https://www.alignerr.com/api/jobs?page={page}"
            data = await self.fetch_json(url)
            if not isinstance(data, dict):
                break
            items = data.get("jobs") or []
            if not items:
                break

            for item in items:
                ext_id = str(item.get("id") or "").strip()
                title = (item.get("title") or "").strip()
                rel_url = (item.get("applyUrl") or "").strip()
                if not ext_id or not title:
                    continue

                apply_url = (
                    f"https://www.alignerr.com{rel_url}"
                    if rel_url.startswith("/")
                    else (rel_url or f"https://www.alignerr.com/jobs/{ext_id}")
                )

                jobs.append(
                    RawJob(
                        platform_id=self.platform.id,
                        external_id=ext_id,
                        title=title,
                        company=self.platform.name,
                        apply_url=apply_url,
                        location_raw=item.get("location") or "Remote",
                        pay_raw=item.get("pay") or None,
                        description_text=item.get("description") or "",
                    )
                )
        return jobs
