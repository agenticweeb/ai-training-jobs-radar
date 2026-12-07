import hashlib
import html
import re
from typing import Optional
from bs4 import BeautifulSoup

from models import NormalizedJob, RawJob

WORLDWIDE_RE = re.compile(
    r"\b(worldwide|global|anywhere|all\s+countries|remote\s*[-–—]\s*global)\b",
    re.IGNORECASE,
)
RESTRICTED_LOCATION_RE = re.compile(
    r"\b(us\s+only|united\s+states\s+only|u\.s\.\s+only|uk\s+only|canada\s+only|"
    r"us/can|us\s*&\s*canada|north\s+america|east\s+coast|west\s+coast|"
    r"europe\s+only|emea\s+only|latam\s+only|apac\s+only|based\s+in|"
    r"authorized\s+to\s+work\s+in|must\s+reside\s+in)\b",
    re.IGNORECASE,
)
REMOTE_RE = re.compile(r"\b(remote|work\s+from\s+home|wfh|distributed|anywhere)\b", re.IGNORECASE)

PAY_RANGE_RE = re.compile(
    r"\$\s*(\d{1,3}(?:\.\d{1,2})?)\s*(?:-|to|–|—)\s*\$?\s*(\d{1,3}(?:\.\d{1,2})?)\s*(?:/|\s*per\s*)(?:hr|hour)",
    re.IGNORECASE,
)
PAY_SINGLE_RE = re.compile(
    r"\$\s*(\d{1,3}(?:\.\d{1,2})?)\s*(?:/|\s*per\s*)(?:hr|hour)",
    re.IGNORECASE,
)

COUNTRY_PATTERNS: dict[str, re.Pattern[str]] = {
    "KE": re.compile(r"\b(kenya|nairobi|mombasa)\b", re.IGNORECASE),
    "US": re.compile(
        r"\b(united\s+states|usa|u\.s\.a\.|u\.s\.|us-based|us/can|san\s+francisco|"
        r"new\s+york|nyc|los\s+angeles|seattle|austin|boston|chicago|dallas|"
        r"atlanta|bay\s+area|california|texas|north\s+america)\b",
        re.IGNORECASE,
    ),
    "UK": re.compile(r"\b(united\s+kingdom|uk|u\.k\.|london|england|britain|manchester)\b", re.IGNORECASE),
    "CA": re.compile(r"\b(canada|toronto|vancouver|montreal|ottawa|us/can)\b", re.IGNORECASE),
    "NG": re.compile(r"\b(nigeria|lagos|abuja)\b", re.IGNORECASE),
    "ZA": re.compile(r"\b(south\s+africa|cape\s+town|johannesburg)\b", re.IGNORECASE),
    "GH": re.compile(r"\b(ghana|accra)\b", re.IGNORECASE),
    "EG": re.compile(r"\b(egypt|cairo)\b", re.IGNORECASE),
    "IN": re.compile(r"\b(india|bangalore|bengaluru|mumbai|delhi|hyderabad)\b", re.IGNORECASE),
    "PK": re.compile(r"\b(pakistan|karachi|lahore|islamabad)\b", re.IGNORECASE),
    "PH": re.compile(r"\b(philippines|manila|cebu)\b", re.IGNORECASE),
    "DE": re.compile(r"\b(germany|berlin|munich|frankfurt)\b", re.IGNORECASE),
    "FR": re.compile(r"\b(france|paris|lyon)\b", re.IGNORECASE),
    "ES": re.compile(r"\b(spain|madrid|barcelona)\b", re.IGNORECASE),
    "PL": re.compile(r"\b(poland|warsaw|krakow)\b", re.IGNORECASE),
    "BR": re.compile(r"\b(brazil|brasil|sao\s+paulo)\b", re.IGNORECASE),
    "MX": re.compile(r"\b(mexico|mexico\s+city|guadalajara)\b", re.IGNORECASE),
    "JP": re.compile(r"\b(japan|tokyo|osaka)\b", re.IGNORECASE),
    "SG": re.compile(r"\b(singapore)\b", re.IGNORECASE),
    "EU": re.compile(r"\b(europe|eu|emea|netherlands|amsterdam|ireland|dublin|italy|portugal)\b", re.IGNORECASE),
    "LATAM": re.compile(r"\b(latam|latin\s+america|argentina|colombia|chile|peru)\b", re.IGNORECASE),
    "AU": re.compile(r"\b(australia|sydney|melbourne)\b", re.IGNORECASE),
}

CATEGORY_RULES: list[tuple[str, list[str]]] = [
    (
        "Coding",
        [
            "python", "javascript", "typescript", "java", "c++", "rust", "golang",
            "swe", "software engineer", "coding", "developer", "programmer", "sql",
            "react", "backend", "frontend", "full stack", "fullstack", "devops",
        ],
    ),
    (
        "STEM",
        [
            "math", "mathematics", "physics", "chemistry", "biology", "finance",
            "economics", "accounting", "phd", "stem", "statistics", "calculus",
            "biomed", "medical", "legal", "law",
        ],
    ),
    (
        "Multilingual",
        [
            "swahili", "french", "spanish", "german", "arabic", "portuguese",
            "japanese", "korean", "mandarin", "chinese", "hindi", "italian",
            "translator", "translation", "bilingual", "multilingual", "localization",
            "linguist", "native speaker",
        ],
    ),
    (
        "Audio/Video",
        [
            "voice", "audio", "transcription", "speech", "video annotation",
            "recording", "acoustic", "tts", "asr",
        ],
    ),
    (
        "RLHF",
        [
            "rlhf", "prompt", "evaluator", "ai trainer", "data annotator",
            "rubric", "annotation", "labeling", "red team", "red-team", "safety",
            "model evaluation", "human data", "data specialist", "trainer",
        ],
    ),
]

