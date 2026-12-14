from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import auth, cases, consent, handoffs, stories, swarms, users, workflows
from app.core.config import get_settings
from app.tasks.scheduler import start_scheduler, stop_scheduler

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.upload_path
    start_scheduler()
    try:
        yield
    finally:
        stop_scheduler()


app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "Consent-based university student-support case-management platform: "
        "'Tell it once. Get handed off warmly. Get a team around you.'"
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(cases.router)
app.include_router(stories.router)
app.include_router(consent.router)
app.include_router(handoffs.router)
app.include_router(swarms.router)
app.include_router(workflows.router)


@app.api_route("/", methods=["GET", "HEAD"], tags=["System"])
def root():
    return {"status": "ok", "service": settings.APP_NAME, "docs": "/docs", "health": "/health"}


@app.api_route("/health", methods=["GET", "HEAD"], tags=["System"])
def health_check():
    return {"status": "ok", "service": settings.APP_NAME}
