from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str
    SECRET_KEY: str
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # insightbot7738904955 — TTS + STT
    AZURE_SPEECH_ENDPOINT: str
    AZURE_SPEECH_API_KEY: str
    AZURE_SPEECH_API_VERSION: str = "2025-01-01-preview"
    AZURE_TTS_DEPLOYMENT: str = "gpt-4o-mini-tts"
    AZURE_STT_DEPLOYMENT: str = "gpt-4o-mini-transcribe"

    # aitestnew — GPT-4o evaluation (azure default)
    AZURE_EVAL_ENDPOINT: str = ""
    AZURE_EVAL_API_KEY: str = ""
    AZURE_EVAL_API_VERSION: str = "2024-08-01-preview"
    AZURE_EVAL_DEPLOYMENT: str = "gpt-4o"

    # LLM provider switching — set EVAL_PROVIDER to switch
    EVAL_PROVIDER: str = "azure"   # azure | openai | anthropic | gemini
    EVAL_MODEL: str = "gpt-4o"     # model name for non-azure providers
    OPENAI_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""
    GEMINI_API_KEY: str = ""

    # Email (SMTP) — set these in .env to enable invite emails
    MAIL_USERNAME: str = ""
    MAIL_PASSWORD: str = ""
    MAIL_FROM: str = ""
    MAIL_SERVER: str = "smtp.gmail.com"
    MAIL_PORT: int = 587

    # Base URL for generating invite links (set to your Azure App Service URL in prod)
    APP_BASE_URL: str = "http://localhost:3000"

    # CORS origins (comma-separated) — defaults to localhost for local dev
    CORS_ORIGINS: str = "http://localhost:3000"

    # Azure Blob Storage — use one of the two options
    AZURE_STORAGE_SAS_URL: str = ""           # SAS URL (testing)
    AZURE_STORAGE_CONNECTION_STRING: str = "" # Connection string (production)

    class Config:
        env_file = ".env"


settings = Settings()
