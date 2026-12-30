import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import db

FEE_RATE = 15  # 플랫폼 수수료(%)


@asynccontextmanager
async def lifespan(_):
    db.init()
    yield


app = FastAPI(title="class-match", lifespan=lifespan)


def rows(cur):
    return [dict(r) for r in cur]


def now():
    return db.stamp(datetime.now())


def refund_rate(start: str) -> int:
    """수업 3일 전까지 100%, 1~2일 전 50%, 당일은 환불 불가."""
    days = (datetime.strptime(start, "%Y-%m-%d %H:%M").date() - datetime.now().date()).days
    return 100 if days >= 3 else 50 if days >= 1 else 0


class Student(BaseModel):
    student: str = Field(min_length=1, max_length=30)


class Enroll(Student):
    waitlist: bool = False


class Review(Student):
    rating: int = Field(ge=1, le=5)
    text: str = Field(min_length=1, max_length=300)


class NewSession(BaseModel):
    lesson_id: int
    start: datetime
    capacity: int = Field(ge=1, le=50)


class Payout(BaseModel):
    teacher_id: int
    month: str = Field(pattern=r"^\d{4}-\d{2}$")


LESSON_SQL = """SELECT l.*, t.name teacher, t.bio, t.color,
  (SELECT ROUND(AVG(r.rating),1) FROM review r JOIN enrollment e ON e.id=r.enrollment_id JOIN session s ON s.id=e.session_id WHERE s.lesson_id=l.id) rating,
  (SELECT COUNT(*) FROM review r JOIN enrollment e ON e.id=r.enrollment_id JOIN session s ON s.id=e.session_id WHERE s.lesson_id=l.id) reviews,
  (SELECT MIN(start) FROM session s WHERE s.lesson_id=l.id AND s.start>:now AND s.taken<s.capacity) next
  FROM lesson l JOIN teacher t ON t.id=l.teacher_id"""


@app.get("/api/lessons")
def lessons():
    with db.connect() as c:
        return rows(c.execute(LESSON_SQL + " ORDER BY l.id", {"now": now()}))


@app.get("/api/lessons/{lesson_id}")
def lesson(lesson_id: int):
    with db.connect() as c:
        found = rows(c.execute(LESSON_SQL + " WHERE l.id=:id", {"now": now(), "id": lesson_id}))
        if not found:
            raise HTTPException(404, "클래스를 찾을 수 없습니다.")
        return found[0] | {
            "sessions": rows(c.execute("""SELECT s.*, (SELECT COUNT(*) FROM enrollment e WHERE e.session_id=s.id AND e.status='WAITING') waiting
                FROM session s WHERE lesson_id=? AND start>? ORDER BY start""", (lesson_id, now()))),
            "review_list": rows(c.execute("""SELECT r.rating, r.text, e.student, s.start FROM review r JOIN enrollment e ON e.id=r.enrollment_id
                JOIN session s ON s.id=e.session_id WHERE s.lesson_id=? ORDER BY r.id DESC LIMIT 5""", (lesson_id,))),
        }


@app.post("/api/sessions/{session_id}/enroll")
def enroll(session_id: int, body: Enroll):
    with db.connect(write=True) as c:
        s = c.execute("SELECT s.start, l.price FROM session s JOIN lesson l ON l.id=s.lesson_id WHERE s.id=?", (session_id,)).fetchone()
        if not s or s["start"] <= now():
            raise HTTPException(404, "신청할 수 없는 일정입니다.")
        # 자리가 남아 있을 때만 1을 더한다. 바뀐 행이 없으면 만석이다.
        seat = c.execute("UPDATE session SET taken=taken+1 WHERE id=? AND taken<capacity", (session_id,)).rowcount
        if not seat and not body.waitlist:
            raise HTTPException(409, "방금 정원이 마감되었습니다. 대기 신청을 이용해 주세요.")
        status = "CONFIRMED" if seat else "WAITING"
        try:
            # 시연용 결제: 실제 PG 승인은 이 지점에 연결한다.
            c.execute("INSERT INTO enrollment(session_id,student,status,paid,created) VALUES(?,?,?,?,?)",
                      (session_id, body.student, status, s["price"] if seat else 0, now()))
        except sqlite3.IntegrityError:
            raise HTTPException(409, "이미 신청한 일정입니다.")
        return {"status": status}


@app.get("/api/me")
def me(student: str):
    with db.connect() as c:
        out = rows(c.execute("""SELECT e.*, s.start, l.id lesson_id, l.title, l.art, l.place, l.price, t.name teacher, r.rating,
            (SELECT COUNT(*) FROM enrollment w WHERE w.session_id=e.session_id AND w.status='WAITING' AND w.id<=e.id) position
            FROM enrollment e JOIN session s ON s.id=e.session_id JOIN lesson l ON l.id=s.lesson_id JOIN teacher t ON t.id=l.teacher_id
            LEFT JOIN review r ON r.enrollment_id=e.id WHERE e.student=? ORDER BY s.start DESC""", (student,)))
    return [e | {"past": e["start"] <= now(), "refund_rate": refund_rate(e["start"])} for e in out]


