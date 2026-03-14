from contextlib import asynccontextmanager
from datetime import UTC, datetime
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.config import get_settings
from app.core.env_validator import validate_runtime_settings
from app.core.exceptions import InfraLedgerException
from app.db.mongodb import close_mongo_connection, connect_to_mongo, ensure_indexes
from app.routers import analytics, auth, funds, projects, proofs
from app.services.ai_service import AIService

settings = get_settings()
limiter = Limiter(key_func=get_remote_address)
logger = logging.getLogger("infraledger")


@asynccontextmanager
async def lifespan(app: FastAPI):
    errors, warnings = validate_runtime_settings(settings)
    for warning in warnings:
        logger.warning(warning)
    if errors:
        raise RuntimeError("Invalid environment configuration: " + " | ".join(errors))

    await connect_to_mongo()
    await ensure_indexes()

    scheduler = AsyncIOScheduler()
    ai_service = AIService()
    cron_expr = (settings.ai_analysis_cron or "").strip()
    if not cron_expr:
        cron_expr = "0 */6 * * *"
    scheduler.add_job(
        ai_service.run_periodic_analysis,
        trigger=CronTrigger.from_crontab(cron_expr),
        id="ai_periodic_analysis",
        replace_existing=True,
        next_run_time=datetime.now(UTC),
    )
    scheduler.start()
    app.state.scheduler = scheduler
    app.state.ai_service = ai_service

    yield

    scheduler.shutdown(wait=False)
    await close_mongo_connection()


app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)

allowed_origins = [origin.strip() for origin in settings.cors_allowed_origins.split(",") if origin.strip()]
dev_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
]
for origin in dev_origins:
    if origin not in allowed_origins:
        allowed_origins.append(origin)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[arg-type]


@app.exception_handler(InfraLedgerException)
async def app_exception_handler(_: Request, exc: InfraLedgerException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "error": exc.message, "code": exc.code},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"success": False, "error": "Internal server error", "code": "INTERNAL_ERROR"},
    )


@app.get("/health")
@limiter.limit("200/minute")
async def health(request: Request):
    return {"success": True, "data": {"status": "ok", "version": settings.app_version}}


@app.get("/")
async def root():
    return {
        "success": True,
        "data": {
            "name": settings.app_name,
            "version": settings.app_version,
            "health": "/health",
            "api_prefix": settings.api_prefix,
        },
    }


@app.get("/favicon.ico", include_in_schema=False)
async def favicon() -> Response:
    return Response(status_code=204)


app.include_router(auth.router, prefix=settings.api_prefix)
app.include_router(projects.router, prefix=settings.api_prefix)
app.include_router(funds.router, prefix=settings.api_prefix)
app.include_router(proofs.router, prefix=settings.api_prefix)
app.include_router(analytics.router, prefix=settings.api_prefix)
