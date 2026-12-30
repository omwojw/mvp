import Database from 'better-sqlite3'
import express from 'express'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import { AlarmTracker, METRICS, validLimits, type Limits, type Metric } from './alarm.ts'

const PORT = 8108
const root = fileURLToPath(new URL('..', import.meta.url))
const db = new Database(process.env.FACTORY_DB ?? root + 'factory.db')
db.pragma('journal_mode = WAL')
db.exec(`CREATE TABLE IF NOT EXISTS alarm(id INTEGER PRIMARY KEY, machine INTEGER, metric TEXT, level TEXT, value REAL, raised INTEGER, acked_by TEXT, acked INTEGER, cleared INTEGER);
  CREATE TABLE IF NOT EXISTS limits(machine INTEGER PRIMARY KEY, json TEXT);`)
// 재시작하면 감지 상태가 초기화되므로 열려 있던 알람은 닫는다.
db.prepare('UPDATE alarm SET cleared=? WHERE cleared IS NULL').run(Date.now())

const NAMES = [['CNC 1호기', '가공'], ['CNC 2호기', '가공'], ['CNC 3호기', '가공'], ['프레스 1호기', '성형'], ['프레스 2호기', '성형'], ['사출기 1호기', '성형'], ['조립 로봇', '조립'], ['포장기', '출하']]
const BASE: Record<Metric, number>[] = [[54, 2.1, 21], [57, 2.4, 23], [52, 1.9, 20], [61, 3.1, 27], [59, 2.9, 26], [63, 1.6, 29], [44, 1.2, 14], [41, 1.5, 11]].map(([temp, vib, amp]) => ({ temp, vib, amp }))
interface Point { t: number; temp: number; vib: number; amp: number }
const machines = NAMES.map(([name, line], i) => {
  const saved = db.prepare('SELECT json FROM limits WHERE machine=?').get(i + 1) as { json: string } | undefined
  const limits: Limits = saved ? JSON.parse(saved.json) : { temp: { warn: 72, crit: 85 }, vib: { warn: 4.5, crit: 7 }, amp: { warn: 34, crit: 42 } }
  return { id: i + 1, name, line, limits, tracker: new AlarmTracker(), history: [] as Point[], target: 480 + i * 40, made: 0, bad: 0, fault: 0, faultAge: 0 }
})
type Machine = (typeof machines)[number]

/** 시연용 센서값. 실제 현장에서는 PLC·게이트웨이 수신값으로 이 함수를 대신한다. */
function sense(m: Machine, t: number): Point {
  const b = BASE[m.id - 1], wave = Math.sin(t / 47000 + m.id) * .025, noise = () => (Math.random() - .5) * .03
  m.faultAge = m.fault > 0 ? Math.min(1, m.faultAge + .04) : Math.max(0, m.faultAge - .06)
  if (m.fault > 0) m.fault--
  const f = m.faultAge
  const r = (v: number, k: number) => Math.round(v * (1 + wave + noise() + f * k) * 10) / 10
  return { t, temp: r(b.temp, .5), vib: r(b.vib, 1.7), amp: r(b.amp, .28) }
}
function step(m: Machine, t: number) {
  const p = sense(m, t)
  m.history.push(p)
  if (m.history.length > 600) m.history.shift()
  if (m.tracker.level !== 'crit' && Math.random() < .03) { m.made++; if (Math.random() < .015 + m.faultAge * .15) m.bad++ }
  return p
}
const start = Date.now()
machines.forEach(m => { m.made = Math.round(m.target * (.55 + (m.id * 37 % 23) / 100)); m.bad = Math.round(m.made * .011) })
for (let i = 599; i > 0; i--) machines.forEach(m => step(m, start - i * 1000))
if (!db.prepare('SELECT 1 FROM alarm LIMIT 1').get()) {
  const add = db.prepare('INSERT INTO alarm(machine,metric,level,value,raised,acked_by,acked,cleared) VALUES(?,?,?,?,?,?,?,?)')
  for (const [m, k, l, v, ago, len] of [[4, 'vib', 'warn', 4.8, 52, 9], [6, 'temp', 'crit', 86.2, 134, 21], [2, 'amp', 'warn', 35.1, 201, 6]] as const)
    add.run(m, k, l, v, start - ago * 60000, '김현장', start - (ago - 2) * 60000, start - (ago - len) * 60000)
}

