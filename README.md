# mvp

외주 견적 제안용 포트폴리오 MVP 모음입니다.

| 프로젝트 | 설명 | 기술 |
|---|---|---|
| [drawing-survey](drawing-survey/) | 교량·터널 안전진단용 외관조사망도 작성 웹앱 | React, Vite, Node.js, SQLite, IndexedDB, PDF.js |
| [music-academy](music-academy/) | 음악학원 운영 관리·음악이론 문제은행·성장리포트 웹앱 | React, Vite, Node.js, SQLite |
| [court-booking](court-booking/) | 스포츠 시설 시간제 예약·결제·관리자 웹앱 | Java 17, Spring Boot, Vue 3, H2 |
| [class-match](class-match/) | 수강생·강사 클래스 매칭 및 정산 플랫폼 | Python, FastAPI, React, TypeScript, SQLite |
| [gear-rental](gear-rental/) | 캠핑·촬영 장비 기간제 렌탈 웹앱 | Python, Django, SQLite |
| [erp](erp/) | 중소 제조·도매업용 판매·구매·재고·미수금 ERP | Java 17, Spring Boot, MyBatis, React, TypeScript, H2 |
| [apt-map](apt-map/) | 아파트 실거래가 지도 | Python, FastAPI, Vue 3, Leaflet, SQLite |
| [trade-map](trade-map/) | 반경 상권 분석·후보지 비교 지도 | Java 17, Spring Boot, React, TypeScript, Leaflet, H2 |
| [factory-monitor](factory-monitor/) | 공장 설비 실시간 관제 | Node.js, TypeScript, WebSocket, Vue 3, SQLite |
| [server-monitor](server-monitor/) | 서버 상태·장애 관제 | Python, FastAPI, SSE, React, TypeScript, SQLite |
| [care-match](care-match/) | 간병인 조건 매칭 플랫폼 | Java 17, Spring Boot, Vue 3, H2 |
| [quote-match](quote-match/) | 인테리어 견적 비교 플랫폼 | Next.js, React, TypeScript, SQLite |
| [company-factory](company-factory/) | 정밀 가공 업체 소개 사이트 (한국어·영어) | Astro |
| [company-studio](company-studio/) | 건축사사무소 소개 사이트와 관리자 | Python, Django, SQLite |

## 실행 방법

drawing-survey와 music-academy는 Node.js 22.13 이상, 나머지는 Node.js 20.12 이상에 더해 Spring Boot 프로젝트는 Java 17, FastAPI·Django 프로젝트는 Python 3.12가 필요합니다.

```sh
# 외관조사망도 → http://localhost:8100
cd drawing-survey && npm install && npm start

# 음악학원 → http://localhost:8101
cd music-academy && npm install && npm start

# 스포츠 시설 예약 → http://localhost:8102
cd court-booking/frontend && npm install && npm run build && cd .. && ./gradlew bootRun

# 클래스 매칭 → http://localhost:8103
cd class-match/frontend && npm install && npm run build && cd ..
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/uvicorn main:app --port 8103

# 장비 렌탈 → http://localhost:8104
cd gear-rental && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py migrate && .venv/bin/python manage.py seed && .venv/bin/python manage.py runserver 8104

# ERP → http://localhost:8105
cd erp/frontend && npm install && npm run build && cd .. && ./gradlew bootRun

# 아파트 지도 → http://localhost:8106
cd apt-map/frontend && npm install && npm run build && cd ..
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/uvicorn main:app --port 8106

# 상권 분석 → http://localhost:8107
cd trade-map/frontend && npm install && npm run build && cd .. && ./gradlew bootRun

# 공장 설비 관제 → http://localhost:8108
cd factory-monitor && npm install && npm run build && npm start

# 서버 관제 → http://localhost:8109
cd server-monitor/frontend && npm install && npm run build && cd ..
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/uvicorn main:app --port 8109

# 간병인 매칭 → http://localhost:8110
cd care-match/frontend && npm install && npm run build && cd .. && ./gradlew bootRun

# 인테리어 견적 → http://localhost:8111
cd quote-match && npm install && npm run build && npm start

# 정밀 가공 업체 → http://localhost:8112
cd company-factory && npm install && npm run build && npm start

# 건축사사무소 → http://localhost:8113 (관리자 /admin/)
cd company-studio && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py migrate && .venv/bin/python manage.py seed && .venv/bin/python manage.py runserver 8113
```

