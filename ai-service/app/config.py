from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql://postgres:password@localhost:5432/answer_evaluator_db"
    redis_url: str = "redis://localhost:6379"
    backend_url: str = "http://localhost:4000"
    environment: str = "development"

    class Config:
        env_file = "../.env"
        extra = "ignore"


settings = Settings()
