import os
import time
import traceback
from collections import defaultdict, deque
from pathlib import Path
from typing import Literal

import anthropic
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

BASE = Path(__file__).parent
MODEL = os.environ.get("MODEL", "claude-haiku-5-5")
SYSTEM = (BASE / "clinic_info.md").read_text(encoding="utf-8")
ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]

# Reads ANTHROPIC_API_KEY from the environment
client = anthropic.AsyncAnthropic()
print("API key set:", bool(os.environ.get("ANTHROPIC_API_KEY")), "| model:", MODEL)

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class Msg(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1000)


class ChatIn(BaseModel):
    messages: list[Msg] = Field(min_length=1, max_length=40)


# Simple per-IP limit so a stranger can't run up your API bill
hits = defaultdict(deque)


def limited(ip: str, max_hits: int = 30, window: int = 600) -> bool:
    now = time.time()
    q = hits[ip]
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= max_hits:
        return True
    q.append(now)
    return False


@app.post("/chat")
async def chat(body: ChatIn, request: Request):
    ip = (request.headers.get("x-forwarded-for") or request.client.host or "?").split(",")[0].strip()
    if limited(ip):
        raise HTTPException(429, "Too many messages, please try again in a few minutes.")

    msgs = [m.model_dump() for m in body.messages][-10:]
    while msgs and msgs[0]["role"] != "user":
        msgs.pop(0)
    if not msgs or msgs[-1]["role"] != "user":
        raise HTTPException(400, "The last message must come from the user.")

    try:
        resp = await client.messages.create(
            model=MODEL, max_tokens=400, system=SYSTEM, messages=msgs
        )
        reply = "".join(b.text for b in resp.content if b.type == "text").strip()
        return {"reply": reply}
    except Exception:
        traceback.print_exc()  # the real error shows up in Render's logs
        raise HTTPException(502, "The assistant is unavailable right now.")


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/diagnose")
async def diagnose():
    """Open this in your browser to see why the API call fails. Delete before real clients."""
    try:
        await client.messages.create(
            model=MODEL, max_tokens=10, messages=[{"role": "user", "content": "Say OK"}]
        )
        return {"ok": True, "model": MODEL}
    except Exception as e:
        return {"ok": False, "model": MODEL, "error": f"{type(e).__name__}: {e}"}


@app.get("/widget.js")
async def widget():
    return FileResponse(BASE / "widget.js", media_type="application/javascript")


@app.get("/")
async def home():
    return FileResponse(BASE / "index.html")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 8000)))
