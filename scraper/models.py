from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class RawJob(BaseModel):
    """Unnormalized job payload returned by an ATS connector."""

    platform_id: str
    external_id: str
    title: str
    company: str
    apply_url: str
    location_raw: Optional[str] = None
    pay_raw: Optional[str] = None
    description_text: Optional[str] = None
    source_posted_at: Optional[datetime] = None


class NormalizedJob(BaseModel):
    """Normalized job record ready for Supabase upsert."""

    fingerprint: str
    platform_id: str
    external_id: str
    title: str
    company: str
    apply_url: str
    location_raw: Optional[str] = None
    countries: list[str] = Field(default_factory=list)
    is_worldwide: bool = False
    is_remote: bool = True
    pay_raw: Optional[str] = None
    pay_min_usd: Optional[float] = None
    pay_max_usd: Optional[float] = None
    category: str = "Generalist"
    tags: list[str] = Field(default_factory=list)
    description_snippet: Optional[str] = None
    source_posted_at: Optional[str] = None
    alert_sent: bool = False


class PlatformConfig(BaseModel):
    """Registry entry for a scraped AI platform."""

    id: str
    name: str
    ats_type: str  # greenhouse, lever, ashby, workable, custom
    board_url: str
    slug: str
    is_enabled: bool = True
