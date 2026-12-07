from models import PlatformConfig

# Verified public ATS boards for AI training, data annotation, and frontier AI labs.
TARGET_PLATFORMS: list[PlatformConfig] = [
    PlatformConfig(
        id="mercor",
        name="Mercor",
        ats_type="ashby",
        board_url="https://jobs.ashbyhq.com/mercor",
        slug="mercor",
    ),
    PlatformConfig(
        id="handshake",
        name="Handshake AI",
        ats_type="ashby",
        board_url="https://jobs.ashbyhq.com/handshake",
        slug="handshake",
    ),
    PlatformConfig(
        id="scaleai",
        name="Scale AI",
        ats_type="greenhouse",
        board_url="https://boards.greenhouse.io/scaleai",
        slug="scaleai",
    ),
    PlatformConfig(
        id="snorkelai",
        name="Snorkel AI",
        ats_type="greenhouse",
        board_url="https://boards.greenhouse.io/snorkelai",
        slug="snorkelai",
    ),
    PlatformConfig(
        id="labelbox",
        name="Labelbox",
        ats_type="greenhouse",
        board_url="https://boards.greenhouse.io/labelbox",
        slug="labelbox",
    ),
    PlatformConfig(
        id="invisible",
        name="Invisible Technologies",
        ats_type="greenhouse",
        board_url="https://boards.greenhouse.io/invisible",
        slug="invisible",
    ),
    PlatformConfig(
        id="cohere",
        name="Cohere",
        ats_type="ashby",
        board_url="https://jobs.ashbyhq.com/cohere",
        slug="cohere",
    ),
    PlatformConfig(
        id="togetherai",
        name="Together AI",
        ats_type="greenhouse",
        board_url="https://boards.greenhouse.io/togetherai",
        slug="togetherai",
    ),
    PlatformConfig(
        id="huggingface",
        name="Hugging Face",
        ats_type="workable",
        board_url="https://apply.workable.com/huggingface",
        slug="huggingface",
    ),
    PlatformConfig(
        id="anthropic",
        name="Anthropic",
        ats_type="greenhouse",
        board_url="https://boards.greenhouse.io/anthropic",
        slug="anthropic",
    ),
]
