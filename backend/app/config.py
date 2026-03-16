from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = Field(min_length=1)
    redis_url: str = Field(min_length=1)
    app_api_key: str = Field(min_length=16)

    groq_api_key: str | None = None
    groq_model: str = "llama-3.1-70b-versatile"

    cors_origins: str = "*"

    @property
    def cors_origins_list(self) -> List[str]:
        value = (self.cors_origins or "").strip()
        if value == "*":
            return ["*"]
        return [origin.strip() for origin in value.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
