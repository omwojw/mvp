import pytest
from fastapi.testclient import TestClient

import db
import main

ALL = {"south": 37.4, "north": 37.6, "west": 127.0, "east": 127.2, "zoom": 15}


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("APT_DB", str(tmp_path / "t.db"))
    with TestClient(main.app) as c:
        yield c


def test_보이는_영역의_단지만_나온다(api):
    assert len(api.get("/api/map", params=ALL).json()["complexes"]) == 72
    part = api.get("/api/map", params=ALL | {"west": 127.11}).json()["complexes"]
    assert part and all(c["lng"] >= 127.11 for c in part) and len(part) < 72


def test_멀리서는_동별_평균을_준다(api):
    r = api.get("/api/map", params=ALL | {"zoom": 13}).json()
    assert r["mode"] == "dong" and len(r["dongs"]) == 8
    g = r["dongs"][0]
    prices = [c["price"] for c in r["complexes"] if c["dong"] == g["dong"]]
    assert g["price"] == round(sum(prices) / len(prices)) and g["count"] == len(prices)


def test_조건_필터(api):
    rows = api.get("/api/map", params=ALL | {"min_price": 150000, "max_price": 200000, "built_after": 2005, "households": 1000, "walk": 10}).json()["complexes"]
    assert rows
    assert all(150000 <= c["price"] <= 200000 and c["built"] >= 2005 and c["households"] >= 1000 and c["walk"] <= 10 for c in rows)


def test_상세는_최신_거래와_최고가를_준다(api):
    d = api.get("/api/complexes/1", params={"area": "59"}).json()
    assert d["price"] == d["deals"][0]["price"] and d["high"]["price"] == max(x["price"] for x in d["deals"])
    assert sum(q["count"] for q in d["trend"]) == len(d["deals"])
    assert api.get("/api/complexes/999").status_code == 404
    assert api.get("/api/complexes/1", params={"area": "60"}).status_code == 422


def test_검색에서_와일드카드는_글자로_취급한다(api):
    assert api.get("/api/search", params={"q": "잠실"}).json()
    assert api.get("/api/search", params={"q": "%"}).json() == []
