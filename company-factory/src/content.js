// 문구와 제품은 이 파일만 고치면 한국어·영어 화면에 함께 반영된다. 회사와 수치는 시연용 가상 정보다.
export const t = {
  ko: {
    name: '한결정밀', title: '한결정밀 | 정밀 축·기어 가공', desc: '축, 기어, 플랜지, 하우징을 도면대로 깎는 정밀 가공 업체',
    nav: { products: '제품', quality: '설비·품질', contact: '견적 문의' }, other: 'English',
    h1: ['도면의 공차를', '그대로 깎습니다'], lead: '지름 6mm 축부터 420mm 플랜지까지, 시제품 1개도 받습니다. 도면을 보내 주시면 영업일 2일 안에 회신합니다.', cta: '도면 보내기', see: '제품 보기',
    facts: [['±0.005', 'mm', '축 외경 공차'], ['14', '대', 'CNC 설비'], ['1', '개부터', '최소 수량'], ['2', '일', '견적 회신']],
    products: '제품', all: '전체', detail: '사양 보기', spec: '사양', material: '재질', lead2: '납기', use: '쓰이는 곳', back: '제품 목록', ask: '이 제품 견적 문의',
    flow: '도면이 부품이 되기까지', steps: [['도면 검토', '가공이 어려운 공차나 형상은 대안을 먼저 알려 드립니다.'], ['시제품', '1~5개를 깎아 측정값과 함께 보냅니다.'], ['양산', '첫 제품 승인 뒤 같은 조건으로 생산합니다.'], ['검사·출하', '3차원 측정기로 재고 성적서를 동봉합니다.']],
    quality: '설비와 검사', qlead: '가공한 사람이 아니라 검사 담당자가 출하를 결정합니다.', machines: [['CNC 선반', '6대', '최대 지름 420mm, 길이 1,000mm'], ['머시닝센터', '5대', '800 × 500 × 500mm'], ['기어 호빙기', '3대', '모듈 0.5~8'], ['3차원 측정기', '1대', '측정 정밀도 1.8µm'], ['표면 조도계', '2대', 'Ra 0.05µm부터']], cols: ['설비', '보유', '가공·측정 범위'],
    contact: '도면을 보내 주세요', clead: '작성하면 메일 앱이 열립니다. 도면 파일(PDF, DWG, STEP)은 메일에 첨부해 주세요.', form: { company: '회사명', person: '담당자', product: '제품', qty: '수량', memo: '요청 내용', send: '메일 작성하기', any: '아직 정하지 않음' }, info: [['주소', '경기도 가상시 공단로 00'], ['전화', '031-000-0000'], ['메일', 'sales@example.com'], ['운영', '평일 08:30~17:30']], foot: '포트폴리오 시연용 가상 회사입니다.',
  },
  en: {
    name: 'Hangyeol Precision', title: 'Hangyeol Precision | Shafts and gears', desc: 'Machined shafts, gears, flanges and housings, made to your drawing',
    nav: { products: 'Products', quality: 'Quality', contact: 'Get a quote' }, other: '한국어',
    h1: ['Machined to', 'your tolerance'], lead: 'From 6 mm shafts to 420 mm flanges, starting at a single prototype. Send a drawing and we reply within two working days.', cta: 'Send a drawing', see: 'See products',
    facts: [['±0.005', 'mm', 'Shaft diameter tolerance'], ['14', '', 'CNC machines'], ['1', 'pc', 'Minimum order'], ['2', 'days', 'Quote reply']],
    products: 'Products', all: 'All', detail: 'View specs', spec: 'Specifications', material: 'Material', lead2: 'Lead time', use: 'Used in', back: 'All products', ask: 'Ask for a quote',
    flow: 'From drawing to part', steps: [['Review', 'We flag difficult tolerances and suggest alternatives first.'], ['Prototype', 'One to five parts, sent with measurements.'], ['Production', 'Same conditions once you approve the first part.'], ['Inspection', 'Measured on a CMM and shipped with a report.']],
    quality: 'Machines and inspection', qlead: 'An inspector, not the machinist, releases every shipment.', machines: [['CNC lathe', '6', 'Up to 420 mm dia., 1,000 mm long'], ['Machining center', '5', '800 × 500 × 500 mm'], ['Gear hobbing machine', '3', 'Module 0.5 to 8'], ['CMM', '1', '1.8 µm accuracy'], ['Roughness tester', '2', 'From Ra 0.05 µm']], cols: ['Machine', 'Units', 'Range'],
    contact: 'Send us a drawing', clead: 'This opens your mail app. Please attach drawings (PDF, DWG, STEP) to the message.', form: { company: 'Company', person: 'Name', product: 'Product', qty: 'Quantity', memo: 'Details', send: 'Write email', any: 'Not decided yet' }, info: [['Address', '00 Gongdan-ro, Gyeonggi-do, Korea'], ['Phone', '+82 31 000 0000'], ['Email', 'sales@example.com'], ['Hours', 'Mon to Fri, 08:30 to 17:30 KST']], foot: 'A fictional company made for a portfolio demo.',
  },
}
export const products = [
  { slug: 'shaft', kind: 'turn', ko: ['정밀 축', '모터와 감속기에 들어가는 단차 축', '선삭'], en: ['Precision shaft', 'Stepped shafts for motors and reducers', 'Turning'], material: 'SCM440, SUS304, S45C', days: [7, 10], use: { ko: '서보 모터, 감속기, 펌프', en: 'Servo motors, reducers, pumps' }, spec: { ko: [['외경', '6~120mm'], ['최대 길이', '1,000mm'], ['외경 공차', '±0.005mm'], ['표면 조도', 'Ra 0.4µm']], en: [['Diameter', '6 to 120 mm'], ['Max. length', '1,000 mm'], ['Tolerance', '±0.005 mm'], ['Roughness', 'Ra 0.4 µm']] } },
  { slug: 'gear', kind: 'gear', ko: ['스퍼·헬리컬 기어', '소음을 줄인 연삭 기어', '기어'], en: ['Spur and helical gear', 'Ground gears for low noise', 'Gears'], material: 'SCM415, SCM420, S45C', days: [12, 16], use: { ko: '로봇 관절, 이송 장치', en: 'Robot joints, conveyors' }, spec: { ko: [['모듈', '0.5~8'], ['잇수', '12~160'], ['정밀도', 'KS 4급'], ['열처리', '침탄, 고주파']], en: [['Module', '0.5 to 8'], ['Teeth', '12 to 160'], ['Accuracy', 'KS grade 4'], ['Heat treatment', 'Carburizing, induction']] } },
  { slug: 'flange', kind: 'turn', ko: ['플랜지', '배관과 축을 잇는 원판 부품', '선삭'], en: ['Flange', 'Discs that join pipes and shafts', 'Turning'], material: 'SUS316L, SS400, AL6061', days: [7, 12], use: { ko: '진공 배관, 화학 설비', en: 'Vacuum lines, chemical plants' }, spec: { ko: [['외경', '40~420mm'], ['두께', '8~90mm'], ['평면도', '0.01mm'], ['볼트 구멍', '4~24개']], en: [['Diameter', '40 to 420 mm'], ['Thickness', '8 to 90 mm'], ['Flatness', '0.01 mm'], ['Bolt holes', '4 to 24']] } },
  { slug: 'housing', kind: 'mill', ko: ['베어링 하우징', '축을 받치는 육면체 몸체', '밀링'], en: ['Bearing housing', 'Blocks that support a shaft', 'Milling'], material: 'AL6061, FC250, S45C', days: [10, 14], use: { ko: '이송 모듈, 공작 기계', en: 'Linear modules, machine tools' }, spec: { ko: [['최대 크기', '800 × 500 × 500mm'], ['구멍 공차', 'H7'], ['동심도', '0.01mm'], ['표면 처리', '아노다이징, 흑착색']], en: [['Max. size', '800 × 500 × 500 mm'], ['Bore', 'H7'], ['Concentricity', '0.01 mm'], ['Finish', 'Anodizing, black oxide']] } },
]