음악학원 시연 계정: `demo@demo.com` / `demo1234`  
장비 렌탈 시연 계정: 고객 `demo`, 직원 `staff` / `demo1234`  
ERP 시연 계정: 관리자 `admin`, 영업 `sales`, 창고 `stock` / `demo1234`  
건축사사무소 관리자: `studio` / `demo1234`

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

## 스포츠 시설 예약

- 시간 단위 예약, 주간·야간 요금, 선결제
- DB 유일 제약과 트랜잭션으로 중복 예약 차단 (동시 요청 50건 중 1건만 성공하는 테스트 포함)
- 시간별 부분 취소와 취소 시점별 환불, 시설 사유 전액 환불
- 관리자 시간표, 가동률·매출 집계, 점검 시간 막기

| 예약하기 | 부분 취소·환불 | 관리자 |
|---|---|---|
| ![예약하기](court-booking/screenshots/1-예약하기.png) | ![부분 취소](court-booking/screenshots/2-부분취소-환불.png) | ![관리자](court-booking/screenshots/3-관리자-예약현황.png) |

**MVP 범위:** 결제는 시연용이며 로그인과 관리자 인증이 없습니다.

## 클래스 매칭

- 정원 단위 신청 (정원 5명에 동시 신청 50건 중 5건만 확정되는 테스트 포함)
- 만석이면 대기 신청, 취소가 나오면 첫 대기자 자동 확정
- 강사센터: 일정 등록, 신청률, 수강생·대기자 명단
- 운영자 정산: 환불과 수수료를 뺀 월별 지급액, 중복 지급 방지

| 클래스 찾기 | 일정 선택·대기 |
|---|---|
| ![클래스 찾기](class-match/screenshots/1-클래스찾기.png) | ![일정 선택](class-match/screenshots/2-일정선택-대기신청.png) |
| **강사센터** | **강사 정산** |
| ![강사센터](class-match/screenshots/3-강사센터.png) | ![강사 정산](class-match/screenshots/4-강사정산.png) |

**MVP 범위:** 결제와 지급은 시연용이며 로그인과 강사·운영자 인증이 없습니다.

## 장비 렌탈

- 기간과 수량 기준 재고 계산, 날짜별 남은 수량 달력 (재고 3개에 동시 예약 30건 중 3건만 성공하는 테스트 포함)
- 장바구니 일괄 예약, 품목별 취소와 환불
- 보증금에서 연체료와 파손 비용 차감
- 직원 화면: 수령·반납·연체 처리, 2주 재고 현황

| 장비 찾기 | 날짜별 재고 | 장바구니 |
|---|---|---|
| ![장비 찾기](gear-rental/screenshots/1-장비찾기.png) | ![날짜별 재고](gear-rental/screenshots/2-날짜별재고.png) | ![장바구니](gear-rental/screenshots/3-장바구니-결제.png) |
| **품목별 취소** | **매장 관리** | |
| ![품목별 취소](gear-rental/screenshots/4-품목별취소-환불.png) | ![매장 관리](gear-rental/screenshots/5-매장관리.png) | |

**MVP 범위:** 결제는 시연용입니다. 고객과 직원 로그인은 동작하지만 회원가입은 없습니다.

## ERP

- 수주 → 부분 출고 → 매출 전표, 발주 → 관리자 결재 → 입고 → 매입 전표
- 출고 시 재고·수불부·전표를 한 트랜잭션으로 처리 (재고 10개에 동시 출고 30건 중 10건만 성공하는 테스트 포함)
- 가용 재고와 안전재고 비교, 부족 품목 발주 자동 작성
- 거래처별 미수금과 연체 기간, 입금 시 기한이 빠른 전표부터 정산
- 관리자·영업·창고 역할별 권한, 엑셀용 CSV 내려받기

