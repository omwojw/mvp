from contextlib import asynccontextmanager
from datetime import date, timedelta
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles

import db

Area = Literal["59", "84", "114"]


@asynccontextmanager
async def lifespan(_):
    db.init()
    yield


app = FastAPI(title="apt-map", lifespan=lifespan)

# 최근 6개월 평균과 그 1년 전 6개월 평균을 비교한다.
SUMMARY = """SELECT c.*, d.price, d.on_date, d.floor,
  (SELECT AVG(price) FROM deal WHERE complex_id=c.id AND area=:area AND on_date>=:half) now_avg,
  (SELECT AVG(price) FROM deal WHERE complex_id=c.id AND area=:area AND on_date>=:old AND on_date<:year) old_avg
  FROM complex c JOIN deal d ON d.id=(SELECT id FROM deal WHERE complex_id=c.id AND area=:area ORDER BY on_date DESC, id DESC LIMIT 1)"""


def dates():
    t = date.today()
    return {"half": (t - timedelta(days=182)).isoformat(), "year": (t - timedelta(days=365)).isoformat(), "old": (t - timedelta(days=547)).isoformat()}


def shape(row):
    r = dict(row)
    now, old = r.pop("now_avg"), r.pop("old_avg")
    r["change"] = round((now - old) / old * 100, 1) if now and old else None
    return r


@app.get("/api/map")
def map_data(south: float, west: float, north: float, east: float, zoom: int = Query(ge=1, le=20), area: Area = "84",
             min_price: int = 0, max_price: int = 10_000_000, built_after: int = 0, households: int = 0, walk: int = 99):
    """보이는 영역만 조회한다. 멀리서 보면 동별 평균, 가까이 보면 단지별 최근 거래가를 준다."""
    where = """ WHERE c.lat BETWEEN :south AND :north AND c.lng BETWEEN :west AND :east AND d.price BETWEEN :min AND :max
        AND c.built>=:built AND c.households>=:households AND c.walk<=:walk"""
    args = dict(area=int(area), south=south, north=north, west=west, east=east, min=min_price, max=max_price, built=built_after, households=households, walk=walk) | dates()
    with db.connect() as c:
        rows = [shape(r) for r in c.execute(SUMMARY + where + " ORDER BY d.price DESC LIMIT 300", args)]
    groups = {}
    for r in rows:
        groups.setdefault(r["dong"], []).append(r)
    dongs = [{"dong": k, "count": len(v), "price": round(sum(x["price"] for x in v) / len(v)), "lat": sum(x["lat"] for x in v) / len(v),
              "lng": sum(x["lng"] for x in v) / len(v)} for k, v in groups.items()]
    return {"mode": "dong" if zoom < 14 else "complex", "dongs": dongs, "complexes": rows}


@app.get("/api/search")
def search(q: str = Query(min_length=1, max_length=30)):
    text = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    with db.connect() as c:
        return [dict(r) for r in c.execute("SELECT id,name,dong,lat,lng FROM complex WHERE name LIKE ? ESCAPE '\\' OR dong LIKE ? ESCAPE '\\' LIMIT 8", (f"%{text}%",) * 2)]


@app.get("/api/complexes/{cid}")
def detail(cid: int, area: Area = "84"):
    with db.connect() as c:
        row = c.execute(SUMMARY + " WHERE c.id=:id", {"id": cid, "area": int(area)} | dates()).fetchone()
        if not row:
            raise HTTPException(404, "단지를 찾을 수 없습니다.")
        deals = [dict(r) for r in c.execute("SELECT price,floor,on_date FROM deal WHERE complex_id=? AND area=? ORDER BY on_date DESC, id DESC", (cid, int(area)))]
    quarters = {}
    for d in deals:
        quarters.setdefault(f"{d['on_date'][:4]}-{(int(d['on_date'][5:7]) - 1) // 3 + 1}", []).append(d["price"])
    return shape(row) | {"deals": deals, "high": max(deals, key=lambda d: d["price"]),
                         "trend": [{"quarter": k, "price": round(sum(v) / len(v)), "count": len(v)} for k, v in sorted(quarters.items())]}


dist = Path(__file__).parent / "frontend" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True))
