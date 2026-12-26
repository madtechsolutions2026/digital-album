"""
Main FastAPI application.

This module initializes and configures the FastAPI application with:
- API metadata and documentation
- CORS middleware
- Request ID middleware
- Exception handlers
- API routers
- Startup/shutdown events
"""

import os
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncGenerator

from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, text

from app.config import get_settings
from app.logging_config import setup_logging
from app.middleware import RequestIDMiddleware
from app.middleware.access import AccessMiddleware
from app.api.exception_handlers import register_exception_handlers
from app.api.routes import photos_router, events_router, jobs_router, gallery_router
from app.api.routes.auth import router as auth_router
from app.api.routes.register import router as register_router
from app.api.routes.studio import router as studio_router
from app.api.routes.platform import router as platform_router
from app.api.routes.drive import router as drive_router
from app.api.schemas import HealthCheckResponse, HealthCheckData
from app.database import close_db, get_db
from app.models.photo import Photo
from app.services.auth import decode_gallery_token


# Initialize logging
setup_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifespan manager for startup and shutdown events.
    
    Startup:
    - Load InsightFace model
    - Validate environment configuration
    
    Shutdown:
    - Close database connections
    - Cleanup resources
    """
    # Startup
    small_photos_task = None
    logger.info("Starting AI Wedding Photo Portal backend...")
    
    try:
        # Validate settings
        settings = get_settings()
        logger.info(f"Configuration loaded: DATABASE_URL configured, DEBUG={settings.DEBUG}")

        # InsightFace model is loaded lazily on first use (see
        # get_face_service) rather than here, so the app can start and pass
        # health checks without waiting on the ~600MB model download/load.

        # First-start logins from environment variables (owner, Shoot @ Sight)
        from app.services.bootstrap import ensure_initial_accounts
        await ensure_initial_accounts()

        # Photos uploaded before small copies existed get one in the background
        if settings.STORAGE_TYPE == "local":
            import asyncio
            from app.services.file_storage import FileStorageService
            from app.services.small_photos import fill_in_missing
            small_photos_task = asyncio.create_task(fill_in_missing(FileStorageService().base_path))

        # Log startup complete
        logger.info("Application startup complete")
        
    except Exception as e:
        logger.error(f"Startup failed: {str(e)}", exc_info=True)
        raise
    
    yield
    
    # Shutdown
    logger.info("Shutting down application...")
    if small_photos_task:
        small_photos_task.cancel()
    
    try:
        # Close database connections
        await close_db()
        logger.info("Database connections closed")
        
    except Exception as e:
        logger.error(f"Error during shutdown: {str(e)}", exc_info=True)
    
    logger.info("Application shutdown complete")


def create_app() -> FastAPI:
    """
    Create and configure the FastAPI application.
    
    Returns:
        Configured FastAPI application instance
    """
    settings = get_settings()
    
    # Create FastAPI app with metadata
    app = FastAPI(
        title="AI Wedding Photo Portal",
        version="1.0.0",
        description="""
        FastAPI backend for AI-powered wedding photo matching using face recognition.
        
        ## Features
        
        * **Photo Upload**: Upload photos to events with automatic face detection
        * **Face Search**: Find all photos containing a specific person using a selfie
        * **Vector Similarity**: Fast face matching using PostgreSQL pgvector
        * **InsightFace**: High-quality face detection and embedding generation
        
        ## Endpoints
        
        * `POST /api/photos/upload` - Upload a photo to an event
        * `POST /api/photos/search` - Search for photos by face similarity
        * `GET /health` - Health check endpoint
        
        ## Access

        Public product pages are available to everyone. Photographer event management
        requires a studio sign-in, and each guest gallery requires its event code and
        password.
        """,
        # API docs stay studio-only (the middleware guards these paths).
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan
    )

    # Mad Album sign-in (per-studio logins + MadTech owner). On a public
    # server (APP_ENV=production) a weak signing secret or owner password stops
    # the app from starting: either would let anyone into every studio.
    is_production = os.environ.get("APP_ENV", "").strip().lower() == "production"
    if is_production:
        problems = []
        if settings.JWT_SECRET == "dev-only-insecure-secret-change-me" or len(settings.JWT_SECRET) < 32:
            problems.append("JWT_SECRET must be set to a random value of 32+ characters")
        owner_pw = os.environ.get("PLATFORM_OWNER_PASSWORD", "")
        if owner_pw and (len(owner_pw) < 12 or owner_pw.lower() in {"123456", "password", "admin", "madtech"}):
            problems.append("PLATFORM_OWNER_PASSWORD must be at least 12 characters and not a default")
        if problems:
            raise RuntimeError("Refusing to start in production: " + "; ".join(problems))
    app.add_middleware(AccessMiddleware)

    # Configure CORS
    if settings.CORS_ORIGINS:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.CORS_ORIGINS,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
            expose_headers=["X-Request-ID"]
        )
        logger.info(f"CORS enabled for origins: {settings.CORS_ORIGINS}")
    
    # Add Request ID middleware
    app.add_middleware(RequestIDMiddleware)
    logger.info("Request ID middleware added")
    
    # Configure request size limits (11MB to allow 10MB images + overhead)
    app.router.default_response_class.max_size = 11 * 1024 * 1024
    
    # Register exception handlers
    register_exception_handlers(app)
    
    # Include API routers
    app.include_router(photos_router)
    app.include_router(events_router)
    app.include_router(jobs_router)
    app.include_router(gallery_router)
    # The guest-selfie sign-up flow was retired; its routes are no longer served.
    app.include_router(auth_router)
    app.include_router(register_router)
    app.include_router(studio_router)
    app.include_router(platform_router)
    app.include_router(drive_router)
    logger.info("API routers registered")
    
    # Mount static files for photo serving
    # Mount the photos subdirectory since STORAGE_PATH points to storage/photos
    storage_path = settings.STORAGE_PATH
    if not os.path.isabs(storage_path):
        storage_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), storage_path)
    storage_root = Path(storage_path).resolve()
    storage_root.mkdir(parents=True, exist_ok=True)

    from app.services.small_photos import SMALL, get_small

    # Every stored file has a random name and never changes, so a phone that
    # has seen a photo doesn't need to fetch it again.
    PHOTO_CACHE = {"Cache-Control": "private, max-age=2592000, immutable"}

    @app.get("/storage/{relative_path:path}", include_in_schema=False)
    async def serve_private_photo(
        relative_path: str,
    ):
        # Resolve path safely from storage root or local storage folder
        clean_path = relative_path.lstrip("/").replace("\\", "/")
        local_root = Path("storage").resolve()

        def inside(root: Path, candidate: Path) -> bool:
            # Blocks ../ tricks: only files under the photo folders are served.
            return candidate == root or root in candidate.parents

        # Small copy for the album grid; the photo itself if there isn't one
        if clean_path.startswith(f"{SMALL}/") and clean_path.endswith(".webp"):
            clean_path = clean_path[len(SMALL) + 1:-len(".webp")]
            small = None
            if inside(storage_root, (storage_root / clean_path).resolve()) and (storage_root / clean_path).is_file():
                small = await get_small(storage_root, clean_path)
            if small:
                return FileResponse(small, media_type="image/webp", headers=PHOTO_CACHE)

        photo_path = (storage_root / clean_path).resolve()
        if not (inside(storage_root, photo_path) and photo_path.is_file()):
            alt_path = (local_root / clean_path).resolve()
            photo_path = alt_path if inside(local_root, alt_path) else storage_root / "__missing__"

        if not photo_path.is_file():
            raise HTTPException(status_code=404, detail="Photo not found.")

        # Determine media type
        content_type = "image/jpeg"
        if clean_path.endswith(".webp"):
            content_type = "image/webp"
        elif clean_path.endswith(".png"):
            content_type = "image/png"

        return FileResponse(photo_path, media_type=content_type, headers=PHOTO_CACHE)

    logger.info(f"Private photo files served from {storage_root}")
    
    # Add health check endpoint at root level
    @app.get(
        "/health",
        response_model=HealthCheckResponse,
        tags=["health"],
        summary="Health check endpoint"
    )
    async def health_check(db: AsyncSession = Depends(get_db)) -> HealthCheckResponse:
        """Check service health and database connectivity."""
        db_status = "connected"
        service_healthy = True
        
        try:
            result = await db.execute(text("SELECT 1"))
            result.scalar()
            logger.info("Health check: database connected")
        except Exception as e:
            db_status = "disconnected"
            service_healthy = False
            logger.error(f"Health check failed: {str(e)}", exc_info=True)
        
        overall_status = "healthy" if service_healthy else "unhealthy"
        message = "Service is healthy" if service_healthy else "Service is unhealthy"
        
        return HealthCheckResponse(
            success=service_healthy,
            message=message,
            data=HealthCheckData(
                status=overall_status,
                database=db_status,
                version="1.0.0"
            )
        )
    
    return app


# Create application instance
app = create_app()


# Root endpoint
@app.head("/", include_in_schema=False)
@app.get(
    "/",
    tags=["root"],
    summary="API root endpoint",
    description="Returns basic API information and links to documentation"
)
async def root():
    """
    Root endpoint providing API information.
    
    Returns:
        Dictionary with API name, version, and documentation links
    """
    frontend = os.environ.get("FRONTEND_DIST")
    if frontend:
        from starlette.responses import FileResponse
        # Built by scripts/prerender.mjs: the page with its text and search tags
        page = os.path.join(frontend, "pages", "home.html")
        if not os.path.isfile(page):
            page = os.path.join(frontend, "index.html")
        return FileResponse(page, headers={"Cache-Control": "no-cache"})
    return {
        "name": "AI Wedding Photo Portal API",
        "version": "1.0.0",
        "description": "FastAPI backend for AI-powered wedding photo matching",
        "docs_url": "/docs",
        "redoc_url": "/redoc",
        "health_check": "/health"
    }


if os.environ.get("FRONTEND_DIST"):
    from pathlib import Path
    from starlette.responses import FileResponse
    from fastapi import HTTPException

    @app.head("/{frontend_path:path}", include_in_schema=False)
    @app.get("/{frontend_path:path}", include_in_schema=False)
    async def frontend_page(frontend_path: str):
        if frontend_path.startswith(("api/", "storage/")):
            raise HTTPException(404)
        base = Path(os.environ["FRONTEND_DIST"]).resolve()
        target = (base / frontend_path).resolve()
        if not target.is_relative_to(base):
            raise HTTPException(404)
        # Public pages written at build time (register, privacy, terms, ...)
        name = frontend_path.strip("/")
        if name and "/" not in name and "." not in name:
            page = base / "pages" / f"{name}.html"
            if page.is_file():
                return FileResponse(page, headers={"Cache-Control": "no-cache"})
        # Static pages kept as folders (e.g. /guides/some-page/ -> index.html)
        if target.is_dir() and (target / "index.html").is_file():
            target = target / "index.html"
        if target.is_file():
            # Hashed build files never change; other files (photos) may be
            # replaced, so browsers check back with the server.
            immutable = frontend_path.startswith("assets/")
            return FileResponse(target, headers={
                "Cache-Control": "public, max-age=31536000, immutable" if immutable else "public, max-age=0, must-revalidate"})
        # A missing file (anything with an extension) is a real 404, never the
        # page itself, so browsers don't cache a web page as an image.
        if "." in frontend_path.rsplit("/", 1)[-1]:
            raise HTTPException(404)
        index_file = base / "index.html"
        if index_file.is_file():
            return FileResponse(index_file, headers={"Cache-Control": "no-cache"})
        raise HTTPException(404)


if __name__ == "__main__":
    # This block is only executed when running the file directly
    # For production, use uvicorn command or gunicorn
    import uvicorn
    
    settings = get_settings()
    
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.DEBUG,
        log_level=settings.LOG_LEVEL.lower()
    )