| 대시보드 | 수주·출고 | 발주 결재 |
|---|---|---|
| ![대시보드](erp/screenshots/1-대시보드.png) | ![수주·출고](erp/screenshots/2-수주-부분출고.png) | ![발주 결재](erp/screenshots/3-발주-결재.png) |
| **재고 수불부** | **미수금** | |
| ![재고 수불부](erp/screenshots/4-재고-수불부.png) | ![미수금](erp/screenshots/5-미수금.png) | |

**MVP 범위:** 회계 분개, 급여·인사, 세금계산서 발행, 생산 관리는 포함하지 않았습니다. 품목·거래처·사용자 등록 화면도 없습니다.

## 아파트 실거래가 지도

- 지도를 움직이면 보이는 범위의 단지만 조회, 축소하면 동별 평균으로 묶어 표시
- 평형·가격·연식 조건 검색
- 단지별 실거래 추이 그래프와 거래 내역

| 동별 시세 | 단지 상세 | 조건 검색 |
|---|---|---|
| ![동별 시세](apt-map/screenshots/1-동별시세.png) | ![단지 상세](apt-map/screenshots/2-단지상세-실거래추이.png) | ![조건 검색](apt-map/screenshots/3-조건검색.png) |

**MVP 범위:** 단지와 시세는 가상 데이터입니다. 국토교통부 실거래가 API는 연결하지 않았습니다.

## 상권 분석 지도

- 지도에서 고른 지점의 반경 300·500·1,000m 업종과 유동인구 집계
- 유동인구 열지도와 항목별 점수 근거
- 후보지 3곳 나란히 비교

| 상권 분석 | 후보지 선택 | 후보 비교 |
|---|---|---|
| ![상권 분석](trade-map/screenshots/1-상권분석.png) | ![후보지 선택](trade-map/screenshots/2-후보지선택.png) | ![후보 비교](trade-map/screenshots/3-후보비교.png) |

**MVP 범위:** 점포와 유동인구는 가상 데이터이고, 점수 기준은 예시입니다.

## 공장 설비 관제

- 설비 8대의 온도·진동·전류를 WebSocket으로 1초마다 표시
- 연속 3회 초과 시 알람, 연속 5회 정상 시 해제해 잦은 오경보 방지
- 알람 확인 기록과 설비별 기준값 설정, 연결이 끊기면 자동 재연결

| 실시간 관제 | 이상 감지 | 알람 기준 설정 |
|---|---|---|
| ![실시간 관제](factory-monitor/screenshots/1-실시간관제.png) | ![이상 감지](factory-monitor/screenshots/2-이상감지-알람.png) | ![알람 기준 설정](factory-monitor/screenshots/3-알람기준설정.png) |

**MVP 범위:** 센서값은 서버가 만든 시연용 값입니다. PLC 연동, 로그인, 문자 알림은 없습니다.

## 서버 관제

- CPU·메모리·디스크·네트워크를 SSE로 실시간 표시, 1·6·24시간 추이
- 과부하와 응답 없음을 감지해 장애로 기록, 회복하면 자동 종료
- 30일 가동률과 장애별 원인·조치 메모
- 토큰으로 보호한 수집 API와 Linux용 수집기 포함

| 전체 현황 | 장애 감지 | 복구·장애 기록 |
|---|---|---|
| ![전체 현황](server-monitor/screenshots/1-전체현황.png) | ![장애 감지](server-monitor/screenshots/2-장애감지.png) | ![복구·장애 기록](server-monitor/screenshots/3-복구-장애기록.png) |

**MVP 범위:** 화면의 서버 6대는 시연용입니다. 수집기는 실제 Linux 서버에서 시험하지 않았고, 로그인과 알림 발송은 없습니다.

## 간병인 매칭

- 지역·기간·야간·성별·돌봄 경험으로 간병인을 추천하고 점수 근거 표시
- 최대 5명에게 제안, 먼저 수락한 1명만 확정 (동시 수락 20건 중 1건만 성공하는 테스트 포함)
- 날짜별 유일 제약으로 간병인의 일정 겹침 차단

| 간병인 추천 | 간병 요청 | 제안 수락 |
|---|---|---|
| ![간병인 추천](care-match/screenshots/1-간병인추천.png) | ![간병 요청](care-match/screenshots/2-간병요청.png) | ![제안 수락](care-match/screenshots/3-간병인-제안수락.png) |

