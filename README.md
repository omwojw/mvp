# mvp

외주 견적 제안용 포트폴리오 MVP 모음입니다.

| 프로젝트 | 설명 | 기술 |
|---|---|---|
| [drawing-survey](drawing-survey/) | 교량·터널 안전진단용 외관조사망도 작성 웹앱 | React, Vite, Node.js, SQLite, IndexedDB, PDF.js |
| [music-academy](music-academy/) | 음악학원 운영 관리·음악이론 문제은행·성장리포트 웹앱 | React, Vite, Node.js, SQLite |

## 실행 방법

Node.js 22.13 이상이 필요합니다.

```sh
# 외관조사망도 → http://localhost:8100
cd drawing-survey && npm install && npm start

# 음악학원 → http://localhost:8101
cd music-academy && npm install && npm start
```

음악학원 시연 계정: `demo@demo.com` / `demo1234`

---

## 외관조사망도 작성 앱

- 이미지·PDF 도면 업로드, 확대·이동
- 점·선·영역 손상 표시, 도면 기준 좌표 저장
- 오프라인 작성 후 동기화, 동시 수정 충돌 처리
- 망도와 손상 목록이 들어간 A4 보고서 출력

| 손상 표시 | 오프라인 작성 | 보고서 |
|---|---|---|
| ![손상 표시](drawing-survey/screenshots/portfolio/1-손상표시.png) | ![오프라인 작성](drawing-survey/screenshots/portfolio/2-오프라인작성.png) | ![보고서](drawing-survey/screenshots/portfolio/3-보고서.png) |

**MVP 범위:** DWG·DXF 도면과 타일 변환은 구현하지 않았습니다. 태블릿 앱이 아닌 웹 시안이며, 통신 끊김과 다른 점검자의 수정은 시연 버튼으로 재현합니다.

## 음악학원 웹앱

- 프로그램별 구매와 이용 권한 관리 (서버에서 권한 확인)
- 원생·출결·수강료·상담 관리, 학부모 안내문 자동 작성
- 수준별 음악이론 문제 생성, 학습지·정답지 PDF 출력
- 성장 비교 그래프와 피드백이 담긴 성장리포트

| 스토어 | 운영 관리 |
|---|---|
| ![스토어](music-academy/screenshots/1-스토어.png) | ![운영 관리](music-academy/screenshots/2-운영관리.png) |
| **문제은행** | **성장리포트** |
| ![문제은행](music-academy/screenshots/3-문제은행.png) | ![성장리포트](music-academy/screenshots/4-성장리포트.png) |

**MVP 범위:** 결제는 시연용이고 AI 피드백은 규칙 기반입니다. 가격은 예시이며, 출결은 당일 상태만 표시합니다.
