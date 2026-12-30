import os
import random
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path

SCHEMA = """
CREATE TABLE teacher(id INTEGER PRIMARY KEY, name TEXT, bio TEXT, color TEXT);
CREATE TABLE lesson(id INTEGER PRIMARY KEY, teacher_id INTEGER REFERENCES teacher(id), title TEXT, category TEXT,
  level TEXT, place TEXT, minutes INTEGER, price INTEGER, art TEXT, about TEXT);
-- 정원 초과는 DB 제약(CHECK)으로도 막는다.
CREATE TABLE session(id INTEGER PRIMARY KEY, lesson_id INTEGER REFERENCES lesson(id), start TEXT, capacity INTEGER,
  taken INTEGER NOT NULL DEFAULT 0, CHECK(taken BETWEEN 0 AND capacity), UNIQUE(lesson_id, start));
CREATE TABLE enrollment(id INTEGER PRIMARY KEY, session_id INTEGER REFERENCES session(id), student TEXT NOT NULL,
  status TEXT CHECK(status IN ('CONFIRMED','WAITING','CANCELLED')), paid INTEGER NOT NULL DEFAULT 0,
  refunded INTEGER NOT NULL DEFAULT 0, promoted INTEGER NOT NULL DEFAULT 0, created TEXT);
CREATE UNIQUE INDEX one_seat ON enrollment(session_id, student) WHERE status != 'CANCELLED';
CREATE TABLE review(id INTEGER PRIMARY KEY, enrollment_id INTEGER UNIQUE REFERENCES enrollment(id), rating INTEGER, text TEXT);
CREATE TABLE payout(teacher_id INTEGER, month TEXT, amount INTEGER, paid_at TEXT, UNIQUE(teacher_id, month));
"""


def path():
    return os.environ.get("CLASS_DB", str(Path(__file__).parent / "class.db"))


@contextmanager
def connect(write=False):
    con = sqlite3.connect(path(), timeout=15, isolation_level=None)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    try:
        # 쓰기는 시작할 때 잠금을 잡아 동시 신청을 한 줄로 세운다.
        con.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield con
        con.execute("COMMIT")
    except BaseException:
        if con.in_transaction:
            con.execute("ROLLBACK")
        raise
    finally:
        con.close()


def stamp(d):
    return d.strftime("%Y-%m-%d %H:%M")


TEACHERS = [
    (1, "윤서아", "도예 작업실 '흙과 손' 운영 9년", "#d9482b"),
    (2, "박도현", "공연 세션 기타리스트", "#2d6a6a"),
    (3, "이나경", "요가 지도자 과정 500시간 수료", "#7a5aa6"),
    (4, "정우진", "제과기능장, 베이커리 운영", "#b9771b"),
    (5, "한소희", "일러스트레이터, 그림책 작가", "#3f64b5"),
]
LESSONS = [
    (1, 1, "물레로 만드는 나만의 머그컵", "공예", "입문", "서울 성수동", 120, 55000, "pottery", "물레를 처음 만지는 분도 컵 하나를 완성합니다. 초벌과 유약 작업을 거쳐 4주 뒤 받아보실 수 있습니다."),
    (2, 2, "한 달 완성 통기타 첫 곡", "음악", "입문", "서울 합정동", 60, 40000, "guitar", "코드 네 개로 좋아하는 노래 한 곡을 연주합니다. 악기는 무료로 빌려드립니다."),
    (3, 3, "퇴근 후 릴랙스 요가", "운동", "전체", "서울 역삼동", 70, 28000, "yoga", "하루 종일 굳은 어깨와 허리를 푸는 저강도 수업입니다. 매트가 준비되어 있습니다."),
    (4, 4, "버터 향 가득 크루아상", "요리", "중급", "서울 연남동", 180, 78000, "baking", "반죽을 접고 밀어 결을 만드는 과정을 직접 해봅니다. 구운 빵 여섯 개를 가져갑니다."),
    (5, 5, "아이패드로 그리는 일상", "미술", "입문", "온라인", 90, 35000, "drawing", "사진 한 장을 골라 나만의 일러스트로 완성합니다. 기본 브러시만 사용합니다."),
    (6, 1, "손으로 빚는 접시 한 쌍", "공예", "입문", "서울 성수동", 90, 48000, "plate", "물레 없이 손으로 빚는 핸드빌딩 수업입니다. 둘이 함께 오기 좋습니다."),
]
STUDENTS = ["이서준", "박지호", "최유진", "정하윤", "강도윤", "조은서", "윤재민", "한지우", "오세린", "신유나"]
REVIEWS = ["설명이 차분해서 처음인데도 따라가기 쉬웠어요.", "준비물이 다 있어서 몸만 가면 됩니다.", "시간이 금방 갔어요. 다음 단계도 듣고 싶습니다.",
           "소수 정원이라 바로바로 봐주셔서 좋았습니다.", "결과물이 기대보다 훨씬 예쁘게 나왔어요."]


def init():
    if Path(path()).exists():
        return
    rnd = random.Random(11)
    now = datetime.now().replace(minute=0, second=0, microsecond=0)
    with connect(write=True) as c:
        for sql in SCHEMA.split(";\n"):
            if sql.strip():
                c.execute(sql)
        c.executemany("INSERT INTO teacher VALUES(?,?,?,?)", TEACHERS)
        c.executemany("INSERT INTO lesson VALUES(?,?,?,?,?,?,?,?,?,?)", LESSONS)

        def session(lesson, day, hour, capacity, students, waiting=()):
            start = (now + timedelta(days=day)).replace(hour=hour)
            sid = c.execute("INSERT INTO session(lesson_id,start,capacity,taken) VALUES(?,?,?,?)",
                            (lesson[0], stamp(start), capacity, len(students))).lastrowid
            ids = []
            for s in [*students, *waiting]:
                ok = s in students
                ids.append(c.execute("INSERT INTO enrollment(session_id,student,status,paid,created) VALUES(?,?,?,?,?)",
                                     (sid, s, "CONFIRMED" if ok else "WAITING", lesson[7] if ok else 0,
                                      stamp(start - timedelta(days=20)))).lastrowid)
            return ids

        for lesson in LESSONS:
            for i, day in enumerate((-58, -44, -37, -23, -16, -9)):
                ids = session(lesson, day - lesson[0] % 3, 14, 8, rnd.sample(STUDENTS, rnd.randint(4, 8)))
                if i % 3 == 1:  # 수업 1~2일 전 취소: 50% 환불
                    c.execute("INSERT INTO enrollment(session_id,student,status,paid,refunded,created) SELECT session_id,'문가영','CANCELLED',?,?,created FROM enrollment WHERE id=?",
                              (lesson[7], lesson[7] // 2, ids[0]))
                if i % 2 == 0:
                    c.execute("INSERT INTO review(enrollment_id,rating,text) VALUES(?,?,?)",
                              (ids[0], rnd.choice((4, 5, 5)), REVIEWS[(lesson[0] + i) % 5]))
            for i, day in enumerate((2, 5, 9, 16)):
                full = i == 1 or (i == 0 and lesson[0] in (1, 4))
                session(lesson, day + lesson[0] % 3, (11, 14, 19, 14)[i], 6,
                        rnd.sample(STUDENTS[:8], 6 if full else rnd.randint(1, 4)), STUDENTS[8:] if full else ())
        session(LESSONS[2], -3, 19, 8, ["김하늘", "이서준", "오세린"])
        session(LESSONS[4], 12, 20, 6, ["김하늘", "박지호"])