**MVP 범위:** 인물은 가상이며 로그인, 신원 확인, 결제는 없습니다.

## 인테리어 견적 비교

- 요청 한 번에 최대 5개 업체의 견적을 항목별 표로 비교
- 평균에서 25% 넘게 벗어난 항목 표시
- 업체별 대화, 계약 전까지 고객 연락처 비공개
- 여러 프로세스가 동시에 선택해도 한 업체만 계약되는 테스트 포함

| 견적 요청 | 업체 견적 작성 | 견적 비교 |
|---|---|---|
| ![견적 요청](quote-match/screenshots/1-견적요청.png) | ![업체 견적 작성](quote-match/screenshots/2-업체-견적작성.png) | ![견적 비교](quote-match/screenshots/3-견적비교-대화.png) |
| **계약 완료** |  |  |
| ![계약 완료](quote-match/screenshots/4-계약완료.png) |  |  |

**MVP 범위:** 업체는 가상이며 로그인과 결제가 없습니다. 대화는 5초마다 새로 고칩니다.

## 정밀 가공 업체 소개

- 한국어·영어 화면을 문구 파일 하나로 관리
- 제품 분류, 제품별 사양 페이지, 도면풍 SVG 그림
- 정적 HTML로 빌드해 일반 웹호스팅에 배포 가능, 검색용 메타 태그와 언어별 주소 포함

| 메인 | 제품 상세 | 영문 |
|---|---|---|
| ![메인](company-factory/screenshots/1-메인.png) | ![제품 상세](company-factory/screenshots/2-제품상세.png) | ![영문](company-factory/screenshots/3-영문.png) |
| **모바일** |  |  |
| ![모바일](company-factory/screenshots/4-모바일.png) |  |  |

**MVP 범위:** 회사와 수치는 가상입니다. 문의는 메일 앱을 여는 방식이며 서버에 저장하지 않습니다.

## 건축사사무소 소개

- 작품·소식·상담 화면, 용도별 작품 분류
- 관리자에서 사진 등록, 노출 순서와 공개 여부 변경
- 상담 문의 접수와 상태·내부 메모 관리, 자동 등록·반복 문의 차단

| 메인 | 작품 목록 | 작품 상세 |
|---|---|---|
| ![메인](company-studio/screenshots/1-메인.png) | ![작품 목록](company-studio/screenshots/2-작품목록.png) | ![작품 상세](company-studio/screenshots/3-작품상세.png) |
| **상담 문의 관리** | **작품 관리** |  |
| ![상담 문의 관리](company-studio/screenshots/4-관리자-문의.png) | ![작품 관리](company-studio/screenshots/5-관리자-작품.png) |  |

**MVP 범위:** 회사와 작품은 가상이고 그림으로 사진을 대신했습니다. 문의 알림 메일은 없습니다.

## 모바일 화면

| 스포츠 시설 예약 | 클래스 매칭 | 장비 렌탈 | ERP |
|---|---|---|---|
| ![스포츠 시설 예약](court-booking/screenshots/4-모바일.png) | ![클래스 매칭](class-match/screenshots/5-모바일.png) | ![장비 렌탈](gear-rental/screenshots/6-모바일.png) | ![ERP](erp/screenshots/6-모바일.png) |
| **아파트 지도** | **상권 분석** | **공장 설비 관제** | **서버 관제** |
| ![아파트 지도](apt-map/screenshots/4-모바일.png) | ![상권 분석](trade-map/screenshots/4-모바일.png) | ![공장 설비 관제](factory-monitor/screenshots/4-모바일.png) | ![서버 관제](server-monitor/screenshots/4-모바일.png) |
| **간병인 매칭** | **인테리어 견적** | **정밀 가공 업체** | **건축사사무소** |
| ![간병인 매칭](care-match/screenshots/4-모바일.png) | ![인테리어 견적](quote-match/screenshots/5-모바일.png) | ![정밀 가공 업체](company-factory/screenshots/4-모바일.png) | ![건축사사무소](company-studio/screenshots/6-모바일.png) |
