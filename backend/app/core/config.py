from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "OneStory Case Management Backend"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    DATABASE_URL: str = "sqlite:///./onestory_dev.db"

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        if isinstance(value, str):
            if value.startswith("postgres://"):
                return value.replace("postgres://", "postgresql+psycopg2://", 1)
            if value.startswith("postgresql://"):
                return value.replace("postgresql://", "postgresql+psycopg2://", 1)
        return value

    SECRET_KEY: str = "dev-insecure-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120

    UPLOAD_DIR: str = "uploads"
    MAX_VIDEO_SIZE_MB: int = 100
    ALLOWED_VIDEO_EXTENSIONS: List[str] = [
        ".mp4", ".mov", ".webm", ".mkv", ".avi",
        ".mp3", ".wav", ".m4a", ".ogg", ".aac",
    ]
    ALLOWED_VIDEO_CONTENT_TYPES: List[str] = [
        "video/mp4",
        "video/quicktime",
        "video/webm",
        "video/x-matroska",
        "video/x-msvideo",
        "audio/mpeg",
        "audio/mp3",
        "audio/wav",
        "audio/x-wav",
        "audio/mp4",
        "audio/ogg",
        "audio/aac",
        "application/octet-stream",
    ]

    HANDOFF_ESCALATION_HOURS: int = 48
    SWARM_TEAM_THRESHOLD: int = 3
    SCHEDULER_INTERVAL_SECONDS: int = 60
    TASK_REMINDER_HOURS: int = 24

    TRANSCRIPTION_PROVIDER: str = "mock"
    LLM_PROVIDER: str = "mock"
    CALENDAR_PROVIDER: str = "mock"
    OPENAI_API_KEY: str = ""

    CRISIS_KEYWORDS: str = (
        "suicide,self-harm,hurt myself,end my life,kill myself,"
        "overdose,unsafe at home,immediate danger"
    )

    @property
    def crisis_keyword_list(self) -> List[str]:
        return [kw.strip().lower() for kw in self.CRISIS_KEYWORDS.split(",") if kw.strip()]

    @property
    def max_video_size_bytes(self) -> int:
        return self.MAX_VIDEO_SIZE_MB * 1024 * 1024

    @property
    def upload_path(self) -> Path:
        path = Path(self.UPLOAD_DIR)
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()
