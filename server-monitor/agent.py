"""감시할 서버(Linux)에서 실행하는 수집기. 표준 라이브러리만 쓴다.
사용법: MONITOR_URL=http://관제서버:8109 MONITOR_TOKEN=토큰 python3 agent.py web-01 "웹 서버"
"""
import json
import os
import shutil
import sys
import time
import urllib.request


def cpu():
    v = [int(x) for x in open("/proc/stat").readline().split()[1:9]]
    return sum(v), v[3] + v[4]


def net():
    return sum(int(l.split(":")[1].split()[0]) + int(l.split(":")[1].split()[8]) for l in open("/proc/net/dev") if ":" in l and not l.strip().startswith("lo:"))


def mem():
    m = {l.split(":")[0]: int(l.split()[1]) for l in open("/proc/meminfo")}
    return 100 * (1 - m["MemAvailable"] / m["MemTotal"])


def main():
    name, role = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "서버"
    url, token = os.environ["MONITOR_URL"].rstrip("/") + "/api/ingest", os.environ["MONITOR_TOKEN"]
    (t0, i0), n0, at = cpu(), net(), time.time()
    while True:
        time.sleep(5)
        (t1, i1), n1, now = cpu(), net(), time.time()
        disk = shutil.disk_usage("/")
        body = {"name": name, "role": role, "cpu": round(100 * (1 - (i1 - i0) / max(1, t1 - t0)), 1), "mem": round(mem(), 1), "disk": round(100 * disk.used / disk.total, 1),
                "net": round(max(0, n1 - n0) * 8 / 1e6 / (now - at), 2)}
        t0, i0, n0, at = t1, i1, n1, now
        try:
            urllib.request.urlopen(urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json", "Authorization": "Bearer " + token}), timeout=5).close()
        except OSError as e:
            print("전송 실패:", e, file=sys.stderr)


if __name__ == "__main__":
    main()
