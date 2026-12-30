"""시연용 서버 6대. 실제 서버에는 agent.py를 설치한다."""
import math
import random
import time

import store

SERVERS = [("web-01", "웹 서버", 34, 52, 41), ("web-02", "웹 서버", 37, 55, 43), ("api-01", "API 서버", 48, 63, 38), ("db-primary", "데이터베이스", 42, 78, 71), ("db-replica", "데이터베이스", 21, 69, 70), ("batch-01", "배치 서버", 26, 44, 89)]
faults = {}


def values(i, t, rnd=random):
    _, _, cpu, mem, disk = SERVERS[i]
    hour = (t + 9 * 3600) % 86400 / 3600
    day = .55 + .5 * max(0, math.sin((hour - 6) / 18 * math.pi)) if 6 < hour < 24 else .55
    peak = 45 if i == 5 and 2 <= hour < 4 else 0
    v = {"cpu": min(100, cpu * day * rnd.uniform(.85, 1.2) + peak), "mem": min(100, mem + 4 * math.sin(t / 9000 + i) + rnd.uniform(-1, 1)), "disk": disk + rnd.uniform(-.1, .1) + (1.6 if i == 5 else 0), "net": cpu * day * rnd.uniform(1.2, 2.2)}
    if faults.get(SERVERS[i][0]) == "cpu":
        v["cpu"] = rnd.uniform(93, 99)
    return {k: round(x, 1) for k, x in v.items()}


def seed():
    rnd, now = random.Random(8), time.time()
    with store.connect() as c:
        c.executescript(store.SCHEMA)
        if c.execute("SELECT 1 FROM server LIMIT 1").fetchone():
            return
        for i, s in enumerate(SERVERS):
            c.execute("INSERT INTO server VALUES(?,?,?,?)", (i + 1, s[0], s[1], now))
            c.executemany("INSERT INTO metric VALUES(?,?,?,?,?,?)", [(i + 1, t, *values(i, t, rnd).values()) for t in (now - 86400 + k * 120 for k in range(720))])
        for sid, kind, title, detail, days, minutes, note in [(2, "down", "서버 응답 없음", "30초 이상 보고 없음", 4.2, 26, "커널 업데이트 후 재부팅 지연. 재시작 절차 문서 갱신"), (3, "cpu", "CPU 과부하", "96% (기준 90%)", 1.3, 18, "상품 목록 쿼리 인덱스 추가"),
                                                              (5, "down", "서버 응답 없음", "30초 이상 보고 없음", 17.6, 143, "디스크 장애로 교체"), (4, "mem", "메모리 부족", "94% (기준 92%)", 9.1, 41, "버퍼 크기 조정")]:
            c.execute("INSERT INTO incident(server_id,kind,title,detail,started,ended,note) VALUES(?,?,?,?,?,?,?)", (sid, kind, title, detail, now - days * 86400, now - days * 86400 + minutes * 60, note))


def tick():
    for i, s in enumerate(SERVERS):
        if faults.get(s[0]) != "down":
            store.ingest(s[0], s[1], values(i, time.time()))
