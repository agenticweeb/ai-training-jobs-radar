import asyncio
import logging
import time
from typing import Type

from config import INITIAL_SEED_MODE
from connectors import (
    AlignerrConnector,
    AshbyConnector,
    BaseConnector,
    GreenhouseConnector,
    LeverConnector,
    Micro1Connector,
    WorkableConnector,
)
from connectors.custom_registry import TARGET_PLATFORMS
from db import Database
from models import NormalizedJob, PlatformConfig
from normalizer import normalize_job
from notifier import dispatch_job_alerts, send_health_alert

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("ai-jobs-radar")

CONNECTOR_MAP: dict[str, Type[BaseConnector]] = {
    "greenhouse": GreenhouseConnector,
    "lever": LeverConnector,
    "ashby": AshbyConnector,
    "workable": WorkableConnector,
    "micro1": Micro1Connector,
    "alignerr": AlignerrConnector,
}


async def scrape_single_platform(
    platform: PlatformConfig, db: Database
) -> tuple[str, bool, int, int]:
    """Run one platform connector in isolation; never raises to caller."""
    connector_cls = CONNECTOR_MAP.get(platform.ats_type)
    if not connector_cls:
        logger.warning("Unknown ats_type '%s' for %s", platform.ats_type, platform.id)
        return platform.id, False, 0, 0

    connector = connector_cls(platform)
    start = time.perf_counter()

    try:
        raw_jobs = await connector.fetch_jobs()
        duration_ms = int((time.perf_counter() - start) * 1000)

        if not raw_jobs:
            failures = db.record_scrape_run(
                platform_id=platform.id,
                status="failed",
                jobs_found=0,
                jobs_new=0,
                duration_ms=duration_ms,
                error_message="Connector returned 0 jobs",
            )
            logger.warning("%s returned 0 jobs (consecutive failures: %d)", platform.name, failures)
            if failures >= 3:
                await send_health_alert(platform.name, failures, "Connector returned 0 jobs")
            return platform.id, False, 0, 0

        normalized: list[NormalizedJob] = [
            normalize_job(raw, initial_seed_mode=INITIAL_SEED_MODE) for raw in raw_jobs
        ]
        found_count, new_count = db.upsert_platform_jobs(platform.id, normalized)
        db.record_scrape_run(
            platform_id=platform.id,
            status="success",
            jobs_found=found_count,
            jobs_new=new_count,
            duration_ms=duration_ms,
        )
        logger.info(
            "%s: %d jobs fetched, %d new (%d ms)",
            platform.name,
            found_count,
            new_count,
            duration_ms,
        )
        return platform.id, True, found_count, new_count

    except Exception as exc:
        duration_ms = int((time.perf_counter() - start) * 1000)
        err_str = f"{type(exc).__name__}: {exc}"
        logger.error("%s scrape failed: %s", platform.name, err_str)
        try:
            failures = db.record_scrape_run(
                platform_id=platform.id,
                status="failed",
                jobs_found=0,
                jobs_new=0,
                duration_ms=duration_ms,
                error_message=err_str,
            )
            if failures >= 3:
                await send_health_alert(platform.name, failures, err_str)
        except Exception as db_exc:
            logger.error("Failed to record scrape failure for %s: %s", platform.name, db_exc)
        return platform.id, False, 0, 0


async def main() -> None:
    db = Database()
    enabled_platforms = [p for p in TARGET_PLATFORMS if p.is_enabled]
    db.ensure_platforms(TARGET_PLATFORMS)

    logger.info(
        "Starting AI Training Jobs Radar scrape across %d platforms (seed_mode=%s)",
        len(enabled_platforms),
        INITIAL_SEED_MODE,
    )

    results = await asyncio.gather(
        *(scrape_single_platform(p, db) for p in enabled_platforms),
        return_exceptions=True,
    )

    total_found = 0
    total_new = 0
    succeeded = 0
    for res in results:
        if isinstance(res, Exception):
            logger.error("Unhandled task exception: %s", res)
            continue
        _, ok, found, new = res
        if ok:
            succeeded += 1
            total_found += found
            total_new += new

    logger.info(
        "Scrape complete: %d/%d platforms succeeded | %d total jobs | %d new jobs",
        succeeded,
        len(enabled_platforms),
        total_found,
        total_new,
    )

    if not INITIAL_SEED_MODE:
        pending = db.get_pending_alert_jobs()
        if pending:
            alerted_ids = await dispatch_job_alerts(pending)
            db.mark_alerts_sent(alerted_ids)
            logger.info("Dispatched alerts for %d/%d pending jobs", len(alerted_ids), len(pending))


if __name__ == "__main__":
    asyncio.run(main())
