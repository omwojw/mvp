import pytest
from fastapi.testclient import TestClient

import main
import store

NOW = 1_800_000_000


@pytest.fixture(autouse=True)
def database(tmp_path, monkeypatch):
    monkeypatch.setenv("MONITOR_DB", str(tmp_path / "t.db"))
    with store.connect() as c:
        c.executescript(store.SCHEMA)


def send(cpu, at):
    store.ingest("s", "r", {"cpu": cpu, "mem": 10, "disk": 10, "net": 1}, at)


def incidents():
    with store.connect() as c:
        return [(r["kind"], r["ended"]) for r in c.execute("SELECT * FROM incident ORDER BY id")]


def test_연속_3회_넘어야_장애가_되고_한_번만_기록된다():
    for i, v in enumerate([95, 95, 50, 95, 95]):
        send(v, NOW + i)
    assert incidents() == []
    for i in range(4):
        send(96, NOW + 10 + i)
    assert incidents() == [("cpu", None)]


def test_해제_기준_아래로_내려가야_닫힌다():
    for i, v in enumerate([95, 95, 95, 85]):
        send(v, NOW + i)
    assert incidents() == [("cpu", None)]
    send(70, NOW + 9)
    assert incidents() == [("cpu", NOW + 9)]


def test_보고가_끊기면_중단이고_다시_오면_복구된다():
    send(10, NOW)
    store.check_down(NOW + 29)
    assert incidents() == []
    store.check_down(NOW + 31)
    store.check_down(NOW + 40)
    assert incidents() == [("down", None)]
    assert store.overview(NOW + 40)["servers"][0]["status"] == "down"
    send(10, NOW + 60)
    assert incidents() == [("down", NOW + 60)]


def test_가동률은_겹친_시간을_한_번만_센다():
    assert store.uptime([], 0, 1000) == 100
    assert store.uptime([{"started": 0, "ended": 100}, {"started": 50, "ended": 200}], 0, 1000) == 80
    assert store.uptime([{"started": -500, "ended": 100}, {"started": 900, "ended": None}], 0, 1000) == 80


def test_수집은_토큰이_있어야_한다(monkeypatch):
    monkeypatch.setattr(main, "DEMO", False)
    body = {"name": "x", "cpu": 1, "mem": 1, "disk": 1, "net": 1}
    with TestClient(main.app) as api:
        monkeypatch.setattr(main, "TOKEN", None)
        assert api.post("/api/ingest", json=body, headers={"Authorization": "Bearer None"}).status_code == 401
        monkeypatch.setattr(main, "TOKEN", "비밀")
        assert api.post("/api/ingest", json=body, headers={"Authorization": "Bearer x"}).status_code == 401
        monkeypatch.setattr(main, "TOKEN", "secret")
        assert api.post("/api/ingest", json=body, headers={"Authorization": "Bearer secret"}).status_code == 200
        assert api.post("/api/ingest", json=body | {"cpu": 500}, headers={"Authorization": "Bearer secret"}).status_code == 422
