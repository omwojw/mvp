// 동기화 서버: Node 22 내장 http + SQLite (추가 라이브러리 없음)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const root = import.meta.dirname
const db = new DatabaseSync(path.join(root, 'survey.db'))
db.exec(`
  CREATE TABLE IF NOT EXISTS damages(id TEXT PRIMARY KEY, version INTEGER, device TEXT, deleted INTEGER, data TEXT);
  CREATE TABLE IF NOT EXISTS drawings(id TEXT PRIMARY KEY, data TEXT);
  CREATE TABLE IF NOT EXISTS ops(op_id TEXT PRIMARY KEY, result TEXT);
  CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY AUTOINCREMENT, damage_id TEXT, version INTEGER, device TEXT, data TEXT, at TEXT);
`)
const toRecord = r => r && { ...JSON.parse(r.data), id: r.id, version: r.version, device: r.device, deleted: !!r.deleted }
const find = id => toRecord(db.prepare('SELECT * FROM damages WHERE id=?').get(id))

function save(id, version, device, deleted, data) {
  db.prepare('INSERT OR REPLACE INTO damages VALUES(?,?,?,?,?)').run(id, version, device, deleted ? 1 : 0, JSON.stringify(data))
  db.prepare('INSERT INTO history(damage_id, version, device, data, at) VALUES(?,?,?,?,?)')
    .run(id, version, device, JSON.stringify({ ...data, deleted }), new Date().toISOString())
}

// 같은 opId 는 한 번만 반영한다. 기준 버전이 다르면(다른 사람이 먼저 수정) 충돌로 돌려준다.
function apply(op) {
  const done = db.prepare('SELECT result FROM ops WHERE op_id=?').get(op.opId)
  if (done) return JSON.parse(done.result)
  const current = find(op.id)
  if (current && current.version !== op.baseVersion && current.device !== op.device)
    return { status: 'conflict', server: current }
  const version = (current?.version ?? 0) + 1
  save(op.id, version, op.device, op.deleted, op.data)
  const result = { status: 'ok', version }
  db.prepare('INSERT INTO ops VALUES(?,?)').run(op.opId, JSON.stringify(result))
  return result
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mjs': 'text/javascript' }
const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)) }

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (req.method === 'GET' && url.pathname === '/api/damages')
    return send(res, 200, db.prepare('SELECT * FROM damages').all().map(toRecord))
  if (req.method === 'GET' && url.pathname === '/api/drawings')
    return send(res, 200, db.prepare('SELECT id FROM drawings').all().map(r => r.id))
  if (req.method === 'GET' && url.pathname.startsWith('/api/drawings/')) {
    const row = db.prepare('SELECT data FROM drawings WHERE id=?').get(url.pathname.slice('/api/drawings/'.length))
    return row ? send(res, 200, JSON.parse(row.data)) : send(res, 404, {})
  }
  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    let raw = ''
    const limit = url.pathname === '/api/drawings' ? 40e6 : 1e6
    req.on('data', c => { raw += c; if (raw.length > limit) req.destroy() })
    req.on('end', () => {
      try {
        const body = JSON.parse(raw)
        if (url.pathname === '/api/drawings') {
          const ok = /^[\w-]{36}$/.test(body.id) && body.pages?.length && body.pages.every(p => p.w > 0 && p.h > 0 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.url))
          if (!ok) return send(res, 400, { error: '잘못된 도면' })
          db.prepare('INSERT OR IGNORE INTO drawings VALUES(?,?)').run(body.id, raw)
          return send(res, 200, { ok: true })
        }
        if (url.pathname === '/api/sync') return send(res, 200, apply(body))
        if (url.pathname === '/api/demo/other') { // 시연: 다른 점검자가 같은 손상을 수정
          const cur = find(body.id)
          if (!cur) return send(res, 404, { error: '서버에 없는 기록입니다' })
          const { id, version, device, deleted, ...data } = cur
          save(id, version + 1, '점검자 B', deleted, { ...data, width: '0.5', note: '점검자 B: 균열 폭 재측정' })
          return send(res, 200, { ok: true })
        }
        send(res, 404, {})
      } catch { send(res, 400, { error: '잘못된 요청' }) }
    })
    return
  }
  const dist = path.join(root, 'dist')
  let file = path.join(dist, path.normalize(url.pathname))
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html')
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
}).listen(8100, '127.0.0.1', () => console.log('http://localhost:8100'))
