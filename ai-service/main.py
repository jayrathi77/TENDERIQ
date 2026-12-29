import logging
from contextlib import asynccontextmanager
from threading import Thread
from rag import model
from documents import router
from os import getenv

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException


class Settings(BaseModel):
    service: str = Field(min_length=1, max_length=60)


settings = Settings(service=getenv("SERVICE_NAME", "TenderIQ AI"))
model_status = "lazy"


def warmup():
    global model_status
    model_status = "loading"
    try:
        model()
        model_status = "ready"
    except Exception:
        model_status = "unavailable"
        logging.warning("Local embedding warmup failed")


@asynccontextmanager
async def lifespan(app):
    if getenv("MINILM_PATH"):
        Thread(target=warmup, daemon=True).start()
    yield


app = FastAPI(title=settings.service, lifespan=lifespan)
app.include_router(router)
from intelligence import router as intelligence_router
app.include_router(intelligence_router)
from rag import router as rag_router
app.include_router(rag_router)


@app.exception_handler(HTTPException)
@app.exception_handler(Exception)
async def handle_error(request: Request, error: Exception):
    status = error.status_code if isinstance(error, HTTPException) else 500
    logging.error("Request failed with status %s", status)
    return JSONResponse({"ok": False, "data": None, "error": "Request failed"}, status)


@app.get("/health")
def health():
    return {"ok": True, "data": {"service": settings.service,
            "embedding": "ready" if model.cache_info().currsize else model_status,
            "geminiConfigured": bool(getenv("GEMINI_API_KEY"))}, "error": None}
