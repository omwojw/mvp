// Node 내장 http + SQLite. 프로그램 이용 권한은 화면이 아니라 서버에서 검사한다.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { generate, TYPES } from './theory.js'
import seed from './seed.js'

const root = import.meta.dirname, PROGRAMS = ['ops', 'bank', 'report']
const db = new DatabaseSync(path.join(root, 'app.db'))
db.exec(`
  CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, academy TEXT, salt TEXT, hash TEXT);
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER);
  CREATE TABLE IF NOT EXISTS licenses(user_id INTEGER, program TEXT, bought_at TEXT, PRIMARY KEY(user_id, program));
  CREATE TABLE IF NOT EXISTS data(user_id INTEGER, program TEXT, json TEXT, PRIMARY KEY(user_id, program));
`)
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex')
function createUser(email, password, academy) {
  const salt = crypto.randomBytes(16).toString('hex')
  return Number(db.prepare('INSERT INTO users(email, academy, salt, hash) VALUES(?,?,?,?)').run(email, academy, salt, hash(password, salt)).lastInsertRowid)
}
function login(id) {
  const token = crypto.randomBytes(24).toString('hex')
  db.prepare('INSERT INTO sessions VALUES(?,?)').run(token, id)
  return { token }
}
const grant = (id, program) => db.prepare('INSERT OR IGNORE INTO licenses VALUES(?,?,?)').run(id, program, new Date().toISOString())
if (!db.prepare('SELECT 1 FROM users WHERE email=?').get('demo@demo.com')) {
  const id = createUser('demo@demo.com', 'demo1234', '하모니 음악학원')
  grant(id, 'ops'); grant(id, 'bank')
}

class Fail extends Error { constructor(code, msg) { super(msg); this.code = code } }

function handle(req, pathname, body) {
  const route = `${req.method} ${pathname}`
  if (route === 'POST /api/signup') {
    const { email = '', password = '', academy = '' } = body
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8 || !academy.trim()) throw new Fail(400, '이메일, 8자 이상 비밀번호, 학원명을 입력해 주세요.')
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) throw new Fail(409, '이미 가입한 이메일입니다.')
    return login(createUser(email, password, academy.trim()))
  }
  if (route === 'POST /api/login') {
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(body.email))
    if (!u || hash(String(body.password), u.salt) !== u.hash) throw new Fail(401, '이메일 또는 비밀번호가 맞지 않습니다.')
    return login(u.id)
  }
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  const user = db.prepare('SELECT u.id, u.email, u.academy FROM sessions s JOIN users u ON u.id=s.user_id WHERE token=?').get(token)
  if (!user) throw new Fail(401, '로그인이 필요합니다.')
  const owned = () => db.prepare('SELECT program FROM licenses WHERE user_id=?').all(user.id).map(r => r.program)
  const need = program => { if (!owned().includes(program)) throw new Fail(403, '구매한 사용자만 이용할 수 있습니다.') }

  if (route === 'GET /api/me') return { ...user, licenses: owned() }
  if (route === 'POST /api/buy') { // 시연: 실제 운영에서는 결제사 웹훅으로 결제를 확인한 뒤 권한을 준다
    if (!PROGRAMS.includes(body.program)) throw new Fail(400, '없는 상품입니다.')
    grant(user.id, body.program)
    return { licenses: owned() }
  }
  if (route === 'POST /api/generate') {
    need('bank')
    const types = (body.types || []).filter(t => Object.hasOwn(TYPES, t))
    if (!types.length || ![1, 2, 3].includes(body.level)) throw new Fail(400, '유형과 수준을 선택해 주세요.')
    return generate(types, body.level, Math.min(20, Math.max(1, body.count | 0)))
  }
  const m = pathname.match(/^\/api\/data\/(ops|report)$/)
  if (m) {
    need(m[1])
    if (req.method === 'PUT') {
      db.prepare('INSERT OR REPLACE INTO data VALUES(?,?,?)').run(user.id, m[1], JSON.stringify(body))
      return { ok: true }
    }
    const row = db.prepare('SELECT json FROM data WHERE user_id=? AND program=?').get(user.id, m[1])
    return row ? JSON.parse(row.json) : seed[m[1]] // 처음에는 샘플 데이터
  }
  throw new Fail(404, '없는 주소입니다.')
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' }
http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost')
  if (pathname.startsWith('/api/')) {
    let raw = ''
    req.on('data', c => { raw += c; if (raw.length > 1e6) req.destroy() })
    req.on('end', () => {
      let code = 200, out
      try { out = handle(req, pathname, raw ? JSON.parse(raw) : {}) }
      catch (e) { code = e.code > 0 ? e.code : 400; out = { error: e instanceof Fail ? e.message : '잘못된 요청입니다.' } }
      res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(out))
    })
    return
  }
  const dist = path.join(root, 'dist')
  let file = path.join(dist, path.normalize(pathname))
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html')
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
}).listen(8101, '127.0.0.1', () => console.log('http://localhost:8101'))