const alarms = () => db.prepare('SELECT * FROM alarm ORDER BY cleared IS NULL DESC, raised DESC LIMIT 30').all()
const view = (m: Machine) => ({ id: m.id, name: m.name, line: m.line, limits: m.limits, level: m.tracker.level, now: m.history.at(-1), target: m.target, made: m.made, bad: m.bad })
const snapshot = () => ({ machines: machines.map(view), alarms: alarms() })

function tick() {
  const t = Date.now()
  for (const m of machines) {
    const p = step(m, t)
    for (const c of m.tracker.update(p, m.limits)) {
      if (c.type === 'raise') db.prepare('INSERT INTO alarm(machine,metric,level,value,raised) VALUES(?,?,?,?,?)').run(m.id, c.metric, c.level, c.value, t)
      // 위험으로 올라가면 다시 확인받도록 확인 기록을 지운다.
      else if (c.type === 'escalate') db.prepare("UPDATE alarm SET level='crit', value=?, acked=NULL, acked_by=NULL WHERE machine=? AND metric=? AND cleared IS NULL").run(c.value, m.id, c.metric)
      else db.prepare('UPDATE alarm SET cleared=? WHERE machine=? AND metric=? AND cleared IS NULL').run(t, m.id, c.metric)
    }
    for (const k of METRICS) db.prepare('UPDATE alarm SET value=MAX(value,?) WHERE machine=? AND metric=? AND cleared IS NULL').run(p[k], m.id, k)
  }
  broadcast()
}

const app = express()
app.use(express.json({ limit: '10kb' }))
const find = (id: string) => machines.find(m => m.id === Number(id))
app.get('/api/machines/:id/history', (q, s) => { const m = find(q.params.id); m ? s.json(m.history) : s.status(404).json({ message: '설비를 찾을 수 없습니다.' }) })
app.put('/api/machines/:id/limits', (q, s) => {
  const m = find(q.params.id)
  if (!m) return void s.status(404).json({ message: '설비를 찾을 수 없습니다.' })
  if (!validLimits(q.body)) return void s.status(400).json({ message: '주의 값은 0보다 크고 위험 값보다 작아야 합니다.' })
  m.limits = Object.fromEntries(METRICS.map(k => [k, { warn: q.body[k].warn, crit: q.body[k].crit }])) as Limits
  db.prepare('INSERT INTO limits VALUES(?,?) ON CONFLICT(machine) DO UPDATE SET json=excluded.json').run(m.id, JSON.stringify(m.limits))
  broadcast(); s.json({ ok: true })
})
app.post('/api/alarms/:id/ack', (q, s) => {
  const done = db.prepare('UPDATE alarm SET acked=?, acked_by=? WHERE id=? AND acked IS NULL').run(Date.now(), '김현장', Number(q.params.id)).changes
  broadcast(); done ? s.json({ ok: true }) : s.status(409).json({ message: '이미 확인한 알람입니다.' })
})
app.post('/api/demo/:id/fault', (q, s) => { const m = find(q.params.id); if (!m) return void s.status(404).json({ message: '설비를 찾을 수 없습니다.' }); m.fault = 60; s.json({ ok: true }) })
if (existsSync(root + 'web/dist')) app.use(express.static(root + 'web/dist'))

const server = createServer(app)
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 })
const broadcast = () => { const text = JSON.stringify(snapshot()); for (const c of wss.clients) if (c.readyState === 1 && c.bufferedAmount < 1e6) c.send(text) }
wss.on('connection', c => { c.on('error', () => {}); c.send(JSON.stringify(snapshot())) })
server.listen(PORT, () => console.log(`http://localhost:${PORT}`))
setInterval(tick, 1000)
