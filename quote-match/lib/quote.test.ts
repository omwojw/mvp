import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { addQuote, addRequest, open, outliers, phoneFor, pick, quotes, request, say } from './quote.ts'

const file = join(mkdtempSync(join(tmpdir(), 'quote-')), 't.db'), db = open(file)
const items = [100, 100, 100, 100, 100, 100]
const make = () => addRequest(db, { customer: '고객', phone: '010-1234-5678', kind: '아파트', region: '서울', size: 24, spaces: ['거실'], budget: 3000, start: '2099-01-01', memo: '' })
const fresh = () => { const id = make(); for (const c of [1, 2, 3]) addQuote(db, id, c, items, 10, '메모'); return id }

test('요청당 견적은 5개, 업체당 1개까지 받는다', () => {
  const id = fresh()
  assert.throws(() => addQuote(db, id, 1, items, 10, 'x'), /이미 견적을 보낸/)
  addQuote(db, id, 4, items, 10, 'x'); addQuote(db, id, 5, items, 10, 'x')
  assert.throws(() => addQuote(db, id, 6, items, 10, 'x'), /5개까지/)
  assert.equal(quotes(db, id)[0].total, 600)
})
test('여러 프로세스가 동시에 선택해도 한 업체만 계약된다', async () => {
  const id = fresh(), list = quotes(db, id), url = JSON.stringify(new URL('./quote.ts', import.meta.url).href)
  const code = (q: number) => `import(${url}).then(x => { const m = x.default ?? x, db = m.open(${JSON.stringify(file)}); try { m.pick(db, ${id}, ${q}); console.log('ok') } catch (e) { console.log(e instanceof m.UserError ? 'no' : 'error ' + e) } })`
  const out = await Promise.all([0, 1, 2, 0, 1, 2].map(i => promisify(execFile)(process.execPath, ['--import', 'tsx', '-e', code(list[i].id)])))
  assert.deepEqual(out.map(o => o.stdout.trim()).sort(), ['no', 'no', 'no', 'no', 'no', 'ok'])
  assert.deepEqual(quotes(db, id).map(q => q.status).sort(), ['CLOSED', 'CLOSED', 'PICKED'])
})
test('다른 요청의 견적은 선택할 수 없고 상태도 바뀌지 않는다', () => {
  const a = fresh(), b = fresh()
  assert.throws(() => pick(db, a, quotes(db, b)[0].id), /찾을 수 없/)
  assert.equal(request(db, a)!.status, 'OPEN')
})
test('계약 뒤에는 새 견적과 마감된 견적의 메시지를 막는다', () => {
  const id = fresh(), [q, other] = quotes(db, id)
  pick(db, id, q.id); say(db, q.id, 'customer', '안녕하세요')
  assert.throws(() => addQuote(db, id, 4, items, 10, 'x'), /이미 계약된/)
  assert.throws(() => say(db, other.id, 'company', 'x'), /마감된/)
})
test('연락처는 계약 전까지 가린다', () => {
  const r = request(db, make())!
  assert.equal(phoneFor(r, false), '010-****-****')
  assert.equal(phoneFor(r, true), '010-1234-5678')
})
test('평균에서 크게 벗어난 항목을 찾고 입력을 검증한다', () => {
  const list = [100, 100, 200].map(n => ({ items: [n, 100, 100, 100, 100, 0] }))
  assert.deepEqual(outliers(list)[0], ['', '', 'high'])
  assert.deepEqual(outliers([100, 100, 40].map(n => ({ items: [n, 0, 0, 0, 0, 0] })))[0], ['', '', 'low'])
  assert.throws(() => addQuote(db, make(), 1, [-1, 0, 0, 0, 0, 0], 1, 'x'), /철거/)
  assert.throws(() => addQuote(db, make(), 1, [0, 0, 0, 0, 0, 0], 1, 'x'), /하나 이상/)
})
