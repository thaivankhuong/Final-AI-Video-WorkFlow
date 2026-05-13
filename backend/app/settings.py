from __future__ import annotations

import os
from dataclasses import dataclass

DEFAULT_APP_NAME = "AI Video Platform API"
DEFAULT_SERVICE_NAME = "ai-video-platform-api"
DEFAULT_APP_ENV = "development"
DEFAULT_API_PREFIX = "/api/v1"
DEFAULT_DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/ai_video_platform"


@dataclass(frozen=True, slots=True)
class Settings:
    app_name: str = DEFAULT_APP_NAME
    service_name: str = DEFAULT_SERVICE_NAME
    app_env: str = DEFAULT_APP_ENV
    api_prefix: str = DEFAULT_API_PREFIX
    database_url: str = DEFAULT_DATABASE_URL

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            app_name=os.getenv("APP_NAME", DEFAULT_APP_NAME),
            service_name=os.getenv("SERVICE_NAME", DEFAULT_SERVICE_NAME),
            app_env=os.getenv("APP_ENV", DEFAULT_APP_ENV),
            api_prefix=os.getenv("API_PREFIX", DEFAULT_API_PREFIX),
            database_url=os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL),
        )
