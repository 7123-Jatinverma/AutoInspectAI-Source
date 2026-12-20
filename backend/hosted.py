"""Private deployment entry point. Serve behind an HTTPS proxy."""
import os
import secrets

from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from fastapi.security import HTTPBasic

from backend.main import app as local_app

password = os.environ.get("APP_PASSWORD", "")
if len(password) < 16 or not password.isascii():
    raise RuntimeError("Set APP_PASSWORD to at least 16 ASCII characters")


basic = HTTPBasic(auto_error=False)
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/healthz")
def health():
    return {"ok": True}


@app.middleware("http")
async def protect(request, call_next):
    if request.scope["path"] != "/healthz":
        try:
            credentials = await basic(request)
        except HTTPException:
            credentials = None
        if not credentials or credentials.username != "admin" or not secrets.compare_digest(
            credentials.password, password
        ):
            return Response(status_code=401, headers={"WWW-Authenticate": "Basic"})
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


app.mount("/", local_app)