TAG_KEYWORDS = [
    "python", "typescript", "javascript", "java", "c++", "rust", "sql",
    "math", "physics", "chemistry", "biology", "finance", "legal", "medical",
    "swahili", "french", "spanish", "arabic", "german", "japanese",
    "rlhf", "rubric", "evaluation", "prompt", "voice", "audio", "video",
    "remote", "freelance", "contract", "part-time", "full-time",
]


def strip_html(raw: Optional[str]) -> str:
    if not raw:
        return ""
    unescaped = html.unescape(html.unescape(raw))
    if "<" in unescaped and ">" in unescaped:
        soup = BeautifulSoup(unescaped, "html.parser")
        return " ".join(soup.get_text(separator=" ").split())
    return " ".join(unescaped.split())


def make_fingerprint(platform_id: str, external_id: str) -> str:
    payload = f"{platform_id}:{external_id}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def extract_pay(text: str) -> tuple[Optional[str], Optional[float], Optional[float]]:
    if not text:
        return None, None, None

    match = PAY_RANGE_RE.search(text)
    if match:
        low = float(match.group(1))
        high = float(match.group(2))
        if low > high:
            low, high = high, low
        if 3.0 <= low <= 500.0 and 3.0 <= high <= 500.0:
            raw = f"${low:g} - ${high:g}/hr"
            return raw, low, high

    single = PAY_SINGLE_RE.search(text)
    if single:
        val = float(single.group(1))
        if 3.0 <= val <= 500.0:
            raw = f"${val:g}/hr"
            return raw, val, val

    return None, None, None


def extract_countries(location_raw: str, title: str) -> tuple[list[str], bool, bool]:
    # Only use authoritative location_raw + title (never marketing description boilerplate)
    loc_and_title = f"{location_raw} {title}".strip()
    countries: list[str] = []

    for code, pattern in COUNTRY_PATTERNS.items():
        if pattern.search(loc_and_title):
            if code not in countries:
                countries.append(code)

    # Also catch explicit 2-letter state/country tokens like ", US" or ", UK" or "(KE)"
    for code, token_re in [
        ("US", r"(?:,\s*|\()(?:US|CA|NY|TX|WA|MA)(?:\)|\b)"),
        ("UK", r"(?:,\s*|\()(?:UK)(?:\)|\b)"),
        ("KE", r"(?:,\s*|\()(?:KE)(?:\)|\b)"),
    ]:
        if re.search(token_re, loc_and_title):
            if code not in countries:
                countries.append(code)

    has_country_restriction = len(countries) > 0 or bool(RESTRICTED_LOCATION_RE.search(loc_and_title))
    # Only treat as Worldwide if location_raw itself says Worldwide/Global/Anywhere (not "Global Public Sector" in title)
    explicit_worldwide = bool(WORLDWIDE_RE.search(location_raw)) if location_raw else False

    is_worldwide = explicit_worldwide and not has_country_restriction
    is_remote = is_worldwide or bool(REMOTE_RE.search(loc_and_title))

    if is_worldwide:
        countries.insert(0, "WORLDWIDE")
    if is_remote and "REMOTE" not in countries:
        countries.append("REMOTE")

    return countries, is_worldwide, is_remote


def classify_category(title: str, full_text: str) -> tuple[str, list[str]]:
    search_space = f"{title} {full_text[:1500]}".lower()
    title_lower = title.lower()

    # Check title first for higher precision, then full search space
    for space in (title_lower, search_space):
        for category, keywords in CATEGORY_RULES:
            for kw in keywords:
                if re.search(rf"\b{re.escape(kw)}\b", space):
                    tags = [t for t in TAG_KEYWORDS if re.search(rf"\b{re.escape(t)}\b", search_space)]
                    return category, tags[:8]

    tags = [t for t in TAG_KEYWORDS if re.search(rf"\b{re.escape(t)}\b", search_space)]
    return "Generalist", tags[:8]


def normalize_job(raw: RawJob, initial_seed_mode: bool = False) -> NormalizedJob:
    clean_desc = strip_html(raw.description_text)
    snippet = clean_desc[:500] if clean_desc else None
    location_clean = " ".join((raw.location_raw or "").split()) or None

    pay_source = " ".join(filter(None, [raw.pay_raw, raw.title, clean_desc[:1500]]))
    pay_raw, pay_min, pay_max = extract_pay(pay_source)
    if not pay_raw and raw.pay_raw:
        pay_raw = raw.pay_raw[:80]

    countries, is_worldwide, is_remote = extract_countries(
        location_clean or "", raw.title
    )
    category, tags = classify_category(raw.title, clean_desc)

    return NormalizedJob(
        fingerprint=make_fingerprint(raw.platform_id, raw.external_id),
        platform_id=raw.platform_id,
        external_id=raw.external_id,
        title=raw.title.strip(),
        company=raw.company.strip(),
        apply_url=raw.apply_url.strip(),
        location_raw=location_clean,
        countries=countries,
        is_worldwide=is_worldwide,
        is_remote=is_remote,
        pay_raw=pay_raw,
        pay_min_usd=pay_min,
        pay_max_usd=pay_max,
        category=category,
        tags=tags,
        description_snippet=snippet,
        source_posted_at=raw.source_posted_at.isoformat() if raw.source_posted_at else None,
        alert_sent=initial_seed_mode,
    )
