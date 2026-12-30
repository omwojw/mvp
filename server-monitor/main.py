import asyncio
import json
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import demo
import store

TOKEN = os.environ.get("MONITOR_TOKEN")  # 없으면 외부 수집을 받지 않는다.
DEMO = os.environ.get("MONITOR_DEMO", "1") == "1"


async def loop():
    while True:
        try:
            if DEMO:
                await asyncio.to_thread(demo.tick)
            await asyncio.to_thread(store.check_down)
        except Exception as e:  # 한 번 실패해도 감시는 계속한다.
            print("수집 오류:", e)
        await asyncio.sleep(3)


@asynccontextmanager
async def lifespan(_):
    if DEMO:
        demo.seed()
    else:
        with store.connect() as c:
            c.executescript(store.SCHEMA)
    task = asyncio.create_task(loop())
    yield
    task.cancel()


app = FastAPI(title="server-monitor", lifespan=lifespan)


class Report(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    role: str = Field("서버", max_length=40)
    cpu: float = Field(ge=0, le=100)
    mem: float = Field(ge=0, le=100)
    disk: float = Field(ge=0, le=100)
    net: float = Field(ge=0, le=1e6)


class Note(BaseModel):
    note: str = Field(max_length=300)


@app.post("/api/ingest")
def ingest(r: Report, authorization: str = Header("")):
    if not TOKEN or not secrets.compare_digest(authorization.encode(), f"Bearer {TOKEN}".encode()):
        raise HTTPException(401, "토큰이 맞지 않습니다.")
    store.ingest(r.name, r.role, r.model_dump())
    return {"ok": True}


@app.get("/api/stream")
async def stream():
    """SSE로 3초마다 전체 상태를 보낸다. 끊기면 브라우저가 스스로 다시 연결한다."""
    async def events():
        while True:
            yield f"data: {json.dumps(await asyncio.to_thread(store.overview), ensure_ascii=False)}\n\n"
            await asyncio.sleep(3)
    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/api/servers/{sid}/metrics")
def metrics(sid: int, hours: int = Query(1, ge=1, le=24)):
    return store.history(sid, hours)


@app.put("/api/incidents/{iid}/note")
def note(iid: int, body: Note):
    with store.connect() as c:
        if not c.execute("UPDATE incident SET note=? WHERE id=?", (body.note, iid)).rowcount:
            raise HTTPException(404, "장애 기록을 찾을 수 없습니다.")
    return {"ok": True}


@app.post("/api/demo/{name}/{kind}")
def fault(name: str, kind: Literal["cpu", "down", "ok"]):
    if not DEMO or name not in [s[0] for s in demo.SERVERS]:
        raise HTTPException(404, "시연 서버가 아닙니다.")
    demo.faults[name] = kind
    return {"ok": True}


dist = Path(__file__).parent / "frontend" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True))
