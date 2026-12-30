import Database from 'better-sqlite3'

export const SPACES = ['거실', '주방', '욕실', '침실', '현관'] as const
export const ITEMS = ['철거', '목공', '전기·조명', '욕실·타일', '주방 가구', '도배·바닥'] as const
export const MAX_QUOTES = 5
export interface Company { id: number; name: string; region: string; rating: number; reviews: number; years: number; warranty: number; intro: string }
export interface Request { id: number; customer: string; phone: string; kind: string; region: string; size: number; spaces: string; budget: number; start: string; memo: string; status: 'OPEN' | 'CONTRACTED'; quotes: number }
export interface Quote { id: number; request_id: number; company_id: number; items: number[]; total: number; days: number; note: string; status: 'SENT' | 'PICKED' | 'CLOSED'; company: Company; last: number | null }
export interface Message { id: number; sender: 'customer' | 'company'; text: string; at: string }
export class UserError extends Error {}

export function open(file: string) {
  const db = new Database(file, { timeout: 5000 })
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(`CREATE TABLE IF NOT EXISTS company(id INTEGER PRIMARY KEY, name TEXT, region TEXT, rating REAL, reviews INT, years INT, warranty INT, intro TEXT);
    CREATE TABLE IF NOT EXISTS request(id INTEGER PRIMARY KEY, customer TEXT, phone TEXT, kind TEXT, region TEXT, size INT, spaces TEXT, budget INT, start TEXT, memo TEXT, status TEXT DEFAULT 'OPEN');
    CREATE TABLE IF NOT EXISTS quote(id INTEGER PRIMARY KEY, request_id INT REFERENCES request, company_id INT REFERENCES company, items TEXT, total INT, days INT, note TEXT, status TEXT DEFAULT 'SENT', UNIQUE(request_id, company_id));
    CREATE UNIQUE INDEX IF NOT EXISTS one_pick ON quote(request_id) WHERE status='PICKED';
    CREATE TABLE IF NOT EXISTS message(id INTEGER PRIMARY KEY, quote_id INT REFERENCES quote, sender TEXT, text TEXT, at TEXT);`)
  // 여러 프로세스가 함께 열어도 시연 데이터는 한 번만 들어간다.
  db.transaction(() => { if (!db.prepare('SELECT 1 FROM company LIMIT 1').get()) seed(db) }).immediate()
  return db
}
type DB = ReturnType<typeof open>

export const requests = (db: DB) => db.prepare('SELECT r.*, (SELECT COUNT(*) FROM quote q WHERE q.request_id=r.id) quotes FROM request r ORDER BY id DESC LIMIT 50').all() as Request[]
export const request = (db: DB, id: number) => db.prepare('SELECT r.*, (SELECT COUNT(*) FROM quote q WHERE q.request_id=r.id) quotes FROM request r WHERE id=?').get(id) as Request | undefined
export const companies = (db: DB) => db.prepare('SELECT * FROM company').all() as Company[]
export const quotes = (db: DB, id: number): Quote[] => (db.prepare('SELECT q.*, (SELECT MAX(id) FROM message m WHERE m.quote_id=q.id) last FROM quote q WHERE request_id=? ORDER BY total').all(id) as any[]).map(q => ({ ...q, items: JSON.parse(q.items), company: db.prepare('SELECT * FROM company WHERE id=?').get(q.company_id) }))
export const messages = (db: DB, quote: number) => db.prepare('SELECT * FROM message WHERE quote_id=? ORDER BY id').all(quote) as Message[]
/** 계약 전에는 업체에 연락처를 가려서 보여 준다. */
export const phoneFor = (r: Request, picked: boolean) => picked ? r.phone : r.phone.replace(/\d{4}-\d{4}$/, '****-****')

const text = (v: unknown, max: number, name: string) => { const s = String(v ?? '').trim(); if (!s || s.length > max) throw new UserError(`${name}을(를) ${max}자 안으로 입력해 주세요.`); return s }
const num = (v: unknown, min: number, max: number, name: string) => { const n = Number(v); if (!Number.isInteger(n) || n < min || n > max) throw new UserError(`${name} 값을 확인해 주세요. (${min}~${max})`); return n }

export function addRequest(db: DB, r: Record<string, unknown> & { spaces: string[] }) {
  const spaces = [...new Set(r.spaces)]
  if (!spaces.length || spaces.some(s => !SPACES.includes(s as never))) throw new UserError('시공할 공간을 하나 이상 선택해 주세요.')
  if (!/^01\d-\d{4}-\d{4}$/.test(String(r.phone))) throw new UserError('연락처는 010-0000-0000 형식으로 입력해 주세요.')
  const start = String(r.start), day = new Date(start + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(+day) || +day < Date.now() - 864e5) throw new UserError('희망 착공일은 오늘 이후로 골라 주세요.')
  const memo = String(r.memo ?? '').trim()
  if (memo.length > 300) throw new UserError('요청 내용은 300자까지 쓸 수 있습니다.')
  return Number(db.prepare('INSERT INTO request(customer,phone,kind,region,size,spaces,budget,start,memo) VALUES(?,?,?,?,?,?,?,?,?)').run(text(r.customer, 20, '이름'), r.phone, text(r.kind, 20, '건물 유형'), text(r.region, 30, '지역'), num(r.size, 5, 200, '평수'), spaces.join(','), num(r.budget, 100, 50000, '예산'), start, memo).lastInsertRowid)
}

