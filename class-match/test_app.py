from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

import db
import main


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("CLASS_DB", str(tmp_path / "test.db"))
    with TestClient(main.app) as client:
        yield client


def new_session(api, capacity, days=20):
    start = (datetime.now() + timedelta(days=days)).replace(minute=30, second=0, microsecond=0)
    assert api.post("/api/teachers/1/sessions", json={"lesson_id": 1, "start": start.isoformat(), "capacity": capacity}).status_code == 200
    with db.connect() as c:
        return c.execute("SELECT MAX(id) FROM session").fetchone()[0]


def join(api, sid, name, waitlist=False):
    return api.post(f"/api/sessions/{sid}/enroll", json={"student": name, "waitlist": waitlist})


def mine(api, sid, name):
    return next(e for e in api.get("/api/me", params={"student": name}).json() if e["session_id"] == sid)


def test_정원_5명에_50명이_동시에_신청하면_5명만_확정된다(api):
    sid = new_session(api, 5)
    with ThreadPoolExecutor(50) as pool:
        codes = list(pool.map(lambda i: join(api, sid, f"학생{i}").status_code, range(50)))
    print(f"정원 5명, 동시 신청 50건 → 확정 {codes.count(200)}, 거절(409) {codes.count(409)}")
    assert (codes.count(200), codes.count(409)) == (5, 45)
    with db.connect() as c:
        assert c.execute("SELECT taken FROM session WHERE id=?", (sid,)).fetchone()[0] == 5
        assert c.execute("SELECT COUNT(*) FROM enrollment WHERE session_id=?", (sid,)).fetchone()[0] == 5


def test_취소하면_첫_대기자가_확정되고_정원은_그대로다(api):
    sid = new_session(api, 1)
    join(api, sid, "가")
    assert join(api, sid, "나", True).json()["status"] == "WAITING"
    join(api, sid, "다", True)
    r = api.post(f"/api/enrollments/{mine(api, sid, '가')['id']}/cancel", json={"student": "가"}).json()
    assert r == {"refund": 55000, "promoted": True}
    assert (mine(api, sid, "나")["status"], mine(api, sid, "나")["paid"]) == ("CONFIRMED", 55000)
    assert mine(api, sid, "다")["position"] == 1
    assert join(api, sid, "라").status_code == 409


def test_같은_사람은_한_번만_신청되고_좌석도_늘지_않는다(api):
    sid = new_session(api, 3)
    assert join(api, sid, "가").status_code == 200
    assert join(api, sid, "가").status_code == 409
    with db.connect() as c:
        assert c.execute("SELECT taken FROM session WHERE id=?", (sid,)).fetchone()[0] == 1


def test_환불률과_남의_신청_취소(api):
    sid = new_session(api, 3, days=1)
    join(api, sid, "가")
    eid = mine(api, sid, "가")["id"]
    assert api.post(f"/api/enrollments/{eid}/cancel", json={"student": "나"}).status_code == 404
    assert api.post(f"/api/enrollments/{eid}/cancel", json={"student": "가"}).json()["refund"] == 27500
    assert api.post(f"/api/enrollments/{eid}/cancel", json={"student": "가"}).status_code == 409


def test_정산은_수수료를_빼고_한_번만_지급된다(api):
    rows = api.get("/api/admin/settlements").json()["rows"]
    r = next(x for x in rows if x["closed"])
    assert r["net"] + r["fee"] == r["paid"] - r["refunded"]
    body = {"teacher_id": r["teacher_id"], "month": r["month"]}
    assert api.post("/api/admin/payouts", json=body).json()["amount"] == r["net"]
    assert api.post("/api/admin/payouts", json=body).status_code == 409
    assert api.post("/api/admin/payouts", json=body | {"month": main.now()[:7]}).status_code == 400


def test_후기는_수강을_마친_사람만_쓴다(api):
    sid = new_session(api, 3)
    join(api, sid, "가")
    body = {"student": "가", "rating": 5, "text": "좋아요"}
    assert api.post(f"/api/enrollments/{mine(api, sid, '가')['id']}/review", json=body).status_code == 403
    done = next(e for e in api.get("/api/me", params={"student": "김하늘"}).json() if e["past"])
    assert api.post(f"/api/enrollments/{done['id']}/review", json=body | {"student": "김하늘"}).status_code == 200


def test_정산_금액은_강사별_월별로_따로_집계된다(api):
    expected = {}
    with db.connect() as c:
        for tid, start, paid, refunded in c.execute("""SELECT l.teacher_id, s.start, e.paid, e.refunded FROM enrollment e
                JOIN session s ON s.id=e.session_id JOIN lesson l ON l.id=s.lesson_id WHERE s.start<=?""", (main.now(),)):
            key = (tid, start[:7])
            expected[key] = expected.get(key, 0) + paid - refunded
    rows = api.get("/api/admin/settlements").json()["rows"]
    assert {(r["teacher_id"], r["month"]): r["paid"] - r["refunded"] for r in rows} == expected
    assert len({r["teacher_id"] for r in rows}) == 5
    r = next(x for x in rows if x["closed"])
    api.post("/api/admin/payouts", json={"teacher_id": r["teacher_id"], "month": r["month"]})
    after = next(x for x in api.get("/api/admin/settlements").json()["rows"] if (x["teacher_id"], x["month"]) == (r["teacher_id"], r["month"]))
    assert after["payout"] == after["net"]
