import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

DOWN_AFTER = 30  # 초. 이 시간 동안 보고가 없으면 중단으로 본다.
RULES = {"cpu": ("CPU 과부하", 90, 80), "mem": ("메모리 부족", 92, 85), "disk": ("디스크 부족", 90, 88)}  # 이름, 발생, 해제
RAISE_COUNT = 3
SCHEMA = """
CREATE TABLE IF NOT EXISTS server(id INTEGER PRIMARY KEY, name TEXT UNIQUE, role TEXT, last_seen REAL);
CREATE TABLE IF NOT EXISTS metric(server_id INTEGER, at REAL, cpu REAL, mem REAL, disk REAL, net REAL);
CREATE INDEX IF NOT EXISTS metric_find ON metric(server_id, at);
CREATE TABLE IF NOT EXISTS incident(id INTEGER PRIMARY KEY, server_id INTEGER, kind TEXT, title TEXT, detail TEXT, started REAL, ended REAL, note TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS one_open ON incident(server_id, kind) WHERE ended IS NULL;
"""


@contextmanager
def connect():
    con = sqlite3.connect(os.environ.get("MONITOR_DB", str(Path(__file__).parent / "monitor.db")), timeout=10)
    con.row_factory = sqlite3.Row
    try:
        with con:
            yield con
    finally:
        con.close()


def raise_incident(c, sid, kind, title, detail, now):
    c.execute("INSERT OR IGNORE INTO incident(server_id,kind,title,detail,started) VALUES(?,?,?,?,?)", (sid, kind, title, detail, now))


def close_incident(c, sid, kind, now):
    c.execute("UPDATE incident SET ended=? WHERE server_id=? AND kind=? AND ended IS NULL", (now, sid, kind))


def ingest(name, role, m, now=None):
    """지표를 저장하고 규칙을 검사한다. 연속 3회 넘으면 장애를 열고, 해제 기준 아래로 내려가면 닫는다."""
    now = now or time.time()
    with connect() as c:
        c.execute("INSERT INTO server(name,role,last_seen) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET role=excluded.role, last_seen=excluded.last_seen", (name, role, now))
        sid = c.execute("SELECT id FROM server WHERE name=?", (name,)).fetchone()[0]
        c.execute("INSERT INTO metric VALUES(?,?,?,?,?,?)", (sid, now, m["cpu"], m["mem"], m["disk"], m["net"]))
        close_incident(c, sid, "down", now)
        last = c.execute("SELECT * FROM metric WHERE server_id=? ORDER BY at DESC LIMIT ?", (sid, RAISE_COUNT)).fetchall()
        for key, (title, high, low) in RULES.items():
            if len(last) == RAISE_COUNT and all(r[key] >= high for r in last):
                raise_incident(c, sid, key, title, f"{m[key]:.0f}% (기준 {high}%)", now)
            elif m[key] < low:
                close_incident(c, sid, key, now)


def check_down(now=None):
    now = now or time.time()
    with connect() as c:
        for s in c.execute("SELECT * FROM server WHERE last_seen<?", (now - DOWN_AFTER,)).fetchall():
            raise_incident(c, s["id"], "down", "서버 응답 없음", f"{DOWN_AFTER}초 이상 보고 없음", s["last_seen"])
        c.execute("DELETE FROM metric WHERE at<?", (now - 7 * 86400,))


def uptime(incidents, since, now):
    """중단 장애가 겹쳐도 한 번만 세어 가동률(%)을 구한다."""
    spans = sorted((max(i["started"], since), min(i["ended"] or now, now)) for i in incidents if i["started"] < now and (i["ended"] or now) > since)
    down, edge = 0, since
    for a, b in spans:
        a = max(a, edge)
        if b > a:
            down, edge = down + b - a, b
    return round(100 * (1 - down / (now - since)), 3)


def overview(now=None):
    now = now or time.time()
    with connect() as c:
        out = []
        for s in c.execute("SELECT * FROM server ORDER BY id").fetchall():
            rows = c.execute("SELECT * FROM metric WHERE server_id=? AND at>? ORDER BY at DESC LIMIT 40", (s["id"], now - 900)).fetchall()
            opened = [dict(r) for r in c.execute("SELECT * FROM incident WHERE server_id=? AND ended IS NULL", (s["id"],))]
            down = [dict(r) for r in c.execute("SELECT started,ended FROM incident WHERE server_id=? AND kind='down' AND COALESCE(ended,?)>?", (s["id"], now, now - 30 * 86400))]
            days = [uptime(down, now - (d + 1) * 86400, now - d * 86400) for d in range(29, -1, -1)]
            out.append({"id": s["id"], "name": s["name"], "role": s["role"], "last_seen": s["last_seen"], "status": "down" if any(i["kind"] == "down" for i in opened) else "warn" if opened else "ok",
                        "now": dict(rows[0]) if rows else None, "spark": [r["cpu"] for r in reversed(rows)], "issues": [i["title"] for i in opened], "uptime": uptime(down, now - 30 * 86400, now), "days": days})
        incidents = [dict(r) for r in c.execute("SELECT i.*, s.name server FROM incident i JOIN server s ON s.id=i.server_id ORDER BY i.ended IS NULL DESC, i.started DESC LIMIT 12")]
    return {"at": now, "servers": out, "incidents": incidents}


def history(sid, hours, now=None):
    """구간을 최대 120칸으로 나눠 평균과 최고값을 준다."""
    now = now or time.time()
    size = hours * 3600 / 120
    with connect() as c:
        return [dict(r) for r in c.execute("""SELECT CAST(at/:size AS INT)*:size at, ROUND(AVG(cpu),1) cpu, ROUND(MAX(cpu),1) cpu_max, ROUND(AVG(mem),1) mem, ROUND(AVG(disk),1) disk, ROUND(AVG(net),1) net
            FROM metric WHERE server_id=:sid AND at>:since GROUP BY CAST(at/:size AS INT) ORDER BY 1""", {"size": size, "sid": sid, "since": now - hours * 3600})]