/** 요청당 5개까지, 업체당 1개. 확인과 저장을 쓰기 잠금 안에서 한 번에 한다. */
export const addQuote = (db: DB, id: number, company: number, items: number[], days: number, note: string) => db.transaction(() => {
  const r = request(db, id)
  if (!r) throw new UserError('요청을 찾을 수 없습니다.')
  if (r.status !== 'OPEN') throw new UserError('이미 계약된 요청입니다.')
  if (r.quotes >= MAX_QUOTES) throw new UserError(`견적은 요청당 ${MAX_QUOTES}개까지 받습니다.`)
  if (items.length !== ITEMS.length) throw new UserError('항목별 금액을 확인해 주세요.')
  items.forEach((n, i) => num(n, 0, 20000, ITEMS[i]))
  const total = items.reduce((a, b) => a + b, 0)
  if (!total) throw new UserError('금액을 하나 이상 입력해 주세요.')
  try {
    return Number(db.prepare('INSERT INTO quote(request_id,company_id,items,total,days,note) VALUES(?,?,?,?,?,?)').run(id, company, JSON.stringify(items), total, num(days, 1, 180, '공사 기간'), text(note, 200, '한마디')).lastInsertRowid)
  } catch (e) {
    if (String((e as { code?: string }).code).startsWith('SQLITE_CONSTRAINT_UNIQUE')) throw new UserError('이미 견적을 보낸 요청입니다.')
    throw e
  }
}).immediate()

export const pick = (db: DB, id: number, quote: number) => db.transaction(() => {
  if (!db.prepare("UPDATE request SET status='CONTRACTED' WHERE id=? AND status='OPEN'").run(id).changes) throw new UserError('이미 업체를 선택한 요청입니다.')
  if (!db.prepare("UPDATE quote SET status='PICKED' WHERE id=? AND request_id=? AND status='SENT'").run(quote, id).changes) throw new UserError('견적을 찾을 수 없습니다.')
  db.prepare("UPDATE quote SET status='CLOSED' WHERE request_id=? AND status='SENT'").run(id)
}).immediate()

export function say(db: DB, quote: number, sender: 'customer' | 'company', body: unknown) {
  const q = db.prepare('SELECT status FROM quote WHERE id=?').get(quote) as { status: string } | undefined
  if (!q) throw new UserError('견적을 찾을 수 없습니다.')
  if (q.status === 'CLOSED') throw new UserError('마감된 견적에는 메시지를 보낼 수 없습니다.')
  db.prepare('INSERT INTO message(quote_id,sender,text,at) VALUES(?,?,?,?)').run(quote, sender, text(body, 300, '메시지'), new Date().toISOString())
}

/** 항목마다 견적 평균보다 25% 넘게 높거나 낮으면 확인할 항목으로 표시한다. */
export function outliers(list: Pick<Quote, 'items'>[]) {
  return ITEMS.map((_, i) => {
    const v = list.map(q => q.items[i]).filter(n => n > 0), avg = v.reduce((a, b) => a + b, 0) / v.length
    return list.map(q => v.length < 3 ? '' : q.items[i] === 0 ? 'none' : q.items[i] > avg * 1.25 ? 'high' : q.items[i] < avg * .75 ? 'low' : '')
  })
}

function seed(db: DB) {
  const co = db.prepare('INSERT INTO company(name,region,rating,reviews,years,warranty,intro) VALUES(?,?,?,?,?,?,?)')
  for (const c of [['온담인테리어', '서울 마포구', 4.9, 132, 11, 3, '구축 아파트 전체 리모델링 전문'], ['스튜디오 결', '서울 용산구', 4.8, 74, 6, 2, '디자이너가 현장까지 직접 관리'], ['바른집공사', '경기 고양시', 4.6, 211, 17, 2, '직영 시공팀으로 거품 없는 견적'], ['모담디자인', '서울 서대문구', 4.7, 58, 5, 2, '작은 평형 수납 설계'], ['한결홈', '서울 은평구', 4.5, 95, 9, 1, '욕실·주방 부분 시공'], ['라온건축', '서울 마포구', 4.4, 37, 4, 1, '상가·주택 겸업']]) co.run(...c)
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
  const a = addRequest(db, { customer: '서지우', phone: '010-0000-1204', kind: '빌라', region: '서울 은평구', size: 18, spaces: ['욕실'], budget: 700, start: day(12), memo: '욕실 누수 후 전체 교체를 원합니다.' })
  addQuote(db, a, 5, [90, 0, 40, 480, 0, 0], 5, '방수 2차까지 포함한 금액입니다.')
  const b = addRequest(db, { customer: '정하람', phone: '010-0000-3317', kind: '아파트', region: '서울 용산구', size: 34, spaces: ['거실', '주방'], budget: 4500, start: day(40), memo: '거실과 주방 사이 벽을 트고 싶습니다. 구조 검토도 부탁드려요.' })
  addQuote(db, b, 2, [420, 1150, 380, 0, 1480, 760], 28, '구조 확인 후 비내력벽이면 철거할 수 있습니다.')
  const c = addRequest(db, { customer: '김서윤', phone: '010-0000-5821', kind: '아파트', region: '서울 마포구', size: 24, spaces: ['거실', '주방', '욕실', '현관'], budget: 4000, start: day(30), memo: '20년 된 아파트입니다. 화이트와 우드 톤을 원하고 주방 수납이 많았으면 합니다.' })
  const q = addQuote(db, c, 1, [320, 780, 290, 860, 920, 680], 24, '배관 상태 점검과 A/S 3년을 포함했습니다.')
  addQuote(db, c, 2, [350, 1120, 420, 940, 1050, 720], 28, '3D 시안 두 번을 제공합니다.')
  addQuote(db, c, 3, [280, 640, 250, 780, 610, 590], 20, '직영팀이 시공합니다. 주방은 기성 제품 기준입니다.')
  say(db, q, 'customer', '욕실 배관도 교체하는 금액인가요?')
  say(db, q, 'company', '노출 배관은 포함입니다. 벽 안쪽 배관은 철거 후 상태를 보고 말씀드릴게요.')
}
