from datetime import datetime, timedelta, timezone
from typing import Optional
from supabase import Client, create_client

from config import SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL
from models import NormalizedJob, PlatformConfig


def get_supabase_client() -> Client:
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.")
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)


class Database:
    """Supabase persistence layer for platforms, normalized jobs, and scrape_runs."""

    def __init__(self, client: Optional[Client] = None) -> None:
        self.client = client or get_supabase_client()

    def ensure_platforms(self, platforms: list[PlatformConfig]) -> None:
        rows = [
            {
                "id": p.id,
                "name": p.name,
                "ats_type": p.ats_type,
                "board_url": p.board_url,
                "is_enabled": p.is_enabled,
            }
            for p in platforms
        ]
        if rows:
            self.client.table("platforms").upsert(rows, on_conflict="id").execute()

    def upsert_platform_jobs(
        self, platform_id: str, jobs: list[NormalizedJob]
    ) -> tuple[int, int]:
        """Upsert normalized jobs for a platform without overwriting user state or first_seen_at.

        Returns (total_upserted, new_jobs_count).
        """
        now_iso = datetime.now(timezone.utc).isoformat()

        # Deduplicate incoming batch by fingerprint to prevent 409 conflicts on paginated APIs
        unique_jobs: dict[str, NormalizedJob] = {}
        for job in jobs:
            if job.fingerprint not in unique_jobs:
                unique_jobs[job.fingerprint] = job
        jobs = list(unique_jobs.values())

        existing_resp = (
            self.client.table("jobs")
            .select("id, fingerprint, missed_scrapes, is_active")
            .eq("platform_id", platform_id)
            .execute()
        )
        existing_rows = existing_resp.data or []
        existing_by_fp = {row["fingerprint"]: row for row in existing_rows}

        fetched_fps = {j.fingerprint for j in jobs}
        new_rows: list[dict] = []
        update_rows: list[dict] = []

        for job in jobs:
            base_payload = {
                "fingerprint": job.fingerprint,
                "platform_id": job.platform_id,
                "external_id": job.external_id,
                "title": job.title,
                "company": job.company,
                "apply_url": job.apply_url,
                "location_raw": job.location_raw,
                "countries": job.countries,
                "is_worldwide": job.is_worldwide,
                "is_remote": job.is_remote,
                "pay_raw": job.pay_raw,
                "pay_min_usd": job.pay_min_usd,
                "pay_max_usd": job.pay_max_usd,
                "category": job.category,
                "tags": job.tags,
                "description_snippet": job.description_snippet,
                "source_posted_at": job.source_posted_at,
                "last_seen_at": now_iso,
                "missed_scrapes": 0,
                "is_active": True,
                "updated_at": now_iso,
            }
            if job.fingerprint in existing_by_fp:
                update_rows.append(base_payload)
            else:
                new_payload = dict(base_payload)
                new_payload["first_seen_at"] = now_iso
                new_payload["alert_sent"] = job.alert_sent
                new_rows.append(new_payload)

        # Insert new jobs in chunks
        for i in range(0, len(new_rows), 100):
            self.client.table("jobs").insert(new_rows[i : i + 100]).execute()

        # Update existing jobs in chunks via upsert on fingerprint
        for i in range(0, len(update_rows), 100):
            self.client.table("jobs").upsert(
                update_rows[i : i + 100], on_conflict="fingerprint"
            ).execute()

        # Stale / closed job detection for jobs missing from this successful fetch
        if jobs:
            for row in existing_rows:
                if row["is_active"] and row["fingerprint"] not in fetched_fps:
                    next_missed = (row.get("missed_scrapes") or 0) + 1
                    still_active = next_missed < 2
                    (
                        self.client.table("jobs")
                        .update(
                            {
                                "missed_scrapes": next_missed,
                                "is_active": still_active,
                                "updated_at": now_iso,
                            }
                        )
                        .eq("id", row["id"])
                        .execute()
                    )

        return len(jobs), len(new_rows)

    def record_scrape_run(
        self,
        platform_id: str,
        status: str,
        jobs_found: int,
        jobs_new: int,
        duration_ms: int,
        error_message: Optional[str] = None,
    ) -> int:
        """Log scrape run and update platform consecutive_failures. Returns updated failure count."""
        self.client.table("scrape_runs").insert(
            {
                "platform_id": platform_id,
                "status": status,
                "jobs_found": jobs_found,
                "jobs_new": jobs_new,
                "duration_ms": duration_ms,
                "error_message": error_message[:500] if error_message else None,
            }
        ).execute()

        plat_resp = (
            self.client.table("platforms")
            .select("consecutive_failures")
            .eq("id", platform_id)
            .single()
            .execute()
        )
        current_failures = (plat_resp.data or {}).get("consecutive_failures") or 0

        if status == "success" and jobs_found > 0:
            next_failures = 0
            update_data = {
                "consecutive_failures": 0,
                "last_success_at": datetime.now(timezone.utc).isoformat(),
            }
        else:
            next_failures = current_failures + 1
            update_data = {"consecutive_failures": next_failures}

        self.client.table("platforms").update(update_data).eq("id", platform_id).execute()
        return next_failures

    def get_pending_alert_jobs(self) -> list[dict]:
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
        resp = (
            self.client.table("jobs")
            .select("*")
            .eq("alert_sent", False)
            .eq("is_active", True)
            .gte("first_seen_at", cutoff)
            .order("first_seen_at", desc=True)
            .execute()
        )
        return resp.data or []

    def mark_alerts_sent(self, job_ids: list[str]) -> None:
        if not job_ids:
            return
        for i in range(0, len(job_ids), 100):
            (
                self.client.table("jobs")
                .update({"alert_sent": True})
                .in_("id", job_ids[i : i + 100])
                .execute()
            )