@app.post("/api/enrollments/{enrollment_id}/cancel")
def cancel(enrollment_id: int, body: Student):
    with db.connect(write=True) as c:
        e = c.execute("""SELECT e.*, s.start, l.price FROM enrollment e JOIN session s ON s.id=e.session_id JOIN lesson l ON l.id=s.lesson_id
            WHERE e.id=? AND e.student=?""", (enrollment_id, body.student)).fetchone()
        if not e:
            raise HTTPException(404, "신청 내역을 찾을 수 없습니다.")
        if e["status"] == "CANCELLED" or e["start"] <= now():
            raise HTTPException(409, "취소할 수 없는 신청입니다.")
        refund = e["paid"] * refund_rate(e["start"]) // 100
        c.execute("UPDATE enrollment SET status='CANCELLED', refunded=? WHERE id=?", (refund, enrollment_id))
        promoted = None
        if e["status"] == "CONFIRMED":
            # 빈자리는 먼저 대기한 사람에게 넘긴다. 대기자가 없을 때만 정원을 되돌린다.
            promoted = c.execute("SELECT id, student FROM enrollment WHERE session_id=? AND status='WAITING' ORDER BY id LIMIT 1",
                                 (e["session_id"],)).fetchone()
            if promoted:
                c.execute("UPDATE enrollment SET status='CONFIRMED', paid=?, promoted=1 WHERE id=?", (e["price"], promoted["id"]))
            else:
                c.execute("UPDATE session SET taken=taken-1 WHERE id=?", (e["session_id"],))
        return {"refund": refund, "promoted": bool(promoted)}


@app.post("/api/enrollments/{enrollment_id}/review")
def review(enrollment_id: int, body: Review):
    with db.connect(write=True) as c:
        ok = c.execute("""SELECT 1 FROM enrollment e JOIN session s ON s.id=e.session_id
            WHERE e.id=? AND e.student=? AND e.status='CONFIRMED' AND s.start<=?""", (enrollment_id, body.student, now())).fetchone()
        if not ok:
            raise HTTPException(403, "수강을 마친 클래스에만 후기를 쓸 수 있습니다.")
        try:
            c.execute("INSERT INTO review(enrollment_id,rating,text) VALUES(?,?,?)", (enrollment_id, body.rating, body.text))
        except sqlite3.IntegrityError:
            raise HTTPException(409, "이미 후기를 작성했습니다.")
    return {"ok": True}


# 강사·운영자 API. MVP에는 로그인이 없으므로 실제 서비스 전 인증을 추가해야 한다.
def settlements(c, teacher_id=None):
    """수업이 끝난 신청의 (결제 - 환불)에서 수수료를 뺀 금액을 월별로 계산한다."""
    out = rows(c.execute("""SELECT t.id teacher_id, t.name, t.color, substr(s.start,1,7) month,
        COUNT(CASE WHEN e.status='CONFIRMED' THEN 1 END) students, SUM(e.paid) paid, SUM(e.refunded) refunded, p.amount payout, p.paid_at
        FROM enrollment e JOIN session s ON s.id=e.session_id JOIN lesson l ON l.id=s.lesson_id JOIN teacher t ON t.id=l.teacher_id
        LEFT JOIN payout p ON p.teacher_id=t.id AND p.month=substr(s.start,1,7)
        WHERE s.start<=? AND (? IS NULL OR t.id=?) GROUP BY t.id, substr(s.start,1,7) ORDER BY substr(s.start,1,7) DESC, t.id""", (now(), teacher_id, teacher_id)))
    for r in out:
        base = r["paid"] - r["refunded"]
        r["fee"] = base * FEE_RATE // 100
        r["net"] = base - r["fee"]
        r["closed"] = r["month"] < now()[:7]
    return out


@app.get("/api/teachers/{teacher_id}")
def teacher(teacher_id: int):
    with db.connect() as c:
        t = c.execute("SELECT * FROM teacher WHERE id=?", (teacher_id,)).fetchone()
        if not t:
            raise HTTPException(404, "강사를 찾을 수 없습니다.")
        sessions = rows(c.execute("""SELECT s.*, l.title, l.art, l.minutes FROM session s JOIN lesson l ON l.id=s.lesson_id
            WHERE l.teacher_id=? AND s.start>? ORDER BY s.start""", (teacher_id, now())))
        for s in sessions:
            s["people"] = rows(c.execute("SELECT id,student,status,promoted FROM enrollment WHERE session_id=? AND status!='CANCELLED' ORDER BY status,id", (s["id"],)))
        return dict(t) | {"sessions": sessions, "settlements": settlements(c, teacher_id),
                          "lessons": rows(c.execute("SELECT id,title FROM lesson WHERE teacher_id=?", (teacher_id,)))}


@app.post("/api/teachers/{teacher_id}/sessions")
def add_session(teacher_id: int, body: NewSession):
    start = db.stamp(body.start)
    if start <= now():
        raise HTTPException(400, "지난 시간에는 일정을 열 수 없습니다.")
    with db.connect(write=True) as c:
        if not c.execute("SELECT 1 FROM lesson WHERE id=? AND teacher_id=?", (body.lesson_id, teacher_id)).fetchone():
            raise HTTPException(404, "클래스를 찾을 수 없습니다.")
        try:
            c.execute("INSERT INTO session(lesson_id,start,capacity) VALUES(?,?,?)", (body.lesson_id, start, body.capacity))
        except sqlite3.IntegrityError:
            raise HTTPException(409, "같은 시간에 이미 열린 일정이 있습니다.")
    return {"ok": True}


@app.get("/api/admin/settlements")
def admin_settlements():
    with db.connect() as c:
        return {"fee_rate": FEE_RATE, "rows": settlements(c)}


@app.post("/api/admin/payouts")
def payout(body: Payout):
    with db.connect(write=True) as c:
        row = next((r for r in settlements(c, body.teacher_id) if r["month"] == body.month), None)
        if not row or not row["closed"]:
            raise HTTPException(400, "마감된 달만 지급할 수 있습니다.")
        try:
            c.execute("INSERT INTO payout VALUES(?,?,?,?)", (body.teacher_id, body.month, row["net"], now()))
        except sqlite3.IntegrityError:
            raise HTTPException(409, "이미 지급한 정산입니다.")
        return {"amount": row["net"]}


dist = Path(__file__).parent / "frontend" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True))
