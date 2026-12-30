"""시연용 가상 단지와 거래. 실제 시세가 아니다. 실서비스에서는 국토교통부 실거래가 API 수집 결과로 바꾼다."""
import os
import random
import sqlite3
from contextlib import contextmanager
from datetime import date, timedelta
from pathlib import Path

DONGS = [("잠실동", 37.5105, 127.0850, 23.5), ("방이동", 37.5125, 127.1180, 17.5), ("가락동", 37.4965, 127.1180, 18.5), ("문정동", 37.4860, 127.1240, 15.0),
         ("대치동", 37.4985, 127.0600, 28.0), ("역삼동", 37.5000, 127.0370, 23.0), ("성내동", 37.5300, 127.1270, 13.0), ("삼전동", 37.5025, 127.0930, 14.5)]
FIRST = ["가온", "누리", "해솔", "다온", "이든", "라온", "한별", "새봄", "온새", "도담", "미르", "슬예"]
LAST = ["마을", "파크", "센트럴", "포레", "리버", "힐스"]
AREAS = {59: .8, 84: 1.0, 114: 1.28}


def path():
    return os.environ.get("APT_DB", str(Path(__file__).parent / "apt.db"))


@contextmanager
def connect():
    con = sqlite3.connect(path())
    con.row_factory = sqlite3.Row
    try:
        with con:
            yield con
    finally:
        con.close()


def init():
    if Path(path()).exists():
        return
    rnd, today = random.Random(21), date.today()
    with connect() as c:
        c.executescript("""
        CREATE TABLE complex(id INTEGER PRIMARY KEY, name TEXT, dong TEXT, lat REAL, lng REAL, built INTEGER, households INTEGER, parking REAL, walk INTEGER, school INTEGER);
        CREATE TABLE deal(id INTEGER PRIMARY KEY, complex_id INTEGER REFERENCES complex(id), area INTEGER, price INTEGER, floor INTEGER, on_date TEXT);
        CREATE INDEX complex_pos ON complex(lat, lng);
        CREATE INDEX deal_find ON deal(complex_id, area, on_date);""")
        cid = 0
        for dong, lat, lng, base in DONGS:
            for k in range(9):
                cid += 1
                built = rnd.randint(1988, 2024)
                walk = rnd.randint(2, 18)
                level = base * (1 + (built - 2006) * .009 - (walk - 8) * .012) * rnd.uniform(.9, 1.1)
                spot = (lat + (k // 3 - 1) * .0042 + rnd.uniform(-.0011, .0011), lng + (k % 3 - 1) * .0052 + rnd.uniform(-.0013, .0013))
                c.execute("INSERT INTO complex VALUES(?,?,?,?,?,?,?,?,?,?)", (cid, f"{FIRST[(cid * 5) % 12]}{LAST[(cid * 7 + k) % 6]}", dong, *spot, built,
                          rnd.randint(18, 320) * 10, round(rnd.uniform(.7, 1.9), 1), walk, rnd.randint(150, 900)))
                trend, phase = rnd.uniform(-.02, .09), rnd.uniform(-.02, .02)
                for area, rate in AREAS.items():
                    for _ in range(rnd.randint(16, 30)):
                        ago = rnd.randint(3, 1090)
                        wave = 1 + trend * (1 - ago / 365) + (.05 + phase) * ((ago / 365 - 1.4) ** 2 - .6)
                        c.execute("INSERT INTO deal(complex_id,area,price,floor,on_date) VALUES(?,?,?,?,?)",
                                  (cid, area, round(level * rate * wave * rnd.uniform(.97, 1.03) * 20) * 500, rnd.randint(1, 28), (today - timedelta(days=ago)).isoformat()))
