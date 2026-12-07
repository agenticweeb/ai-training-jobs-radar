from abc import ABC, abstractmethod
import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from config import HTTP_TIMEOUT_SECONDS, MAX_RETRIES, USER_AGENT
from models import PlatformConfig, RawJob


class BaseConnector(ABC):
    """Abstract ATS connector with shared async HTTP client, headers, and retries."""

    def __init__(self, platform: PlatformConfig) -> None:
        self.platform = platform

    def _headers(self) -> dict[str, str]:
        return {
            "User-Agent": USER_AGENT,
            "Accept": "application/json, text/plain, */*",
        }

    @retry(
        stop=stop_after_attempt(MAX_RETRIES),
        wait=wait_exponential(multiplier=1, min=1, max=8),
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError)),
        reraise=True,
    )
    async def fetch_json(self, url: str) -> dict | list:
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS, follow_redirects=True) as client:
            resp = await client.get(url, headers=self._headers())
            if resp.status_code in (429, 500, 502, 503, 504):
                resp.raise_for_status()
            resp.raise_for_status()
            return resp.json()

    @abstractmethod
    async def fetch_jobs(self) -> list[RawJob]:
        """Fetch raw jobs from the upstream ATS."""
        raise NotImplementedError
