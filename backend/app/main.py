"""CivicAI FastAPI application entrypoint."""

from contextlib import asynccontextmanager
import logging
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine, get_db
from app.middleware.security import SecurityMiddleware, register_exception_handlers
import app.models  # noqa: F401
from app.services.ai_service import _is_real_api_key
from app.services.seed_service import ensure_default_departments, seed_demo_data

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("civicai")
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize schema, default departments, and development demo records."""
    settings.validate_production_security()
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if settings.ENVIRONMENT == "development":
            seed_demo_data(db)
        else:
            ensure_default_departments(db)
    finally:
        db.close()
    logger.info("CivicAI backend initialized in %s mode", settings.ENVIRONMENT)
    yield


app = FastAPI(
    title="CivicAI – Smart City Civic Complaint Management API",
    description="AI-powered municipal complaint intake, Gemini structured triage, tracking, and analytics for Raipur.",
    version=settings.APP_VERSION,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

register_exception_handlers(app)
app.add_middleware(SecurityMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

settings.upload_path.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/health", tags=["Health"])
@app.get(f"{settings.API_V1_PREFIX}/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)):
    """Verify API and database connectivity."""
    db.execute(text("SELECT 1"))
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "ai_configured": _is_real_api_key(settings.effective_gemini_api_key),
    }
